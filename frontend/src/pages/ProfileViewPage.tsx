import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { useDelayedLoading } from '../hooks/useDelayedLoading'
import { User, MapPin, ShieldCheck, Pencil, Phone, Mail, Calendar, Building2, Briefcase, HeartHandshake } from 'lucide-react'
import { api } from '../utils/api'
import AppLayout from '../components/AppLayout'
import type { User as IUser, EmployeeProfile, IdentityDocument } from '../types'

const DOC_LABELS: Record<string, string> = {
  pan: 'PAN Card',
  aadhaar: 'Aadhaar Card',
  voter_id: 'Voter ID',
  driving_license: 'Driving Licence',
  passport: 'Passport',
  other: 'Other',
}

function InfoRow({ icon: Icon, label, value }: { icon: React.ElementType; label: string; value: string | null | undefined }) {
  if (!value) return null
  return (
    <div className="flex items-start gap-3 py-3 border-b border-white/[0.04] last:border-0">
      <div className="w-7 h-7 rounded-lg bg-white/[0.04] flex items-center justify-center flex-shrink-0 mt-0.5">
        <Icon size={13} className="text-gray-500" />
      </div>
      <div className="min-w-0">
        <p className="text-[10px] text-gray-600 uppercase tracking-widest font-bold">{label}</p>
        <p className="text-sm text-white mt-0.5 break-words">{value}</p>
      </div>
    </div>
  )
}

export default function ProfileViewPage() {
  const navigate = useNavigate()
  const [user, setUser] = useState<IUser | null>(null)
  const [profile, setProfile] = useState<EmployeeProfile | null>(null)
  const [docs, setDocs] = useState<IdentityDocument[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    Promise.all([
      api.get<IUser>('/auth/me'),
      api.get<EmployeeProfile>('/profile/me').catch(() => null),
      api.get<IdentityDocument[]>('/identity-docs/').catch(() => []),
    ]).then(([u, p, d]) => {
      setUser(u as IUser)
      setProfile(p as EmployeeProfile | null)
      setDocs(d as IdentityDocument[])
    }).finally(() => setLoading(false))
  }, [])

  const showLoading = useDelayedLoading(loading)
  if (loading || !user) {
    return (
      <AppLayout title="My Profile">
        <div className="flex items-center justify-center h-64">
          {showLoading && <div className="w-8 h-8 border-2 border-[#F47B35]/30 border-t-[#F47B35] rounded-full animate-spin" />}
        </div>
      </AppLayout>
    )
  }

  const fullName = `${user.first_name} ${user.last_name}`
  const initials = fullName.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2)

  const formatAddress = (prefix: string) => {
    const f = profile as Record<string, string | null> | null
    if (!f) return null
    const parts = [
      f[`${prefix}_address_line1`], f[`${prefix}_address_line2`],
      f[`${prefix}_city`], f[`${prefix}_state`],
      f[`${prefix}_pincode`], f[`${prefix}_country`],
    ].filter(Boolean)
    return parts.length ? parts.join(', ') : null
  }

  return (
    <AppLayout title="My Profile">
      <div className="max-w-4xl mx-auto px-4 md:px-8 py-6">

        {/* Profile header */}
        <div className="rounded-2xl border border-white/[0.07] p-6 mb-5 flex items-center gap-5"
          style={{ background: 'linear-gradient(135deg, #1e2d40 0%, #1a2535 100%)' }}>
          {profile?.photo_url ? (
            <img src={profile.photo_url} alt={fullName} className="w-20 h-20 rounded-2xl object-cover ring-2 ring-[#F47B35]/30 flex-shrink-0" />
          ) : (
            <div className="w-20 h-20 rounded-2xl bg-gradient-to-br from-[#F47B35] to-[#E8561E] flex items-center justify-center text-2xl font-bold text-white ring-2 ring-[#F47B35]/30 flex-shrink-0">
              {initials}
            </div>
          )}
          <div className="flex-1 min-w-0">
            <h2 className="text-2xl font-bold text-white">{fullName}</h2>
            {(profile?.designation || profile?.department) && (
              <p className="text-[#F47B35] text-sm font-semibold mt-0.5">
                {profile?.designation}{profile?.department ? ` · ${profile.department}` : ''}
              </p>
            )}
            <p className="text-gray-500 text-xs mt-1">{user.email}</p>
            <p className="text-[10px] text-gray-600 mt-0.5 capitalize">{user.role ?? 'Employee'}</p>
          </div>
          <button
            onClick={() => navigate('/profile/edit')}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl border border-[#F47B35]/30 text-[#F47B35] text-sm font-semibold hover:bg-[#F47B35]/10 transition flex-shrink-0"
          >
            <Pencil size={14} /> Edit Profile
          </button>
        </div>

        <div className="space-y-5">

          {/* Personal Info — full width, 2-col grid inside */}
          <div className="rounded-2xl bg-[#111827] border border-white/[0.07] p-5">
            <div className="flex items-center gap-2 mb-4">
              <User size={14} className="text-[#F47B35]" />
              <h3 className="text-sm font-bold text-transparent bg-clip-text bg-gradient-to-r from-[#F47B35] to-[#FF9A5C]">Personal</h3>
            </div>
            {!profile?.phone && !profile?.date_of_birth && !profile?.department ? (
              <p className="text-gray-600 text-xs text-center py-3">
                Complete your profile —{' '}
                <button onClick={() => navigate('/profile/edit')} className="text-[#F47B35] hover:underline">
                  Edit now
                </button>
              </p>
            ) : (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-8">
                  <InfoRow icon={Mail}      label="Email"          value={user.email} />
                  <InfoRow icon={Phone}     label="Phone"          value={profile?.phone} />
                  <InfoRow icon={Calendar}  label="Date of Birth"  value={profile?.date_of_birth} />
                  <InfoRow icon={Building2} label="Department"     value={profile?.department} />
                  <InfoRow icon={Briefcase} label="Designation"    value={profile?.designation} />
                  <InfoRow icon={Calendar}  label="Date of Joining" value={profile?.date_of_joining} />
                </div>
                {(profile?.emergency_contact_name || profile?.emergency_contact_phone) && (
                  <div className="mt-4 pt-4 border-t border-white/[0.04]">
                    <div className="flex items-center gap-2 mb-3">
                      <HeartHandshake size={13} className="text-red-400" />
                      <p className="text-[10px] font-bold text-red-400 uppercase tracking-widest">Emergency Contact</p>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-8">
                      <InfoRow icon={User}  label="Contact Name"  value={profile?.emergency_contact_name} />
                      <InfoRow icon={Phone} label="Contact Phone" value={profile?.emergency_contact_phone} />
                    </div>
                  </div>
                )}
              </>
            )}
          </div>

          {/* Address — full width, personal + permanent side by side */}
          <div className="rounded-2xl bg-[#111827] border border-white/[0.07] p-5">
            <div className="flex items-center gap-2 mb-4">
              <MapPin size={14} className="text-[#F47B35]" />
              <h3 className="text-sm font-bold text-transparent bg-clip-text bg-gradient-to-r from-[#F47B35] to-[#FF9A5C]">Address</h3>
            </div>
            {!formatAddress('personal') && !formatAddress('permanent') ? (
              <p className="text-gray-600 text-xs text-center py-4">No address added yet.</p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                {formatAddress('personal') && (
                  <div className="rounded-xl bg-white/[0.03] border border-white/[0.06] p-4">
                    <p className="text-[10px] text-gray-600 uppercase tracking-widest font-bold mb-2">Personal</p>
                    <p className="text-sm text-gray-300 leading-relaxed">{formatAddress('personal')}</p>
                  </div>
                )}
                {formatAddress('permanent') && (
                  <div className="rounded-xl bg-white/[0.03] border border-white/[0.06] p-4">
                    <p className="text-[10px] text-gray-600 uppercase tracking-widest font-bold mb-2">Permanent</p>
                    <p className="text-sm text-gray-300 leading-relaxed">{formatAddress('permanent')}</p>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Identity Documents — full width, docs in a responsive grid */}
          <div className="rounded-2xl bg-[#111827] border border-white/[0.07] p-5">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <ShieldCheck size={14} className="text-[#F47B35]" />
                <h3 className="text-sm font-bold text-transparent bg-clip-text bg-gradient-to-r from-[#F47B35] to-[#FF9A5C]">Identity Docs</h3>
              </div>
              <button
                onClick={() => navigate('/profile/edit')}
                className="text-[10px] text-gray-600 hover:text-[#F47B35] transition"
              >
                Manage →
              </button>
            </div>
            {docs.length > 0 ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {docs.map(doc => (
                  <div key={doc.id} className="flex items-center gap-3 p-3 rounded-xl bg-white/[0.04] border border-white/10">
                    <div className="w-9 h-9 rounded-lg bg-[#F47B35]/10 flex items-center justify-center flex-shrink-0">
                      <ShieldCheck size={15} className="text-[#F47B35]" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-white truncate">
                        {doc.doc_type === 'other' ? (doc.doc_label ?? 'Other') : (DOC_LABELS[doc.doc_type] ?? doc.doc_type)}
                      </p>
                      <p className="text-[10px] text-gray-500 font-mono mt-0.5">
                        ••••{doc.doc_number.slice(-4)}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-gray-600 text-xs text-center py-4">No documents added.</p>
            )}
          </div>

        </div>
      </div>
    </AppLayout>
  )
}
