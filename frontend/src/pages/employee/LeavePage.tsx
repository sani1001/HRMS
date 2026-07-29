import { useState, useEffect, useRef } from 'react'
import { Calendar, Plus, Clock, X, Shield, ChevronLeft, ChevronRight, Lock, Upload, FileText } from 'lucide-react'
import AppLayout from '../../components/AppLayout'
import { api, captureRefreshedToken } from '../../utils/api'
import { useAuth } from '../../context/AuthContext'

interface LeaveRecord {
  id: number
  leave_type: string
  start_date: string
  end_date: string
  reason: string | null
  status: string
  days: number
  is_half_day?: boolean
  half_day_session?: string | null
}

interface LeaveBalance {
  year: number
  casual_total: number
  casual_used: number
  casual_remaining: number
  sick_total: number
  sick_used: number
  sick_remaining: number
  paid_total: number
  paid_used: number
  paid_remaining: number
  paid_carry_forward: number
  floating_total: number
  floating_used: number
  floating_remaining: number
  comp_off_total: number
  comp_off_used: number
  comp_off_remaining: number
  maternity_total: number
  maternity_used: number
  maternity_remaining: number
  paternity_total: number
  paternity_used: number
  paternity_remaining: number
}

const LEAVE_TYPES = ['casual', 'sick', 'earned', 'floating', 'comp_off', 'lop', 'maternity', 'paternity', 'work_from_home', 'office_tour', 'other']
const HALF_DAY_ELIGIBLE_TYPES = new Set(['casual', 'sick', 'earned', 'comp_off', 'lop', 'other'])
const EARNED_LEAVE_ANNUAL_QUOTA = 12   // matches PAID_LEAVE_TOTAL in backend leave_service.py
const FLOATING_MIN_NOTICE_DAYS = 14    // matches FLOATING_HOLIDAY_MIN_NOTICE_DAYS in backend leave_service.py

function formatLeaveType(type: string): string {
  if (type === 'lop') return 'LOP'
  if (type === 'wfh' || type === 'work_from_home') return 'Work From Home'
  if (type === 'office_tour') return 'Sales Field Work'
  if (type === 'floating') return 'Floating Holiday'
  return type.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase())
}

const BALANCE_LEAVE_TYPES = ['casual', 'sick', 'earned', 'paid', 'floating', 'comp_off']

interface HolidayEntry { id: number; name: string; date: string; type: string; is_floating: boolean }

const STATUS_STYLES: Record<string, string> = {
  approved:    'text-green-400 bg-green-500/10 border-green-500/20',
  rejected:    'text-red-400 bg-red-500/10 border-red-500/20',
  pending:     'text-yellow-400 bg-yellow-500/10 border-yellow-500/20',
  pm_approved: 'text-blue-400 bg-blue-500/10 border-blue-500/20',
  pm_rejected: 'text-red-400 bg-red-500/10 border-red-500/20',
}

const STATUS_LABEL: Record<string, string> = {
  approved:    'Approved',
  rejected:    'Rejected',
  pending:     'Pending',
  pm_approved: 'PM Approved',
  pm_rejected: 'Rejected by PM',
}

const MONTH_NAMES = ['January','February','March','April','May','June','July','August','September','October','November','December']
const DAY_HEADERS = ['Mo','Tu','We','Th','Fr','Sa','Su']

function MiniCalendar({ selected, onChange, blocked = new Set<string>(), maxDays }: {
  selected: Set<string>
  onChange: (d: Set<string>) => void
  blocked?: Set<string>
  maxDays?: number
}) {
  const [view, setView] = useState(() => { const n = new Date(); return { year: n.getFullYear(), month: n.getMonth() } })
  const { year, month } = view

  const firstDow = (new Date(year, month, 1).getDay() + 6) % 7  // Mon=0
  const daysInMonth = new Date(year, month + 1, 0).getDate()

  const cells: (Date | null)[] = []
  for (let i = 0; i < firstDow; i++) cells.push(null)
  for (let d = 1; d <= daysInMonth; d++) cells.push(new Date(year, month, d))

  const todayStr = (() => { const n = new Date(); return `${n.getFullYear()}-${String(n.getMonth()+1).padStart(2,'0')}-${String(n.getDate()).padStart(2,'0')}` })()
  const atLimit = maxDays !== undefined && selected.size >= maxDays

  const toggle = (d: Date) => {
    const dow = d.getDay()
    if (dow === 0 || dow === 6) return
    const key = `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`
    if (key < todayStr) return
    if (blocked.has(key)) return
    const next = new Set(selected)
    if (next.has(key)) {
      next.delete(key)
    } else {
      if (atLimit) return   // already at max — block adding more
      next.add(key)
    }
    onChange(next)
  }

  return (
    <div className="bg-white/[0.03] border border-white/10 rounded-xl p-3">
      <div className="flex items-center justify-between mb-3">
        <button type="button"
          disabled={year === new Date().getFullYear() && month === new Date().getMonth()}
          onClick={() => setView(v => { const d = new Date(v.year, v.month - 1, 1); return { year: d.getFullYear(), month: d.getMonth() } })}
          className="p-1 rounded-lg hover:bg-white/10 text-gray-400 hover:text-white transition disabled:opacity-20 disabled:cursor-not-allowed">
          <ChevronLeft size={14} />
        </button>
        <span className="text-sm font-semibold text-white">{MONTH_NAMES[month]} {year}</span>
        <button type="button" onClick={() => setView(v => { const d = new Date(v.year, v.month + 1, 1); return { year: d.getFullYear(), month: d.getMonth() } })}
          className="p-1 rounded-lg hover:bg-white/10 text-gray-400 hover:text-white transition">
          <ChevronRight size={14} />
        </button>
      </div>
      {maxDays && (
        <div className={`mb-2 text-center text-[10px] font-semibold px-2 py-1 rounded-lg ${atLimit ? 'bg-orange-500/20 text-orange-400' : 'text-gray-500'}`}>
          {selected.size} / {maxDays} days max
        </div>
      )}
      <div className="grid grid-cols-7 gap-0.5">
        {DAY_HEADERS.map(h => (
          <div key={h} className={`text-center text-[10px] font-bold pb-1.5 ${h === 'Sa' || h === 'Su' ? 'text-gray-700' : 'text-gray-500'}`}>{h}</div>
        ))}
        {cells.map((d, i) => {
          if (!d) return <div key={`e${i}`} />
          const dow = d.getDay()
          const isWeekend = dow === 0 || dow === 6
          const key = `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`
          const isPast = key < todayStr
          const isBlocked = blocked.has(key)
          const isSelected = selected.has(key)
          const isLimitBlocked = atLimit && !isSelected
          const isDisabled = isWeekend || isPast || isBlocked || isLimitBlocked
          return (
            <button key={key} type="button" onClick={() => toggle(d)} disabled={isDisabled}
              title={isBlocked ? 'Leave already applied for this day' : isLimitBlocked ? `Max ${maxDays} days allowed` : undefined}
              className={`aspect-square flex items-center justify-center text-xs rounded-lg transition ${
                isWeekend || isPast ? 'text-gray-700 cursor-not-allowed' :
                isBlocked ? 'bg-amber-500/20 text-amber-500 cursor-not-allowed font-semibold' :
                isSelected ? 'bg-[#F47B35] text-white font-bold shadow-[0_0_8px_rgba(244,123,53,0.4)]' :
                isLimitBlocked ? 'text-gray-700 cursor-not-allowed' :
                'text-gray-300 hover:bg-white/10 hover:text-white'
              }`}>
              {d.getDate()}
            </button>
          )
        })}
      </div>
      {selected.size > 0 && (
        <div className="mt-2 flex items-center justify-between">
          <span className="text-[10px] text-gray-500">{selected.size} working day{selected.size !== 1 ? 's' : ''} selected</span>
          <button type="button" onClick={() => onChange(new Set())} className="text-[10px] text-red-400 hover:text-red-300 transition">Clear</button>
        </div>
      )}
    </div>
  )
}

function todayStr(): string {
  const n = new Date()
  return `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, '0')}-${String(n.getDate()).padStart(2, '0')}`
}

function daysUntil(dateStr: string): number {
  const today = new Date(); today.setHours(0, 0, 0, 0)
  const target = new Date(`${dateStr}T00:00:00`)
  return Math.round((target.getTime() - today.getTime()) / 86400000)
}

function weekdaysInRange(fromStr: string, toStr: string, blocked: Set<string>): string[] {
  if (!fromStr || !toStr) return []
  const start = new Date(`${fromStr}T00:00:00`)
  const end = new Date(`${toStr}T00:00:00`)
  if (end < start) return []
  const today = todayStr()
  const days: string[] = []
  for (const d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
    const dow = d.getDay()
    if (dow === 0 || dow === 6) continue   // skip Saturday & Sunday
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
    if (key < today) continue              // skip past dates
    if (blocked.has(key)) continue          // skip dates already applied for
    days.push(key)
  }
  return days
}

function getBlockedDates(leaves: LeaveRecord[]): Set<string> {
  const blocked = new Set<string>()
  const activeStatuses = new Set(['pending', 'approved', 'pm_approved'])
  for (const leave of leaves) {
    if (!activeStatuses.has(leave.status)) continue
    const start = new Date(`${leave.start_date}T00:00:00`)
    const end = new Date(`${leave.end_date}T00:00:00`)
    for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
      const dow = d.getDay()
      if (dow === 0 || dow === 6) continue  // skip weekends
      const key = `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`
      blocked.add(key)
    }
  }
  return blocked
}

function getBalanceForType(balance: LeaveBalance | null, type: string): { remaining: number; total: number } | null {
  if (!balance) return null
  if (type === 'casual') return { remaining: balance.casual_remaining, total: balance.casual_total }
  if (type === 'sick') return { remaining: balance.sick_remaining, total: balance.sick_total }
  if (type === 'earned' || type === 'paid') return { remaining: balance.paid_remaining, total: balance.paid_total }
  if (type === 'floating') return { remaining: balance.floating_remaining ?? 2, total: balance.floating_total ?? 2 }
  if (type === 'comp_off') return { remaining: balance.comp_off_remaining ?? 0, total: balance.comp_off_total ?? 0 }
  // lop/wfh/maternity/paternity/other have no balance limit
  return null
}


export default function LeavePage() {
  const { isIntern } = useAuth()

  const [showApply, setShowApply] = useState(false)
  const [applyForm, setApplyForm] = useState({ type: 'casual', reason: '', destination: '' })
  const [selectedDates, setSelectedDates] = useState<Set<string>>(new Set())
  const [rangeFrom, setRangeFrom] = useState('')
  const [rangeTo, setRangeTo] = useState('')
  const [isHalfDay, setIsHalfDay] = useState(false)
  const [halfDaySession, setHalfDaySession] = useState<'first_half' | 'second_half'>('first_half')
  const [floatingPreset, setFloatingPreset] = useState<HolidayEntry | null>(null)
  const [leaves, setLeaves] = useState<LeaveRecord[]>([])
  const [balance, setBalance] = useState<LeaveBalance | null>(null)
  const [holidays, setHolidays] = useState<HolidayEntry[]>([])
  const [submitting, setSubmitting] = useState(false)
  const [formError, setFormError] = useState('')
  const [documentUrl, setDocumentUrl] = useState<string | null>(null)
  const [docUploading, setDocUploading] = useState(false)
  const [docFileName, setDocFileName] = useState<string | null>(null)
  const [gender, setGender] = useState<string | null>(null)
  const [workLocation, setWorkLocation] = useState<string | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)

  const loadLeaves = () => {
    api.get<LeaveRecord[]>('/leaves/my').then(setLeaves).catch(() => {})
  }

  const loadBalance = () => {
    api.get<LeaveBalance>('/leaves/balance').then(setBalance).catch(() => {})
  }

  useEffect(() => {
    loadLeaves()
    loadBalance()
    const yr = new Date().getFullYear()
    api.get<HolidayEntry[]>(`/leaves/holidays?year=${yr}`)
      .then(data => {
        const today = new Date(); today.setHours(0, 0, 0, 0)
        setHolidays(data.filter(h => new Date(h.date) >= today))
      }).catch(() => {})
    api.get<{ gender?: string; work_location?: string }>('/profile/me')
      .then(p => { setGender(p?.gender ?? null); setWorkLocation(p?.work_location ?? null) })
      .catch(() => {})
  }, [])

  const handleDocUpload = async (file: File) => {
    setDocUploading(true)
    setFormError('')
    try {
      const formData = new FormData()
      formData.append('file', file)
      const res = await fetch('/api/v1/leaves/upload-document', {
        method: 'POST',
        headers: { Authorization: `Bearer ${sessionStorage.getItem('access_token')}` },
        body: formData,
      })
      captureRefreshedToken(res)
      if (!res.ok) {
        const err = await res.json()
        throw new Error(err.detail || 'Upload failed')
      }
      const data = await res.json()
      setDocumentUrl(data.document_url)
      setDocFileName(file.name)
    } catch (e: unknown) {
      setFormError(e instanceof Error ? e.message : 'Document upload failed')
    } finally {
      setDocUploading(false)
    }
  }

  const handleSubmit = async () => {
    setFormError('')
    if (selectedDates.size === 0) { setFormError('Please select at least one date.'); return }
    if (isHalfDay && selectedDates.size > 1) { setFormError('Half day leave must be for a single date.'); return }
    if (!applyForm.reason.trim()) { setFormError('Reason is required.'); return }
    if (applyForm.type === 'office_tour' && !applyForm.destination.trim()) {
      setFormError('Destination is required for Sales Field Work applications.')
      return
    }
    const sortedDates = Array.from(selectedDates).sort()
    const requestedDays = isHalfDay ? 0.5 : sortedDates.length
    if (applyForm.type === 'maternity' && !documentUrl) {
      setFormError('A medical document is required for maternity leave. Please upload it above.')
      return
    }
    const currentBalance = getBalanceForType(balance, applyForm.type)
    if (currentBalance) {
      if (currentBalance.total === 0) {
        setFormError(applyForm.type === 'earned' || applyForm.type === 'paid'
          ? 'Earned leave is available only after completing your 6-month probation period.'
          : `${applyForm.type} leave is not available.`)
        return
      }
      if (requestedDays > currentBalance.remaining) {
        setFormError(`Insufficient balance. You requested ${requestedDays} day(s), but only ${currentBalance.remaining} day(s) remain.`)
        return
      }
    }
    setSubmitting(true)
    try {
      await api.post('/leaves/', {
        leave_type: applyForm.type,
        start_date: sortedDates[0],
        end_date: sortedDates[sortedDates.length - 1],
        specific_dates: sortedDates,
        reason: applyForm.reason.trim(),
        destination: applyForm.destination.trim() || null,
        document_url: documentUrl,
        is_half_day: isHalfDay,
        half_day_session: isHalfDay ? halfDaySession : null,
      })
      setShowApply(false)
      setApplyForm({ type: 'casual', reason: '', destination: '' })
      setSelectedDates(new Set())
      setRangeFrom(''); setRangeTo('')
      setIsHalfDay(false); setHalfDaySession('first_half')
      setDocumentUrl(null); setDocFileName(null)
      loadLeaves()
      loadBalance()
    } catch (e: unknown) {
      setFormError(e instanceof Error ? e.message : 'Failed to submit')
    } finally {
      setSubmitting(false)
    }
  }

  const applyFloatingHoliday = (h: HolidayEntry) => {
    setFloatingPreset(h)
    setApplyForm({ type: 'floating', reason: '', destination: '' })
    setSelectedDates(new Set([h.date]))
    setIsHalfDay(false); setHalfDaySession('first_half')
    setFormError('')
    setShowApply(true)
  }

  const applyDateRange = () => {
    setFormError('')
    if (!rangeFrom || !rangeTo) return
    const maxDays = applyForm.type === 'paternity' ? 3 : applyForm.type === 'maternity' ? 180 : undefined
    const days = weekdaysInRange(rangeFrom, rangeTo, getBlockedDates(leaves))
    if (days.length === 0) {
      setFormError('No selectable working days in that range (weekends, past dates, and already-applied days are skipped).')
      return
    }
    setSelectedDates(prev => {
      const next = new Set(prev)
      for (const d of days) {
        if (maxDays !== undefined && next.size >= maxDays) break
        next.add(d)
      }
      return next
    })
  }

  const pending = leaves.filter(l => l.status === 'pending').length
  const approved = leaves.filter(l => l.status === 'approved').length

  const selectedBalance = getBalanceForType(balance, applyForm.type)
  const requestedDays = isHalfDay ? 0.5 : selectedDates.size
  const hasInsufficientBalance = Boolean(
    selectedBalance
    && requestedDays > 0
    && (selectedBalance.total === 0 || requestedDays > selectedBalance.remaining)
  )

  if (isIntern) {
    return (
      <AppLayout title="Application">
        <div className="max-w-5xl mx-auto px-4 md:px-8 py-16 flex flex-col items-center justify-center text-center gap-6">
          <div className="w-20 h-20 rounded-full bg-orange-500/10 border border-orange-500/20 flex items-center justify-center">
            <Lock size={36} className="text-orange-400" />
          </div>
          <div>
            <h2 className="text-2xl font-bold text-white mb-2">Leave Not Available</h2>
            <p className="text-gray-400 text-sm max-w-md">
              Leave benefits are not applicable for interns. Leave policies are available to permanent employees after completing their probation period.
            </p>
          </div>
          <div className="px-5 py-3 rounded-xl bg-white/[0.04] border border-white/10 text-xs text-gray-500 max-w-sm">
            If you have any concerns, please reach out to your HR team.
          </div>
        </div>
      </AppLayout>
    )
  }

  return (
    <AppLayout title="Application">
      <div className="max-w-5xl mx-auto px-4 md:px-8 py-6">

        {/* Summary Cards */}
        <div className="grid grid-cols-3 gap-4 mb-6">
          {[
            {
              label: 'Total Requests',
              value: leaves.length,
              color: 'from-blue-500 to-cyan-400',
              bg: 'from-blue-500/15 to-cyan-500/5',
              border: 'border-blue-500/25',
              text: 'text-blue-300',
            },
            {
              label: 'Approved',
              value: approved,
              color: 'from-green-500 to-emerald-400',
              bg: 'from-green-500/15 to-emerald-500/5',
              border: 'border-green-500/25',
              text: 'text-green-300',
            },
            {
              label: 'Pending',
              value: pending,
              color: 'from-yellow-500 to-orange-400',
              bg: 'from-yellow-500/15 to-orange-500/5',
              border: 'border-yellow-500/25',
              text: 'text-yellow-300',
            },
          ].map(card => (
            <div key={card.label} className={`rounded-2xl bg-gradient-to-br ${card.bg} border ${card.border} p-5`}>
              <p className={`text-xs font-bold mb-2 ${card.text}`}>{card.label}</p>
              <p className={`text-3xl font-bold ${card.text}`}>{card.value}</p>
              <div className="h-1.5 bg-white/[0.07] rounded-full overflow-hidden mt-3">
                <div className={`h-full rounded-full bg-gradient-to-r ${card.color}`}
                  style={{ width: leaves.length ? `${(card.value / leaves.length) * 100}%` : '0%' }} />
              </div>
            </div>
          ))}
        </div>

        {/* Leave Balance Section */}
        {balance && (
          <div className="mb-6">
            <div className="flex items-center gap-2 mb-3">
              <Shield size={14} className="text-[#F47B35]" />
              <h3 className="text-sm font-bold text-white">
                Leave Balance — {balance.year}
              </h3>
            </div>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              {/* Maternity / Paternity — rendered first so they slot into the grid naturally */}
              {gender === 'female' && (
                <div className="rounded-2xl bg-gradient-to-br from-pink-500/20 to-pink-600/10 border border-pink-500/20 p-4">
                  <p className="text-[10px] font-bold text-pink-300 uppercase tracking-wider mb-1">Maternity Leave</p>
                  <div className="flex items-baseline gap-1.5">
                    <span className="text-2xl font-bold text-white">{balance.maternity_remaining}</span>
                    <span className="text-xs text-gray-500">/ {balance.maternity_total} days</span>
                  </div>
                  <p className="text-[10px] text-gray-500 mb-2">days remaining this year</p>
                  <div className="h-1.5 bg-white/10 rounded-full overflow-hidden">
                    <div className="h-full rounded-full bg-pink-500" style={{ width: `${Math.max(0, balance.maternity_remaining / balance.maternity_total) * 100}%` }} />
                  </div>
                  <p className="text-[10px] text-pink-400 mt-1.5">Medical doc required</p>
                </div>
              )}
              {gender === 'male' && (
                <div className="rounded-2xl bg-gradient-to-br from-cyan-500/20 to-cyan-600/10 border border-cyan-500/20 p-4">
                  <p className="text-[10px] font-bold text-cyan-300 uppercase tracking-wider mb-1">Paternity Leave</p>
                  <div className="flex items-baseline gap-1.5">
                    <span className="text-2xl font-bold text-white">{balance.paternity_remaining}</span>
                    <span className="text-xs text-gray-500">/ {balance.paternity_total} days</span>
                  </div>
                  <p className="text-[10px] text-gray-500 mb-2">days remaining this year</p>
                  <div className="h-1.5 bg-white/10 rounded-full overflow-hidden">
                    <div className="h-full rounded-full bg-cyan-500" style={{ width: `${Math.max(0, balance.paternity_remaining / balance.paternity_total) * 100}%` }} />
                  </div>
                </div>
              )}
              <div className={`rounded-2xl bg-gradient-to-br border p-4 ${
                (balance.comp_off_total ?? 0) > 0 ? 'from-teal-500/20 to-teal-600/10 border-teal-500/20' : 'from-gray-500/10 to-gray-600/5 border-white/[0.07]'
              }`}>
                <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wider mb-1">Comp Off</p>
                <div className="flex items-baseline gap-1.5">
                  <span className="text-2xl font-bold text-white">{balance.comp_off_remaining ?? 0}</span>
                  <span className="text-xs text-gray-500">/ {balance.comp_off_total ?? 0}</span>
                </div>
                <p className="text-[10px] text-gray-500 mb-2">
                  {(balance.comp_off_total ?? 0) > 0 ? 'days banked' : 'earned by working a weekend'}
                </p>
                <div className="h-1.5 bg-white/10 rounded-full overflow-hidden">
                  <div className="h-full rounded-full bg-teal-500" style={{ width: `${(balance.comp_off_total ?? 0) > 0 ? Math.max(0, (balance.comp_off_remaining ?? 0) / (balance.comp_off_total ?? 1)) * 100 : 0}%` }} />
                </div>
              </div>
              {[
                {
                  label: 'Casual Leave',
                  remaining: balance.casual_remaining,
                  total: balance.casual_total,
                  color: 'from-blue-500/20 to-blue-600/10',
                  bar: 'bg-blue-500',
                  border: 'border-blue-500/20',
                },
                {
                  label: 'Sick Leave',
                  remaining: balance.sick_remaining,
                  total: balance.sick_total,
                  color: 'from-purple-500/20 to-purple-600/10',
                  bar: 'bg-purple-500',
                  border: 'border-purple-500/20',
                },
                {
                  label: 'Earned Leave',
                  remaining: balance.paid_remaining,
                  total: balance.paid_total,
                  displayTotal: balance.paid_total > 0 ? balance.paid_total : EARNED_LEAVE_ANNUAL_QUOTA,
                  onProbation: balance.paid_total === 0,
                  color: balance.paid_total === 0
                    ? 'from-gray-500/10 to-gray-600/5'
                    : 'from-green-500/20 to-green-600/10',
                  bar: 'bg-green-500',
                  border: balance.paid_total === 0 ? 'border-white/[0.07]' : 'border-green-500/20',
                  carryForward: balance.paid_carry_forward ?? 0,
                },
                {
                  label: 'Floating Holidays',
                  remaining: balance.floating_remaining ?? 2,
                  total: balance.floating_total ?? 2,
                  color: (balance.floating_remaining ?? 2) > 0
                    ? 'from-orange-500/20 to-orange-600/10'
                    : 'from-gray-500/10 to-gray-600/5',
                  bar: 'bg-orange-500',
                  border: (balance.floating_remaining ?? 2) > 0 ? 'border-orange-500/20' : 'border-white/[0.07]',
                },
              ].map(card => {
                const displayTotal = 'displayTotal' in card ? card.displayTotal! : card.total
                const isProbationCard = 'onProbation' in card && Boolean(card.onProbation)
                const carryForwardDays = 'carryForward' in card ? (card.carryForward ?? 0) : 0
                return (
                  <div
                    key={card.label}
                    className={`rounded-2xl bg-gradient-to-br ${card.color} border ${card.border} p-4`}
                  >
                    <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wider mb-1">{card.label}</p>
                    <div className="flex items-baseline gap-1.5">
                      <span className="text-2xl font-bold text-white">{card.remaining}</span>
                      <span className="text-xs text-gray-500">/ {displayTotal}</span>
                    </div>
                    <p className="text-[10px] text-gray-500 mb-2">
                      {isProbationCard ? 'available after probation' : 'days remaining'}
                    </p>
                    {carryForwardDays > 0 && (
                      <p className="text-[10px] text-green-400 mb-1.5">
                        incl. {carryForwardDays} carried forward
                      </p>
                    )}
                    <div className="h-1.5 bg-white/10 rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full ${card.bar}`}
                        style={{ width: `${Math.max(0, (card.remaining / displayTotal)) * 100}%` }}
                      />
                    </div>
                  </div>
                )
              })}
            </div>

            <div className="mt-3 px-4 py-3 rounded-xl bg-white/[0.03] border border-white/[0.06] space-y-1">
              <p className="text-[10px] text-gray-500">
                <span className="text-orange-400 font-semibold">Probation (first 6 months):</span> Casual and Sick each accrue 0.5 day per month from your joining date (0.5 on day one), capped at 3 Casual + 2 Sick during probation. Earned leave not applicable yet.
              </p>
              <p className="text-[10px] text-gray-500">
                <span className="text-green-400 font-semibold">After probation:</span> Casual and Sick keep accruing 0.5 day per month, up to 5 + 5. Earned leave then accrues 1 day per month, up to 12 per year. Unused earned leaves carry forward without limit.
              </p>
              <p className="text-[10px] text-gray-500">
                <span className="text-purple-400 font-semibold">Special:</span> Maternity leave up to 180 days (medical doc required) · Paternity leave up to 3 days · LOP requires HR approval.
              </p>
              <p className="text-[10px] text-gray-500">
                <span className="text-orange-400 font-semibold">Floating Holidays:</span> Applications must be submitted at least {FLOATING_MIN_NOTICE_DAYS} days before the holiday date — requests made after that window cannot be accepted.
              </p>
            </div>
          </div>
        )}

        {/* Apply button */}
        <div className="flex gap-3 mb-5">
          <button
            onClick={() => { setShowApply(true); setFormError('') }}
            className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#F47B35] to-[#E8561E] text-white font-bold text-sm hover:from-[#FF9A5C] hover:to-[#F47B35] transition"
          >
            <Plus size={16} />
            New Application
          </button>
        </div>

        {/* Apply Modal */}
        {showApply && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
            <div className="w-full max-w-lg rounded-2xl bg-[#111827] border border-[#F47B35]/30 shadow-2xl">
              <div className="flex items-center justify-between px-6 py-4 border-b border-white/[0.07]">
                <h3 className="font-bold text-white">
                  {floatingPreset ? `Floating Holiday — ${floatingPreset.name}` : 'New Application'}
                </h3>
                <button onClick={() => { setShowApply(false); setSelectedDates(new Set()); setRangeFrom(''); setRangeTo(''); setIsHalfDay(false); setHalfDaySession('first_half'); setFormError(''); setFloatingPreset(null); setApplyForm({ type: 'casual', reason: '', destination: '' }); setDocumentUrl(null); setDocFileName(null) }} className="text-gray-500 hover:text-white transition">
                  <X size={18} />
                </button>
              </div>
              <div className="p-6 space-y-4">
                <div className="space-y-4">
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="block text-[10px] font-bold tracking-widests uppercase text-gray-500">
                        Application Type <span className="text-red-400">*</span>
                      </label>
                      {selectedBalance && selectedBalance.total > 0 && !floatingPreset && (
                        <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border ${
                          selectedBalance.remaining >= requestedDays
                            ? 'text-green-400 bg-green-500/10 border-green-500/20'
                            : 'text-red-400 bg-red-500/10 border-red-500/20'
                        }`}>
                          {selectedBalance.remaining} / {selectedBalance.total} remaining
                        </span>
                      )}
                      {selectedBalance && selectedBalance.total === 0 && BALANCE_LEAVE_TYPES.includes(applyForm.type) && (
                        <span className="text-[10px] font-semibold text-gray-500 px-2 py-0.5 rounded-full border border-white/10">
                          Not available yet
                        </span>
                      )}
                    </div>
                    {floatingPreset ? (
                      <div className="w-full bg-white/[0.04] border border-white/[0.12] rounded-xl px-4 py-2.5 text-sm text-orange-400 font-semibold">
                        Floating Holiday
                        <span className="ml-2 text-[10px] text-gray-500 font-normal">
                          ({(balance?.floating_remaining ?? 2) - 1} remaining after this)
                        </span>
                      </div>
                    ) : (
                      <select
                        value={applyForm.type}
                        onChange={e => {
                          const nextType = e.target.value
                          setApplyForm(f => ({ ...f, type: nextType, destination: '' }))
                          if (!HALF_DAY_ELIGIBLE_TYPES.has(nextType)) { setIsHalfDay(false); setHalfDaySession('first_half') }
                        }}
                        className="w-full bg-[#111827] border border-white/[0.12] rounded-xl px-4 py-2.5 text-sm text-white outline-none focus:border-[#F47B35]/60 transition [color-scheme:dark]"
                      >
                        {LEAVE_TYPES.map(t => (
                          <option key={t} value={t} className="bg-[#111827] text-white">
                            {formatLeaveType(t)}
                          </option>
                        ))}
                      </select>
                    )}
                  </div>

                  {/* Destination — only for Sales Field Work */}
                  {applyForm.type === 'office_tour' && !floatingPreset && (
                    <div>
                      <label className="block text-[10px] font-bold tracking-widests uppercase text-gray-500 mb-1.5">
                        Destination <span className="text-red-400">*</span>
                      </label>
                      <input
                        type="text"
                        value={applyForm.destination}
                        onChange={e => setApplyForm(f => ({ ...f, destination: e.target.value }))}
                        placeholder="e.g. Mumbai, Maharashtra"
                        className="w-full bg-white/[0.04] border border-white/[0.12] rounded-xl px-4 py-2.5 text-sm text-white placeholder-gray-700 outline-none focus:border-[#F47B35]/60 transition"
                      />
                    </div>
                  )}

                  {!floatingPreset && HALF_DAY_ELIGIBLE_TYPES.has(applyForm.type) && (
                    <div className="flex items-center gap-4 px-4 py-2.5 rounded-xl bg-white/[0.03] border border-white/10">
                      <label className="flex items-center gap-2 text-xs font-semibold text-gray-300 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={isHalfDay}
                          onChange={e => {
                            const checked = e.target.checked
                            setIsHalfDay(checked)
                            if (checked && selectedDates.size > 1) {
                              const first = Array.from(selectedDates).sort()[0]
                              setSelectedDates(new Set(first ? [first] : []))
                            }
                          }}
                          className="w-4 h-4 rounded accent-[#F47B35]"
                        />
                        Half Day
                      </label>
                      {isHalfDay && (
                        <select
                          value={halfDaySession}
                          onChange={e => setHalfDaySession(e.target.value as 'first_half' | 'second_half')}
                          className="bg-[#111827] border border-white/[0.12] rounded-lg px-3 py-1.5 text-xs text-white outline-none focus:border-[#F47B35]/60 [color-scheme:dark]"
                        >
                          <option value="first_half">First Half</option>
                          <option value="second_half">Second Half</option>
                        </select>
                      )}
                    </div>
                  )}

                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="block text-[10px] font-bold tracking-widests uppercase text-gray-500">
                        {floatingPreset ? 'Holiday Date' : applyForm.type === 'floating' ? 'Choose a Floating Holiday' : isHalfDay ? 'Select Date' : 'Select Dates'} <span className="text-red-400">*</span>
                      </label>
                      {!floatingPreset && applyForm.type !== 'floating' && (
                        <span className="text-[10px] text-gray-600">Click working days · <span className="text-amber-500">Amber = already applied</span></span>
                      )}
                    </div>
                    {floatingPreset ? (
                      <div className="flex items-center gap-3 px-4 py-3 rounded-xl bg-orange-500/10 border border-orange-500/20">
                        <Calendar size={15} className="text-orange-400 flex-shrink-0" />
                        <div>
                          <p className="text-sm font-semibold text-white">{floatingPreset.name}</p>
                          <p className="text-[10px] text-orange-400 mt-0.5">
                            {new Date(floatingPreset.date).toLocaleDateString('en-IN', { weekday: 'long', day: '2-digit', month: 'long', year: 'numeric' })}
                          </p>
                        </div>
                      </div>
                    ) : applyForm.type === 'floating' ? (
                      <div className="space-y-2">
                        {holidays.filter(h => h.is_floating).length === 0 ? (
                          <p className="text-xs text-gray-500 px-1">No floating holidays are on the calendar yet. Check back once HR publishes them.</p>
                        ) : (
                          holidays.filter(h => h.is_floating).map(h => {
                            const alreadyApplied = leaves.some(l => l.leave_type === 'floating' && l.start_date === h.date && l.status !== 'rejected')
                            const notice = daysUntil(h.date)
                            const tooLate = notice < FLOATING_MIN_NOTICE_DAYS
                            const noBalance = (balance?.floating_remaining ?? 2) <= 0
                            const disabled = alreadyApplied || tooLate || noBalance
                            return (
                              <button key={h.id} type="button" disabled={disabled} onClick={() => applyFloatingHoliday(h)}
                                className={`w-full flex items-center justify-between gap-3 px-4 py-2.5 rounded-xl border text-left transition ${
                                  disabled ? 'border-white/10 bg-white/[0.02] opacity-50 cursor-not-allowed' : 'border-orange-500/20 bg-orange-500/5 hover:bg-orange-500/10'
                                }`}
                              >
                                <div>
                                  <p className="text-sm font-semibold text-white">{h.name}</p>
                                  <p className="text-[10px] text-gray-500 mt-0.5">
                                    {new Date(h.date).toLocaleDateString('en-IN', { weekday: 'long', day: '2-digit', month: 'long', year: 'numeric' })}
                                  </p>
                                </div>
                                <span className={`text-[10px] font-bold px-2 py-1 rounded-full flex-shrink-0 border ${
                                  alreadyApplied ? 'text-green-400 bg-green-500/10 border-green-500/20' :
                                  tooLate ? 'text-red-400 bg-red-500/10 border-red-500/20' :
                                  noBalance ? 'text-gray-500 bg-white/5 border-white/10' :
                                  'text-orange-400 bg-orange-500/10 border-orange-500/20'
                                }`}>
                                  {alreadyApplied ? 'Applied' : tooLate ? `Needs ${FLOATING_MIN_NOTICE_DAYS}+ days notice` : noBalance ? 'No balance' : 'Available'}
                                </span>
                              </button>
                            )
                          })
                        )}
                      </div>
                    ) : (
                      <>
                        {!isHalfDay && (
                          <div className="flex items-end gap-2 mb-3">
                            <div className="flex-1">
                              <label className="block text-[9px] text-gray-600 mb-1">From</label>
                              <input
                                type="date"
                                value={rangeFrom}
                                min={todayStr()}
                                onChange={e => setRangeFrom(e.target.value)}
                                className="w-full bg-white/[0.04] border border-white/[0.12] rounded-lg px-3 py-2 text-xs text-white outline-none focus:border-[#F47B35]/60 transition [color-scheme:dark]"
                              />
                            </div>
                            <div className="flex-1">
                              <label className="block text-[9px] text-gray-600 mb-1">To</label>
                              <input
                                type="date"
                                value={rangeTo}
                                min={rangeFrom || todayStr()}
                                onChange={e => setRangeTo(e.target.value)}
                                className="w-full bg-white/[0.04] border border-white/[0.12] rounded-lg px-3 py-2 text-xs text-white outline-none focus:border-[#F47B35]/60 transition [color-scheme:dark]"
                              />
                            </div>
                            <button
                              type="button"
                              onClick={applyDateRange}
                              disabled={!rangeFrom || !rangeTo}
                              className="px-3 py-2 rounded-lg bg-[#F47B35]/10 border border-[#F47B35]/30 text-[#F47B35] text-xs font-semibold hover:bg-[#F47B35]/20 transition disabled:opacity-40 disabled:cursor-not-allowed flex-shrink-0"
                            >
                              Add Range
                            </button>
                          </div>
                        )}
                        <p className="text-[10px] text-gray-600 mb-2">
                          {isHalfDay
                            ? 'Click a single working day below for your half day.'
                            : 'Pick a date range to select all working days in it, or click individual days below. Saturdays and Sundays are never counted.'}
                        </p>
                        <MiniCalendar
                          selected={selectedDates}
                          onChange={setSelectedDates}
                          blocked={getBlockedDates(leaves)}
                          maxDays={isHalfDay ? 1 : applyForm.type === 'paternity' ? 3 : applyForm.type === 'maternity' ? 180 : undefined}
                        />
                      </>
                    )}
                  </div>

                  <div>
                    <label className="block text-[10px] font-bold tracking-widests uppercase text-gray-500 mb-1.5">
                      {applyForm.type === 'office_tour' ? 'Purpose of Tour' : 'Reason'} <span className="text-red-400">*</span>
                    </label>
                    <textarea rows={2} value={applyForm.reason}
                      onChange={e => setApplyForm(f => ({ ...f, reason: e.target.value }))}
                      placeholder={applyForm.type === 'office_tour' ? 'Brief purpose of the tour...' : 'Brief reason for leave...'}
                      className="w-full bg-white/[0.04] border border-white/[0.12] rounded-xl px-4 py-2.5 text-sm text-white placeholder-gray-700 outline-none focus:border-[#F47B35]/60 transition resize-none" />
                  </div>

                  {/* Document upload — required for maternity, optional for sick/others */}
                  {(applyForm.type === 'maternity' || applyForm.type === 'sick') && (
                    <div>
                      <label className="block text-[10px] font-bold tracking-widests uppercase text-gray-500 mb-1.5">
                        Supporting Document {applyForm.type === 'maternity' && <span className="text-red-400">* Required</span>}
                        {applyForm.type === 'sick' && <span className="text-gray-600 normal-case font-normal ml-1">(optional)</span>}
                      </label>
                      <input
                        ref={fileInputRef}
                        type="file"
                        accept=".pdf,.jpg,.jpeg,.png"
                        className="hidden"
                        onChange={e => { const f = e.target.files?.[0]; if (f) handleDocUpload(f) }}
                      />
                      {documentUrl ? (
                        <div className="flex items-center gap-2 px-3 py-2.5 rounded-xl bg-green-500/10 border border-green-500/20">
                          <FileText size={14} className="text-green-400 flex-shrink-0" />
                          <span className="text-xs text-green-400 flex-1 truncate">{docFileName}</span>
                          <button type="button" onClick={() => { setDocumentUrl(null); setDocFileName(null) }} className="text-gray-500 hover:text-red-400 transition">
                            <X size={13} />
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          disabled={docUploading}
                          onClick={() => fileInputRef.current?.click()}
                          className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-dashed border-white/20 text-gray-400 hover:border-[#F47B35]/40 hover:text-[#F47B35] transition text-sm disabled:opacity-50"
                        >
                          <Upload size={14} />
                          {docUploading ? 'Uploading…' : 'Upload PDF / JPG / PNG (max 5 MB)'}
                        </button>
                      )}
                    </div>
                  )}
                </div>
                {formError && <p className="text-red-400 text-xs">{formError}</p>}
                {!formError && hasInsufficientBalance && (
                  <p className="text-red-400 text-xs">
                    {selectedBalance?.total === 0
                      ? 'This leave type is currently blocked for your account.'
                      : `Only ${selectedBalance?.remaining} day(s) available for the selected dates.`}
                  </p>
                )}
                <div className="p-3 rounded-xl bg-blue-500/10 border border-blue-500/20 text-blue-400 text-xs">
                  Leave applications require HR approval. You will be notified once reviewed.
                </div>
                <div className="flex gap-2">
                  <button
                    onClick={handleSubmit}
                    disabled={submitting || selectedDates.size === 0 || hasInsufficientBalance || !applyForm.reason.trim() || (applyForm.type === 'office_tour' && !applyForm.destination.trim())}
                    className="flex-1 px-6 py-2.5 rounded-xl bg-gradient-to-r from-[#F47B35] to-[#E8561E] text-white font-bold text-sm transition disabled:opacity-50 hover:from-[#FF9A5C] hover:to-[#F47B35]"
                  >
                    {submitting ? 'Submitting…' : 'Submit Application'}
                  </button>
                  <button
                    type="button"
                    onClick={() => { setShowApply(false); setSelectedDates(new Set()); setRangeFrom(''); setRangeTo(''); setIsHalfDay(false); setHalfDaySession('first_half'); setFloatingPreset(null); setApplyForm({ type: 'casual', reason: '', destination: '' }); setDocumentUrl(null); setDocFileName(null) }}
                    className="px-4 py-2.5 rounded-xl border border-white/10 text-gray-400 text-sm hover:text-white transition"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">

          {/* Leave History */}
          <div className="rounded-2xl bg-[#111827] border border-white/[0.07] p-5">
            <h3 className="font-bold text-white mb-4 flex items-center gap-2">
              <Clock size={16} className="text-[#F47B35]" /> Application History
            </h3>
            {leaves.length === 0 ? (
              <p className="text-gray-600 text-sm text-center py-6">No leave requests yet</p>
            ) : (
              <div className="space-y-2 max-h-72 overflow-y-auto pr-1 scrollbar-thin">
                {leaves.map(leave => (
                  <div key={leave.id} className="flex items-center gap-3 p-3.5 rounded-xl bg-white/[0.04] border border-white/10">
                    <div className={`w-2 h-2 rounded-full flex-shrink-0 ${
                      leave.status === 'approved' ? 'bg-green-400' : leave.status === 'rejected' ? 'bg-red-400' : 'bg-yellow-400'
                    }`} />
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-semibold text-white">
                        {formatLeaveType(leave.leave_type)}
                        <span className="ml-2 text-[9px] text-gray-600 normal-case font-normal">Application</span>
                      </p>
                      <p className="text-[10px] text-gray-500">
                        {leave.start_date} → {leave.end_date} · {leave.days} day{leave.days > 1 ? 's' : ''}
                        {leave.is_half_day && (
                          <span className="ml-1 text-amber-400">({leave.half_day_session === 'second_half' ? 'Second Half' : 'First Half'})</span>
                        )}
                      </p>
                      {(leave as LeaveRecord & { destination?: string }).destination && (
                        <p className="text-[10px] text-blue-400 mt-0.5">Destination: {(leave as LeaveRecord & { destination?: string }).destination}</p>
                      )}
                      {leave.reason && <p className="text-[10px] text-gray-600 italic mt-0.5">"{leave.reason}"</p>}
                    </div>
                    <span className={`text-[10px] font-bold px-2.5 py-1 rounded-full border ${STATUS_STYLES[leave.status] ?? ''}`}>
                      {STATUS_LABEL[leave.status] ?? leave.status}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Upcoming Holidays */}
          <div className="rounded-2xl bg-[#111827] border border-white/[0.07] p-5">
            <h3 className="font-bold text-white mb-4 flex items-center gap-2">
              <Calendar size={16} className="text-[#F47B35]" /> Upcoming Holidays
            </h3>
            {holidays.length === 0 ? (
              <p className="text-gray-600 text-sm text-center py-4">
                {workLocation ? 'No upcoming holidays.' : "Your work location hasn't been set yet — contact HR to see your office's holiday calendar."}
              </p>
            ) : (
              <div className="space-y-2 max-h-72 overflow-y-auto pr-1 scrollbar-thin">
                {holidays.map(h => {
                  const isFloating = h.is_floating
                  const alreadyApplied = leaves.some(
                    l => l.leave_type === 'floating' && l.start_date === h.date && l.status !== 'rejected'
                  )
                  const noBalance = (balance?.floating_remaining ?? 2) <= 0
                  const tooLate = daysUntil(h.date) < FLOATING_MIN_NOTICE_DAYS
                  return (
                    <div key={h.id} className={`flex items-center gap-3 p-3 rounded-xl border transition ${
                      isFloating ? 'bg-orange-500/5 border-orange-500/20' : 'bg-white/[0.04] border-white/10'
                    }`}>
                      <div className="w-12 text-center flex-shrink-0">
                        <p className="text-[9px] text-gray-600 uppercase">
                          {new Date(h.date).toLocaleString('default', { month: 'short' })}
                        </p>
                        <p className={`text-lg font-bold ${isFloating ? 'text-orange-400' : 'text-[#F47B35]'}`}>
                          {new Date(h.date).getDate()}
                        </p>
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-semibold text-white">{h.name}</p>
                        <p className={`text-[10px] mt-0.5 ${isFloating ? 'text-orange-400' : 'text-gray-500'}`}>{h.type}</p>
                      </div>
                      {isFloating && (
                        alreadyApplied ? (
                          <span className="text-[10px] font-bold px-2.5 py-1 rounded-full border text-green-400 bg-green-500/10 border-green-500/20 flex-shrink-0">
                            Applied
                          </span>
                        ) : tooLate ? (
                          <span className="text-[10px] font-bold px-2.5 py-1 rounded-full border text-red-400 bg-red-500/10 border-red-500/20 flex-shrink-0"
                            title={`Must be applied at least ${FLOATING_MIN_NOTICE_DAYS} days before the holiday date`}>
                            Notice Passed
                          </span>
                        ) : (
                          <button
                            onClick={() => applyFloatingHoliday(h)}
                            disabled={noBalance}
                            title={noBalance ? 'No floating holiday balance remaining' : 'Apply for this floating holiday'}
                            className="text-[10px] font-bold px-3 py-1.5 rounded-lg bg-orange-500/10 border border-orange-500/30 text-orange-400 hover:bg-orange-500/20 transition disabled:opacity-40 disabled:cursor-not-allowed flex-shrink-0"
                          >
                            Apply
                          </button>
                        )
                      )}
                    </div>
                  )
                })}
              </div>
            )}
            {holidays.some(h => h.is_floating) && (
              <p className="text-[10px] text-gray-600 mt-3">
                You may avail any <span className="text-orange-400 font-semibold">2 floating holidays</span> per year. Remaining: {balance?.floating_remaining ?? 2}. Apply at least {FLOATING_MIN_NOTICE_DAYS} days ahead of the holiday date — later requests are blocked.
              </p>
            )}
          </div>
        </div>
      </div>
    </AppLayout>
  )
}
