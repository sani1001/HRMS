import { useState, useEffect, useCallback } from 'react'
import { Calendar, TrendingUp, Search, ChevronLeft, ChevronRight } from 'lucide-react'
import AppLayout from '../../components/AppLayout'
import { api } from '../../utils/api'
import { useDelayedLoading } from '../../hooks/useDelayedLoading'

interface AttendanceRecord {
  id: number
  user_id: number
  date: string
  punch_in: string | null
  punch_out: string | null
  work_mode: 'wfh' | 'wfo' | null
  effective_hours: number | null
  hr_status: string | null
  status: 'present' | 'absent' | 'partial' | 'in_progress' | 'not_marked'
  notes: string | null
}

interface MonthlySummary {
  working_days_elapsed: number
  days_present: number
  absent_days: number
  not_marked: number
}

const STATUS_STYLE: Record<string, { badge: string; dot: string; label: string }> = {
  present:     { badge: 'text-green-400 bg-green-500/10 border-green-500/30',   dot: 'bg-green-400',   label: 'Present' },
  absent:      { badge: 'text-red-400 bg-red-500/10 border-red-500/30',         dot: 'bg-red-400',     label: 'Absent' },
  partial:     { badge: 'text-yellow-400 bg-yellow-500/10 border-yellow-500/30', dot: 'bg-yellow-400', label: 'Partial Day' },
  in_progress: { badge: 'text-blue-400 bg-blue-500/10 border-blue-500/30',      dot: 'bg-blue-400',   label: 'In Progress' },
  not_marked:  { badge: 'text-gray-400 bg-white/[0.05] border-white/10',        dot: 'bg-gray-600',   label: 'Not Marked' },
}

function fmtTime(iso: string | null): string {
  if (!iso) return '—'
  return new Date(iso).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true })
}

function localDateStr(d = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

function formatDate(iso: string): string {
  return new Date(iso + 'T00:00:00').toLocaleDateString('en-IN', {
    weekday: 'short', day: 'numeric', month: 'short', year: 'numeric',
  })
}

export default function TimePage() {
  const [todayRecord, setTodayRecord] = useState<AttendanceRecord | null>(null)
  const [weekRecords, setWeekRecords] = useState<AttendanceRecord[]>([])
  const [monthlySummary, setMonthlySummary] = useState<MonthlySummary | null>(null)
  const [history, setHistory] = useState<AttendanceRecord[]>([])
  const [loading, setLoading] = useState(true)

  const [calDate, setCalDate] = useState(() => localDateStr())
  const [calRecord, setCalRecord] = useState<AttendanceRecord | null | undefined>(undefined)
  const [calLoading, setCalLoading] = useState(false)

  const [histPage, setHistPage] = useState(0)
  const HIST_PAGE_SIZE = 10

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const [today, week, summary, hist] = await Promise.all([
        api.get<AttendanceRecord | null>('/attendance/today').catch(() => null),
        api.get<AttendanceRecord[]>('/attendance/week').catch(() => []),
        api.get<MonthlySummary>('/attendance/monthly-summary').catch(() => null),
        api.get<AttendanceRecord[]>('/attendance/history').catch(() => []),
      ])
      setTodayRecord(today)
      setWeekRecords(week ?? [])
      setMonthlySummary(summary)
      setHistory(hist ?? [])
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { load() }, [load])

  async function lookupDate() {
    setCalLoading(true)
    try {
      const r = await api.get<AttendanceRecord | null>(`/attendance/date/${calDate}`).catch(() => null)
      setCalRecord(r)
    } finally { setCalLoading(false) }
  }

  const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
  const todayDayIndex = new Date().getDay() === 0 ? 6 : new Date().getDay() - 1

  const weekData = DAYS.map((day, i) => {
    const record = weekRecords.find(r => {
      const d = new Date(r.date + 'T00:00:00')
      const dayIdx = d.getDay() === 0 ? 6 : d.getDay() - 1
      return dayIdx === i
    })
    const status: string = record?.status ?? (i <= todayDayIndex && i < 5 ? 'not_marked' : 'none')
    return { day, status, isToday: i === todayDayIndex, isWeekend: i >= 5 }
  })

  const todayStatus = todayRecord?.status ?? 'not_marked'
  const histSlice = history.slice(histPage * HIST_PAGE_SIZE, (histPage + 1) * HIST_PAGE_SIZE)
  const totalHistPages = Math.ceil(history.length / HIST_PAGE_SIZE)
  const showLoading = useDelayedLoading(loading)

  return (
    <AppLayout title="My Attendance">
      <div className="max-w-4xl mx-auto px-4 md:px-8 py-6 space-y-5">

        {/* ── TODAY ── */}
        <div className="rounded-2xl bg-[#111827] border border-white/[0.07] p-6">
          <div className="flex items-center gap-2 mb-4">
            <Calendar size={16} className="text-[#F47B35]" />
            <h3 className="font-bold text-base text-transparent bg-clip-text bg-gradient-to-r from-[#F47B35] to-[#FF9A5C]">
              Today
            </h3>
            <span className="ml-auto text-xs text-gray-400">
              {new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
            </span>
          </div>

          {showLoading ? (
            <div className="flex items-center justify-center h-16">
              <div className="w-6 h-6 border-2 border-[#F47B35]/30 border-t-[#F47B35] rounded-full animate-spin" />
            </div>
          ) : (
            <div className="space-y-3">
              <div className="flex items-center gap-3 flex-wrap">
                <div className={`flex items-center gap-2.5 px-4 py-2.5 rounded-xl border text-sm font-bold ${STATUS_STYLE[todayStatus].badge}`}>
                  <span className={`w-2.5 h-2.5 rounded-full ${STATUS_STYLE[todayStatus].dot}`} />
                  {STATUS_STYLE[todayStatus].label}
                </div>
                {todayRecord?.work_mode && (
                  <div className={`px-3 py-2 rounded-xl border text-xs font-bold ${
                    todayRecord.work_mode === 'wfo'
                      ? 'text-purple-400 bg-purple-500/10 border-purple-500/30'
                      : 'text-cyan-400 bg-cyan-500/10 border-cyan-500/30'
                  }`}>
                    {todayRecord.work_mode === 'wfo' ? 'Work From Office' : 'Work From Home'}
                  </div>
                )}
              </div>
              {todayRecord?.punch_in && (
                <div className="grid grid-cols-2 gap-3">
                  <div className="rounded-xl bg-white/[0.04] border border-white/10 p-3 text-center">
                    <p className="text-[9px] text-gray-500 uppercase tracking-widest mb-1">Punch In</p>
                    <p className="text-sm font-bold text-green-400">{fmtTime(todayRecord.punch_in)}</p>
                  </div>
                  <div className="rounded-xl bg-white/[0.04] border border-white/10 p-3 text-center">
                    <p className="text-[9px] text-gray-500 uppercase tracking-widest mb-1">Punch Out</p>
                    <p className={`text-sm font-bold ${todayRecord.punch_out ? 'text-red-400' : 'text-gray-600'}`}>
                      {fmtTime(todayRecord.punch_out)}
                    </p>
                  </div>
                </div>
              )}
              {todayStatus === 'not_marked' && !todayRecord?.punch_in && (
                <p className="text-xs text-gray-500">You haven't punched in yet today.</p>
              )}
            </div>
          )}
        </div>

        {/* ── THIS WEEK ── */}
        <div className="rounded-2xl bg-[#111827] border border-white/[0.07] p-6">
          <div className="flex items-center gap-2 mb-5">
            <Calendar size={16} className="text-[#F47B35]" />
            <h3 className="font-bold text-base text-transparent bg-clip-text bg-gradient-to-r from-[#F47B35] to-[#FF9A5C]">
              This Week
            </h3>
          </div>

          <div className="grid grid-cols-7 gap-2">
            {weekData.map((d, i) => {
              const s = STATUS_STYLE[d.status] ?? STATUS_STYLE['not_marked']
              const bg = d.isWeekend
                ? 'bg-white/[0.03] border-white/[0.05]'
                : d.status === 'present'
                ? 'bg-green-500/10 border-green-500/30'
                : d.status === 'absent'
                ? 'bg-red-500/10 border-red-500/20'
                : 'bg-white/[0.04] border-white/[0.08]'
              return (
                <div
                  key={i}
                  className={`rounded-xl border p-3 text-center transition ${bg} ${d.isToday ? 'ring-1 ring-[#F47B35]/50' : ''}`}
                >
                  <p className={`text-xs font-bold mb-2 ${d.isToday ? 'text-[#F47B35]' : 'text-gray-400'}`}>{d.day}</p>
                  {d.isWeekend ? (
                    <p className="text-[10px] text-gray-600">Off</p>
                  ) : (
                    <span className={`inline-block w-2.5 h-2.5 rounded-full ${s.dot}`} />
                  )}
                </div>
              )
            })}
          </div>

          <div className="flex gap-4 mt-4 text-xs text-gray-500 flex-wrap">
            <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-green-400 inline-block" /> Present</span>
            <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-red-400 inline-block" /> Absent</span>
            <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-gray-600 inline-block" /> Not Marked</span>
          </div>
        </div>

        {/* ── MONTHLY SUMMARY ── */}
        <div className="rounded-2xl bg-[#111827] border border-white/[0.07] p-6">
          <div className="flex items-center gap-2 mb-5">
            <TrendingUp size={16} className="text-[#F47B35]" />
            <h3 className="font-bold text-base text-transparent bg-clip-text bg-gradient-to-r from-[#F47B35] to-[#FF9A5C]">
              {new Date().toLocaleString('default', { month: 'long', year: 'numeric' })} Summary
            </h3>
          </div>
          {showLoading ? (
            <div className="flex items-center justify-center h-16">
              <div className="w-6 h-6 border-2 border-[#F47B35]/30 border-t-[#F47B35] rounded-full animate-spin" />
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {[
                { label: 'Working Days', value: monthlySummary?.working_days_elapsed ?? 0, color: 'text-blue-300' },
                { label: 'Present', value: monthlySummary?.days_present ?? 0, color: 'text-green-400' },
                { label: 'Absent', value: monthlySummary?.absent_days ?? 0, color: (monthlySummary?.absent_days ?? 0) > 0 ? 'text-red-400' : 'text-gray-400' },
                { label: 'Not Marked', value: monthlySummary?.not_marked ?? 0, color: 'text-gray-400' },
              ].map(item => (
                <div key={item.label} className="rounded-xl bg-white/[0.04] border border-white/10 p-4 text-center">
                  <p className={`text-2xl font-bold ${item.color}`}>{item.value}</p>
                  <p className="text-xs text-gray-400 mt-1 font-semibold uppercase tracking-wide">{item.label}</p>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* ── DATE LOOKUP ── */}
        <div className="rounded-2xl bg-[#111827] border border-white/[0.07] p-6">
          <div className="flex items-center gap-2 mb-5">
            <Search size={16} className="text-[#F47B35]" />
            <h3 className="font-bold text-base text-transparent bg-clip-text bg-gradient-to-r from-[#F47B35] to-[#FF9A5C]">
              Check a Specific Date
            </h3>
          </div>
          <div className="flex gap-3 mb-5">
            <input
              type="date"
              value={calDate}
              max={localDateStr()}
              onChange={e => { setCalDate(e.target.value); setCalRecord(undefined) }}
              className="flex-1 bg-white/[0.04] border border-white/[0.15] rounded-xl px-4 py-2.5 text-sm text-white outline-none focus:border-[#F47B35] transition [color-scheme:dark]"
            />
            <button
              onClick={lookupDate}
              disabled={calLoading}
              className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#F47B35] to-[#E8561E] text-white font-bold text-sm transition hover:from-[#FF9A5C] hover:to-[#F47B35] disabled:opacity-50"
            >
              {calLoading ? '…' : 'Look up'}
            </button>
          </div>

          {calRecord === undefined && (
            <p className="text-sm text-gray-500 text-center py-4">Select a date and click "Look up"</p>
          )}
          {calRecord === null && (
            <div className="px-4 py-6 rounded-xl bg-white/[0.04] border border-white/10 text-center">
              <p className="text-gray-500 text-sm">No attendance record for <strong className="text-gray-300">{calDate}</strong>.</p>
            </div>
          )}
          {calRecord && (
            <div className="flex items-center gap-3 px-4 py-3 rounded-xl bg-white/[0.04] border border-white/10">
              <p className="text-sm text-gray-300 font-semibold">{formatDate(calRecord.date)}</p>
              <span className={`text-xs font-bold px-2.5 py-0.5 rounded-full border ${STATUS_STYLE[calRecord.status].badge}`}>
                {STATUS_STYLE[calRecord.status].label}
              </span>
            </div>
          )}
        </div>

        {/* ── ATTENDANCE HISTORY ── */}
        <div className="rounded-2xl bg-[#111827] border border-white/[0.07] p-6">
          <div className="flex items-center gap-2 mb-5">
            <Calendar size={16} className="text-[#F47B35]" />
            <h3 className="font-bold text-base text-transparent bg-clip-text bg-gradient-to-r from-[#F47B35] to-[#FF9A5C]">
              Attendance History
            </h3>
            <span className="ml-auto text-xs text-gray-500">{history.length} records</span>
          </div>

          {showLoading ? (
            <div className="flex items-center justify-center h-16">
              <div className="w-6 h-6 border-2 border-[#F47B35]/30 border-t-[#F47B35] rounded-full animate-spin" />
            </div>
          ) : history.length === 0 ? (
            <p className="text-sm text-gray-500 text-center py-6">No attendance records yet.</p>
          ) : (
            <>
              <div className="divide-y divide-white/[0.06] rounded-xl overflow-hidden border border-white/[0.07]">
                <div className="grid grid-cols-3 px-4 py-2 bg-white/[0.03]">
                  {['Date', 'Day', 'Status'].map(h => (
                    <span key={h} className="text-[10px] font-bold text-gray-500 uppercase tracking-wider">{h}</span>
                  ))}
                </div>
                {histSlice.map(r => {
                  const s = STATUS_STYLE[r.status] ?? STATUS_STYLE['not_marked']
                  const d = new Date(r.date + 'T00:00:00')
                  return (
                    <div key={r.id} className="grid grid-cols-3 px-4 py-3 hover:bg-white/[0.02] transition">
                      <p className="text-xs font-semibold text-white">
                        {d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
                      </p>
                      <p className="text-xs text-gray-500">
                        {d.toLocaleDateString('en-IN', { weekday: 'long' })}
                      </p>
                      <span className={`inline-flex items-center gap-1.5 text-xs font-bold ${s.badge.split(' ')[0]}`}>
                        <span className={`w-2 h-2 rounded-full ${s.dot}`} />
                        {s.label}
                      </span>
                    </div>
                  )
                })}
              </div>

              {totalHistPages > 1 && (
                <div className="flex items-center justify-between mt-4">
                  <button
                    onClick={() => setHistPage(p => Math.max(0, p - 1))}
                    disabled={histPage === 0}
                    className="flex items-center gap-1 px-3 py-1.5 rounded-lg border border-white/10 text-gray-400 hover:text-white hover:border-white/20 disabled:opacity-30 text-xs transition"
                  >
                    <ChevronLeft size={14} /> Prev
                  </button>
                  <span className="text-xs text-gray-500">Page {histPage + 1} of {totalHistPages}</span>
                  <button
                    onClick={() => setHistPage(p => Math.min(totalHistPages - 1, p + 1))}
                    disabled={histPage >= totalHistPages - 1}
                    className="flex items-center gap-1 px-3 py-1.5 rounded-lg border border-white/10 text-gray-400 hover:text-white hover:border-white/20 disabled:opacity-30 text-xs transition"
                  >
                    Next <ChevronRight size={14} />
                  </button>
                </div>
              )}
            </>
          )}
        </div>

      </div>
    </AppLayout>
  )
}
