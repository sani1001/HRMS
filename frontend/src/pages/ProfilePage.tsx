import { useState, useEffect, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { useDelayedLoading } from '../hooks/useDelayedLoading'
import {
  User, Building2, MapPin,
  Save, RefreshCw, CheckCircle, Camera, X, Lock,
} from 'lucide-react'
import { api, clearToken, captureRefreshedToken } from '../utils/api'
import AppLayout from '../components/AppLayout'
import type { User as IUser, EmployeeProfile } from '../types'

type Tab = 'personal' | 'address'

const TABS: { id: Tab; label: string; icon: React.ElementType }[] = [
  { id: 'personal', label: 'Personal Info', icon: User },
  { id: 'address', label: 'Address', icon: MapPin },
]

function Field({
  label, name, value, onChange, type = 'text', placeholder = '', disabled = false, locked = false, required = false, lockedLabel = 'HR Managed',
}: {
  label: string; name: string; value: string
  onChange: (name: string, val: string) => void; type?: string; placeholder?: string; disabled?: boolean; locked?: boolean; required?: boolean; lockedLabel?: string
}) {
  return (
    <div>
      <div className="flex items-center justify-between mb-1.5">
        <label className="block text-[10px] font-bold tracking-[0.15em] uppercase text-gray-500">
          {label}{required && <span className="text-red-500 ml-0.5">*</span>}
        </label>
        {locked && (
          <span className="flex items-center gap-1 text-[9px] font-semibold uppercase tracking-wider text-amber-500/70">
            <Lock size={8} /> {lockedLabel}
          </span>
        )}
      </div>
      <input
        type={type} value={value} placeholder={placeholder}
        onChange={e => onChange(name, e.target.value)}
        disabled={disabled || locked}
        className={`w-full bg-white/[0.04] rounded-xl px-4 py-2.5 text-sm placeholder-gray-700 outline-none transition ${
          locked
            ? 'border border-amber-500/20 text-gray-400 cursor-not-allowed'
            : disabled
            ? 'border border-white/[0.12] text-gray-500 cursor-not-allowed opacity-50'
            : 'border border-white/[0.12] text-white focus:border-[#F47B35]/60 focus:ring-1 focus:ring-[#F47B35]/20'
        }`}
      />
    </div>
  )
}

type FormState = Omit<EmployeeProfile, 'id' | 'user_id'> & { first_name: string; last_name: string }

function toFormState(user: IUser, p: EmployeeProfile | null): FormState {
  return {
    first_name: user.first_name, last_name: user.last_name,
    gender: p?.gender ?? null,
    phone: p?.phone ?? '', date_of_birth: p?.date_of_birth ?? '',
    department: p?.department ?? '', designation: p?.designation ?? '',
    photo_url: p?.photo_url ?? '', manager_id: p?.manager_id ?? null,
    date_of_joining: p?.date_of_joining ?? '',
    emergency_contact_name: p?.emergency_contact_name ?? '',
    emergency_contact_phone: p?.emergency_contact_phone ?? '',
    personal_address_line1: p?.personal_address_line1 ?? '',
    personal_address_line2: p?.personal_address_line2 ?? '',
    personal_city: p?.personal_city ?? '', personal_state: p?.personal_state ?? '',
    personal_pincode: p?.personal_pincode ?? '', personal_country: p?.personal_country ?? '',
    permanent_address_line1: p?.permanent_address_line1 ?? '',
    permanent_address_line2: p?.permanent_address_line2 ?? '',
    permanent_city: p?.permanent_city ?? '', permanent_state: p?.permanent_state ?? '',
    permanent_pincode: p?.permanent_pincode ?? '', permanent_country: p?.permanent_country ?? '',
  }
}

export default function ProfilePage() {
  const navigate = useNavigate()
  const photoRef = useRef<HTMLInputElement>(null)

  const [user, setUser] = useState<IUser | null>(null)
  const [activeTab, setActiveTab] = useState<Tab>('personal')
  const [form, setForm] = useState<FormState | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const [reloading, setReloading] = useState(false)
  const [error, setError] = useState('')
  const [photoUploading, setPhotoUploading] = useState(false)
  const [photoClearing, setPhotoClearing] = useState(false)
  const [sameAsPersonal, setSameAsPersonal] = useState(false)

  useEffect(() => {
    if (!sessionStorage.getItem('access_token')) { navigate('/login'); return }
    Promise.all([
      api.get<IUser>('/auth/me'),
      api.get<EmployeeProfile>('/profile/me').catch(() => null),
    ]).then(([u, p]) => {
      setUser(u as IUser)
      setForm(toFormState(u as IUser, p as EmployeeProfile | null))
    }).catch(() => { clearToken(); navigate('/login') })
    .finally(() => setLoading(false))
  }, [navigate])

  const PERSONAL_TO_PERMANENT: Record<string, string> = {
    personal_address_line1: 'permanent_address_line1',
    personal_address_line2: 'permanent_address_line2',
    personal_city: 'permanent_city',
    personal_state: 'permanent_state',
    personal_pincode: 'permanent_pincode',
    personal_country: 'permanent_country',
  }

  function handleChange(name: string, value: string) {
    setForm(prev => {
      if (!prev) return prev
      const updated: typeof prev = { ...prev, [name]: value }
      if (sameAsPersonal && PERSONAL_TO_PERMANENT[name]) {
        (updated as Record<string, unknown>)[PERSONAL_TO_PERMANENT[name]] = value
      }
      return updated
    })
    setSaved(false); setError('')
  }

  function handleSameAsPersonal(checked: boolean) {
    setSameAsPersonal(checked)
    if (checked) {
      setForm(prev => {
        if (!prev) return prev
        return {
          ...prev,
          permanent_address_line1: prev.personal_address_line1,
          permanent_address_line2: prev.personal_address_line2,
          permanent_city: prev.personal_city,
          permanent_state: prev.personal_state,
          permanent_pincode: prev.personal_pincode,
          permanent_country: prev.personal_country,
        }
      })
    } else {
      setForm(prev => {
        if (!prev) return prev
        return {
          ...prev,
          permanent_address_line1: '',
          permanent_address_line2: '',
          permanent_city: '',
          permanent_state: '',
          permanent_pincode: '',
          permanent_country: '',
        }
      })
    }
  }

  async function handlePhotoUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return
    setPhotoUploading(true); setError('')
    try {
      const fd = new FormData()
      fd.append('file', file)
      const token = sessionStorage.getItem('access_token')
      const res = await fetch('/api/v1/upload/photo', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: fd,
      })
      captureRefreshedToken(res)
      if (!res.ok) throw new Error('Upload failed')
      const { url } = await res.json()
      setForm(prev => prev ? { ...prev, photo_url: url } : prev)
      await api.put('/profile/me', { photo_url: url })
      window.dispatchEvent(new CustomEvent('profile-photo-updated', { detail: { url } }))
      setSaved(true)
      setTimeout(() => setSaved(false), 3000)
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Upload failed')
    } finally {
      setPhotoUploading(false)
      if (photoRef.current) photoRef.current.value = ''
    }
  }

  async function handleSave() {
    if (!form) return
    if (!form.emergency_contact_name?.trim() || !form.emergency_contact_phone?.trim()) {
      setActiveTab('personal')
      setError('Emergency contact name and phone number are required before the profile can be updated.')
      return
    }
    setSaving(true); setError('')
    try {
      const nullify = (v: string | null | undefined) => v || null
      await api.put('/profile/me', {
        first_name: form.first_name.trim() || undefined,
        last_name: form.last_name.trim() || undefined,
        gender: nullify(form.gender), phone: nullify(form.phone), date_of_birth: nullify(form.date_of_birth),
        // HR-managed fields — only sent when the user has HR/product_owner privileges
        ...(canEditHrManagedFields && {
          department: nullify(form.department),
          date_of_joining: nullify(form.date_of_joining),
        }),
        // Admin/product_owner only — HR cannot change designation
        ...(canEditAdminManagedFields && {
          designation: nullify(form.designation),
        }),
        photo_url: nullify(form.photo_url),
        manager_id: form.manager_id ?? null,
        personal_address_line1: nullify(form.personal_address_line1),
        personal_address_line2: nullify(form.personal_address_line2),
        personal_city: nullify(form.personal_city), personal_state: nullify(form.personal_state),
        personal_pincode: nullify(form.personal_pincode), personal_country: nullify(form.personal_country),
        permanent_address_line1: nullify(form.permanent_address_line1),
        permanent_address_line2: nullify(form.permanent_address_line2),
        permanent_city: nullify(form.permanent_city), permanent_state: nullify(form.permanent_state),
        permanent_pincode: nullify(form.permanent_pincode), permanent_country: nullify(form.permanent_country),
        emergency_contact_name: nullify(form.emergency_contact_name),
        emergency_contact_phone: nullify(form.emergency_contact_phone),
      })
      const updatedUser = await api.get<IUser>('/auth/me')
      setUser(updatedUser)
      setSaved(true)
      setTimeout(() => setSaved(false), 3000)
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Failed to save')
    } finally { setSaving(false) }
  }

  async function handleReload() {
    setReloading(true); setError('')
    try {
      const [u, p] = await Promise.all([
        api.get<IUser>('/auth/me'),
        api.get<EmployeeProfile>('/profile/me').catch(() => null),
      ])
      setUser(u); setForm(toFormState(u, p as EmployeeProfile | null))
      setSaved(false)
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Failed to reload')
    } finally { setReloading(false) }
  }

  async function handleClearPhoto() {
    setPhotoClearing(true); setError('')
    try {
      await api.put('/profile/me', { photo_url: null })
      setForm(prev => prev ? { ...prev, photo_url: '' } : prev)
      window.dispatchEvent(new CustomEvent('profile-photo-updated', { detail: { url: null } }))
      setSaved(true)
      setTimeout(() => setSaved(false), 3000)
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Failed to remove photo')
    } finally { setPhotoClearing(false) }
  }

  const showLoading = useDelayedLoading(loading)
  if (loading || !form || !user) {
    return (
      <AppLayout title="Edit Profile">
        <div className="flex items-center justify-center h-64">
          {showLoading && <div className="w-8 h-8 border-2 border-[#F47B35]/30 border-t-[#F47B35] rounded-full animate-spin" />}
        </div>
      </AppLayout>
    )
  }

  const fullName = `${user.first_name} ${user.last_name}`
  const initials = fullName.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2)
  const canEditHrManagedFields = !!user.role && ['hr', 'product_owner'].includes(user.role)
  // Gender and date of joining are reserved for admin/product_owner — HR cannot change these.
  const canEditAdminManagedFields = !!user.role && ['admin', 'product_owner'].includes(user.role)

  return (
    <AppLayout title="Edit Profile">
      <div className="max-w-4xl mx-auto px-4 md:px-8 py-8">

        {/* ── PROFILE HEADER ── */}
        <div className="rounded-2xl bg-gradient-to-r from-[#1e2d40] to-[#1a2535] border border-white/[0.07] p-6 mb-6 flex items-center gap-5">
          <div className="relative group">
            {form.photo_url ? (
              <img src={form.photo_url} alt={fullName} className="w-20 h-20 rounded-2xl object-cover ring-2 ring-[#F47B35]/30" />
            ) : (
              <div className="w-20 h-20 rounded-2xl bg-gradient-to-br from-[#F47B35] to-[#E8561E] flex items-center justify-center text-2xl font-bold text-white ring-2 ring-[#F47B35]/30">
                {initials}
              </div>
            )}
            <button
              onClick={() => photoRef.current?.click()}
              disabled={photoUploading}
              className="absolute inset-0 rounded-2xl bg-black/60 flex items-center justify-center opacity-0 group-hover:opacity-100 transition cursor-pointer"
            >
              {photoUploading
                ? <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                : <Camera size={20} className="text-white" />}
            </button>
            <input ref={photoRef} type="file" accept="image/*" className="hidden" onChange={handlePhotoUpload} />
          </div>
          <div className="flex-1 min-w-0">
            <h2 className="text-2xl font-bold text-white">{fullName}</h2>
            <p className="text-gray-400 text-sm mt-0.5">{form.designation || 'Employee'}{form.department ? ` · ${form.department}` : ''}</p>
            <div className="flex items-center gap-2 mt-1">
              <p className="text-gray-600 text-xs">{user.email}</p>
              {user.employee_id && (
                <span className="text-[10px] font-mono text-gray-500 bg-white/[0.04] px-2 py-0.5 rounded-full border border-white/[0.07]">
                  {user.employee_id}
                </span>
              )}
            </div>
            <div className="mt-2 flex items-center gap-3">
              <button onClick={() => photoRef.current?.click()} disabled={photoUploading || photoClearing}
                className="text-xs text-[#F47B35] hover:text-orange-300 flex items-center gap-1 transition disabled:opacity-50">
                <Camera size={11} /> {photoUploading ? 'Uploading…' : 'Change photo'}
              </button>
              {form.photo_url && (
                <button onClick={handleClearPhoto} disabled={photoUploading || photoClearing}
                  className="text-xs text-gray-500 hover:text-red-400 flex items-center gap-1 transition disabled:opacity-50">
                  <X size={11} /> {photoClearing ? 'Removing…' : 'Remove photo'}
                </button>
              )}
            </div>
          </div>
        </div>

        {/* ── TABS ── */}
        <div className="flex gap-1 mb-6 p-1.5 rounded-2xl border border-white/[0.07]"
          style={{ background: 'linear-gradient(135deg, #140800 0%, #111827 100%)' }}>
          {TABS.map(tab => {
            const Icon = tab.icon
            const active = activeTab === tab.id
            return (
              <button key={tab.id} onClick={() => setActiveTab(tab.id)}
                className={`flex-1 flex items-center justify-center gap-1.5 py-2.5 px-2 rounded-xl text-xs font-semibold transition ${
                  active ? 'bg-gradient-to-r from-[#F47B35] to-[#E8561E] text-white shadow' : 'text-gray-500 hover:text-gray-300'
                }`}>
                <Icon size={13} />
                <span className="hidden sm:inline">{tab.label}</span>
              </button>
            )
          })}
        </div>

        {/* ── FORM PANEL ── */}
        <div className="rounded-2xl bg-[#111827] border border-white/[0.07] p-6">

          {/* Personal Info */}
          {activeTab === 'personal' && (
            <div>
              <div className="flex items-center gap-2 mb-5">
                <Building2 size={16} className="text-[#F47B35]" />
                <h3 className="font-bold text-transparent bg-clip-text bg-gradient-to-r from-[#F47B35] to-[#FF9A5C]">Personal Information</h3>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <Field label="First Name" name="first_name" value={form.first_name} onChange={handleChange} placeholder="First name" />
                <Field label="Last Name" name="last_name" value={form.last_name} onChange={handleChange} placeholder="Last name" />
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="block text-[10px] font-bold tracking-[0.15em] uppercase text-gray-500">Gender</label>
                    {form.gender && !canEditAdminManagedFields && (
                      <span className="flex items-center gap-1 text-[9px] font-semibold uppercase tracking-wider text-amber-500/70">
                        <Lock size={8} /> Admin Managed
                      </span>
                    )}
                  </div>
                  {form.gender && !canEditAdminManagedFields ? (
                    <div className="w-full bg-white/[0.04] border border-amber-500/20 rounded-xl px-4 py-2.5 text-sm text-gray-400 capitalize cursor-not-allowed">
                      {form.gender}
                    </div>
                  ) : (
                    <select
                      value={form.gender ?? ''}
                      onChange={e => handleChange('gender', e.target.value)}
                      className="w-full bg-white/[0.04] border border-white/[0.12] rounded-xl px-4 py-2.5 text-sm text-white outline-none focus:border-[#F47B35]/60 [color-scheme:dark]"
                    >
                      <option value="">— Select —</option>
                      <option value="male">Male</option>
                      <option value="female">Female</option>
                      <option value="other">Other</option>
                    </select>
                  )}
                </div>
                <Field label="Phone Number" name="phone" value={form.phone ?? ''} onChange={handleChange} placeholder="+91 98765 43210" />
                <Field label="Date of Birth" name="date_of_birth" value={form.date_of_birth ?? ''} onChange={handleChange} type="date" />
                <Field label="Department" name="department" value={form.department ?? ''} onChange={handleChange} placeholder="e.g. Engineering" locked={!canEditHrManagedFields} />
                <Field label="Designation" name="designation" value={form.designation ?? ''} onChange={handleChange} placeholder="e.g. Senior Developer" locked={!canEditAdminManagedFields} lockedLabel="Admin Managed" />
                <Field label="Date of Joining" name="date_of_joining" value={form.date_of_joining ?? ''} onChange={handleChange} type="date" locked={!canEditHrManagedFields} />
              </div>

              <div className="mt-6 mb-3 flex items-center gap-2">
                <div className="flex-1 h-px bg-white/[0.07]" />
                <p className="text-[10px] font-bold text-red-400 uppercase tracking-widest">Emergency Contact</p>
                <div className="flex-1 h-px bg-white/[0.07]" />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <Field label="Contact Person Name" name="emergency_contact_name" value={form.emergency_contact_name ?? ''} onChange={handleChange} placeholder="e.g. John Doe" required />
                <Field label="Contact Person Phone" name="emergency_contact_phone" value={form.emergency_contact_phone ?? ''} onChange={handleChange} placeholder="+91 98765 43210" required />
              </div>
            </div>
          )}

          {/* Address */}
          {activeTab === 'address' && (
            <div>
              <div className="flex items-center gap-2 mb-5">
                <MapPin size={16} className="text-[#F47B35]" />
                <h3 className="font-bold text-transparent bg-clip-text bg-gradient-to-r from-[#F47B35] to-[#FF9A5C]">Address Details</h3>
              </div>
              <p className="text-[10px] font-bold text-[#F47B35] uppercase tracking-widest mb-3">Present Address</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-6">
                <div className="sm:col-span-2"><Field label="Address Line 1" name="personal_address_line1" value={form.personal_address_line1 ?? ''} onChange={handleChange} placeholder="Flat / House No., Building" /></div>
                <div className="sm:col-span-2"><Field label="Address Line 2" name="personal_address_line2" value={form.personal_address_line2 ?? ''} onChange={handleChange} placeholder="Street, Area, Landmark" /></div>
                <Field label="City" name="personal_city" value={form.personal_city ?? ''} onChange={handleChange} placeholder="City" />
                <Field label="State" name="personal_state" value={form.personal_state ?? ''} onChange={handleChange} placeholder="State" />
                <Field label="Pincode" name="personal_pincode" value={form.personal_pincode ?? ''} onChange={handleChange} placeholder="400001" />
                <Field label="Country" name="personal_country" value={form.personal_country ?? ''} onChange={handleChange} placeholder="India" />
              </div>
              <div className="flex items-center justify-between mb-3">
                <p className="text-[10px] font-bold text-[#F47B35] uppercase tracking-widest">Permanent Address</p>
                <label className="flex items-center gap-2 cursor-pointer group select-none">
                  <input
                    type="checkbox"
                    checked={sameAsPersonal}
                    onChange={e => handleSameAsPersonal(e.target.checked)}
                    className="w-4 h-4 rounded cursor-pointer accent-[#F47B35]"
                  />
                  <span className="text-[11px] font-semibold text-gray-400 group-hover:text-white transition">
                    Same as Personal
                  </span>
                </label>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2"><Field label="Address Line 1" name="permanent_address_line1" value={form.permanent_address_line1 ?? ''} onChange={handleChange} placeholder="Flat / House No., Building" disabled={sameAsPersonal} /></div>
                <div className="sm:col-span-2"><Field label="Address Line 2" name="permanent_address_line2" value={form.permanent_address_line2 ?? ''} onChange={handleChange} placeholder="Street, Area, Landmark" disabled={sameAsPersonal} /></div>
                <Field label="City" name="permanent_city" value={form.permanent_city ?? ''} onChange={handleChange} placeholder="City" disabled={sameAsPersonal} />
                <Field label="State" name="permanent_state" value={form.permanent_state ?? ''} onChange={handleChange} placeholder="State" disabled={sameAsPersonal} />
                <Field label="Pincode" name="permanent_pincode" value={form.permanent_pincode ?? ''} onChange={handleChange} placeholder="400001" disabled={sameAsPersonal} />
                <Field label="Country" name="permanent_country" value={form.permanent_country ?? ''} onChange={handleChange} placeholder="India" disabled={sameAsPersonal} />
              </div>
            </div>
          )}
        </div>

        {/* ── ACTION BUTTONS ── */}
        {error && (
          <div className="mt-4 px-4 py-3 rounded-xl bg-red-500/10 border border-red-500/20 text-red-400 text-sm">{error}</div>
        )}
        {saved && !error && (
          <div className="mt-4 px-4 py-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-sm">Profile updated successfully.</div>
        )}

        <div className="mt-5 flex flex-wrap gap-3">
          <button onClick={handleSave} disabled={saving || reloading}
            className="flex items-center gap-2 px-6 py-3 rounded-xl bg-gradient-to-r from-[#F47B35] to-[#E8561E] hover:from-[#FF9A5C] hover:to-[#F47B35] text-white font-bold text-sm transition disabled:opacity-50 shadow-[0_4px_20px_rgba(232,86,30,0.3)]">
            {saving ? <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" /> : saved ? <CheckCircle size={16} /> : <Save size={16} />}
            {saving ? 'Saving…' : saved ? 'Saved!' : 'Update Profile'}
          </button>
          <button onClick={handleReload} disabled={reloading || saving}
            className="flex items-center gap-2 px-5 py-3 rounded-xl border border-white/[0.1] text-gray-400 hover:text-white hover:border-white/20 font-semibold text-sm transition disabled:opacity-50">
            <RefreshCw size={15} className={reloading ? 'animate-spin' : ''} /> Reload
          </button>
          <button onClick={() => navigate('/profile')}
            className="flex items-center gap-2 px-5 py-3 rounded-xl border border-white/[0.1] text-gray-400 hover:text-white hover:border-white/20 font-semibold text-sm transition ml-auto">
            Cancel
          </button>
        </div>

      </div>
    </AppLayout>
  )
}
