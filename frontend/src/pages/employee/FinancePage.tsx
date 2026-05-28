import { useState, useEffect } from 'react'
import {
  DollarSign, FileText, Shield, Download,
  ChevronLeft, ChevronRight, Loader2, CreditCard,
  Pencil, X, Save, CheckCircle, Plus, Receipt, Upload, Paperclip,
} from 'lucide-react'
import AppLayout from '../../components/AppLayout'
import { api } from '../../utils/api'
import type { EmployeeProfile, Reimbursement } from '../../types'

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
}
interface FYSummary {
  fy_start_year: number; months_count: number
  total_gross: number; total_income_tax: number
  total_pf: number; total_professional_tax: number
}

// ─────────────────────── helpers ───────────────────────

const MONTHS_S = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec']
const MONTHS_F = ['January','February','March','April','May','June','July','August','September','October','November','December']
const CLAIM_TYPES = ['Travel','Meal','Medical','Internet','Other']
const STATUS_STAGES = [
  { key: 'submitted', label: 'Submitted' },
  { key: 'manager_approved', label: 'Manager' },
  { key: 'finance_approved', label: 'Finance' },
  { key: 'paid', label: 'Paid' },
]

function inr(n: number) {
  return '₹ ' + n.toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 0 })
}

function maskAccount(acc: string | null): string {
  if (!acc) return '—'
  if (acc.length <= 4) return acc
  return 'XXXX XXXX ' + acc.slice(-4)
}

function generateSlipHTML(s: SlipData): string {
  const totalE = s.basic + s.hra + s.food_allowance + s.lta + s.conveyance + s.special_allowance
  const totalD = s.provident_fund + s.professional_tax + s.income_tax + s.advance_loan + s.other_deduction
  const net = totalE - totalD
  const fmt = (n: number) => n.toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 0 })
  const mon = `${MONTHS_S[s.month - 1]}-${String(s.year).slice(2)}`

  return `<!DOCTYPE html><html><head><meta charset="UTF-8"><title>Salary Slip ${MONTHS_F[s.month-1]} ${s.year}</title>
<style>
@page{size:A4;margin:15mm}
*{box-sizing:border-box;margin:0;padding:0}
body{font-family:Arial,sans-serif;font-size:11px;color:#000;background:#fff}
.outer{border:1px solid #bbb}
.hdr{display:flex;align-items:center;gap:16px;padding:10px 14px;border-bottom:1px solid #bbb}
.logo{font-size:28px;font-weight:900;color:#C85C1A;letter-spacing:-1px}
.logo span{font-size:15px;font-weight:700}
.co{flex:1;text-align:center}
.co-name{font-size:13px;font-weight:bold}
.co-addr{font-size:10px;color:#444;margin-top:2px}
table.emp{width:100%;border-collapse:collapse;border-bottom:1px solid #bbb}
table.emp td{padding:4px 10px;border:1px solid #ddd;font-size:10.5px;vertical-align:middle}
table.emp td.lbl{font-weight:600;color:#333;background:#fafafa;width:18%}
.es{display:flex}
.ec{flex:1}
.ec+.ec{border-left:1px solid #bbb}
.eh{background:#f4f4f4;font-weight:bold;font-size:11px;padding:5px 10px;border-bottom:1px solid #ccc}
.er{display:flex;justify-content:space-between;padding:3.5px 10px;border-bottom:1px solid #eee;font-size:10.5px}
.er.tot{background:#f9f9f9;font-weight:bold;border-top:1px solid #bbb;border-bottom:none}
.net{display:flex;justify-content:space-between;padding:7px 10px;background:#fff7f0;border-top:1px solid #e0a070;font-weight:bold}
.net-v{color:#C85C1A;font-size:13px}
.foot{text-align:center;font-size:9.5px;color:#777;padding:7px;border-top:1px solid #ddd}
</style></head><body>
<div class="outer">
<div class="hdr">
  <div class="logo">A<span>RTELUS</span></div>
  <div class="co">
    <div class="co-name">Artificial Learning Systems India Pvt Ltd</div>
    <div class="co-addr">16665/A, 14th Main Road, Sector 7, HSR Layout, Bengaluru, Karnataka-560102</div>
    <div class="co-addr">www.artelus.com</div>
  </div>
</div>
<table class="emp">
  <tr><td class="lbl">Employee Name</td><td>${s.employee_name??''}</td><td class="lbl">PAN</td><td>${s.pan??'0'}</td></tr>
  <tr><td class="lbl">Employee ID</td><td>${s.employee_code??''}</td><td class="lbl">AADHAR</td><td>${s.aadhar??'0'}</td></tr>
  <tr><td class="lbl">Designation</td><td>${s.designation??''}</td><td class="lbl">Date of Joining</td><td>${s.date_of_joining??''}</td></tr>
  <tr><td class="lbl">Month</td><td>${mon}</td><td class="lbl">UAN</td><td>${s.uan??''}</td></tr>
  <tr><td class="lbl" colspan="2">&nbsp;</td><td class="lbl">Bank Name &amp; Branch</td><td>${s.bank_name??''}${s.branch_name?' – '+s.branch_name:''}</td></tr>
  <tr><td class="lbl" colspan="2">&nbsp;</td><td class="lbl">Bank Account Number</td><td>${s.account_number??''}</td></tr>
  <tr><td class="lbl" colspan="2">&nbsp;</td><td class="lbl">IFSC Code</td><td>${s.ifsc_code??''}</td></tr>
</table>
<div class="es">
  <div class="ec">
    <div class="eh">Earnings &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp; Amount</div>
    <div class="er"><span>Basic</span><span>&#8377; ${fmt(s.basic)}</span></div>
    <div class="er"><span>HRA</span><span>&#8377; ${fmt(s.hra)}</span></div>
    <div class="er"><span>Food Allowance</span><span>&#8377; ${fmt(s.food_allowance)}</span></div>
    <div class="er"><span>LTA</span><span>&#8377; ${fmt(s.lta)}</span></div>
    <div class="er"><span>Conveyance</span><span>&#8377; ${fmt(s.conveyance)}</span></div>
    <div class="er"><span>Special Allowance</span><span>&#8377; ${fmt(s.special_allowance)}</span></div>
    <div class="er tot"><span>Total Earnings</span><span>&#8377; ${fmt(totalE)}</span></div>
  </div>
  <div class="ec">
    <div class="eh">Deductions &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp; Amount</div>
    <div class="er"><span>Provident Fund</span><span>${fmt(s.provident_fund)}</span></div>
    <div class="er"><span>Professional Tax</span><span>${fmt(s.professional_tax)}</span></div>
    <div class="er"><span>Income Tax</span><span>${fmt(s.income_tax)}</span></div>
    <div class="er"><span>Advance / Loan</span><span>${fmt(s.advance_loan)}</span></div>
    <div class="er"><span>Other Deduction</span><span>${fmt(s.other_deduction)}</span></div>
    <div style="flex:1;border-bottom:1px solid #eee"></div>
    <div class="er tot"><span>Total Deductions</span><span>&#8377; ${fmt(totalD)}</span></div>
  </div>
</div>
<div class="net"><span style="font-size:12px">Net Pay for the Month</span><span class="net-v">&#8377; ${fmt(net)}</span></div>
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

  // Bank details
  const [profile, setProfile] = useState<EmployeeProfile | null>(null)
  const [bankEdit, setBankEdit] = useState(false)
  const [bankForm, setBankForm] = useState({ account_holder_name: '', bank_name: '', branch_name: '', account_number: '', ifsc_code: '', upi_id: '' })
  const [bankSaving, setBankSaving] = useState(false)
  const [bankSaved, setBankSaved] = useState(false)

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
    api.get<SlipMeta[]>('/salary/my-slips').then(setAvailableSlips).catch(() => {})
    api.get<SlipData | null>('/salary/my-slips/latest').then(s => setLatestSlip(s)).catch(() => {})
    api.get<FYSummary>('/salary/fy-summary').then(setFySummary).catch(() => {})
    api.get<EmployeeProfile>('/profile/me').then(p => {
      setProfile(p)
      setBankForm({
        account_holder_name: p.account_holder_name ?? '',
        bank_name: p.bank_name ?? '',
        branch_name: p.branch_name ?? '',
        account_number: p.account_number ?? '',
        ifsc_code: p.ifsc_code ?? '',
        upi_id: p.upi_id ?? '',
      })
    }).catch(() => {})
    api.get<Reimbursement[]>('/reimbursements/my').then(setClaims).catch(() => {})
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

  async function handleBankSave() {
    setBankSaving(true)
    try {
      const updated = await api.put<EmployeeProfile>('/profile/me', bankForm)
      setProfile(updated); setBankSaved(true); setBankEdit(false)
      setTimeout(() => setBankSaved(false), 3000)
    } catch { /* silent */ } finally { setBankSaving(false) }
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
      const token = localStorage.getItem('access_token')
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
    if (!claimForm.amount || !claimForm.claim_date) { setClaimError('Amount and date are required'); return }
    if (billUploading) { setClaimError('Please wait for the bill to finish uploading'); return }
    setClaimSubmitting(true)
    try {
      const claim = await api.post<Reimbursement>('/reimbursements/', {
        claim_type: claimForm.claim_type,
        amount: parseFloat(claimForm.amount),
        claim_date: claimForm.claim_date,
        description: claimForm.description || null,
        bill_url: claimForm.bill_url || null,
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
        <div className="rounded-2xl bg-[#111827] border border-white/[0.07] p-5">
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
                <button onClick={handleDownload}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-gradient-to-r from-[#F47B35] to-[#E8561E] text-white text-xs font-bold hover:from-[#FF9A5C] hover:to-[#F47B35] transition">
                  <Download size={13} /> Download PDF
                </button>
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
          <div className="rounded-2xl bg-[#111827] border border-white/[0.07] p-5">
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
            <div className="space-y-2">
              {[
                { label: 'Form 16 FY 2025-26', status: 'pending' },
                { label: 'Form 16 FY 2024-25', status: 'available' },
              ].map(item => (
                <div key={item.label} className="flex items-center gap-3 p-3 rounded-xl bg-white/[0.04] border border-white/10">
                  <FileText size={14} className="text-gray-500 flex-shrink-0" />
                  <span className="flex-1 text-sm text-white">{item.label}</span>
                  {item.status === 'available' ? (
                    <div className="flex gap-1.5">
                      <button
                        onClick={() => alert('Form 16 will be available after year-end payroll processing.')}
                        className="text-[10px] px-2 py-1 rounded-lg border border-blue-500/30 text-blue-400 hover:bg-blue-500/10 transition font-semibold">
                        Preview
                      </button>
                      <button
                        onClick={() => alert('Form 16 will be available after year-end payroll processing.')}
                        className="text-[10px] px-2 py-1 rounded-lg border border-[#F47B35]/30 text-[#F47B35] hover:bg-[#F47B35]/10 transition font-semibold">
                        Download
                      </button>
                    </div>
                  ) : (
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full border bg-yellow-500/10 text-yellow-400 border-yellow-500/20">Pending</span>
                  )}
                </div>
              ))}
            </div>
            <div className="mt-4 p-3 rounded-xl bg-blue-500/10 border border-blue-500/20 text-blue-400 text-xs">
              Form 16 is generated after year-end payroll processing.
            </div>
          </div>
        </div>

        {/* ── Bank Account Details ──────────────────────── */}
        <div className="rounded-2xl bg-[#111827] border border-white/[0.07] p-5">
          <div className="flex items-center gap-2 mb-4">
            <CreditCard size={14} className="text-[#F47B35]" />
            <h3 className="text-sm font-bold text-transparent bg-clip-text bg-gradient-to-r from-[#F47B35] to-[#FF9A5C]">Bank Account Details</h3>
            {!bankEdit && (
              <button onClick={() => setBankEdit(true)}
                className="ml-auto flex items-center gap-1 text-[10px] px-2.5 py-1 rounded-lg border border-white/20 text-gray-400 hover:text-white hover:border-white/30 transition font-semibold">
                <Pencil size={11} /> Edit
              </button>
            )}
            {bankSaved && <span className="ml-auto flex items-center gap-1 text-[10px] text-green-400"><CheckCircle size={11} /> Saved</span>}
          </div>

          {bankEdit ? (
            <div className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-[10px] font-bold tracking-widest uppercase text-gray-500 mb-1">Account Holder Name</label>
                  <input value={bankForm.account_holder_name} onChange={e => setBankForm(f => ({ ...f, account_holder_name: e.target.value }))}
                    placeholder="As per bank records" className={InputCls} />
                </div>
                <div>
                  <label className="block text-[10px] font-bold tracking-widest uppercase text-gray-500 mb-1">Bank Name</label>
                  <input value={bankForm.bank_name} onChange={e => setBankForm(f => ({ ...f, bank_name: e.target.value }))}
                    placeholder="e.g. HDFC Bank" className={InputCls} />
                </div>
                <div>
                  <label className="block text-[10px] font-bold tracking-widest uppercase text-gray-500 mb-1">Branch Name</label>
                  <input value={bankForm.branch_name} onChange={e => setBankForm(f => ({ ...f, branch_name: e.target.value }))}
                    placeholder="e.g. HSR Layout" className={InputCls} />
                </div>
                <div>
                  <label className="block text-[10px] font-bold tracking-widest uppercase text-gray-500 mb-1">Account Number</label>
                  <input value={bankForm.account_number} onChange={e => setBankForm(f => ({ ...f, account_number: e.target.value }))}
                    placeholder="Enter account number" className={InputCls} />
                </div>
                <div>
                  <label className="block text-[10px] font-bold tracking-widest uppercase text-gray-500 mb-1">IFSC Code</label>
                  <input value={bankForm.ifsc_code} onChange={e => setBankForm(f => ({ ...f, ifsc_code: e.target.value }))}
                    placeholder="e.g. HDFC0001234" className={InputCls} />
                </div>
                <div>
                  <label className="block text-[10px] font-bold tracking-widest uppercase text-gray-500 mb-1">UPI ID</label>
                  <input value={bankForm.upi_id} onChange={e => setBankForm(f => ({ ...f, upi_id: e.target.value }))}
                    placeholder="e.g. name@upi" className={InputCls} />
                </div>
              </div>
              <div className="flex gap-2 pt-1">
                <button onClick={handleBankSave} disabled={bankSaving}
                  className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-gradient-to-r from-[#F47B35] to-[#E8561E] text-white text-xs font-bold disabled:opacity-50 transition">
                  {bankSaving ? <Loader2 size={12} className="animate-spin" /> : <Save size={12} />}
                  {bankSaving ? 'Saving…' : 'Save Details'}
                </button>
                <button onClick={() => setBankEdit(false)}
                  className="flex items-center gap-1.5 px-3 py-2 rounded-lg border border-white/10 text-gray-400 text-xs hover:text-white transition">
                  <X size={12} /> Cancel
                </button>
              </div>
              <p className="text-[10px] text-yellow-400/70">
                ⚠ Bank details are used for salary processing. Ensure accuracy.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
              {[
                { label: 'Account Holder', value: profile?.account_holder_name },
                { label: 'Bank', value: profile?.bank_name ? `${profile.bank_name}${profile.branch_name ? ' – ' + profile.branch_name : ''}` : null },
                { label: 'Account Number', value: maskAccount(profile?.account_number ?? null), mono: true },
                { label: 'IFSC Code', value: profile?.ifsc_code, mono: true },
                { label: 'UPI ID', value: profile?.upi_id },
              ].map(item => (
                <div key={item.label} className="rounded-xl bg-white/[0.04] border border-white/10 px-4 py-3">
                  <p className="text-[9px] text-gray-500 uppercase tracking-widest mb-1">{item.label}</p>
                  <p className={`text-sm ${item.value ? 'text-white' : 'text-gray-700'} ${item.mono ? 'font-mono' : 'font-medium'}`}>
                    {item.value || '—'}
                  </p>
                </div>
              ))}
            </div>
          )}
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
              <p className="text-[10px] text-gray-500 mb-2">Not Enrolled</p>
              <button className="text-[11px] px-3 py-1 rounded-lg border border-[#F47B35]/30 text-[#F47B35] hover:bg-[#F47B35]/10 transition font-semibold">
                Enroll
              </button>
            </div>
          </div>
          <p className="text-[10px] text-gray-600 mt-3">Contact HR to enroll in the company medical insurance plan.</p>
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
                  <label className="block text-[10px] font-bold tracking-widest uppercase text-gray-500 mb-1.5">Claim Type</label>
                  <select value={claimForm.claim_type} onChange={e => setClaimForm(f => ({ ...f, claim_type: e.target.value }))}
                    className="w-full bg-[#111827] border border-white/[0.12] rounded-xl px-3 py-2.5 text-sm text-white outline-none focus:border-[#F47B35]/60 transition [color-scheme:dark]">
                    {CLAIM_TYPES.map(t => <option key={t} value={t} className="bg-[#111827] text-white">{t}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] font-bold tracking-widest uppercase text-gray-500 mb-1.5">Amount (₹)</label>
                  <input type="number" min="1" step="0.01" value={claimForm.amount}
                    onChange={e => setClaimForm(f => ({ ...f, amount: e.target.value }))}
                    placeholder="0.00" className={InputCls} required />
                </div>
              </div>
              <div>
                <label className="block text-[10px] font-bold tracking-widest uppercase text-gray-500 mb-1.5">Expense Date</label>
                <input type="date" value={claimForm.claim_date}
                  onChange={e => setClaimForm(f => ({ ...f, claim_date: e.target.value }))}
                  className={`${InputCls} [color-scheme:dark]`} required />
              </div>
              <div>
                <label className="block text-[10px] font-bold tracking-widest uppercase text-gray-500 mb-1.5">Description</label>
                <textarea value={claimForm.description}
                  onChange={e => setClaimForm(f => ({ ...f, description: e.target.value }))}
                  placeholder="Brief description of the expense..." rows={2}
                  className={`${InputCls} resize-none`} />
              </div>
              <div>
                <label className="block text-[10px] font-bold tracking-widest uppercase text-gray-500 mb-1.5">Bill / Receipt</label>
                {!billFile ? (
                  <label className="flex flex-col items-center justify-center gap-2 w-full py-5 rounded-xl border-2 border-dashed border-white/20 text-gray-500 hover:border-[#F47B35]/50 hover:text-[#F47B35] cursor-pointer transition">
                    <Upload size={20} />
                    <span className="text-xs font-medium">Click to upload PDF, JPG or PNG</span>
                    <span className="text-[10px] text-gray-600">Max 10 MB</span>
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
