import { useState, useEffect, useMemo } from 'react'
import AppLayout from '../../components/AppLayout'
import { api, captureRefreshedToken } from '../../utils/api'
import {
  Plus, Edit2, Trash2, X, ChevronDown, Search,
  LayoutGrid, List, Mail, Phone, Star, FileText,
  TrendingUp, AlertTriangle, Building2, DollarSign,
  ChevronRight, Upload, ExternalLink, CheckCircle2,
} from 'lucide-react'
import { useDelayedLoading } from '../../hooks/useDelayedLoading'

interface Vendor {
  id: number
  name: string
  category: string | null
  purpose: string | null
  contact_person: string | null
  email: string | null
  phone: string | null
  gstin: string | null
  address: string | null
  contract_value: number
  billing: string
  contract_start: string | null
  contract_end: string | null
  status: string
  rating: number
  docs: number
  contract_url: string | null
  notes: string | null
  created_at: string | null
}

interface VendorForm {
  name: string; category: string; purpose: string; contact_person: string
  email: string; phone: string; gstin: string; address: string
  contract_value: string; billing: string; contract_start: string
  contract_end: string; status: string; rating: number; docs: string
  contract_url: string; notes: string
}

const CATEGORIES = [
  'Cloud & Infrastructure', 'Software & SaaS', 'Design & Creative', 'Marketing',
  'Legal', 'HR & Recruiting', 'Finance & Accounting', 'Logistics', 'Security',
  'Facilities', 'IT', 'Consulting', 'Office Supplies', 'Other',
]
const BILLING_OPTIONS = ['Monthly', 'Quarterly', 'Annual', 'Per placement']
const STATUS_META: Record<string, { label: string; color: string; dot: string }> = {
  active:      { label: 'Active',    color: 'text-green-400 bg-green-500/10 border-green-500/20',   dot: 'bg-green-400' },
  expiring:    { label: 'Expiring',  color: 'text-amber-400 bg-amber-500/10 border-amber-500/20',   dot: 'bg-amber-400' },
  expired:     { label: 'Expired',   color: 'text-red-400 bg-red-500/10 border-red-500/20',         dot: 'bg-red-400' },
  pending:     { label: 'Pending',   color: 'text-blue-400 bg-blue-500/10 border-blue-500/20',      dot: 'bg-blue-400' },
  inactive:    { label: 'Inactive',  color: 'text-gray-400 bg-white/5 border-white/10',             dot: 'bg-gray-500' },
  blacklisted: { label: 'Blacklisted', color: 'text-red-400 bg-red-500/10 border-red-500/20',       dot: 'bg-red-400' },
}
const AVATAR_COLORS = [
  '#3b6ea5','#a5577a','#5a6a7a','#c08a2d','#4a8a6f',
  '#7a6a45','#8a5a8a','#3f5f5f','#5f7a3f','#4a6a8a',
]
function avatarColor(name: string) {
  const code = [...name].reduce((a, c) => a + c.charCodeAt(0), 0)
  return AVATAR_COLORS[code % AVATAR_COLORS.length]
}
function initials(name: string) {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]).join('').toUpperCase()
}

const TODAY = new Date()
function parseDate(iso: string) {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(y, m - 1, d)
}
function monthsBetween(a: Date, b: Date) {
  let m = (b.getFullYear() - a.getFullYear()) * 12 + (b.getMonth() - a.getMonth())
  if (b.getDate() < a.getDate()) m -= 1
  return Math.max(0, m)
}
function durationLabel(v: Vendor) {
  if (!v.contract_start) return { main: '—', sub: '' }
  const start = parseDate(v.contract_start)
  if (start > TODAY) return { main: 'Not started', sub: `Starts ${fmtDate(v.contract_start)}` }
  const end = v.status === 'expired' && v.contract_end ? parseDate(v.contract_end) : TODAY
  const m = monthsBetween(start, end)
  const yrs = Math.floor(m / 12), mo = m % 12
  const main = (yrs ? `${yrs} yr${yrs > 1 ? 's' : ''}` : '') + (yrs && mo ? ' ' : '') + (mo ? `${mo} mo` : '') || '< 1 mo'
  return { main, sub: `Since ${fmtDate(v.contract_start)}` }
}
function renewalInfo(v: Vendor): { label: string; note: string; tone: '' | 'amber' | 'red' } {
  if (!v.contract_end) return { label: '—', note: '', tone: '' }
  const end = parseDate(v.contract_end)
  const days = Math.round((end.getTime() - TODAY.getTime()) / 86400000)
  if (days < 0) return { label: fmtDate(v.contract_end), note: `${Math.abs(days)}d ago`, tone: 'red' }
  if (days <= 60) return { label: fmtDate(v.contract_end), note: `in ${days} days`, tone: 'amber' }
  return { label: fmtDate(v.contract_end), note: `in ${Math.round(days / 30)} mo`, tone: '' }
}
function fmtDate(iso: string) {
  return parseDate(iso).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
}
function contractProgress(v: Vendor) {
  if (!v.contract_start || !v.contract_end) return 0
  const s = parseDate(v.contract_start).getTime()
  const e = parseDate(v.contract_end).getTime()
  const t = TODAY.getTime()
  return Math.max(0, Math.min(1, (t - s) / (e - s)))
}
function fmtInr(n: number) {
  if (n >= 10000000) return `₹${(n / 10000000).toFixed(1)}Cr`
  if (n >= 100000) return `₹${(n / 100000).toFixed(1)}L`
  if (n >= 1000) return `₹${(n / 1000).toFixed(0)}K`
  return `₹${n.toLocaleString('en-IN')}`
}
function fmtInrFull(n: number) {
  return `₹${n.toLocaleString('en-IN')}`
}

function StatusBadge({ status }: { status: string }) {
  const m = STATUS_META[status] ?? STATUS_META.inactive
  return (
    <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border text-[10px] font-bold ${m.color}`}>
      <span className={`w-1.5 h-1.5 rounded-full ${m.dot}`} />
      {m.label}
    </span>
  )
}
function RatingPips({ value, onChange }: { value: number; onChange?: (n: number) => void }) {
  return (
    <div className="flex gap-1">
      {[1,2,3,4,5].map(i => (
        <span key={i}
          onClick={() => onChange?.(i === value ? 0 : i)}
          className={`w-2 h-2 rounded-full transition ${i <= value ? 'bg-[#F47B35]' : 'bg-white/20'} ${onChange ? 'cursor-pointer hover:bg-[#F47B35]/60' : ''}`}
        />
      ))}
    </div>
  )
}

const BLANK: VendorForm = {
  name: '', category: '', purpose: '', contact_person: '', email: '', phone: '',
  gstin: '', address: '', contract_value: '0', billing: 'Monthly',
  contract_start: '', contract_end: '', status: 'active', rating: 0, docs: '0',
  contract_url: '', notes: '',
}

export default function HRVendorsPage() {
  const [vendors, setVendors] = useState<Vendor[]>([])
  const [loading, setLoading] = useState(true)
  const [query, setQuery] = useState('')
  const [filterCat, setFilterCat] = useState('')
  const [filterStatus, setFilterStatus] = useState('')
  const [sort, setSort] = useState<keyof Vendor>('name')
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc')
  const [view, setView] = useState<'table' | 'cards'>('table')
  const [showModal, setShowModal] = useState(false)
  const [editV, setEditV] = useState<Vendor | null>(null)
  const [form, setForm] = useState<VendorForm>({ ...BLANK })
  const [saving, setSaving] = useState(false)
  const [detail, setDetail] = useState<Vendor | null>(null)
  const [contractUploading, setContractUploading] = useState(false)
  const [contractFileName, setContractFileName] = useState('')

  const load = () => {
    setLoading(true)
    api.get<Vendor[]>('/hr/vendors')
      .then(setVendors)
      .catch(() => {})
      .finally(() => setLoading(false))
  }
  useEffect(() => { load() }, [])

  const filtered = useMemo(() => {
    let list = vendors.filter(v => {
      if (filterCat && v.category !== filterCat) return false
      if (filterStatus && v.status !== filterStatus) return false
      if (query.trim()) {
        const q = query.toLowerCase()
        if (![v.name, v.purpose, v.category, v.contact_person, v.email].some(x => (x ?? '').toLowerCase().includes(q))) return false
      }
      return true
    })
    const mul = sortDir === 'asc' ? 1 : -1
    list = [...list].sort((a, b) => {
      const av = a[sort], bv = b[sort]
      if (sort === 'name' || sort === 'status' || sort === 'category') return String(av ?? '').localeCompare(String(bv ?? '')) * mul
      if (sort === 'contract_start' || sort === 'contract_end') {
        if (!av && !bv) return 0; if (!av) return mul; if (!bv) return -mul
        return (parseDate(av as string).getTime() - parseDate(bv as string).getTime()) * mul
      }
      return ((av as number ?? 0) - (bv as number ?? 0)) * mul
    })
    return list
  }, [vendors, query, filterCat, filterStatus, sort, sortDir])

  const onSort = (k: keyof Vendor) => {
    if (sort === k) setSortDir(d => d === 'asc' ? 'desc' : 'asc')
    else { setSort(k); setSortDir(['contract_value', 'rating'].includes(k) ? 'desc' : 'asc') }
  }

  const openModal = (v?: Vendor) => {
    setEditV(v ?? null)
    setDetail(null)
    setContractFileName('')
    setForm(v ? {
      name: v.name, category: v.category ?? '', purpose: v.purpose ?? '',
      contact_person: v.contact_person ?? '', email: v.email ?? '', phone: v.phone ?? '',
      gstin: v.gstin ?? '', address: v.address ?? '',
      contract_value: String(v.contract_value), billing: v.billing || 'Monthly',
      contract_start: v.contract_start ?? '', contract_end: v.contract_end ?? '',
      status: v.status, rating: v.rating, docs: String(v.docs),
      contract_url: v.contract_url ?? '', notes: v.notes ?? '',
    } : { ...BLANK })
    setShowModal(true)
  }

  const handleContractUpload = async (e: React.ChangeEvent<HTMLInputElement>, vendorId?: number) => {
    const file = e.target.files?.[0]
    if (!file) return
    setContractUploading(true)
    try {
      const fd = new FormData(); fd.append('file', file)
      const token = sessionStorage.getItem('access_token')
      // For new vendors: upload after save via temp endpoint; for existing: upload directly
      if (vendorId) {
        const res = await fetch(`/api/v1/hr/vendors/${vendorId}/upload-contract`, {
          method: 'POST', headers: { Authorization: `Bearer ${token}` }, body: fd,
        })
        captureRefreshedToken(res)
        if (!res.ok) throw new Error('Upload failed')
        const { contract_url } = await res.json()
        setForm(p => ({ ...p, contract_url }))
        setContractFileName(file.name)
      } else {
        // New vendor: upload to /upload/bill as temp, store URL in form
        const res = await fetch('/api/v1/upload/bill', {
          method: 'POST', headers: { Authorization: `Bearer ${token}` }, body: fd,
        })
        captureRefreshedToken(res)
        if (!res.ok) throw new Error('Upload failed')
        const { url } = await res.json()
        setForm(p => ({ ...p, contract_url: url }))
        setContractFileName(file.name)
      }
    } catch { /* silent */ } finally { setContractUploading(false); e.target.value = '' }
  }

  const save = async () => {
    if (!form.name.trim()) return
    setSaving(true)
    try {
      const body = {
        name: form.name.trim(),
        category: form.category || null,
        purpose: form.purpose || null,
        contact_person: form.contact_person || null,
        email: form.email || null,
        phone: form.phone || null,
        gstin: form.gstin || null,
        address: form.address || null,
        contract_value: Number(form.contract_value) || 0,
        billing: form.billing,
        contract_start: form.contract_start || null,
        contract_end: form.contract_end || null,
        status: form.status,
        rating: form.rating,
        docs: Number(form.docs) || 0,
        contract_url: form.contract_url || null,
        notes: form.notes || null,
      }
      if (editV) await api.patch(`/hr/vendors/${editV.id}`, body)
      else await api.post('/hr/vendors', body)
      setShowModal(false)
      load()
    } catch {}
    setSaving(false)
  }

  const del = async (v: Vendor) => {
    setDetail(null)
    if (!confirm(`Delete vendor "${v.name}"?`)) return
    await api.delete(`/hr/vendors/${v.id}`)
    load()
  }

  // Stats
  const activeCount = vendors.filter(v => v.status === 'active' || v.status === 'expiring').length
  const spend = vendors.filter(v => !['expired', 'inactive'].includes(v.status)).reduce((s, v) => s + v.contract_value, 0)
  const expiringCount = vendors.filter(v => {
    if (!v.contract_end) return false
    const d = Math.round((parseDate(v.contract_end).getTime() - TODAY.getTime()) / 86400000)
    return d >= 0 && d <= 60
  }).length
  const pendingCount = vendors.filter(v => v.status === 'pending').length

  const SortTh = ({ k, label, num }: { k: keyof Vendor; label: string; num?: boolean }) => (
    <th
      onClick={() => onSort(k)}
      className={`text-left px-4 py-3 text-[10px] font-bold tracking-widest uppercase text-gray-500 cursor-pointer hover:text-gray-300 select-none transition ${num ? 'text-right' : ''}`}>
      <span className="inline-flex items-center gap-1">
        {label}
        {sort === k && <span className="text-[#F47B35]">{sortDir === 'asc' ? '↑' : '↓'}</span>}
      </span>
    </th>
  )

  const showLoading = useDelayedLoading(loading)

  return (
    <AppLayout title="Vendor Management">
      <div className="max-w-7xl mx-auto px-4 md:px-8 py-6 space-y-5">

        {/* Stats row */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[
            { label: 'Total Vendors', value: vendors.length, sub: `${activeCount} active`, icon: Building2, iconColor: 'text-[#F47B35]' },
            { label: 'Annual Spend', value: fmtInr(spend), sub: `${vendors.filter(v => !['expired','inactive'].includes(v.status)).length} live contracts`, icon: DollarSign, iconColor: 'text-green-400' },
            { label: 'Active Contracts', value: activeCount, sub: `${pendingCount} pending onboarding`, icon: TrendingUp, iconColor: 'text-blue-400' },
            { label: 'Expiring Soon', value: expiringCount, sub: 'Within next 60 days', icon: AlertTriangle, iconColor: 'text-amber-400', warn: expiringCount > 0 },
          ].map(s => (
            <div key={s.label} className="rounded-2xl bg-[#111827] border border-white/[0.07] p-4">
              <div className="flex items-center justify-between mb-2">
                <p className="text-[10px] font-bold tracking-widests uppercase text-gray-500">{s.label}</p>
                <div className={`w-7 h-7 rounded-lg bg-white/[0.05] flex items-center justify-center ${s.iconColor}`}>
                  <s.icon size={14} />
                </div>
              </div>
              <p className="text-2xl font-bold text-white">{s.value}</p>
              <p className={`text-[10px] mt-1 ${s.warn ? 'text-amber-400' : 'text-gray-500'}`}>{s.sub}</p>
            </div>
          ))}
        </div>

        {/* Controls */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative flex-1 min-w-[200px] max-w-sm">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500" />
            <input
              value={query} onChange={e => setQuery(e.target.value)}
              placeholder="Search vendors, purpose, contact…"
              className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-[#111827] border border-white/[0.07] text-sm text-white placeholder-gray-600 outline-none focus:border-[#F47B35]/60 transition" />
          </div>
          {[
            { value: filterCat, onChange: setFilterCat, opts: [['', 'All categories'], ...CATEGORIES.map(c => [c, c])] as [string, string][] },
            { value: filterStatus, onChange: setFilterStatus, opts: [['', 'All statuses'], ['active', 'Active'], ['expiring', 'Expiring'], ['expired', 'Expired'], ['pending', 'Pending'], ['inactive', 'Inactive']] as [string, string][] },
          ].map((sel, i) => (
            <div key={i} className="relative">
              <select value={sel.value} onChange={e => sel.onChange(e.target.value)}
                className="pl-3 pr-8 py-2.5 rounded-xl bg-[#111827] border border-white/[0.07] text-sm text-white outline-none focus:border-[#F47B35]/60 appearance-none [color-scheme:dark]">
                {sel.opts.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select>
              <ChevronDown size={12} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-500 pointer-events-none" />
            </div>
          ))}
          <span className="text-[11px] text-gray-500 ml-1">{filtered.length} vendor{filtered.length !== 1 ? 's' : ''}</span>
          <div className="ml-auto flex items-center gap-2">
            <div className="flex rounded-xl border border-white/[0.07] overflow-hidden">
              {([['table', List], ['cards', LayoutGrid]] as const).map(([v, Icon]) => (
                <button key={v} onClick={() => setView(v)}
                  className={`p-2 transition ${view === v ? 'bg-[#F47B35]/20 text-[#F47B35]' : 'bg-[#111827] text-gray-500 hover:text-white'}`}>
                  <Icon size={15} />
                </button>
              ))}
            </div>
            <button onClick={() => openModal()}
              className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#F47B35] to-[#E8561E] text-white font-bold text-sm hover:from-[#FF9A5C] hover:to-[#F47B35] transition">
              <Plus size={15} /> Add Vendor
            </button>
          </div>
        </div>

        {/* Content */}
        {showLoading ? (
          <div className="flex items-center justify-center py-20">
            <div className="w-6 h-6 border-2 border-[#F47B35]/30 border-t-[#F47B35] rounded-full animate-spin" />
          </div>
        ) : filtered.length === 0 ? (
          <div className="rounded-2xl bg-[#111827] border border-white/[0.07] py-16 text-center">
            <Search size={32} className="mx-auto text-gray-700 mb-3" />
            <p className="text-gray-500 text-sm">No vendors match your filters</p>
          </div>
        ) : view === 'table' ? (
          <div className="rounded-2xl bg-[#111827] border border-white/[0.07] overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-white/[0.07] bg-white/[0.01]">
                    <SortTh k="name" label="Vendor" />
                    <SortTh k="category" label="Category" />
                    <SortTh k="status" label="Status" />
                    <SortTh k="contract_value" label="Annual Value" num />
                    <SortTh k="contract_start" label="Hired For" />
                    <SortTh k="contract_end" label="Renewal" />
                    <SortTh k="rating" label="Rating" />
                    <th className="px-4 py-3" />
                  </tr>
                </thead>
                <tbody>
                  {filtered.map(v => {
                    const dur = durationLabel(v)
                    const ren = renewalInfo(v)
                    return (
                      <tr key={v.id} onClick={() => setDetail(v)}
                        className="border-b border-white/[0.04] hover:bg-white/[0.02] cursor-pointer transition">
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-3">
                            <div className="w-8 h-8 rounded-lg flex-shrink-0 flex items-center justify-center text-white text-[11px] font-bold"
                              style={{ background: avatarColor(v.name) }}>
                              {initials(v.name)}
                            </div>
                            <div>
                              <p className="font-semibold text-white">{v.name}</p>
                              {v.purpose && <p className="text-[10px] text-gray-500 max-w-[220px] truncate">{v.purpose}</p>}
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3 text-gray-400 text-xs">{v.category ?? '—'}</td>
                        <td className="px-4 py-3"><StatusBadge status={v.status} /></td>
                        <td className="px-4 py-3 text-right">
                          <p className="font-semibold text-white">{fmtInrFull(v.contract_value)}</p>
                          <p className="text-[10px] text-gray-500">{v.billing}</p>
                        </td>
                        <td className="px-4 py-3">
                          <p className="font-semibold text-white text-xs">{dur.main}</p>
                          <p className="text-[10px] text-gray-500">{dur.sub}</p>
                        </td>
                        <td className="px-4 py-3">
                          <p className={`text-xs font-medium ${ren.tone === 'red' ? 'text-red-400' : ren.tone === 'amber' ? 'text-amber-400' : 'text-gray-400'}`}>{ren.label}</p>
                          <p className={`text-[10px] ${ren.tone === 'red' ? 'text-red-400/70' : ren.tone === 'amber' ? 'text-amber-400/70' : 'text-gray-500'}`}>{ren.note}</p>
                        </td>
                        <td className="px-4 py-3"><RatingPips value={v.rating} /></td>
                        <td className="px-4 py-3" onClick={e => e.stopPropagation()}>
                          <div className="flex gap-1">
                            <button onClick={() => openModal(v)}
                              className="p-1.5 rounded-lg hover:bg-white/[0.07] text-gray-500 hover:text-white transition">
                              <Edit2 size={12} />
                            </button>
                            <button onClick={() => del(v)}
                              className="p-1.5 rounded-lg hover:bg-red-500/10 text-gray-500 hover:text-red-400 transition">
                              <Trash2 size={12} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {filtered.map(v => {
              const dur = durationLabel(v)
              const ren = renewalInfo(v)
              return (
                <div key={v.id} onClick={() => setDetail(v)}
                  className="rounded-2xl bg-[#111827] border border-white/[0.07] p-5 cursor-pointer hover:border-white/[0.15] hover:-translate-y-0.5 transition-all">
                  <div className="flex items-start gap-3 mb-3">
                    <div className="w-10 h-10 rounded-xl flex-shrink-0 flex items-center justify-center text-white font-bold text-sm"
                      style={{ background: avatarColor(v.name) }}>
                      {initials(v.name)}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="font-bold text-white text-sm truncate">{v.name}</p>
                      <p className="text-[10px] text-gray-500">{v.category ?? '—'}</p>
                    </div>
                    <StatusBadge status={v.status} />
                  </div>
                  {v.purpose && <p className="text-xs text-gray-400 mb-3 line-clamp-2">{v.purpose}</p>}
                  <div className="grid grid-cols-2 gap-3 pt-3 border-t border-white/[0.07]">
                    <div>
                      <p className="text-[9px] uppercase tracking-wider text-gray-600 mb-0.5">Annual Value</p>
                      <p className="text-sm font-bold text-white">{fmtInrFull(v.contract_value)}</p>
                    </div>
                    <div>
                      <p className="text-[9px] uppercase tracking-wider text-gray-600 mb-0.5">Hired For</p>
                      <p className="text-xs font-medium text-white">{dur.main}</p>
                    </div>
                    <div>
                      <p className="text-[9px] uppercase tracking-wider text-gray-600 mb-0.5">Renewal</p>
                      <p className={`text-xs font-medium ${ren.tone === 'red' ? 'text-red-400' : ren.tone === 'amber' ? 'text-amber-400' : 'text-white'}`}>{ren.label}</p>
                    </div>
                    <div>
                      <p className="text-[9px] uppercase tracking-wider text-gray-600 mb-0.5">Contact</p>
                      <p className="text-xs text-white truncate">{v.contact_person ?? '—'}</p>
                    </div>
                  </div>
                  <div className="flex items-center justify-between mt-3">
                    <RatingPips value={v.rating} />
                    {v.docs > 0 && (
                      <span className="flex items-center gap-1 text-[10px] text-gray-500">
                        <FileText size={10} />{v.docs} doc{v.docs !== 1 ? 's' : ''}
                      </span>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>

      {/* Detail Drawer */}
      {detail && (
        <>
          <div className="fixed inset-0 z-40 bg-black/50 backdrop-blur-sm" onClick={() => setDetail(null)} />
          <div className="fixed inset-y-0 right-0 z-50 w-full max-w-md flex flex-col bg-[#0f172a] border-l border-white/[0.07] shadow-2xl">
            <div className="flex items-center justify-between px-6 py-4 border-b border-white/[0.07]">
              <p className="font-bold text-white">Vendor Details</p>
              <div className="flex items-center gap-1">
                <button onClick={() => openModal(detail)} className="p-1.5 rounded-lg hover:bg-white/[0.07] text-gray-500 hover:text-white transition"><Edit2 size={15} /></button>
                <button onClick={() => del(detail)} className="p-1.5 rounded-lg hover:bg-red-500/10 text-gray-500 hover:text-red-400 transition"><Trash2 size={15} /></button>
                <button onClick={() => setDetail(null)} className="p-1.5 rounded-lg hover:bg-white/[0.07] text-gray-500 hover:text-white transition"><X size={15} /></button>
              </div>
            </div>
            <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
              {/* Hero */}
              <div className="flex items-center gap-4">
                <div className="w-14 h-14 rounded-2xl flex items-center justify-center text-white text-xl font-bold flex-shrink-0"
                  style={{ background: avatarColor(detail.name) }}>
                  {initials(detail.name)}
                </div>
                <div>
                  <h3 className="text-lg font-bold text-white">{detail.name}</h3>
                  <p className="text-xs text-gray-500">{detail.category ?? '—'}</p>
                </div>
              </div>
              <div className="flex items-center gap-3">
                <StatusBadge status={detail.status} />
                <RatingPips value={detail.rating} />
              </div>

              {/* Purpose */}
              {detail.purpose && (
                <div>
                  <p className="text-[10px] font-bold tracking-widests uppercase text-gray-500 mb-2">Why we hired them</p>
                  <p className="text-sm text-gray-300 bg-white/[0.03] border border-white/[0.07] rounded-xl p-3 leading-relaxed">{detail.purpose}</p>
                </div>
              )}

              {/* Contract */}
              <div>
                <p className="text-[10px] font-bold tracking-widests uppercase text-gray-500 mb-3">Contract</p>
                <div className="grid grid-cols-2 gap-3">
                  {[
                    { k: 'Annual Value', v: fmtInrFull(detail.contract_value) },
                    { k: 'Billing', v: detail.billing },
                    { k: 'Hired For', v: durationLabel(detail).main },
                    { k: 'Renewal', v: (() => { const r = renewalInfo(detail); return `${r.label}${r.note ? ' · ' + r.note : ''}` })() },
                  ].map(item => (
                    <div key={item.k} className="rounded-xl bg-white/[0.03] border border-white/[0.05] p-3">
                      <p className="text-[9px] text-gray-600 uppercase tracking-wider mb-1">{item.k}</p>
                      <p className="text-sm font-semibold text-white">{item.v}</p>
                    </div>
                  ))}
                </div>
                {detail.contract_start && detail.contract_end && (
                  <div className="mt-3">
                    <p className="text-[10px] text-gray-500 mb-1.5">
                      {fmtDate(detail.contract_start)} → {fmtDate(detail.contract_end)}
                    </p>
                    <div className="h-2 rounded-full bg-white/[0.07] overflow-hidden">
                      <div className="h-full rounded-full transition-all"
                        style={{
                          width: `${(contractProgress(detail) * 100).toFixed(0)}%`,
                          background: renewalInfo(detail).tone === 'red' ? '#ef4444' : renewalInfo(detail).tone === 'amber' ? '#f59e0b' : '#F47B35'
                        }} />
                    </div>
                  </div>
                )}
              </div>

              {/* Contact */}
              <div>
                <p className="text-[10px] font-bold tracking-widests uppercase text-gray-500 mb-3">Primary Contact</p>
                <div className="space-y-2">
                  {detail.contact_person && (
                    <div className="flex items-center gap-2.5 text-sm text-white">
                      <Star size={13} className="text-gray-500 flex-shrink-0" />
                      <span className="font-semibold">{detail.contact_person}</span>
                    </div>
                  )}
                  {detail.email && (
                    <div className="flex items-center gap-2.5">
                      <Mail size={13} className="text-gray-500 flex-shrink-0" />
                      <a href={`mailto:${detail.email}`} className="text-sm text-gray-300 hover:text-[#F47B35] transition">{detail.email}</a>
                    </div>
                  )}
                  {detail.phone && (
                    <div className="flex items-center gap-2.5">
                      <Phone size={13} className="text-gray-500 flex-shrink-0" />
                      <a href={`tel:${detail.phone}`} className="text-sm text-gray-300 hover:text-[#F47B35] transition">{detail.phone}</a>
                    </div>
                  )}
                  {detail.gstin && (
                    <div className="flex items-center gap-2.5 text-xs text-gray-500">
                      <Building2 size={13} className="flex-shrink-0" />
                      <span>GSTIN: {detail.gstin}</span>
                    </div>
                  )}
                </div>
              </div>

              {/* Documents */}
              {detail.docs > 0 && (
                <div>
                  <p className="text-[10px] font-bold tracking-widests uppercase text-gray-500 mb-3">
                    Documents <span className="text-gray-600">· {detail.docs}</span>
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {Array.from({ length: detail.docs }).map((_, i) => (
                      <span key={i} className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-white/[0.07] bg-white/[0.03] text-xs text-gray-400">
                        <FileText size={11} />
                        {(['Master Agreement', 'SOW', 'NDA', 'Renewal', 'Invoice', 'Insurance', 'W-9'][i] ?? `Document ${i + 1}`)}.pdf
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {detail.contract_url && (
                <div>
                  <p className="text-[10px] font-bold tracking-widests uppercase text-gray-500 mb-2">Contract Document</p>
                  <a href={detail.contract_url} target="_blank" rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-blue-500/10 border border-blue-500/20 text-blue-400 hover:bg-blue-500/20 text-xs font-bold transition">
                    <FileText size={13} /> View / Download Contract <ExternalLink size={11} />
                  </a>
                </div>
              )}

              {detail.notes && (
                <div>
                  <p className="text-[10px] font-bold tracking-widests uppercase text-gray-500 mb-2">Notes</p>
                  <p className="text-xs text-gray-400 italic">"{detail.notes}"</p>
                </div>
              )}
            </div>
            <div className="flex gap-2 px-6 py-4 border-t border-white/[0.07]">
              <button onClick={() => openModal(detail)}
                className="flex-1 flex items-center justify-center gap-2 py-2.5 rounded-xl border border-white/10 text-gray-400 text-sm hover:text-white transition">
                <Edit2 size={14} /> Edit Details
              </button>
              <button onClick={() => setDetail(null)}
                className="flex-1 py-2.5 rounded-xl bg-gradient-to-r from-[#F47B35] to-[#E8561E] text-white font-bold text-sm hover:from-[#FF9A5C] hover:to-[#F47B35] transition">
                Done
              </button>
            </div>
          </div>
        </>
      )}

      {/* Add / Edit Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-start justify-center p-4 pt-12 bg-black/70 backdrop-blur-sm overflow-y-auto">
          <div className="w-full max-w-xl rounded-2xl bg-[#111827] border border-[#F47B35]/30 shadow-2xl mb-8">
            <div className="flex items-start justify-between px-6 py-4 border-b border-white/[0.07]">
              <div>
                <h3 className="font-bold text-white">{editV ? 'Edit Vendor' : 'Add a Vendor'}</h3>
                <p className="text-[11px] text-gray-500 mt-0.5">{editV ? 'Update this vendor\'s details.' : 'Record a new supplier and contract details.'}</p>
              </div>
              <button onClick={() => setShowModal(false)} className="text-gray-500 hover:text-white transition mt-0.5"><X size={18} /></button>
            </div>
            <div className="p-6 space-y-4 max-h-[70vh] overflow-y-auto">
              {/* Basic */}
              <div>
                <label className="block text-[10px] font-bold tracking-widests uppercase text-gray-500 mb-1.5">Vendor Name *</label>
                <input value={form.name} onChange={e => setForm(p => ({ ...p, name: e.target.value }))}
                  className="w-full bg-white/[0.04] border border-white/[0.12] rounded-xl px-3 py-2 text-sm text-white outline-none focus:border-[#F47B35]/60" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10px] font-bold tracking-widests uppercase text-gray-500 mb-1.5">Category</label>
                  <div className="relative">
                    <select value={form.category} onChange={e => setForm(p => ({ ...p, category: e.target.value }))}
                      className="w-full bg-white/[0.04] border border-white/[0.12] rounded-xl px-3 py-2 text-sm text-white outline-none focus:border-[#F47B35]/60 [color-scheme:dark] appearance-none">
                      <option value="">Select…</option>
                      {CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
                    </select>
                    <ChevronDown size={12} className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-500 pointer-events-none" />
                  </div>
                </div>
                <div>
                  <label className="block text-[10px] font-bold tracking-widests uppercase text-gray-500 mb-1.5">Status</label>
                  <div className="relative">
                    <select value={form.status} onChange={e => setForm(p => ({ ...p, status: e.target.value }))}
                      className="w-full bg-white/[0.04] border border-white/[0.12] rounded-xl px-3 py-2 text-sm text-white outline-none focus:border-[#F47B35]/60 [color-scheme:dark] appearance-none">
                      <option value="active">Active</option>
                      <option value="expiring">Expiring</option>
                      <option value="expired">Expired</option>
                      <option value="pending">Pending</option>
                      <option value="inactive">Inactive</option>
                    </select>
                    <ChevronDown size={12} className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-500 pointer-events-none" />
                  </div>
                </div>
              </div>
              <div>
                <label className="block text-[10px] font-bold tracking-widests uppercase text-gray-500 mb-1.5">Purpose — why we hired them</label>
                <textarea rows={2} value={form.purpose} onChange={e => setForm(p => ({ ...p, purpose: e.target.value }))}
                  placeholder="What service do they provide?"
                  className="w-full bg-white/[0.04] border border-white/[0.12] rounded-xl px-3 py-2 text-sm text-white outline-none focus:border-[#F47B35]/60 resize-none" />
              </div>

              {/* Contract */}
              <p className="text-[10px] font-bold tracking-widests uppercase text-gray-600">Contract</p>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10px] font-bold tracking-widests uppercase text-gray-500 mb-1.5">Start Date</label>
                  <input type="date" value={form.contract_start} onChange={e => setForm(p => ({ ...p, contract_start: e.target.value }))}
                    className="w-full bg-white/[0.04] border border-white/[0.12] rounded-xl px-3 py-2 text-sm text-white outline-none focus:border-[#F47B35]/60 [color-scheme:dark]" />
                </div>
                <div>
                  <label className="block text-[10px] font-bold tracking-widests uppercase text-gray-500 mb-1.5">Renewal / End Date</label>
                  <input type="date" value={form.contract_end} onChange={e => setForm(p => ({ ...p, contract_end: e.target.value }))}
                    className="w-full bg-white/[0.04] border border-white/[0.12] rounded-xl px-3 py-2 text-sm text-white outline-none focus:border-[#F47B35]/60 [color-scheme:dark]" />
                </div>
                <div>
                  <label className="block text-[10px] font-bold tracking-widests uppercase text-gray-500 mb-1.5">Contract Value (Annual ₹)</label>
                  <input type="number" min="0" value={form.contract_value} onChange={e => setForm(p => ({ ...p, contract_value: e.target.value }))}
                    className="w-full bg-white/[0.04] border border-white/[0.12] rounded-xl px-3 py-2 text-sm text-white outline-none focus:border-[#F47B35]/60" />
                </div>
                <div>
                  <label className="block text-[10px] font-bold tracking-widests uppercase text-gray-500 mb-1.5">Billing</label>
                  <div className="relative">
                    <select value={form.billing} onChange={e => setForm(p => ({ ...p, billing: e.target.value }))}
                      className="w-full bg-white/[0.04] border border-white/[0.12] rounded-xl px-3 py-2 text-sm text-white outline-none focus:border-[#F47B35]/60 [color-scheme:dark] appearance-none">
                      {BILLING_OPTIONS.map(b => <option key={b} value={b}>{b}</option>)}
                    </select>
                    <ChevronDown size={12} className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-500 pointer-events-none" />
                  </div>
                </div>
              </div>

              {/* Contract Document Upload */}
              <div>
                <label className="block text-[10px] font-bold tracking-widests uppercase text-gray-500 mb-1.5">
                  Contract Document <span className="text-gray-600 normal-case font-normal">(PDF, JPG or PNG — max 10 MB)</span>
                </label>
                {form.contract_url ? (
                  <div className="flex items-center gap-2 px-3 py-2.5 rounded-xl bg-green-500/10 border border-green-500/20">
                    <CheckCircle2 size={14} className="text-green-400 flex-shrink-0" />
                    <span className="text-xs text-green-400 flex-1 truncate">{contractFileName || 'Contract uploaded'}</span>
                    <a href={form.contract_url} target="_blank" rel="noopener noreferrer"
                      className="text-green-400 hover:text-green-300 transition flex-shrink-0" title="View contract">
                      <ExternalLink size={13} />
                    </a>
                    <button type="button" onClick={() => { setForm(p => ({ ...p, contract_url: '' })); setContractFileName('') }}
                      className="text-gray-500 hover:text-red-400 transition flex-shrink-0" title="Remove">
                      <X size={13} />
                    </button>
                  </div>
                ) : (
                  <label className={`flex items-center justify-center gap-2 px-4 py-3 rounded-xl border-2 border-dashed cursor-pointer transition ${
                    contractUploading ? 'border-[#F47B35]/40 bg-[#F47B35]/5' : 'border-white/[0.12] hover:border-[#F47B35]/40 hover:bg-white/[0.02]'
                  }`}>
                    {contractUploading
                      ? <><div className="w-4 h-4 border-2 border-[#F47B35]/30 border-t-[#F47B35] rounded-full animate-spin" /><span className="text-xs text-[#F47B35]">Uploading…</span></>
                      : <><Upload size={14} className="text-gray-500" /><span className="text-xs text-gray-400">Click to upload contract document</span></>}
                    <input type="file" accept=".pdf,.jpg,.jpeg,.png" className="hidden"
                      disabled={contractUploading}
                      onChange={e => handleContractUpload(e, editV?.id)} />
                  </label>
                )}
              </div>

              {/* Contact */}
              <p className="text-[10px] font-bold tracking-widests uppercase text-gray-600">Primary Contact</p>
              <div>
                <label className="block text-[10px] font-bold tracking-widests uppercase text-gray-500 mb-1.5">Contact Name</label>
                <input value={form.contact_person} onChange={e => setForm(p => ({ ...p, contact_person: e.target.value }))}
                  className="w-full bg-white/[0.04] border border-white/[0.12] rounded-xl px-3 py-2 text-sm text-white outline-none focus:border-[#F47B35]/60" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10px] font-bold tracking-widests uppercase text-gray-500 mb-1.5">Email</label>
                  <input type="email" value={form.email} onChange={e => setForm(p => ({ ...p, email: e.target.value }))}
                    className="w-full bg-white/[0.04] border border-white/[0.12] rounded-xl px-3 py-2 text-sm text-white outline-none focus:border-[#F47B35]/60" />
                </div>
                <div>
                  <label className="block text-[10px] font-bold tracking-widests uppercase text-gray-500 mb-1.5">Phone</label>
                  <input value={form.phone} onChange={e => setForm(p => ({ ...p, phone: e.target.value }))}
                    className="w-full bg-white/[0.04] border border-white/[0.12] rounded-xl px-3 py-2 text-sm text-white outline-none focus:border-[#F47B35]/60" />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10px] font-bold tracking-widests uppercase text-gray-500 mb-1.5">GSTIN</label>
                  <input value={form.gstin} onChange={e => setForm(p => ({ ...p, gstin: e.target.value }))}
                    className="w-full bg-white/[0.04] border border-white/[0.12] rounded-xl px-3 py-2 text-sm text-white outline-none focus:border-[#F47B35]/60" />
                </div>
                <div>
                  <label className="block text-[10px] font-bold tracking-widests uppercase text-gray-500 mb-1.5">Documents on file</label>
                  <input type="number" min="0" value={form.docs} onChange={e => setForm(p => ({ ...p, docs: e.target.value }))}
                    className="w-full bg-white/[0.04] border border-white/[0.12] rounded-xl px-3 py-2 text-sm text-white outline-none focus:border-[#F47B35]/60" />
                </div>
              </div>

              {/* Performance */}
              <p className="text-[10px] font-bold tracking-widests uppercase text-gray-600">Performance</p>
              <div>
                <label className="block text-[10px] font-bold tracking-widests uppercase text-gray-500 mb-2">Rating</label>
                <RatingPips value={form.rating} onChange={n => setForm(p => ({ ...p, rating: n }))} />
              </div>
              <div>
                <label className="block text-[10px] font-bold tracking-widests uppercase text-gray-500 mb-1.5">Notes</label>
                <textarea rows={2} value={form.notes} onChange={e => setForm(p => ({ ...p, notes: e.target.value }))}
                  className="w-full bg-white/[0.04] border border-white/[0.12] rounded-xl px-3 py-2 text-sm text-white outline-none focus:border-[#F47B35]/60 resize-none" />
              </div>
            </div>
            <div className="flex gap-2 px-6 py-4 border-t border-white/[0.07]">
              <button onClick={save} disabled={saving || !form.name.trim()}
                className="flex-1 flex items-center justify-center gap-2 py-2.5 rounded-xl bg-gradient-to-r from-[#F47B35] to-[#E8561E] text-white font-bold text-sm disabled:opacity-50 transition hover:from-[#FF9A5C] hover:to-[#F47B35]">
                <ChevronRight size={15} />{saving ? 'Saving…' : (editV ? 'Save Changes' : 'Add Vendor')}
              </button>
              <button onClick={() => setShowModal(false)}
                className="px-4 py-2.5 rounded-xl border border-white/10 text-gray-400 text-sm hover:text-white transition">Cancel</button>
            </div>
          </div>
        </div>
      )}
    </AppLayout>
  )
}
