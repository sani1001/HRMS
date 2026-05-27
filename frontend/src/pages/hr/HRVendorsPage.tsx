import { useState, useEffect } from 'react'
import AppLayout from '../../components/AppLayout'
import { api } from '../../utils/api'
import { Plus, Edit2, Trash2, X, ChevronDown } from 'lucide-react'
import { useDelayedLoading } from '../../hooks/useDelayedLoading'

interface Vendor {
  id: number
  name: string
  category: string | null
  contact_person: string | null
  email: string | null
  phone: string | null
  gstin: string | null
  address: string | null
  contract_value: number
  contract_start: string | null
  contract_end: string | null
  status: string
  notes: string | null
  created_at: string | null
}

const CATEGORIES = ['IT', 'Office Supplies', 'Facilities', 'Consulting', 'Logistics', 'HR', 'Legal', 'Finance']
const STATUS_COLOR: Record<string, string> = {
  active: 'text-green-400 bg-green-500/10 border-green-500/20',
  inactive: 'text-gray-400 bg-white/5 border-white/10',
  blacklisted: 'text-red-400 bg-red-500/10 border-red-500/20',
}
const BLANK = {
  name: '', category: '', contact_person: '', email: '', phone: '',
  gstin: '', address: '', contract_value: 0, contract_start: '',
  contract_end: '', status: 'active', notes: '',
}

export default function HRVendorsPage() {
  const [vendors, setVendors] = useState<Vendor[]>([])
  const [loading, setLoading] = useState(true)
  const [filterStatus, setFilterStatus] = useState('')
  const [showModal, setShowModal] = useState(false)
  const [editV, setEditV] = useState<Vendor | null>(null)
  const [form, setForm] = useState({ ...BLANK })
  const [saving, setSaving] = useState(false)

  const load = () => {
    setLoading(true)
    api.get<Vendor[]>(`/hr/vendors${filterStatus ? `?status=${filterStatus}` : ''}`)
      .then(setVendors)
      .catch(() => {})
      .finally(() => setLoading(false))
  }

  useEffect(() => { load() }, [filterStatus])

  const openModal = (v?: Vendor) => {
    setEditV(v ?? null)
    setForm(v ? {
      name: v.name, category: v.category ?? '', contact_person: v.contact_person ?? '',
      email: v.email ?? '', phone: v.phone ?? '', gstin: v.gstin ?? '',
      address: v.address ?? '', contract_value: v.contract_value,
      contract_start: v.contract_start ?? '', contract_end: v.contract_end ?? '',
      status: v.status, notes: v.notes ?? '',
    } : { ...BLANK })
    setShowModal(true)
  }

  const save = async () => {
    setSaving(true)
    try {
      const body = {
        ...form,
        contract_value: Number(form.contract_value),
        category: form.category || null,
        contact_person: form.contact_person || null,
        email: form.email || null,
        phone: form.phone || null,
        gstin: form.gstin || null,
        address: form.address || null,
        contract_start: form.contract_start || null,
        contract_end: form.contract_end || null,
        notes: form.notes || null,
      }
      if (editV) await api.patch(`/hr/vendors/${editV.id}`, body)
      else await api.post('/hr/vendors', body)
      setShowModal(false)
      load()
    } catch {}
    setSaving(false)
  }

  const del = async (id: number) => {
    if (!confirm('Delete this vendor?')) return
    await api.delete(`/hr/vendors/${id}`)
    load()
  }

  const fmt = (n: number) => n > 0 ? `₹${n.toLocaleString('en-IN')}` : '—'

  const showLoading = useDelayedLoading(loading)
  return (
    <AppLayout title="Vendor Management">
      <div className="max-w-6xl mx-auto px-4 md:px-8 py-6">

        <div className="flex flex-wrap gap-3 mb-5">
          <div className="relative">
            <select value={filterStatus} onChange={e => setFilterStatus(e.target.value)}
              className="pl-3 pr-8 py-2.5 rounded-xl bg-[#111827] border border-white/[0.07] text-sm text-white outline-none focus:border-[#F47B35]/60 appearance-none [color-scheme:dark]">
              <option value="">All Status</option>
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
              <option value="blacklisted">Blacklisted</option>
            </select>
            <ChevronDown size={13} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-500 pointer-events-none" />
          </div>
          <button onClick={() => openModal()}
            className="ml-auto flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#F47B35] to-[#E8561E] text-white font-bold text-sm hover:from-[#FF9A5C] hover:to-[#F47B35] transition">
            <Plus size={15} /> Add Vendor
          </button>
        </div>

        <div className="rounded-2xl bg-[#111827] border border-white/[0.07] overflow-hidden">
          {showLoading ? (
            <div className="flex items-center justify-center py-16">
              <div className="w-6 h-6 border-2 border-[#F47B35]/30 border-t-[#F47B35] rounded-full animate-spin" />
            </div>
          ) : vendors.length === 0 ? (
            <div className="text-center py-16 text-gray-600 text-sm">No vendors found</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-white/[0.07]">
                    {['Vendor', 'Category', 'Contact', 'Contract Value', 'Status', ''].map(h => (
                      <th key={h} className="text-left px-4 py-3 text-[10px] font-bold tracking-widest uppercase text-gray-500">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {vendors.map(v => (
                    <tr key={v.id} className="border-b border-white/[0.04] hover:bg-white/[0.02] transition">
                      <td className="px-4 py-3">
                        <p className="font-semibold text-white">{v.name}</p>
                        {v.email && <p className="text-[10px] text-gray-500">{v.email}</p>}
                      </td>
                      <td className="px-4 py-3 text-gray-400">{v.category ?? '—'}</td>
                      <td className="px-4 py-3">
                        <p className="text-gray-400">{v.contact_person ?? '—'}</p>
                        {v.phone && <p className="text-[10px] text-gray-500">{v.phone}</p>}
                      </td>
                      <td className="px-4 py-3 font-semibold text-white">{fmt(v.contract_value)}</td>
                      <td className="px-4 py-3">
                        <span className={`text-[10px] font-bold px-2.5 py-1 rounded-full border capitalize ${STATUS_COLOR[v.status] ?? ''}`}>
                          {v.status}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex gap-1.5">
                          <button onClick={() => openModal(v)}
                            className="p-1.5 rounded-lg hover:bg-white/[0.07] text-gray-400 hover:text-white transition">
                            <Edit2 size={13} />
                          </button>
                          <button onClick={() => del(v.id)}
                            className="p-1.5 rounded-lg hover:bg-red-500/10 text-gray-400 hover:text-red-400 transition">
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Modal */}
        {showModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
            <div className="w-full max-w-lg rounded-2xl bg-[#111827] border border-[#F47B35]/30 shadow-2xl max-h-[90vh] overflow-y-auto">
              <div className="flex items-center justify-between px-6 py-4 border-b border-white/[0.07]">
                <h3 className="font-bold text-white">{editV ? 'Edit Vendor' : 'Add Vendor'}</h3>
                <button onClick={() => setShowModal(false)} className="text-gray-500 hover:text-white transition"><X size={18} /></button>
              </div>
              <div className="p-6 space-y-3">
                <div className="grid grid-cols-2 gap-3">
                  {[
                    { label: 'Vendor Name', key: 'name', span: 2 },
                    { label: 'Contact Person', key: 'contact_person', span: 1 },
                    { label: 'Phone', key: 'phone', span: 1 },
                    { label: 'Email', key: 'email', span: 1 },
                    { label: 'GSTIN', key: 'gstin', span: 1 },
                    { label: 'Contract Value (₹)', key: 'contract_value', span: 1 },
                  ].map(f => (
                    <div key={f.key} className={f.span === 2 ? 'col-span-2' : ''}>
                      <label className="block text-[10px] font-bold tracking-widests uppercase text-gray-500 mb-1.5">{f.label}</label>
                      <input type={f.key === 'contract_value' ? 'number' : 'text'}
                        value={form[f.key as keyof typeof form] as string | number}
                        onChange={e => setForm(p => ({ ...p, [f.key]: e.target.value }))}
                        className="w-full bg-white/[0.04] border border-white/[0.12] rounded-xl px-3 py-2 text-sm text-white outline-none focus:border-[#F47B35]/60" />
                    </div>
                  ))}
                  <div>
                    <label className="block text-[10px] font-bold tracking-widests uppercase text-gray-500 mb-1.5">Category</label>
                    <select value={form.category} onChange={e => setForm(p => ({ ...p, category: e.target.value }))}
                      className="w-full bg-white/[0.04] border border-white/[0.12] rounded-xl px-3 py-2 text-sm text-white outline-none focus:border-[#F47B35]/60 [color-scheme:dark]">
                      <option value="">— None —</option>
                      {CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold tracking-widests uppercase text-gray-500 mb-1.5">Status</label>
                    <select value={form.status} onChange={e => setForm(p => ({ ...p, status: e.target.value }))}
                      className="w-full bg-white/[0.04] border border-white/[0.12] rounded-xl px-3 py-2 text-sm text-white outline-none focus:border-[#F47B35]/60 [color-scheme:dark]">
                      <option value="active">Active</option>
                      <option value="inactive">Inactive</option>
                      <option value="blacklisted">Blacklisted</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold tracking-widests uppercase text-gray-500 mb-1.5">Contract Start</label>
                    <input type="date" value={form.contract_start} onChange={e => setForm(p => ({ ...p, contract_start: e.target.value }))}
                      className="w-full bg-white/[0.04] border border-white/[0.12] rounded-xl px-3 py-2 text-sm text-white outline-none focus:border-[#F47B35]/60 [color-scheme:dark]" />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold tracking-widests uppercase text-gray-500 mb-1.5">Contract End</label>
                    <input type="date" value={form.contract_end} onChange={e => setForm(p => ({ ...p, contract_end: e.target.value }))}
                      className="w-full bg-white/[0.04] border border-white/[0.12] rounded-xl px-3 py-2 text-sm text-white outline-none focus:border-[#F47B35]/60 [color-scheme:dark]" />
                  </div>
                  <div className="col-span-2">
                    <label className="block text-[10px] font-bold tracking-widests uppercase text-gray-500 mb-1.5">Address</label>
                    <textarea rows={2} value={form.address} onChange={e => setForm(p => ({ ...p, address: e.target.value }))}
                      className="w-full bg-white/[0.04] border border-white/[0.12] rounded-xl px-3 py-2 text-sm text-white outline-none focus:border-[#F47B35]/60 resize-none" />
                  </div>
                  <div className="col-span-2">
                    <label className="block text-[10px] font-bold tracking-widests uppercase text-gray-500 mb-1.5">Notes</label>
                    <textarea rows={2} value={form.notes} onChange={e => setForm(p => ({ ...p, notes: e.target.value }))}
                      className="w-full bg-white/[0.04] border border-white/[0.12] rounded-xl px-3 py-2 text-sm text-white outline-none focus:border-[#F47B35]/60 resize-none" />
                  </div>
                </div>
                <div className="flex gap-2 pt-1">
                  <button onClick={save} disabled={saving || !form.name}
                    className="flex-1 py-2.5 rounded-xl bg-gradient-to-r from-[#F47B35] to-[#E8561E] text-white font-bold text-sm disabled:opacity-50 transition hover:from-[#FF9A5C] hover:to-[#F47B35]">
                    {saving ? 'Saving…' : 'Save'}
                  </button>
                  <button onClick={() => setShowModal(false)}
                    className="px-4 py-2.5 rounded-xl border border-white/10 text-gray-400 text-sm hover:text-white transition">Cancel</button>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </AppLayout>
  )
}
