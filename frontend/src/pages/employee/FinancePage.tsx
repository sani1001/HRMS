import { useState, useEffect } from 'react'
import {
  DollarSign, FileText, Shield, Download,
  ChevronLeft, ChevronRight, Loader2,
  X, Plus, Receipt, Upload, Paperclip,
} from 'lucide-react'
import AppLayout from '../../components/AppLayout'
import { api } from '../../utils/api'
import type { Reimbursement } from '../../types'

// ─────────────────────── types ───────────────────────

interface SlipMeta { id: number; month: number; year: number }
interface SlipData {
  id: number; user_id: number; month: number; year: number
  employee_code: string | null; pan: string | null; aadhar: string | null
  uan: string | null; date_of_joining: string | null
  basic: number; hra: number; food_allowance: number
  lta: number; conveyance: number; special_allowance: number
  provident_fund: number; professional_tax: number; income_tax: number
  advance_loan: number; other_deduction: number
  employee_name: string | null; designation: string | null
  bank_name: string | null; account_number: string | null
  ifsc_code: string | null; branch_name: string | null
  pdf_url: string | null
}
interface FYSummary {
  fy_start_year: number; months_count: number
  total_gross: number; total_income_tax: number
  total_pf: number; total_professional_tax: number
}
interface Form16Doc { id: number; fy_year: string; file_url: string; original_filename: string | null; uploaded_at: string | null }

// ─────────────────────── helpers ───────────────────────

const MONTHS_S = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec']
const MONTHS_F = ['January','February','March','April','May','June','July','August','September','October','November','December']
const CLAIM_TYPES = ['Travel','Meal','Medical','Internet','Other']
const STATUS_STAGES = [
  { key: 'submitted', label: 'Submitted' },
  { key: 'approved', label: 'HR Approved' },
  { key: 'paid', label: 'Paid' },
]

function inr(n: number) {
  return '₹ ' + n.toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 0 })
}

function generateSlipHTML(s: SlipData): string {
  const totalE = s.basic + s.hra + s.food_allowance + s.lta + s.conveyance + s.special_allowance
  const totalD = s.provident_fund + s.professional_tax + s.income_tax + s.advance_loan + s.other_deduction
  const net = totalE - totalD
  const fmt = (n: number) => n.toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 0 })
  const mon = `${MONTHS_S[s.month - 1]}-${String(s.year).slice(2)}`
  const bankDisplay = [s.bank_name, s.branch_name].filter(Boolean).join(', ') || '—'

  return `<!DOCTYPE html><html><head><meta charset="UTF-8">
<title>Salary Slip ${MONTHS_F[s.month-1]} ${s.year}</title>
<style>
@page{size:A4;margin:12mm}
*{box-sizing:border-box;margin:0;padding:0}
body{font-family:Arial,sans-serif;font-size:10.5px;color:#000;background:#fff}
.outer{border:1px solid #aaa;width:100%}
.hdr{display:flex;align-items:center;padding:10px 14px;border-bottom:2px solid #aaa;gap:12px}
.logo-wrap{display:flex;align-items:center;gap:6px;min-width:120px}
.logo-a{font-size:32px;font-weight:900;color:#C85C1A;line-height:1}
.logo-txt{font-size:14px;font-weight:800;color:#C85C1A;letter-spacing:1px}
.co{flex:1;text-align:center}
.co-name{font-size:12.5px;font-weight:bold;margin-bottom:3px}
.co-addr{font-size:9.5px;color:#444;line-height:1.5}
table.emp{width:100%;border-collapse:collapse;border-bottom:1px solid #aaa}
table.emp td{padding:4px 8px;border:1px solid #ccc;font-size:10px;vertical-align:top}
table.emp td.lbl{font-weight:700;background:#f5f5f5;width:19%;white-space:nowrap;color:#222}
table.emp td.val{width:31%}
.earnings-section{display:table;width:100%;border-collapse:collapse;border-bottom:1px solid #aaa}
.col-half{display:table-cell;width:50%;vertical-align:top;border-right:1px solid #aaa}
.col-half:last-child{border-right:none}
.col-head{background:#e8e8e8;font-weight:bold;font-size:10.5px;padding:5px 10px;border-bottom:1px solid #aaa;display:table;width:100%}
.col-head span:last-child{float:right}
.row{display:table;width:100%;border-bottom:1px solid #eee;font-size:10px}
.row span{display:table-cell;padding:3.5px 10px}
.row span:last-child{text-align:right;width:35%}
.row.tot{background:#f0f0f0;font-weight:bold;border-top:1px solid #aaa;border-bottom:1px solid #aaa}
.net-row{display:table;width:100%;background:#fff3eb;border-bottom:1px solid #aaa}
.net-row span{display:table-cell;padding:7px 10px;font-weight:bold;font-size:11px}
.net-row span:last-child{text-align:right;color:#C85C1A;font-size:13px}
.foot{text-align:center;font-size:9px;color:#777;padding:6px;background:#fafafa}
</style></head><body>
<div class="outer">

<!-- HEADER -->
<div class="hdr">
  <div class="logo-wrap">
    <div class="logo-a">&#9651;</div>
    <div class="logo-txt">ARTELUS</div>
  </div>
  <div class="co">
    <div class="co-name">Artificial Learning Systems India Pvt Ltd</div>
    <div class="co-addr">16665/A, 14th Main Road, Sector 7, HSR Layout, Bengaluru, Karnataka-560102</div>
    <div class="co-addr">www.artelus.com</div>
  </div>
</div>

<!-- EMPLOYEE INFO -->
<table class="emp">
  <tr>
    <td class="lbl">Employee Name</td><td class="val">${s.employee_name ?? ''}</td>
    <td class="lbl">PAN</td><td class="val">${s.pan ?? '—'}</td>
  </tr>
  <tr>
    <td class="lbl">Employee ID</td><td class="val">${s.employee_code ?? '—'}</td>
    <td class="lbl">AADHAR</td><td class="val">${s.aadhar ?? '—'}</td>
  </tr>
  <tr>
    <td class="lbl">Designation</td><td class="val">${s.designation ?? '—'}</td>
    <td class="lbl">Date of Joining</td><td class="val">${s.date_of_joining ?? '—'}</td>
  </tr>
  <tr>
    <td class="lbl">Month</td><td class="val">${mon}</td>
    <td class="lbl">UAN</td><td class="val">${s.uan ?? '—'}</td>
  </tr>
  <tr>
    <td class="lbl" colspan="2"></td>
    <td class="lbl">Bank Name &amp; Branch</td><td class="val">${bankDisplay}</td>
  </tr>
  <tr>
    <td class="lbl" colspan="2"></td>
    <td class="lbl">Bank Account Number</td><td class="val">${s.account_number ?? '—'}</td>
  </tr>
  <tr>
    <td class="lbl" colspan="2"></td>
    <td class="lbl">IFSC Code</td><td class="val">${s.ifsc_code ?? '—'}</td>
  </tr>
</table>

<!-- EARNINGS & DEDUCTIONS -->
<div class="earnings-section">
  <div class="col-half">
    <div class="col-head"><span>Earnings</span><span>Amount</span></div>
    <div class="row"><span>Basic</span><span>&#8377; ${fmt(s.basic)}</span></div>
    <div class="row"><span>HRA</span><span>&#8377; ${fmt(s.hra)}</span></div>
    <div class="row"><span>Food Allowance</span><span>&#8377; ${fmt(s.food_allowance)}</span></div>
    <div class="row"><span>LTA</span><span>&#8377; ${fmt(s.lta)}</span></div>
    <div class="row"><span>Conveyance</span><span>&#8377; ${fmt(s.conveyance)}</span></div>
    <div class="row"><span>Special Allowance</span><span>&#8377; ${fmt(s.special_allowance)}</span></div>
    <div class="row tot"><span>Total Earnings</span><span>&#8377; ${fmt(totalE)}</span></div>
  </div>
  <div class="col-half">
    <div class="col-head"><span>Deductions</span><span>Amount</span></div>
    <div class="row"><span>Provident Fund</span><span>${fmt(s.provident_fund)}</span></div>
    <div class="row"><span>Professional Tax</span><span>${fmt(s.professional_tax)}</span></div>
    <div class="row"><span>Income Tax</span><span>${fmt(s.income_tax)}</span></div>
    <div class="row"><span>Advance / Loan</span><span>${fmt(s.advance_loan)}</span></div>
    <div class="row"><span>Other Deduction</span><span>${fmt(s.other_deduction)}</span></div>
    <div style="height:${Math.max(0,6-5)*22}px"></div>
    <div class="row tot"><span>Total Deductions</span><span>&#8377; ${fmt(totalD)}</span></div>
  </div>
</div>

<!-- NET PAY -->
<div class="net-row">
  <span>Net Pay for the Month</span>
  <span>&#8377; ${fmt(net)}</span>
</div>

<div class="foot">This is a system generated payslip and does not require signature</div>
</div>
<script>window.onload=function(){window.print()}</script>
</body></html>`
}

// ─────────────────────── sub-components ───────────────────────

function ClaimTimeline({ status }: { status: string }) {
  const idx = STATUS_STAGES.findIndex(s => s.key === status)
  return (
    <div className="flex items-center gap-0.5 mt-2">
      {STATUS_STAGES.map((stage, i) => (
        <div key={stage.key} className="flex items-center gap-0.5 flex-1 min-w-0">
          <span className={`text-[9px] font-semibold px-1.5 py-0.5 rounded-full border whitespace-nowrap ${
            i < idx ? 'bg-green-500/10 text-green-400 border-green-500/20' :
            i === idx ? 'bg-[#F47B35]/10 text-[#F47B35] border-[#F47B35]/30' :
            'bg-white/[0.03] text-gray-600 border-white/[0.07]'
          }`}>{stage.label}</span>
          {i < STATUS_STAGES.length - 1 && (
            <div className={`flex-1 h-px ${i < idx ? 'bg-green-500/30' : 'bg-white/[0.07]'}`} />
          )}
        </div>
      ))}
    </div>
  )
}

// ─────────────────────── page ───────────────────────

export default function FinancePage() {
  const now = new Date()
  const currentYear = now.getFullYear()
  const currentMonth = now.getMonth() + 1

  // Salary slips
  const [slipYear, setSlipYear] = useState(currentYear)
  const [selectedMonth, setSelectedMonth] = useState<number | null>(null)
  const [availableSlips, setAvailableSlips] = useState<SlipMeta[]>([])
  const [latestSlip, setLatestSlip] = useState<SlipData | null>(null)
  const [slipData, setSlipData] = useState<SlipData | null>(null)
  const [slipLoading, setSlipLoading] = useState(false)
  const [slipError, setSlipError] = useState<string | null>(null)
  const [fySummary, setFySummary] = useState<FYSummary | null>(null)

  // Form 16
  const [form16Docs, setForm16Docs] = useState<Form16Doc[]>([])

  // Reimbursements
  const [claims, setClaims] = useState<Reimbursement[]>([])
  const [claimModal, setClaimModal] = useState(false)
  const [claimForm, setClaimForm] = useState({ claim_type: 'Travel', amount: '', claim_date: '', description: '', bill_url: '' })
  const [claimSubmitting, setClaimSubmitting] = useState(false)
  const [claimError, setClaimError] = useState('')
  const [billFile, setBillFile] = useState<File | null>(null)
  const [billUploading, setBillUploading] = useState(false)
  const [billUploadError, setBillUploadError] = useState('')

  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    const section = params.get('section')
    const monthParam = parseInt(params.get('month') ?? '', 10)
    const yearParam = parseInt(params.get('year') ?? '', 10)

    api.get<SlipMeta[]>('/salary/my-slips').then(setAvailableSlips).catch(() => {})
    api.get<SlipData | null>('/salary/my-slips/latest').then(s => setLatestSlip(s)).catch(() => {})
    api.get<FYSummary>('/salary/fy-summary').then(setFySummary).catch(() => {})
    api.get<Reimbursement[]>('/reimbursements/my').then(setClaims).catch(() => {})
    api.get<Form16Doc[]>('/salary/form16').then(setForm16Docs).catch(() => {})

    if (section === 'salary' && monthParam && yearParam) {
      setSlipYear(yearParam)
      setSelectedMonth(monthParam)
      setSlipLoading(true)
      api.get<SlipData>(`/salary/my-slips/${yearParam}/${monthParam}`)
        .then(setSlipData).catch(e => setSlipError(e instanceof Error ? e.message : 'No salary slip available'))
        .finally(() => setSlipLoading(false))
      setTimeout(() => document.getElementById('salary-section')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 300)
    } else if (section === 'claims') {
      setTimeout(() => document.getElementById('claims-section')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 300)
    }
  }, [])

  const availableSet = new Set(availableSlips.map(s => `${s.year}-${s.month}`))

  function isDisabled(m: number) {
    return slipYear > currentYear || (slipYear === currentYear && m >= currentMonth)
  }

  async function handleMonthClick(m: number) {
    if (isDisabled(m)) return
    setSelectedMonth(m); setSlipData(null); setSlipError(null); setSlipLoading(true)
    try {
      const data = await api.get<SlipData>(`/salary/my-slips/${slipYear}/${m}`)
      setSlipData(data)
    } catch (e: unknown) {
      setSlipError(e instanceof Error ? e.message : 'No salary slip available')
    } finally { setSlipLoading(false) }
  }

  function handleSlipYearChange(delta: number) {
    setSlipYear(y => y + delta)
    setSelectedMonth(null); setSlipData(null); setSlipError(null)
  }

  function handleDownload() {
    if (!slipData) return
    const html = generateSlipHTML(slipData)
    const win = window.open('', '_blank', 'width=950,height=750')
    if (!win) {
      const blob = new Blob([html], { type: 'text/html' })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url; a.download = `salary-slip-${MONTHS_F[slipData.month-1]}-${slipData.year}.html`
      document.body.appendChild(a); a.click(); document.body.removeChild(a)
      URL.revokeObjectURL(url); return
    }
    win.document.write(html); win.document.close()
  }

  async function compressImage(file: File): Promise<File> {
    if (!file.type.startsWith('image/')) return file  // PDFs are not compressed
    return new Promise((resolve, reject) => {
      const img = new Image()
      const objUrl = URL.createObjectURL(file)
      img.onload = () => {
        URL.revokeObjectURL(objUrl)
        const MAX = 1920
        let { width, height } = img
        if (width > MAX || height > MAX) {
          if (width > height) { height = Math.round(height * MAX / width); width = MAX }
          else { width = Math.round(width * MAX / height); height = MAX }
        }
        const canvas = document.createElement('canvas')
        canvas.width = width; canvas.height = height
        canvas.getContext('2d')!.drawImage(img, 0, 0, width, height)
        canvas.toBlob(blob => {
          if (!blob) { reject(new Error('Compression failed')); return }
          resolve(new File([blob], file.name.replace(/\.[^.]+$/, '.jpg'), { type: 'image/jpeg' }))
        }, 'image/jpeg', 0.82)
      }
      img.onerror = reject
      img.src = objUrl
    })
  }

  async function handleBillFile(e: React.ChangeEvent<HTMLInputElement>) {
    const raw = e.target.files?.[0]
    if (!raw) return
    setBillFile(raw); setBillUploading(true); setBillUploadError('')
    try {
      const file = await compressImage(raw)
      const fd = new FormData(); fd.append('file', file)
      const token = sessionStorage.getItem('access_token')
      const res = await fetch('/api/v1/upload/bill', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: fd,
      })
      if (!res.ok) { const err = await res.json(); throw new Error(err.detail || 'Upload failed') }
      const { url } = await res.json()
      setClaimForm(f => ({ ...f, bill_url: url }))
    } catch (err: unknown) {
      setBillUploadError(err instanceof Error ? err.message : 'Upload failed')
      setBillFile(null)
    } finally { setBillUploading(false) }
  }

  function resetClaimModal() {
    setClaimModal(false); setClaimError(''); setBillFile(null); setBillUploadError('')
    setClaimForm({ claim_type: 'Travel', amount: '', claim_date: '', description: '', bill_url: '' })
  }

  async function handleClaimSubmit(e: React.FormEvent) {
    e.preventDefault(); setClaimError('')
    if (!claimForm.amount || parseFloat(claimForm.amount) <= 0) { setClaimError('Please enter a valid amount.'); return }
    if (!claimForm.claim_date) { setClaimError('Expense date is required.'); return }
    if (!claimForm.description.trim()) { setClaimError('Description is required.'); return }
    if (billUploading) { setClaimError('Please wait for the bill to finish uploading.'); return }
    if (!claimForm.bill_url) { setClaimError('Please upload a bill or receipt before submitting.'); return }
    setClaimSubmitting(true)
    try {
      const claim = await api.post<Reimbursement>('/reimbursements/', {
        claim_type: claimForm.claim_type,
        amount: parseFloat(claimForm.amount),
        claim_date: claimForm.claim_date,
        description: claimForm.description.trim(),
        bill_url: claimForm.bill_url,
      })
      setClaims(prev => [claim, ...prev])
      resetClaimModal()
    } catch (e: unknown) {
      setClaimError(e instanceof Error ? e.message : 'Failed to submit claim')
    } finally { setClaimSubmitting(false) }
  }

  const totalE = latestSlip
    ? latestSlip.basic + latestSlip.hra + latestSlip.food_allowance + latestSlip.lta + latestSlip.conveyance + latestSlip.special_allowance
    : 0
  const totalD = latestSlip
    ? latestSlip.provident_fund + latestSlip.professional_tax + latestSlip.income_tax + latestSlip.advance_loan + latestSlip.other_deduction
    : 0
  const slipTotalE = slipData
    ? slipData.basic + slipData.hra + slipData.food_allowance + slipData.lta + slipData.conveyance + slipData.special_allowance
    : 0
  const slipTotalD = slipData
    ? slipData.provident_fund + slipData.professional_tax + slipData.income_tax + slipData.advance_loan + slipData.other_deduction
    : 0

  const InputCls = 'w-full bg-white/[0.04] border border-white/[0.12] rounded-xl px-3 py-2 text-sm text-white placeholder-gray-700 outline-none focus:border-[#F47B35]/60 transition'

  return (
    <AppLayout title="Finance">
      <div className="max-w-5xl mx-auto px-4 md:px-8 py-6 space-y-5">

        {/* ── CTC Summary ──────────────────────────────── */}
        <div className="rounded-2xl border border-white/[0.07] p-5"
          style={{ background: 'linear-gradient(135deg, #1a1500 0%, #1e2d40 100%)' }}>
          <div className="flex items-center gap-2 mb-4">
            <DollarSign size={15} className="text-[#F47B35]" />
            <h3 className="font-bold text-transparent bg-clip-text bg-gradient-to-r from-[#F47B35] to-[#FF9A5C]">
              CTC Summary
            </h3>
            {latestSlip && (
              <span className="ml-2 text-[10px] text-gray-500">
                Based on {MONTHS_F[latestSlip.month - 1]} {latestSlip.year}
              </span>
            )}
          </div>
          {latestSlip ? (
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              {[
                { label: 'Annual CTC', value: inr(totalE * 12), sub: 'Gross × 12' },
                { label: 'Monthly In-hand', value: inr(totalE - totalD), sub: 'After deductions' },
                { label: 'Monthly Gross', value: inr(totalE), sub: 'Before deductions' },
                { label: 'Monthly Deductions', value: inr(totalD), sub: 'Tax + PF + PT' },
              ].map(item => (
                <div key={item.label} className="rounded-xl bg-white/[0.05] border border-white/[0.08] p-3">
                  <p className="text-[9px] text-gray-500 uppercase tracking-widest mb-1">{item.label}</p>
                  <p className="text-lg font-bold text-white">{item.value}</p>
                  <p className="text-[9px] text-gray-600 mt-0.5">{item.sub}</p>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-gray-600 text-xs py-2">Payroll not configured yet. CTC will appear once HR publishes a salary slip.</p>
          )}
        </div>

        {/* ── FY Tax Deduction Summary ──────────────────── */}
        {fySummary && fySummary.months_count > 0 && (
          <div className="rounded-2xl bg-[#111827] border border-white/[0.07] p-5">
            <div className="flex items-center gap-2 mb-4">
              <FileText size={14} className="text-[#F47B35]" />
              <h3 className="text-sm font-bold text-transparent bg-clip-text bg-gradient-to-r from-[#F47B35] to-[#FF9A5C]">
                Tax Deduction Summary
              </h3>
              <span className="ml-auto text-[10px] text-gray-500">
                FY {fySummary.fy_start_year}–{fySummary.fy_start_year + 1} · {fySummary.months_count} month{fySummary.months_count !== 1 ? 's' : ''}
              </span>
            </div>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              {[
                { label: 'Total Gross', value: inr(fySummary.total_gross), color: 'text-white' },
                { label: 'Income Tax', value: inr(fySummary.total_income_tax), color: 'text-red-400' },
                { label: 'PF Contribution', value: inr(fySummary.total_pf), color: 'text-yellow-400' },
                { label: 'Professional Tax', value: inr(fySummary.total_professional_tax), color: 'text-blue-400' },
              ].map(item => (
                <div key={item.label} className="rounded-xl bg-white/[0.04] border border-white/10 p-3">
                  <p className="text-[9px] text-gray-500 uppercase tracking-widest mb-1">{item.label}</p>
                  <p className={`text-sm font-bold ${item.color}`}>{item.value}</p>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ── Salary Slips ──────────────────────────────── */}
        <div id="salary-section" className="rounded-2xl bg-[#111827] border border-white/[0.07] p-5">
          <div className="flex items-center gap-2 mb-4">
            <FileText size={14} className="text-[#F47B35]" />
            <h3 className="text-sm font-bold text-transparent bg-clip-text bg-gradient-to-r from-[#F47B35] to-[#FF9A5C]">Salary Slips</h3>
          </div>

          {/* Year nav */}
          <div className="flex items-center justify-center gap-6 mb-4">
            <button onClick={() => handleSlipYearChange(-1)}
              className="w-8 h-8 rounded-lg bg-white/[0.05] border border-white/10 flex items-center justify-center text-gray-400 hover:text-white transition">
              <ChevronLeft size={16} />
            </button>
            <span className="text-white font-bold text-base w-12 text-center">{slipYear}</span>
            <button onClick={() => handleSlipYearChange(1)} disabled={slipYear >= currentYear}
              className="w-8 h-8 rounded-lg bg-white/[0.05] border border-white/10 flex items-center justify-center text-gray-400 hover:text-white transition disabled:opacity-30 disabled:cursor-not-allowed">
              <ChevronRight size={16} />
            </button>
          </div>

          {/* Month grid */}
          <div className="grid grid-cols-4 gap-2 mb-4">
            {MONTHS_S.map((m, i) => {
              const mn = i + 1
              const disabled = isDisabled(mn)
              const avail = availableSet.has(`${slipYear}-${mn}`)
              const selected = selectedMonth === mn
              return (
                <button key={m} disabled={disabled} onClick={() => handleMonthClick(mn)}
                  className={[
                    'relative rounded-xl py-2.5 text-xs font-semibold transition border',
                    disabled ? 'bg-white/[0.02] border-white/[0.05] text-gray-600 cursor-not-allowed'
                      : avail ? 'bg-[#F47B35]/10 border-[#F47B35]/30 text-[#F47B35] hover:bg-[#F47B35]/20 cursor-pointer'
                        : 'bg-white/[0.04] border-white/10 text-gray-400 hover:border-white/20 hover:text-white cursor-pointer',
                    selected ? 'ring-2 ring-[#F47B35] ring-offset-1 ring-offset-[#111827]' : '',
                  ].join(' ')}>
                  {m}
                  {avail && !selected && <span className="absolute top-1 right-1 w-1.5 h-1.5 rounded-full bg-[#F47B35]" />}
                </button>
              )
            })}
          </div>

          {/* Slip content */}
          {!selectedMonth && <p className="text-gray-600 text-xs text-center py-3">Select a month to view your salary slip.</p>}
          {selectedMonth && slipLoading && (
            <div className="flex items-center justify-center gap-2 py-5 text-gray-500 text-sm">
              <Loader2 size={16} className="animate-spin" /> Loading slip...
            </div>
          )}
          {selectedMonth && !slipLoading && slipError && (
            <p className="text-center py-3 text-gray-500 text-xs">
              {slipError === 'No salary slip found for this period'
                ? `No salary slip available for ${MONTHS_F[selectedMonth - 1]} ${slipYear}.`
                : slipError}
            </p>
          )}
          {selectedMonth && !slipLoading && slipData && (
            <div className="rounded-xl border border-white/[0.07] overflow-hidden">
              <div className="flex items-center justify-between px-4 py-3 border-b border-white/[0.07] bg-white/[0.02]">
                <div>
                  <p className="text-white font-bold text-sm">{MONTHS_F[slipData.month - 1]} {slipData.year}</p>
                  <p className="text-gray-500 text-xs mt-0.5">
                    {slipData.employee_name ?? ''}{slipData.designation ? ' · ' + slipData.designation : ''}{slipData.employee_code ? ' · ' + slipData.employee_code : ''}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  {slipData.pdf_url && (
                    <a href={slipData.pdf_url} target="_blank" rel="noopener noreferrer"
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-green-500/20 border border-green-500/30 text-green-300 text-xs font-bold hover:bg-green-500/30 transition">
                      <FileText size={13} /> Open PDF
                    </a>
                  )}
                  <button onClick={handleDownload}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-gradient-to-r from-[#F47B35] to-[#E8561E] text-white text-xs font-bold hover:from-[#FF9A5C] hover:to-[#F47B35] transition">
                    <Download size={13} /> Download
                  </button>
                </div>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-white/[0.07]">
                <div className="p-4">
                  <p className="text-[9px] font-bold text-gray-500 uppercase tracking-widest mb-3">Earnings</p>
                  {[['Basic', slipData.basic],['HRA', slipData.hra],['Food Allowance', slipData.food_allowance],['LTA', slipData.lta],['Conveyance', slipData.conveyance],['Special Allowance', slipData.special_allowance]].map(([l, v]) => (
                    <div key={l as string} className="flex justify-between py-1.5 border-b border-white/[0.05]">
                      <span className="text-xs text-gray-400">{l as string}</span>
                      <span className="text-xs text-white font-medium">{inr(v as number)}</span>
                    </div>
                  ))}
                  <div className="flex justify-between pt-2.5 mt-1">
                    <span className="text-xs font-bold text-white">Total Earnings</span>
                    <span className="text-xs font-bold text-[#F47B35]">{inr(slipTotalE)}</span>
                  </div>
                </div>
                <div className="p-4">
                  <p className="text-[9px] font-bold text-gray-500 uppercase tracking-widest mb-3">Deductions</p>
                  {[['Provident Fund', slipData.provident_fund],['Professional Tax', slipData.professional_tax],['Income Tax', slipData.income_tax],['Advance / Loan', slipData.advance_loan],['Other Deduction', slipData.other_deduction]].map(([l, v]) => (
                    <div key={l as string} className="flex justify-between py-1.5 border-b border-white/[0.05]">
                      <span className="text-xs text-gray-400">{l as string}</span>
                      <span className="text-xs text-white font-medium">{inr(v as number)}</span>
                    </div>
                  ))}
                  <div className="flex justify-between pt-2.5 mt-1">
                    <span className="text-xs font-bold text-white">Total Deductions</span>
                    <span className="text-xs font-bold text-red-400">{inr(slipTotalD)}</span>
                  </div>
                </div>
              </div>
              <div className="flex items-center justify-between px-4 py-3 bg-gradient-to-r from-[#F47B35]/10 to-transparent border-t border-[#F47B35]/20">
                <span className="text-sm font-bold text-white">Net Pay for the Month</span>
                <span className="text-lg font-bold text-[#F47B35]">{inr(slipTotalE - slipTotalD)}</span>
              </div>
            </div>
          )}
        </div>

        {/* ── Reimbursements + IT Filing ────────────────── */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">

          {/* Reimbursements */}
          <div id="claims-section" className="rounded-2xl bg-[#111827] border border-white/[0.07] p-5">
            <div className="flex items-center gap-2 mb-4">
              <Receipt size={14} className="text-[#F47B35]" />
              <h3 className="text-sm font-bold text-transparent bg-clip-text bg-gradient-to-r from-[#F47B35] to-[#FF9A5C]">Reimbursements</h3>
              <button onClick={() => setClaimModal(true)}
                className="ml-auto flex items-center gap-1 text-[10px] px-2.5 py-1 rounded-lg border border-[#F47B35]/30 text-[#F47B35] hover:bg-[#F47B35]/10 transition font-semibold">
                <Plus size={11} /> Claim
              </button>
            </div>
            <div className="space-y-3">
              {claims.length === 0 && <p className="text-gray-600 text-xs text-center py-4">No claims submitted yet.</p>}
              {claims.map(claim => (
                <div key={claim.id} className="p-3 rounded-xl bg-white/[0.04] border border-white/10">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex-1 min-w-0">
                      <p className="text-xs font-semibold text-white">{claim.claim_type}</p>
                      {claim.description && <p className="text-[10px] text-gray-500 mt-0.5 truncate">{claim.description}</p>}
                    </div>
                    <div className="text-right flex-shrink-0">
                      <p className="text-xs font-bold text-white">{inr(claim.amount)}</p>
                      <p className="text-[9px] text-gray-600 mt-0.5">{new Date(claim.claim_date).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}</p>
                    </div>
                  </div>
                  <ClaimTimeline status={claim.status} />
                </div>
              ))}
            </div>
          </div>

          {/* IT Filing */}
          <div className="rounded-2xl bg-[#111827] border border-white/[0.07] p-5">
            <div className="flex items-center gap-2 mb-4">
              <FileText size={14} className="text-[#F47B35]" />
              <h3 className="text-sm font-bold text-transparent bg-clip-text bg-gradient-to-r from-[#F47B35] to-[#FF9A5C]">IT Filing</h3>
            </div>
            {form16Docs.length === 0 ? (
              <div className="p-3 rounded-xl bg-blue-500/10 border border-blue-500/20 text-blue-400 text-xs">
                Form 16 will be uploaded by HR after year-end payroll processing.
              </div>
            ) : (
              <div className="space-y-2">
                {form16Docs.map(doc => (
                  <div key={doc.id} className="flex items-center gap-3 p-3 rounded-xl bg-white/[0.04] border border-white/10">
                    <FileText size={14} className="text-gray-500 flex-shrink-0" />
                    <div className="flex-1 min-w-0">
                      <p className="text-sm text-white font-medium">Form 16 — FY {doc.fy_year}</p>
                      {doc.original_filename && (
                        <p className="text-[10px] text-gray-500 truncate">{doc.original_filename}</p>
                      )}
                    </div>
                    <div className="flex gap-1.5">
                      <a href={doc.file_url} target="_blank" rel="noreferrer"
                        className="text-[10px] px-2 py-1 rounded-lg border border-blue-500/30 text-blue-400 hover:bg-blue-500/10 transition font-semibold">
                        Preview
                      </a>
                      <a href={doc.file_url} download={doc.original_filename || `Form16_FY${doc.fy_year}.pdf`}
                        className="text-[10px] px-2 py-1 rounded-lg border border-[#F47B35]/30 text-[#F47B35] hover:bg-[#F47B35]/10 transition font-semibold flex items-center gap-1">
                        <Download size={10} /> Download
                      </a>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* ── Health Scheme ─────────────────────────────── */}
        <div className="rounded-2xl bg-[#111827] border border-white/[0.07] p-5">
          <div className="flex items-center gap-2 mb-4">
            <Shield size={14} className="text-[#F47B35]" />
            <h3 className="text-sm font-bold text-transparent bg-clip-text bg-gradient-to-r from-[#F47B35] to-[#FF9A5C]">Health Scheme</h3>
          </div>
          <div className="flex items-center gap-5 p-4 rounded-xl bg-white/[0.04] border border-white/10 max-w-sm">
            <div className="text-3xl">🏥</div>
            <div className="flex-1">
              <p className="text-sm font-semibold text-white mb-0.5">Medical Insurance</p>
              <p className="text-[10px] text-gray-500 mb-2">Facility starting soon</p>
              <span className="inline-flex text-[11px] px-3 py-1 rounded-lg border border-[#F47B35]/30 bg-[#F47B35]/10 text-[#F47B35] font-semibold">
                Coming Soon
              </span>
            </div>
          </div>
          <p className="text-[10px] text-gray-600 mt-3">The company medical insurance facility will be started very soon.</p>
        </div>

      </div>

      {/* ── Claim Modal ───────────────────────────────── */}
      {claimModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl bg-[#111827] border border-white/[0.1] shadow-2xl">
            <div className="flex items-center justify-between px-5 py-4 border-b border-white/[0.07]">
              <h3 className="font-bold text-white">Submit Expense Claim</h3>
              <button onClick={resetClaimModal} className="text-gray-500 hover:text-white transition">
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleClaimSubmit} className="p-5 space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10px] font-bold tracking-widest uppercase text-gray-500 mb-1.5">Claim Type <span className="text-red-400">*</span></label>
                  <select value={claimForm.claim_type} onChange={e => setClaimForm(f => ({ ...f, claim_type: e.target.value }))}
                    className="w-full bg-[#111827] border border-white/[0.12] rounded-xl px-3 py-2.5 text-sm text-white outline-none focus:border-[#F47B35]/60 transition [color-scheme:dark]">
                    {CLAIM_TYPES.map(t => <option key={t} value={t} className="bg-[#111827] text-white">{t}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] font-bold tracking-widest uppercase text-gray-500 mb-1.5">Amount (₹) <span className="text-red-400">*</span></label>
                  <input type="number" min="1" step="0.01" value={claimForm.amount}
                    onChange={e => setClaimForm(f => ({ ...f, amount: e.target.value }))}
                    placeholder="0.00" className={InputCls} />
                </div>
              </div>
              <div>
                <label className="block text-[10px] font-bold tracking-widest uppercase text-gray-500 mb-1.5">Expense Date <span className="text-red-400">*</span></label>
                <input type="date" value={claimForm.claim_date}
                  onChange={e => setClaimForm(f => ({ ...f, claim_date: e.target.value }))}
                  className={`${InputCls} [color-scheme:dark]`} />
              </div>
              <div>
                <label className="block text-[10px] font-bold tracking-widest uppercase text-gray-500 mb-1.5">Description <span className="text-red-400">*</span></label>
                <textarea value={claimForm.description}
                  onChange={e => setClaimForm(f => ({ ...f, description: e.target.value }))}
                  placeholder="Brief description of the expense..." rows={2}
                  className={`${InputCls} resize-none`} />
              </div>
              <div>
                <label className="block text-[10px] font-bold tracking-widest uppercase text-gray-500 mb-1.5">Bill / Receipt <span className="text-red-400">*</span></label>
                {!billFile ? (
                  <label className={`flex flex-col items-center justify-center gap-2 w-full py-5 rounded-xl border-2 border-dashed cursor-pointer transition ${claimError && !claimForm.bill_url ? 'border-red-500/50 text-red-400 hover:border-red-400/70' : 'border-white/20 text-gray-500 hover:border-[#F47B35]/50 hover:text-[#F47B35]'}`}>
                    <Upload size={20} />
                    <span className="text-xs font-medium">Click to upload PDF, JPG or PNG</span>
                    <span className="text-[10px] text-gray-600">Max 3 MB</span>
                    <input type="file" accept=".pdf,.jpg,.jpeg,.png" className="hidden" onChange={handleBillFile} />
                  </label>
                ) : (
                  <div className={`flex items-center gap-3 px-4 py-3 rounded-xl border ${billUploading ? 'border-[#F47B35]/30 bg-[#F47B35]/5' : claimForm.bill_url ? 'border-green-500/30 bg-green-500/5' : 'border-red-500/30 bg-red-500/5'}`}>
                    <Paperclip size={14} className={billUploading ? 'text-[#F47B35]' : claimForm.bill_url ? 'text-green-400' : 'text-red-400'} />
                    <div className="flex-1 min-w-0">
                      <p className="text-xs text-white font-medium truncate">{billFile.name}</p>
                      <p className="text-[10px] mt-0.5">
                        {billUploading && <span className="text-[#F47B35]">Uploading…</span>}
                        {!billUploading && claimForm.bill_url && <span className="text-green-400">Uploaded successfully</span>}
                        {!billUploading && !claimForm.bill_url && <span className="text-red-400">{billUploadError || 'Upload failed'}</span>}
                      </p>
                    </div>
                    {billUploading
                      ? <Loader2 size={14} className="animate-spin text-[#F47B35] flex-shrink-0" />
                      : <button type="button" onClick={() => { setBillFile(null); setBillUploadError(''); setClaimForm(f => ({ ...f, bill_url: '' })) }} className="text-gray-500 hover:text-white transition flex-shrink-0"><X size={14} /></button>
                    }
                  </div>
                )}
                {billUploadError && !billFile && <p className="text-red-400 text-[10px] mt-1">{billUploadError}</p>}
              </div>
              {claimError && <p className="text-red-400 text-xs">{claimError}</p>}
              <div className="flex gap-2 pt-1">
                <button type="submit" disabled={claimSubmitting}
                  className="flex-1 flex items-center justify-center gap-2 py-2.5 rounded-xl bg-gradient-to-r from-[#F47B35] to-[#E8561E] text-white text-sm font-bold hover:from-[#FF9A5C] hover:to-[#F47B35] transition disabled:opacity-50">
                  {claimSubmitting ? <Loader2 size={15} className="animate-spin" /> : <Receipt size={15} />}
                  {claimSubmitting ? 'Submitting…' : 'Submit Claim'}
                </button>
                <button type="button" onClick={resetClaimModal}
                  className="px-4 py-2.5 rounded-xl border border-white/10 text-gray-400 text-sm hover:text-white transition">
                  Cancel
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </AppLayout>
  )
}
