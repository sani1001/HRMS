import { useState, useEffect, useRef } from 'react'
import AppLayout from '../../components/AppLayout'
import { api, captureRefreshedToken } from '../../utils/api'
import {
  Eye, EyeOff, ChevronDown, FileText, Upload,
  ExternalLink, CheckCircle2, Plus, X, User, Edit2, Trash2,
} from 'lucide-react'
import { useDelayedLoading } from '../../hooks/useDelayedLoading'

interface SlipRow {
  id: number
  user_id: number
  employee_name: string
  month: number
  year: number
  gross: number
  net: number
  is_published: boolean
  pdf_url: string | null
  employee_code: string | null
  pan: string | null
  aadhar: string | null
  uan: string | null
  basic: number
  hra: number
  food_allowance: number
  lta: number
  conveyance: number
  special_allowance: number
  provident_fund: number
  professional_tax: number
  income_tax: number
  advance_loan: number
  other_deduction: number
}

interface EmpOption { id: number; name: string; email: string }

interface Form16Row {
  id: number
  user_id: number
  employee_name: string
  fy_year: string
  file_url: string
  original_filename: string | null
  is_published: boolean
  uploaded_at: string | null
}

// Generate FY options: last 5 + next 1 year
const currentYear = new Date().getFullYear()
const FY_OPTIONS = Array.from({ length: 7 }, (_, i) => {
  const y = currentYear - 4 + i
  return `${y}-${String(y + 1).slice(-2)}`
})

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const MONTH_FULL = ['January','February','March','April','May','June','July','August','September','October','November','December']

export default function HRSalaryPage() {
  const [slips, setSlips] = useState<SlipRow[]>([])
  const [loading, setLoading] = useState(true)
  const [year, setYear] = useState(new Date().getFullYear())
  const [month, setMonth] = useState(0)
  const [toggling, setToggling] = useState<number | null>(null)
  const [uploading, setUploading] = useState<number | null>(null)
  const fileInputRefs = useRef<Record<number, HTMLInputElement | null>>({})

  // Upload modal state
  const [showUpload, setShowUpload] = useState(false)
  const [employees, setEmployees] = useState<EmpOption[]>([])
  const [uploadForm, setUploadForm] = useState({
    user_id: '',
    month: String(new Date().getMonth() + 1),
    year: String(new Date().getFullYear()),
  })
  const [empDetails, setEmpDetails] = useState({ employee_code: '', pan: '', aadhar: '', uan: '' })
  const [salary, setSalary] = useState({
    basic: '', hra: '', food_allowance: '', lta: '', conveyance: '', special_allowance: '',
    provident_fund: '', professional_tax: '', income_tax: '', advance_loan: '', other_deduction: '',
  })
  const [showSalaryDetails, setShowSalaryDetails] = useState(false)
  const [uploadFile, setUploadFile] = useState<File | null>(null)
  const [uploadLoading, setUploadLoading] = useState(false)
  const [uploadError, setUploadError] = useState('')
  const newFileRef = useRef<HTMLInputElement>(null)

  // Edit salary details modal
  const [editSlip, setEditSlip] = useState<SlipRow | null>(null)
  const [editSal, setEditSal] = useState({
    employee_code: '', pan: '', aadhar: '', uan: '',
    basic: '', hra: '', food_allowance: '', lta: '', conveyance: '', special_allowance: '',
    provident_fund: '', professional_tax: '', income_tax: '', advance_loan: '', other_deduction: '',
  })
  const [editSaving, setEditSaving] = useState(false)
  const [editError, setEditError] = useState('')

  // Delete confirmation state
  const [deleteConfirm, setDeleteConfirm] = useState<SlipRow | null>(null)
  const [deleting, setDeleting] = useState(false)

  // Tab state
  const [tab, setTab] = useState<'slips' | 'form16'>('slips')

  // Form 16 state
  const [form16List, setForm16List] = useState<Form16Row[]>([])
  const [form16Loading, setForm16Loading] = useState(false)
  const [showForm16Upload, setShowForm16Upload] = useState(false)
  const [f16Form, setF16Form] = useState({ user_id: '', fy_year: `${currentYear - 1}-${String(currentYear).slice(-2)}` })
  const [f16File, setF16File] = useState<File | null>(null)
  const [f16Uploading, setF16Uploading] = useState(false)
  const [f16Error, setF16Error] = useState('')
  const [f16Toggling, setF16Toggling] = useState<number | null>(null)
  const [f16Deleting, setF16Deleting] = useState<number | null>(null)
  const f16FileRef = useRef<HTMLInputElement>(null)

  const loadForm16 = () => {
    setForm16Loading(true)
    api.get<Form16Row[]>('/hr/form16')
      .then(data => setForm16List(data))
      .catch(() => {})
      .finally(() => setForm16Loading(false))
  }

  const handleF16Upload = async () => {
    if (!f16Form.user_id || !f16File) { setF16Error('Please select an employee, FY year, and file.'); return }
    setF16Uploading(true); setF16Error('')
    try {
      const fd = new FormData()
      fd.append('user_id', f16Form.user_id)
      fd.append('fy_year', f16Form.fy_year)
      fd.append('file', f16File)
      const token = sessionStorage.getItem('access_token')
      const res = await fetch('/api/v1/hr/form16/upload', { method: 'POST', headers: { Authorization: `Bearer ${token}` }, body: fd })
      captureRefreshedToken(res)
      if (!res.ok) { const e = await res.json(); throw new Error(e.detail || 'Upload failed') }
      setShowForm16Upload(false); setF16File(null); setF16Form({ user_id: '', fy_year: f16Form.fy_year })
      loadForm16()
    } catch (e: unknown) {
      setF16Error(e instanceof Error ? e.message : 'Upload failed')
    } finally { setF16Uploading(false) }
  }

  const handleF16TogglePublish = async (id: number) => {
    setF16Toggling(id)
    try {
      const updated = await api.patch<{ id: number; is_published: boolean }>(`/hr/form16/${id}/publish`, {})
      setForm16List(prev => prev.map(r => r.id === id ? { ...r, is_published: updated.is_published } : r))
    } catch {} finally { setF16Toggling(null) }
  }

  const handleF16Delete = async (id: number) => {
    setF16Deleting(id)
    try {
      await api.delete(`/hr/form16/${id}`)
      setForm16List(prev => prev.filter(r => r.id !== id))
    } catch {} finally { setF16Deleting(null) }
  }

  const v = (n: number) => n > 0 ? String(n) : ''
  const openEditSalary = (s: SlipRow) => {
    setEditSlip(s)
    setEditSal({
      employee_code: s.employee_code ?? '',
      pan: s.pan ?? '',
      aadhar: s.aadhar ?? '',
      uan: s.uan ?? '',
      basic: v(s.basic),
      hra: v(s.hra),
      food_allowance: v(s.food_allowance),
      lta: v(s.lta),
      conveyance: v(s.conveyance),
      special_allowance: v(s.special_allowance),
      provident_fund: v(s.provident_fund),
      professional_tax: v(s.professional_tax),
      income_tax: v(s.income_tax),
      advance_loan: v(s.advance_loan),
      other_deduction: v(s.other_deduction),
    })
    setEditError('')
  }

  const saveEditSalary = async () => {
    if (!editSlip) return
    setEditSaving(true); setEditError('')
    try {
      const fd = new FormData()
      Object.entries(editSal).forEach(([k, v]) => fd.append(k, v || '0'))
      const token = sessionStorage.getItem('access_token')
      const res = await fetch(`/api/v1/hr/salary/slips/${editSlip.id}/details`, {
        method: 'PATCH', headers: { Authorization: `Bearer ${token}` }, body: fd,
      })
      captureRefreshedToken(res)
      if (!res.ok) { const e = await res.json(); throw new Error(e.detail || 'Failed') }
      const { gross, net } = await res.json()
      const num = (k: string) => parseFloat(editSal[k as keyof typeof editSal]) || 0
      setSlips(prev => prev.map(s => s.id === editSlip!.id ? {
        ...s, gross, net,
        employee_code: editSal.employee_code || s.employee_code,
        pan: editSal.pan || s.pan,
        aadhar: editSal.aadhar || s.aadhar,
        uan: editSal.uan || s.uan,
        basic: num('basic'), hra: num('hra'), food_allowance: num('food_allowance'),
        lta: num('lta'), conveyance: num('conveyance'), special_allowance: num('special_allowance'),
        provident_fund: num('provident_fund'), professional_tax: num('professional_tax'),
        income_tax: num('income_tax'), advance_loan: num('advance_loan'), other_deduction: num('other_deduction'),
      } : s))
      setEditSlip(null)
    } catch (e: unknown) {
      setEditError(e instanceof Error ? e.message : 'Failed to save')
    } finally { setEditSaving(false) }
  }

  const editGross = ['basic','hra','food_allowance','lta','conveyance','special_allowance'].reduce((s, k) => s + (parseFloat(editSal[k as keyof typeof editSal]) || 0), 0)
  const editDeductions = ['provident_fund','professional_tax','income_tax','advance_loan','other_deduction'].reduce((s, k) => s + (parseFloat(editSal[k as keyof typeof editSal]) || 0), 0)
  const editNet = editGross - editDeductions

  const gross = ['basic','hra','food_allowance','lta','conveyance','special_allowance'].reduce((s, k) => s + (parseFloat(salary[k as keyof typeof salary]) || 0), 0)
  const deductions = ['provident_fund','professional_tax','income_tax','advance_loan','other_deduction'].reduce((s, k) => s + (parseFloat(salary[k as keyof typeof salary]) || 0), 0)
  const net = gross - deductions

  const load = () => {
    setLoading(true)
    const p = new URLSearchParams()
    p.set('year', String(year))
    if (month) p.set('month', String(month))
    api.get<SlipRow[]>(`/hr/salary/slips?${p}`)
      .then(setSlips)
      .catch(() => {})
      .finally(() => setLoading(false))
  }

  useEffect(() => { load() }, [year, month])

  // Load employee list once
  useEffect(() => {
    api.get<{ id: number; first_name: string; last_name: string; email: string }[]>('/hr/employees')
      .then(data => setEmployees(data.map(e => ({
        id: e.id,
        name: `${e.first_name} ${e.last_name}`,
        email: e.email,
      })))).catch(() => {})
  }, [])

  useEffect(() => { if (tab === 'form16') loadForm16() }, [tab])

  const togglePublish = async (id: number) => {
    setToggling(id)
    try {
      const res = await api.patch<{ is_published: boolean }>(`/hr/salary/slips/${id}/publish`)
      setSlips(prev => prev.map(s => s.id === id ? { ...s, is_published: res.is_published } : s))
    } catch {} finally { setToggling(null) }
  }

  const deleteSlip = async () => {
    if (!deleteConfirm) return
    setDeleting(true)
    try {
      const token = sessionStorage.getItem('access_token')
      const res = await fetch(`/api/v1/hr/salary/slips/${deleteConfirm.id}`, {
        method: 'DELETE', headers: { Authorization: `Bearer ${token}` },
      })
      captureRefreshedToken(res)
      if (!res.ok) { const e = await res.json(); throw new Error(e.detail || 'Failed') }
      setSlips(prev => prev.filter(s => s.id !== deleteConfirm.id))
      setDeleteConfirm(null)
    } catch (e: unknown) {
      alert(e instanceof Error ? e.message : 'Failed to delete')
    } finally { setDeleting(false) }
  }

  const handlePdfUpload = async (slipId: number, file: File) => {
    if (file.type !== 'application/pdf') { alert('Only PDF files are allowed'); return }
    setUploading(slipId)
    try {
      const fd = new FormData()
      fd.append('file', file)
      const token = sessionStorage.getItem('access_token')
      const res = await fetch(`/api/v1/hr/salary/slips/${slipId}/upload-pdf`, {
        method: 'POST', headers: { Authorization: `Bearer ${token}` }, body: fd,
      })
      captureRefreshedToken(res)
      if (!res.ok) { const err = await res.json(); throw new Error(err.detail || 'Upload failed') }
      const { pdf_url, gross, net } = await res.json()
      setSlips(prev => prev.map(s => s.id === slipId
        ? { ...s, pdf_url, ...(gross != null ? { gross } : {}), ...(net != null ? { net } : {}) }
        : s))
      // Refresh so newly-parsed component fields populate the Edit modal
      load()
    } catch (e: unknown) {
      alert(e instanceof Error ? e.message : 'Upload failed')
    } finally { setUploading(null) }
  }

  const handleNewUpload = async () => {
    if (!uploadForm.user_id) { setUploadError('Please select an employee'); return }
    if (!uploadFile) { setUploadError('Please select a PDF file'); return }
    if (uploadFile.type !== 'application/pdf') { setUploadError('Only PDF files allowed'); return }

    setUploadLoading(true); setUploadError('')
    try {
      const fd = new FormData()
      fd.append('user_id', uploadForm.user_id)
      fd.append('month', uploadForm.month)
      fd.append('year', uploadForm.year)
      fd.append('file', uploadFile)
      Object.entries(empDetails).forEach(([k, v]) => fd.append(k, v))
      Object.entries(salary).forEach(([k, v]) => fd.append(k, v || '0'))
      const token = sessionStorage.getItem('access_token')
      const res = await fetch('/api/v1/hr/salary/slips/upload-new', {
        method: 'POST', headers: { Authorization: `Bearer ${token}` }, body: fd,
      })
      captureRefreshedToken(res)
      if (!res.ok) { const err = await res.json(); throw new Error(err.detail || 'Upload failed') }
      setShowUpload(false)
      setUploadFile(null)
      setUploadForm({ user_id: '', month: String(new Date().getMonth() + 1), year: String(new Date().getFullYear()) })
      setEmpDetails({ employee_code: '', pan: '', aadhar: '', uan: '' })
      setSalary({ basic: '', hra: '', food_allowance: '', lta: '', conveyance: '', special_allowance: '', provident_fund: '', professional_tax: '', income_tax: '', advance_loan: '', other_deduction: '' })
      setShowSalaryDetails(false)
      load()
    } catch (e: unknown) {
      setUploadError(e instanceof Error ? e.message : 'Upload failed')
    } finally { setUploadLoading(false) }
  }

  const fmt = (n: number) => `₹${n.toLocaleString('en-IN')}`
  const years = Array.from({ length: 4 }, (_, i) => new Date().getFullYear() - i)
  const showLoading = useDelayedLoading(loading)

  return (
    <AppLayout title="Salary Slip Release">
      <div className="max-w-6xl mx-auto px-4 md:px-8 py-6">

        {/* Tab switcher */}
        <div className="flex gap-1 p-1 rounded-xl bg-white/[0.04] border border-white/[0.07] w-fit mb-5">
          {(['slips', 'form16'] as const).map(t => (
            <button key={t} onClick={() => setTab(t)}
              className={`px-5 py-2 rounded-lg text-sm font-bold transition ${tab === t ? 'bg-[#F47B35] text-white' : 'text-gray-400 hover:text-white'}`}>
              {t === 'slips' ? 'Salary Slips' : 'Form 16 / IT Filing'}
            </button>
          ))}
        </div>

        {/* ── FORM 16 TAB ── */}
        {tab === 'form16' && (
          <div>
            <div className="flex items-center justify-between mb-4">
              <p className="text-xs text-gray-500">{form16List.length} record{form16List.length !== 1 ? 's' : ''}</p>
              <button onClick={() => { setShowForm16Upload(true); setF16Error('') }}
                className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#F47B35] to-[#E8561E] text-white font-bold text-sm hover:from-[#FF9A5C] hover:to-[#F47B35] transition">
                <Plus size={15} /> Upload Form 16
              </button>
            </div>

            <div className="rounded-2xl bg-[#111827] border border-white/[0.07] overflow-hidden">
              {form16Loading ? (
                <div className="flex items-center justify-center py-16">
                  <div className="w-6 h-6 border-2 border-[#F47B35]/30 border-t-[#F47B35] rounded-full animate-spin" />
                </div>
              ) : form16List.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-16 text-center">
                  <FileText size={28} className="text-[#F47B35] mb-3 opacity-60" />
                  <p className="text-white font-semibold mb-1">No Form 16 uploaded yet</p>
                  <p className="text-gray-500 text-sm mb-4">Upload a Form 16 PDF for any employee. Publish it to make it visible to them.</p>
                  <button onClick={() => { setShowForm16Upload(true); setF16Error('') }}
                    className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#F47B35] to-[#E8561E] text-white font-bold text-sm">
                    <Plus size={15} /> Upload First Form 16
                  </button>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-white/[0.07]">
                        {['Employee', 'FY Year', 'File', 'Status', 'Uploaded', 'Actions'].map(h => (
                          <th key={h} className="text-left px-4 py-3 text-[10px] font-bold uppercase tracking-widest text-gray-500">{h}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {form16List.map(r => (
                        <tr key={r.id} className="border-b border-white/[0.04] hover:bg-white/[0.02] transition">
                          <td className="px-4 py-3 text-white font-medium">{r.employee_name}</td>
                          <td className="px-4 py-3 text-gray-300 font-bold">FY {r.fy_year}</td>
                          <td className="px-4 py-3">
                            <a href={r.file_url} target="_blank" rel="noreferrer"
                              className="flex items-center gap-1.5 text-[#F47B35] hover:underline text-xs font-semibold">
                              <FileText size={12} /> {r.original_filename || 'Form16.pdf'}
                            </a>
                          </td>
                          <td className="px-4 py-3">
                            {r.is_published
                              ? <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-green-500/10 text-green-400 border border-green-500/20">Published</span>
                              : <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-gray-500/10 text-gray-400 border border-gray-500/20">Draft</span>}
                          </td>
                          <td className="px-4 py-3 text-gray-500 text-xs">
                            {r.uploaded_at ? new Date(r.uploaded_at).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '—'}
                          </td>
                          <td className="px-4 py-3">
                            <div className="flex gap-1.5">
                              <button onClick={() => handleF16TogglePublish(r.id)} disabled={f16Toggling === r.id}
                                className={`text-[10px] font-bold px-2.5 py-1 rounded-lg border transition disabled:opacity-40 ${r.is_published ? 'border-gray-500/30 text-gray-400 hover:bg-gray-500/10' : 'border-green-500/30 text-green-400 hover:bg-green-500/10'}`}>
                                {r.is_published ? 'Unpublish' : 'Publish'}
                              </button>
                              <button onClick={() => handleF16Delete(r.id)} disabled={f16Deleting === r.id}
                                className="p-1.5 rounded-lg hover:bg-red-500/10 text-gray-500 hover:text-red-400 transition disabled:opacity-40">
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

            {/* Upload Form 16 Modal */}
            {showForm16Upload && (
              <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
                <div className="w-full max-w-md rounded-2xl bg-[#111827] border border-[#F47B35]/30 shadow-2xl">
                  <div className="flex items-center justify-between px-6 py-4 border-b border-white/[0.07]">
                    <h3 className="font-bold text-white">Upload Form 16</h3>
                    <button onClick={() => { setShowForm16Upload(false); setF16File(null) }} className="text-gray-500 hover:text-white transition"><X size={18} /></button>
                  </div>
                  <div className="p-6 space-y-4">
                    <div>
                      <label className="block text-[10px] font-bold uppercase tracking-widest text-gray-500 mb-1.5">Employee</label>
                      <select value={f16Form.user_id} onChange={e => setF16Form(p => ({ ...p, user_id: e.target.value }))}
                        className="w-full bg-[#111827] border border-white/[0.12] rounded-xl px-4 py-2.5 text-sm text-white outline-none focus:border-[#F47B35]/60 [color-scheme:dark]">
                        <option value="">Select employee…</option>
                        {employees.map(e => <option key={e.id} value={e.id}>{e.name}</option>)}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold uppercase tracking-widest text-gray-500 mb-1.5">Financial Year</label>
                      <select value={f16Form.fy_year} onChange={e => setF16Form(p => ({ ...p, fy_year: e.target.value }))}
                        className="w-full bg-[#111827] border border-white/[0.12] rounded-xl px-4 py-2.5 text-sm text-white outline-none focus:border-[#F47B35]/60 [color-scheme:dark]">
                        {FY_OPTIONS.map(fy => <option key={fy} value={fy}>FY {fy}</option>)}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold uppercase tracking-widest text-gray-500 mb-1.5">Form 16 PDF</label>
                      <div onClick={() => f16FileRef.current?.click()}
                        className="w-full border-2 border-dashed border-white/10 hover:border-[#F47B35]/40 rounded-xl px-4 py-5 text-center cursor-pointer transition">
                        {f16File ? (
                          <p className="text-sm text-white font-semibold">{f16File.name}</p>
                        ) : (
                          <>
                            <Upload size={18} className="mx-auto mb-1.5 text-gray-500" />
                            <p className="text-sm text-gray-400">Click to select PDF</p>
                            <p className="text-[10px] text-gray-600 mt-0.5">PDF only · Max 20 MB</p>
                          </>
                        )}
                      </div>
                      <input ref={f16FileRef} type="file" accept=".pdf" className="hidden" onChange={e => setF16File(e.target.files?.[0] ?? null)} />
                    </div>
                    {f16Error && <p className="text-red-400 text-xs">{f16Error}</p>}
                    <div className="flex gap-2 pt-1">
                      <button onClick={handleF16Upload} disabled={f16Uploading || !f16Form.user_id || !f16File}
                        className="flex-1 flex items-center justify-center gap-2 py-2.5 rounded-xl bg-gradient-to-r from-[#F47B35] to-[#E8561E] text-white font-bold text-sm disabled:opacity-50 transition hover:from-[#FF9A5C] hover:to-[#F47B35]">
                        {f16Uploading ? <><div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" /> Uploading…</> : <><Upload size={14} /> Upload Form 16</>}
                      </button>
                      <button onClick={() => { setShowForm16Upload(false); setF16File(null) }}
                        className="px-4 py-2.5 rounded-xl border border-white/10 text-gray-400 text-sm hover:text-white transition">
                        Cancel
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* ── SALARY SLIPS TAB ── */}
        {tab === 'slips' && <>
        {/* Toolbar */}
        <div className="flex flex-wrap gap-3 mb-5">
          <div className="relative">
            <select value={year} onChange={e => setYear(+e.target.value)}
              className="pl-3 pr-8 py-2.5 rounded-xl bg-[#111827] border border-white/[0.07] text-sm text-white outline-none focus:border-[#F47B35]/60 appearance-none [color-scheme:dark]">
              {years.map(y => <option key={y} value={y}>{y}</option>)}
            </select>
            <ChevronDown size={13} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-500 pointer-events-none" />
          </div>
          <div className="relative">
            <select value={month} onChange={e => setMonth(+e.target.value)}
              className="pl-3 pr-8 py-2.5 rounded-xl bg-[#111827] border border-white/[0.07] text-sm text-white outline-none focus:border-[#F47B35]/60 appearance-none [color-scheme:dark]">
              <option value={0}>All Months</option>
              {MONTHS.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
            </select>
            <ChevronDown size={13} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-500 pointer-events-none" />
          </div>
          <div className="flex items-center gap-3 text-xs text-gray-500">
            <span className="flex items-center gap-1.5"><Eye size={12} className="text-green-400" /> Published: {slips.filter(s => s.is_published).length}</span>
            <span className="flex items-center gap-1.5"><EyeOff size={12} className="text-gray-500" /> Draft: {slips.filter(s => !s.is_published).length}</span>
          </div>
          <button
            onClick={() => { setShowUpload(true); setUploadError('') }}
            className="ml-auto flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#F47B35] to-[#E8561E] text-white font-bold text-sm hover:from-[#FF9A5C] hover:to-[#F47B35] transition"
          >
            <Plus size={15} /> Upload Payslip
          </button>
        </div>

        {/* Table */}
        <div className="rounded-2xl bg-[#111827] border border-white/[0.07] overflow-hidden">
          {showLoading ? (
            <div className="flex items-center justify-center py-16">
              <div className="w-6 h-6 border-2 border-[#F47B35]/30 border-t-[#F47B35] rounded-full animate-spin" />
            </div>
          ) : slips.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 text-center">
              <div className="w-14 h-14 rounded-2xl bg-[#F47B35]/10 border border-[#F47B35]/20 flex items-center justify-center mb-4">
                <FileText size={24} className="text-[#F47B35]" />
              </div>
              <p className="text-white font-semibold mb-1">No payslips yet</p>
              <p className="text-gray-500 text-sm mb-4">Upload a payslip to get started. Employees will be notified by email.</p>
              <button
                onClick={() => { setShowUpload(true); setUploadError('') }}
                className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#F47B35] to-[#E8561E] text-white font-bold text-sm"
              >
                <Plus size={15} /> Upload First Payslip
              </button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-white/[0.07]">
                    {['Employee', 'Period', 'Gross', 'Net Pay', 'Status', 'Slip PDF', 'Action'].map(h => (
                      <th key={h} className="text-left px-4 py-3 text-[10px] font-bold tracking-widests uppercase text-gray-500">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {slips.map(s => (
                    <tr key={s.id} className="border-b border-white/[0.04] hover:bg-white/[0.02] transition">
                      <td className="px-4 py-3 font-semibold text-white">{s.employee_name}</td>
                      <td className="px-4 py-3 text-gray-400">{MONTHS[s.month - 1]} {s.year}</td>
                      <td className="px-4 py-3 text-gray-400">{fmt(s.gross)}</td>
                      <td className="px-4 py-3 font-bold text-white">{fmt(s.net)}</td>
                      <td className="px-4 py-3">
                        <span className={`text-[10px] font-bold px-2.5 py-1 rounded-full border ${
                          s.is_published
                            ? 'text-green-400 bg-green-500/10 border-green-500/20'
                            : 'text-gray-400 bg-white/5 border-white/10'
                        }`}>
                          {s.is_published ? 'Published' : 'Draft'}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <input type="file" accept="application/pdf" className="hidden"
                          ref={el => { fileInputRefs.current[s.id] = el }}
                          onChange={e => { const f = e.target.files?.[0]; if (f) handlePdfUpload(s.id, f); e.target.value = '' }}
                        />
                        {uploading === s.id ? (
                          <span className="flex items-center gap-1.5 text-[10px] text-[#F47B35]">
                            <div className="w-3 h-3 border border-[#F47B35]/30 border-t-[#F47B35] rounded-full animate-spin" /> Uploading…
                          </span>
                        ) : s.pdf_url ? (
                          <div className="flex items-center gap-1.5">
                            <a href={s.pdf_url} target="_blank" rel="noopener noreferrer"
                              className="flex items-center gap-1 text-[10px] text-green-400 hover:text-green-300 transition">
                              <CheckCircle2 size={12} /><ExternalLink size={10} /> View
                            </a>
                            <button onClick={() => fileInputRefs.current[s.id]?.click()}
                              className="text-[10px] text-gray-500 hover:text-white transition ml-1" title="Replace PDF">
                              <Upload size={11} />
                            </button>
                          </div>
                        ) : (
                          <button onClick={() => fileInputRefs.current[s.id]?.click()}
                            className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-blue-500/10 border border-blue-500/20 text-blue-400 hover:bg-blue-500/20 text-[10px] font-bold transition">
                            <FileText size={11} /> Upload PDF
                          </button>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                        <button onClick={() => openEditSalary(s)} title="Edit salary details"
                          className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white/[0.05] border border-white/10 text-gray-400 hover:text-white text-[10px] font-bold transition">
                          <Edit2 size={11} /> Edit
                        </button>
                        {s.is_published ? (
                          <span className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold border bg-green-500/10 border-green-500/20 text-green-400 cursor-default">
                            <Eye size={11} /> Published
                          </span>
                        ) : (
                          <button disabled={toggling === s.id} onClick={() => togglePublish(s.id)}
                            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition disabled:opacity-50 border bg-green-500/10 border-green-500/20 text-green-400 hover:bg-green-500/20">
                            {toggling === s.id ? 'Publishing…' : <><Eye size={11} /> Publish</>}
                          </button>
                        )}
                        <button onClick={() => setDeleteConfirm(s)} title="Delete payslip"
                          className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-red-500/10 border border-red-500/20 text-red-400 hover:bg-red-500/20 text-[10px] font-bold transition">
                          <Trash2 size={11} /> Delete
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

        {/* Edit Salary Details Modal */}
        {editSlip && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
            <div className="w-full max-w-lg rounded-2xl bg-[#111827] border border-[#F47B35]/30 shadow-2xl max-h-[90vh] overflow-y-auto">
              <div className="flex items-center justify-between px-6 py-4 border-b border-white/[0.07] sticky top-0 bg-[#111827] z-10">
                <div>
                  <h3 className="font-bold text-white flex items-center gap-2"><Edit2 size={15} className="text-[#F47B35]" /> Edit Salary Details</h3>
                  <p className="text-[10px] text-gray-500 mt-0.5">{editSlip.employee_name} — {MONTHS[editSlip.month - 1]} {editSlip.year}</p>
                </div>
                <button onClick={() => setEditSlip(null)} className="text-gray-500 hover:text-white"><X size={18} /></button>
              </div>
              <div className="p-6 space-y-4">
                {/* Employee codes */}
                <div className="grid grid-cols-2 gap-3">
                  {[['employee_code','Employee ID'],['pan','PAN'],['aadhar','AADHAR'],['uan','UAN']].map(([k,l]) => (
                    <div key={k}>
                      <label className="block text-[9px] text-gray-500 uppercase font-bold mb-1">{l}</label>
                      <input value={editSal[k as keyof typeof editSal]}
                        onChange={e => setEditSal(p => ({ ...p, [k]: e.target.value }))}
                        className="w-full bg-white/[0.04] border border-white/[0.10] rounded-xl px-3 py-2 text-sm text-white outline-none focus:border-[#F47B35]/50" />
                    </div>
                  ))}
                </div>
                <p className="text-[10px] font-bold text-[#F47B35] uppercase tracking-widest">Earnings</p>
                <div className="grid grid-cols-2 gap-2">
                  {[['basic','Basic'],['hra','HRA'],['food_allowance','Food Allowance'],['lta','LTA'],['conveyance','Conveyance'],['special_allowance','Special Allowance']].map(([k,l]) => (
                    <div key={k}>
                      <label className="block text-[9px] text-gray-600 uppercase mb-1">{l}</label>
                      <input type="number" min="0" placeholder="0"
                        value={editSal[k as keyof typeof editSal]}
                        onChange={e => setEditSal(p => ({ ...p, [k]: e.target.value }))}
                        className="w-full bg-white/[0.04] border border-white/[0.10] rounded-lg px-3 py-1.5 text-xs text-white outline-none focus:border-[#F47B35]/50" />
                    </div>
                  ))}
                </div>
                <p className="text-[10px] font-bold text-red-400 uppercase tracking-widest">Deductions</p>
                <div className="grid grid-cols-2 gap-2">
                  {[['provident_fund','PF'],['professional_tax','Prof. Tax'],['income_tax','Income Tax'],['advance_loan','Advance/Loan'],['other_deduction','Other']].map(([k,l]) => (
                    <div key={k}>
                      <label className="block text-[9px] text-gray-600 uppercase mb-1">{l}</label>
                      <input type="number" min="0" placeholder="0"
                        value={editSal[k as keyof typeof editSal]}
                        onChange={e => setEditSal(p => ({ ...p, [k]: e.target.value }))}
                        className="w-full bg-white/[0.04] border border-white/[0.10] rounded-lg px-3 py-1.5 text-xs text-white outline-none focus:border-[#F47B35]/50" />
                    </div>
                  ))}
                </div>
                {editGross > 0 && (
                  <div className="flex justify-between text-xs p-3 rounded-xl bg-white/[0.03] border border-white/[0.07]">
                    <span className="text-gray-400">Gross: <span className="text-white font-bold">₹{editGross.toLocaleString('en-IN')}</span></span>
                    <span className="text-gray-400">Deductions: <span className="text-red-400 font-bold">₹{editDeductions.toLocaleString('en-IN')}</span></span>
                    <span className="text-gray-400">Net: <span className="text-green-400 font-bold">₹{editNet.toLocaleString('en-IN')}</span></span>
                  </div>
                )}
                {editError && <p className="text-red-400 text-xs">{editError}</p>}
                <div className="flex gap-2 pt-1">
                  <button onClick={saveEditSalary} disabled={editSaving}
                    className="flex-1 py-2.5 rounded-xl bg-gradient-to-r from-[#F47B35] to-[#E8561E] text-white font-bold text-sm disabled:opacity-50 transition">
                    {editSaving ? 'Saving…' : 'Save Salary Details'}
                  </button>
                  <button onClick={() => setEditSlip(null)}
                    className="px-4 py-2.5 rounded-xl border border-white/10 text-gray-400 text-sm hover:text-white transition">
                    Cancel
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Delete Confirmation Modal */}
        {deleteConfirm && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
            <div className="w-full max-w-sm rounded-2xl bg-[#111827] border border-red-500/30 shadow-2xl p-6">
              <div className="flex items-center gap-3 mb-4">
                <div className="w-10 h-10 rounded-full bg-red-500/10 border border-red-500/20 flex items-center justify-center flex-shrink-0">
                  <Trash2 size={18} className="text-red-400" />
                </div>
                <div>
                  <h3 className="font-bold text-white text-sm">Delete Payslip?</h3>
                  <p className="text-[11px] text-gray-400 mt-0.5">
                    {deleteConfirm.employee_name} — {MONTHS[deleteConfirm.month - 1]} {deleteConfirm.year}
                  </p>
                </div>
              </div>
              <p className="text-xs text-gray-400 mb-5">
                This will permanently delete the payslip and its PDF. The employee will no longer be able to view it. This action cannot be undone.
              </p>
              <div className="flex gap-2">
                <button onClick={deleteSlip} disabled={deleting}
                  className="flex-1 py-2.5 rounded-xl bg-red-500 hover:bg-red-600 text-white font-bold text-sm disabled:opacity-50 transition">
                  {deleting ? 'Deleting…' : 'Yes, Delete'}
                </button>
                <button onClick={() => setDeleteConfirm(null)} disabled={deleting}
                  className="flex-1 py-2.5 rounded-xl border border-white/10 text-gray-400 text-sm hover:text-white transition">
                  Cancel
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Upload Payslip Modal */}
        {showUpload && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
            <div className="w-full max-w-md rounded-2xl bg-[#111827] border border-[#F47B35]/30 shadow-2xl">
              <div className="flex items-center justify-between px-6 py-4 border-b border-white/[0.07]">
                <h3 className="font-bold text-white flex items-center gap-2">
                  <FileText size={16} className="text-[#F47B35]" /> Upload Payslip
                </h3>
                <button onClick={() => { setShowUpload(false); setUploadFile(null) }}
                  className="text-gray-500 hover:text-white transition"><X size={18} /></button>
              </div>
              <div className="p-6 space-y-4">

                {/* Employee */}
                <div>
                  <label className="block text-[10px] font-bold tracking-widests uppercase text-gray-500 mb-1.5 flex items-center gap-1">
                    <User size={10} /> Employee
                  </label>
                  <select
                    value={uploadForm.user_id}
                    onChange={e => setUploadForm(p => ({ ...p, user_id: e.target.value }))}
                    className="w-full bg-white/[0.04] border border-white/[0.12] rounded-xl px-4 py-2.5 text-sm text-white outline-none focus:border-[#F47B35]/60 transition [color-scheme:dark]"
                  >
                    <option value="">— Select employee —</option>
                    {employees.map(e => (
                      <option key={e.id} value={e.id}>{e.name}</option>
                    ))}
                  </select>
                </div>

                {/* Month + Year */}
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[10px] font-bold tracking-widests uppercase text-gray-500 mb-1.5">Month</label>
                    <select value={uploadForm.month} onChange={e => setUploadForm(p => ({ ...p, month: e.target.value }))}
                      className="w-full bg-white/[0.04] border border-white/[0.12] rounded-xl px-4 py-2.5 text-sm text-white outline-none focus:border-[#F47B35]/60 transition [color-scheme:dark]">
                      {MONTH_FULL.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold tracking-widests uppercase text-gray-500 mb-1.5">Year</label>
                    <select value={uploadForm.year} onChange={e => setUploadForm(p => ({ ...p, year: e.target.value }))}
                      className="w-full bg-white/[0.04] border border-white/[0.12] rounded-xl px-4 py-2.5 text-sm text-white outline-none focus:border-[#F47B35]/60 transition [color-scheme:dark]">
                      {years.map(y => <option key={y} value={y}>{y}</option>)}
                    </select>
                  </div>
                </div>

                {/* File picker */}
                <div>
                  <label className="block text-[10px] font-bold tracking-widests uppercase text-gray-500 mb-1.5">Payslip PDF</label>
                  <input type="file" accept="application/pdf" ref={newFileRef} className="hidden"
                    onChange={e => { const f = e.target.files?.[0]; setUploadFile(f ?? null); setUploadError('') }} />
                  <button type="button" onClick={() => newFileRef.current?.click()}
                    className={`w-full flex items-center justify-center gap-2 px-4 py-3 rounded-xl border-2 border-dashed transition text-sm font-semibold ${
                      uploadFile
                        ? 'border-green-500/40 bg-green-500/5 text-green-400'
                        : 'border-white/[0.15] bg-white/[0.02] text-gray-400 hover:border-[#F47B35]/40 hover:text-[#F47B35]'
                    }`}>
                    {uploadFile ? (
                      <><CheckCircle2 size={16} /> {uploadFile.name}</>
                    ) : (
                      <><Upload size={16} /> Click to select PDF</>
                    )}
                  </button>
                  {uploadFile && (
                    <p className="text-[10px] text-gray-600 mt-1">{(uploadFile.size / 1024).toFixed(0)} KB</p>
                  )}
                </div>

                {/* Employee Details */}
                <div className="grid grid-cols-2 gap-3">
                  {[['employee_code','Employee ID'],['pan','PAN'],['aadhar','AADHAR'],['uan','UAN']].map(([k,l]) => (
                    <div key={k}>
                      <label className="block text-[10px] font-bold tracking-widests uppercase text-gray-500 mb-1.5">{l} <span className="text-gray-700 normal-case font-normal">(optional)</span></label>
                      <input value={empDetails[k as keyof typeof empDetails]}
                        onChange={e => setEmpDetails(p => ({ ...p, [k]: e.target.value }))}
                        placeholder={k === 'employee_code' ? 'e.g. ART121' : ''}
                        className="w-full bg-white/[0.04] border border-white/[0.12] rounded-xl px-3 py-2 text-sm text-white outline-none focus:border-[#F47B35]/60 transition" />
                    </div>
                  ))}
                </div>

                {/* Optional salary breakdown */}
                <div className="rounded-xl border border-white/[0.08] overflow-hidden">
                  <button type="button" onClick={() => setShowSalaryDetails(v => !v)}
                    className="w-full flex items-center justify-between px-4 py-2.5 bg-white/[0.03] hover:bg-white/[0.05] transition text-sm font-semibold text-gray-300">
                    <span>Salary Breakdown <span className="text-[10px] text-gray-600 font-normal">(optional — auto-filled from PDF, override only if needed)</span></span>
                    <ChevronDown size={14} className={`text-gray-500 transition-transform ${showSalaryDetails ? 'rotate-180' : ''}`} />
                  </button>
                  {showSalaryDetails && (
                    <div className="p-4 space-y-3 border-t border-white/[0.07]">
                      <p className="text-[10px] font-bold text-[#F47B35] uppercase tracking-widest">Earnings</p>
                      <div className="grid grid-cols-2 gap-2">
                        {[['basic','Basic'],['hra','HRA'],['food_allowance','Food Allowance'],['lta','LTA'],['conveyance','Conveyance'],['special_allowance','Special Allowance']].map(([k,l]) => (
                          <div key={k}>
                            <label className="block text-[9px] text-gray-600 uppercase mb-1">{l}</label>
                            <input type="number" min="0" placeholder="0"
                              value={salary[k as keyof typeof salary]}
                              onChange={e => setSalary(p => ({ ...p, [k]: e.target.value }))}
                              className="w-full bg-white/[0.04] border border-white/[0.10] rounded-lg px-3 py-1.5 text-xs text-white outline-none focus:border-[#F47B35]/50" />
                          </div>
                        ))}
                      </div>
                      <p className="text-[10px] font-bold text-red-400 uppercase tracking-widest mt-2">Deductions</p>
                      <div className="grid grid-cols-2 gap-2">
                        {[['provident_fund','PF'],['professional_tax','Prof. Tax'],['income_tax','Income Tax'],['advance_loan','Advance/Loan'],['other_deduction','Other']].map(([k,l]) => (
                          <div key={k}>
                            <label className="block text-[9px] text-gray-600 uppercase mb-1">{l}</label>
                            <input type="number" min="0" placeholder="0"
                              value={salary[k as keyof typeof salary]}
                              onChange={e => setSalary(p => ({ ...p, [k]: e.target.value }))}
                              className="w-full bg-white/[0.04] border border-white/[0.10] rounded-lg px-3 py-1.5 text-xs text-white outline-none focus:border-[#F47B35]/50" />
                          </div>
                        ))}
                      </div>
                      {gross > 0 && (
                        <div className="flex justify-between text-xs pt-2 border-t border-white/[0.07]">
                          <span className="text-gray-400">Gross: <span className="text-white font-bold">₹{gross.toLocaleString('en-IN')}</span></span>
                          <span className="text-gray-400">Deductions: <span className="text-red-400 font-bold">₹{deductions.toLocaleString('en-IN')}</span></span>
                          <span className="text-gray-400">Net: <span className="text-green-400 font-bold">₹{net.toLocaleString('en-IN')}</span></span>
                        </div>
                      )}
                    </div>
                  )}
                </div>

                <div className="p-3 rounded-xl bg-blue-500/5 border border-blue-500/15 text-blue-400 text-xs">
                  Salary figures are read automatically from the uploaded PDF. The employee will be emailed and the payslip appears in their Finance section. Use the <strong>Edit</strong> button later if any value needs correcting.
                </div>

                {uploadError && <p className="text-red-400 text-xs">{uploadError}</p>}

                <div className="flex gap-2 pt-1">
                  <button onClick={handleNewUpload} disabled={uploadLoading || !uploadForm.user_id || !uploadFile}
                    className="flex-1 flex items-center justify-center gap-2 py-2.5 rounded-xl bg-gradient-to-r from-[#F47B35] to-[#E8561E] text-white font-bold text-sm disabled:opacity-50 transition hover:from-[#FF9A5C] hover:to-[#F47B35]">
                    {uploadLoading
                      ? <><div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" /> Uploading…</>
                      : <><Upload size={14} /> Upload & Notify Employee</>
                    }
                  </button>
                  <button onClick={() => { setShowUpload(false); setUploadFile(null) }}
                    className="px-4 py-2.5 rounded-xl border border-white/10 text-gray-400 text-sm hover:text-white transition">
                    Cancel
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
        </> }

      </div>
    </AppLayout>
  )
}
