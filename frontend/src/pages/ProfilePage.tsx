import { useState, useEffect, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { useDelayedLoading } from '../hooks/useDelayedLoading'
import {
  User, Building2, MapPin, ShieldCheck,
  Save, RefreshCw, CheckCircle, Camera, Plus, Trash2, Pencil, X,
} from 'lucide-react'
import { api, clearToken } from '../utils/api'
import AppLayout from '../components/AppLayout'
import type { User as IUser, EmployeeProfile, IdentityDocument } from '../types'

type Tab = 'personal' | 'address' | 'identity'

const TABS: { id: Tab; label: string; icon: React.ElementType }[] = [
  { id: 'personal', label: 'Personal Info', icon: User },
  { id: 'address', label: 'Address', icon: MapPin },
  { id: 'identity', label: 'Identity Proof', icon: ShieldCheck },
]

const DOC_TYPE_OPTIONS = [
  { value: 'pan', label: 'PAN Card' },
  { value: 'aadhaar', label: 'Aadhaar Card' },
  { value: 'voter_id', label: 'Voter ID' },
  { value: 'driving_license', label: 'Driving Licence' },
  { value: 'passport', label: 'Passport' },
  { value: 'other', label: 'Other' },
]

function Field({
  label, name, value, onChange, type = 'text', placeholder = '', disabled = false,
}: {
  label: string; name: string; value: string
  onChange: (name: string, val: string) => void; type?: string; placeholder?: string; disabled?: boolean
}) {
  return (
    <div>
      <label className="block text-[10px] font-bold tracking-[0.15em] uppercase text-gray-500 mb-1.5">{label}</label>
      <input
        type={type} value={value} placeholder={placeholder}
        onChange={e => onChange(name, e.target.value)}
        disabled={disabled}
        className={`w-full bg-white/[0.04] border border-white/[0.12] rounded-xl px-4 py-2.5 text-sm placeholder-gray-700 outline-none focus:border-[#F47B35]/60 focus:ring-1 focus:ring-[#F47B35]/20 transition ${disabled ? 'text-gray-500 cursor-not-allowed opacity-50' : 'text-white'}`}
      />
    </div>
  )
}

interface Colleague { id: number; name: string; role: string; designation: string | null; department: string | null }

type FormState = Omit<EmployeeProfile, 'id' | 'user_id'> & { first_name: string; last_name: string }

function toFormState(user: IUser, p: EmployeeProfile | null): FormState {
  return {
    first_name: user.first_name, last_name: user.last_name,
    phone: p?.phone ?? '', date_of_birth: p?.date_of_birth ?? '',
    department: p?.department ?? '', designation: p?.designation ?? '',
    photo_url: p?.photo_url ?? '', manager_id: p?.manager_id ?? null,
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

interface DocFormState {
  id?: number
  doc_type: string
  doc_number: string
  doc_label: string
  isNew?: boolean
}

export default function ProfilePage() {
  const navigate = useNavigate()
  const photoRef = useRef<HTMLInputElement>(null)

  const [user, setUser] = useState<IUser | null>(null)
  const [activeTab, setActiveTab] = useState<Tab>('personal')
  const [form, setForm] = useState<FormState | null>(null)
  const [docs, setDocs] = useState<IdentityDocument[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const [reloading, setReloading] = useState(false)
  const [error, setError] = useState('')
  const [photoUploading, setPhotoUploading] = useState(false)
  const [photoClearing, setPhotoClearing] = useState(false)
  const [sameAsPersonal, setSameAsPersonal] = useState(false)
  const [colleagues, setColleagues] = useState<Colleague[]>([])

  // Identity doc editing state
  const [editingDoc, setEditingDoc] = useState<DocFormState | null>(null)
  const [docSaving, setDocSaving] = useState(false)
  const [showAddDoc, setShowAddDoc] = useState(false)
  const [newDoc, setNewDoc] = useState<DocFormState>({ doc_type: 'pan', doc_number: '', doc_label: '' })

  useEffect(() => {
    if (!sessionStorage.getItem('access_token')) { navigate('/login'); return }
    Promise.all([
      api.get<IUser>('/auth/me'),
      api.get<EmployeeProfile>('/profile/me').catch(() => null),
      api.get<IdentityDocument[]>('/identity-docs/').catch(() => []),
      api.get<Colleague[]>('/profile/employees').catch(() => []),
    ]).then(([u, p, d, c]) => {
      setUser(u as IUser)
      setForm(toFormState(u as IUser, p as EmployeeProfile | null))
      setDocs(d as IdentityDocument[])
      setColleagues(c as Colleague[])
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
    setPhotoUploading(true)
    try {
      const fd = new FormData()
      fd.append('file', file)
      const token = sessionStorage.getItem('access_token')
      const res = await fetch('/api/v1/upload/photo', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: fd,
      })
      if (!res.ok) throw new Error('Upload failed')
      const { url } = await res.json()
      setForm(prev => prev ? { ...prev, photo_url: url } : prev)
      await api.put('/profile/me', { photo_url: url })
      window.dispatchEvent(new CustomEvent('profile-photo-updated', { detail: { url } }))
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Upload failed')
    } finally {
      setPhotoUploading(false)
      if (photoRef.current) photoRef.current.value = ''
    }
  }

  async function handleSave() {
    if (!form) return
    setSaving(true); setError('')
    try {
      const nullify = (v: string | null | undefined) => v || null
      await api.put('/profile/me', {
        first_name: form.first_name.trim() || undefined,
        last_name: form.last_name.trim() || undefined,
        phone: nullify(form.phone), date_of_birth: nullify(form.date_of_birth),
        department: nullify(form.department), designation: nullify(form.designation),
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
      })
      // Refresh user so header name updates immediately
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
      const [u, p, d, c] = await Promise.all([
        api.get<IUser>('/auth/me'),
        api.get<EmployeeProfile>('/profile/me').catch(() => null),
        api.get<IdentityDocument[]>('/identity-docs/').catch(() => []),
        api.get<Colleague[]>('/profile/employees').catch(() => []),
      ])
      setUser(u); setForm(toFormState(u, p as EmployeeProfile | null))
      setDocs(d as IdentityDocument[])
      setColleagues(c as Colleague[])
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
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Failed to remove photo')
    } finally { setPhotoClearing(false) }
  }

  // ── Identity doc handlers ──
  async function handleAddDoc() {
    if (!newDoc.doc_number.trim()) return
    setDocSaving(true)
    try {
      const created = await api.post<IdentityDocument>('/identity-docs/', {
        doc_type: newDoc.doc_type,
        doc_number: newDoc.doc_number.trim(),
        doc_label: newDoc.doc_type === 'other' ? newDoc.doc_label : null,
      })
      setDocs(prev => [...prev, created])
      setNewDoc({ doc_type: 'pan', doc_number: '', doc_label: '' })
      setShowAddDoc(false)
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Failed to add document')
    } finally { setDocSaving(false) }
  }

  async function handleUpdateDoc() {
    if (!editingDoc || !editingDoc.id) return
    setDocSaving(true)
    try {
      const updated = await api.put<IdentityDocument>(`/identity-docs/${editingDoc.id}`, {
        doc_type: editingDoc.doc_type,
        doc_number: editingDoc.doc_number.trim(),
        doc_label: editingDoc.doc_type === 'other' ? editingDoc.doc_label : null,
      })
      setDocs(prev => prev.map(d => d.id === updated.id ? updated : d))
      setEditingDoc(null)
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Failed to update document')
    } finally { setDocSaving(false) }
  }

  async function handleDeleteDoc(id: number) {
    try {
      await fetch(`/api/v1/identity-docs/${id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${sessionStorage.getItem('access_token')}` },
      })
      setDocs(prev => prev.filter(d => d.id !== id))
    } catch { /* silent */ }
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
  const docLabel = (d: IdentityDocument) =>
    d.doc_type === 'other' ? (d.doc_label || 'Other') : (DOC_TYPE_OPTIONS.find(o => o.value === d.doc_type)?.label ?? d.doc_type)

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
            <p className="text-gray-600 text-xs mt-1">{user.email}</p>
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
                <Field label="Phone Number" name="phone" value={form.phone ?? ''} onChange={handleChange} placeholder="+91 98765 43210" />
                <Field label="Date of Birth" name="date_of_birth" value={form.date_of_birth ?? ''} onChange={handleChange} type="date" />
                <Field label="Department" name="department" value={form.department ?? ''} onChange={handleChange} placeholder="e.g. Engineering" />
                <Field label="Designation" name="designation" value={form.designation ?? ''} onChange={handleChange} placeholder="e.g. Senior Developer" />
                <div className="sm:col-span-2">
                  <label className="block text-[10px] font-bold tracking-[0.15em] uppercase text-gray-500 mb-1.5">Reporting Manager</label>
                  <select
                    value={form.manager_id ?? ''}
                    onChange={e => {
                      const val = e.target.value
                      setForm(prev => prev ? { ...prev, manager_id: val ? Number(val) : null } : prev)
                      setSaved(false)
                    }}
                    className="w-full bg-white/[0.04] border border-white/[0.12] rounded-xl px-4 py-2.5 text-sm text-white outline-none focus:border-[#F47B35]/60 transition [color-scheme:dark]"
                  >
                    <option value="">— No manager set —</option>
                    {colleagues.map(c => (
                      <option key={c.id} value={c.id}>
                        {c.name}{c.designation ? ` — ${c.designation}` : ''}{c.department ? ` (${c.department})` : ''}
                      </option>
                    ))}
                  </select>
                  <p className="text-[10px] text-gray-600 mt-1">Your direct reporting manager. Used for leave approval hierarchy.</p>
                </div>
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
              <p className="text-[10px] font-bold text-[#F47B35] uppercase tracking-widest mb-3">Personal Address</p>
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

          {/* Identity Proof — dynamic docs */}
          {activeTab === 'identity' && (
            <div>
              <div className="flex items-center gap-2 mb-5">
                <ShieldCheck size={16} className="text-[#F47B35]" />
                <h3 className="font-bold text-transparent bg-clip-text bg-gradient-to-r from-[#F47B35] to-[#FF9A5C]">Identity Documents</h3>
              </div>

              {/* Existing docs list */}
              <div className="space-y-3 mb-4">
                {docs.length === 0 && !showAddDoc && (
                  <p className="text-gray-600 text-sm text-center py-4">No documents added yet. Click "+ Add Document" below.</p>
                )}
                {docs.map(doc => (
                  <div key={doc.id}>
                    {editingDoc?.id === doc.id ? (
                      /* ── Inline edit form ── */
                      <div className="rounded-xl border border-[#F47B35]/30 bg-white/[0.04] p-4">
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-3">
                          <div>
                            <label className="block text-[10px] font-bold tracking-widest uppercase text-gray-500 mb-1.5">Document Type</label>
                            <select value={editingDoc.doc_type}
                              onChange={e => setEditingDoc(prev => prev ? { ...prev, doc_type: e.target.value } : prev)}
                              className="w-full bg-[#111827] border border-white/[0.1] rounded-xl px-3 py-2.5 text-sm text-white outline-none focus:border-[#F47B35]/50 transition">
                              {DOC_TYPE_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
                            </select>
                          </div>
                          <div className={editingDoc.doc_type === 'other' ? '' : 'sm:col-span-2'}>
                            <label className="block text-[10px] font-bold tracking-widest uppercase text-gray-500 mb-1.5">Document Number</label>
                            <input value={editingDoc.doc_number}
                              onChange={e => setEditingDoc(prev => prev ? { ...prev, doc_number: e.target.value } : prev)}
                              className="w-full bg-[#111827] border border-white/[0.1] rounded-xl px-3 py-2.5 text-sm text-white outline-none focus:border-[#F47B35]/50 transition"
                              placeholder="Enter document number" />
                          </div>
                          {editingDoc.doc_type === 'other' && (
                            <div>
                              <label className="block text-[10px] font-bold tracking-widest uppercase text-gray-500 mb-1.5">Label</label>
                              <input value={editingDoc.doc_label}
                                onChange={e => setEditingDoc(prev => prev ? { ...prev, doc_label: e.target.value } : prev)}
                                className="w-full bg-[#111827] border border-white/[0.1] rounded-xl px-3 py-2.5 text-sm text-white outline-none focus:border-[#F47B35]/50 transition"
                                placeholder="e.g. Work Permit" />
                            </div>
                          )}
                        </div>
                        <div className="flex gap-2">
                          <button onClick={handleUpdateDoc} disabled={docSaving}
                            className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-gradient-to-r from-[#F47B35] to-[#E8561E] text-white text-xs font-bold disabled:opacity-50">
                            <Save size={13} /> {docSaving ? 'Saving…' : 'Save'}
                          </button>
                          <button onClick={() => setEditingDoc(null)}
                            className="flex items-center gap-1.5 px-3 py-2 rounded-lg border border-white/10 text-gray-400 text-xs hover:text-white transition">
                            <X size={13} /> Cancel
                          </button>
                        </div>
                      </div>
                    ) : (
                      /* ── Display row ── */
                      <div className="flex items-center gap-3 p-3.5 rounded-xl bg-white/[0.04] border border-white/10 group">
                        <div className="flex-1 min-w-0">
                          <p className="text-[10px] font-bold text-[#F47B35] uppercase tracking-widest">{docLabel(doc)}</p>
                          <p className="text-white font-mono text-sm mt-0.5">{doc.doc_number}</p>
                        </div>
                        <div className="flex gap-1 opacity-0 group-hover:opacity-100 transition">
                          <button onClick={() => setEditingDoc({ id: doc.id, doc_type: doc.doc_type, doc_number: doc.doc_number, doc_label: doc.doc_label ?? '' })}
                            className="p-2 rounded-lg hover:bg-white/[0.07] text-gray-500 hover:text-[#F47B35] transition">
                            <Pencil size={14} />
                          </button>
                          <button onClick={() => handleDeleteDoc(doc.id)}
                            className="p-2 rounded-lg hover:bg-red-500/10 text-gray-500 hover:text-red-400 transition">
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                ))}
              </div>

              {/* Add Document form */}
              {showAddDoc ? (
                <div className="rounded-xl border border-dashed border-[#F47B35]/40 bg-white/[0.04] p-4">
                  <p className="text-xs font-bold text-[#F47B35] mb-3">Add New Document</p>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-3">
                    <div>
                      <label className="block text-[10px] font-bold tracking-widest uppercase text-gray-500 mb-1.5">Document Type</label>
                      <select value={newDoc.doc_type}
                        onChange={e => setNewDoc(prev => ({ ...prev, doc_type: e.target.value }))}
                        className="w-full bg-[#111827] border border-white/[0.1] rounded-xl px-3 py-2.5 text-sm text-white outline-none focus:border-[#F47B35]/50 transition">
                        {DOC_TYPE_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
                      </select>
                    </div>
                    <div className={newDoc.doc_type === 'other' ? '' : 'sm:col-span-2'}>
                      <label className="block text-[10px] font-bold tracking-widest uppercase text-gray-500 mb-1.5">Document Number</label>
                      <input value={newDoc.doc_number}
                        onChange={e => setNewDoc(prev => ({ ...prev, doc_number: e.target.value }))}
                        className="w-full bg-[#111827] border border-white/[0.1] rounded-xl px-3 py-2.5 text-sm text-white outline-none focus:border-[#F47B35]/50 transition"
                        placeholder="Enter document number" />
                    </div>
                    {newDoc.doc_type === 'other' && (
                      <div>
                        <label className="block text-[10px] font-bold tracking-widest uppercase text-gray-500 mb-1.5">Label</label>
                        <input value={newDoc.doc_label}
                          onChange={e => setNewDoc(prev => ({ ...prev, doc_label: e.target.value }))}
                          className="w-full bg-[#111827] border border-white/[0.1] rounded-xl px-3 py-2.5 text-sm text-white outline-none focus:border-[#F47B35]/50 transition"
                          placeholder="e.g. Work Permit" />
                      </div>
                    )}
                  </div>
                  <div className="flex gap-2">
                    <button onClick={handleAddDoc} disabled={docSaving || !newDoc.doc_number.trim()}
                      className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-gradient-to-r from-[#F47B35] to-[#E8561E] text-white text-xs font-bold disabled:opacity-50">
                      <Plus size={13} /> {docSaving ? 'Adding…' : 'Add Document'}
                    </button>
                    <button onClick={() => setShowAddDoc(false)}
                      className="flex items-center gap-1.5 px-3 py-2 rounded-lg border border-white/10 text-gray-400 text-xs hover:text-white transition">
                      <X size={13} /> Cancel
                    </button>
                  </div>
                </div>
              ) : (
                <button onClick={() => setShowAddDoc(true)}
                  className="w-full flex items-center justify-center gap-2 py-3 rounded-xl border border-dashed border-white/20 text-gray-500 hover:border-[#F47B35]/50 hover:text-[#F47B35] text-sm font-semibold transition">
                  <Plus size={16} /> Add Document
                </button>
              )}

              <div className="mt-4 p-3 rounded-xl bg-blue-500/10 border border-blue-500/20 text-blue-400 text-xs">
                Identity documents are kept confidential and used only for verification and compliance purposes.
              </div>
            </div>
          )}
        </div>

        {/* ── ACTION BUTTONS ── */}
        {error && (
          <div className="mt-4 px-4 py-3 rounded-xl bg-red-500/10 border border-red-500/20 text-red-400 text-sm">{error}</div>
        )}

        {(activeTab === 'personal' || activeTab === 'address') && (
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
        )}
        {activeTab === 'identity' && (
          <div className="mt-5 flex justify-end">
            <button onClick={() => navigate('/profile')}
              className="flex items-center gap-2 px-5 py-3 rounded-xl border border-white/[0.1] text-gray-400 hover:text-white hover:border-white/20 font-semibold text-sm transition">
              Cancel
            </button>
          </div>
        )}
      </div>
    </AppLayout>
  )
}
