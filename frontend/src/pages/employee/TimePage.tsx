import { useState, useEffect, useCallback } from 'react'
import { Clock, Calendar, TrendingUp, MapPin, Wifi, Search, ChevronLeft, ChevronRight } from 'lucide-react'
import AppLayout from '../../components/AppLayout'
import { api } from '../../utils/api'
import type { AttendanceRecord } from '../../types'
import { useDelayedLoading } from '../../hooks/useDelayedLoading'

// ── helpers ────────────────────────────────────────────────────────────

function formatTime(iso: string | null): string {
  if (!iso) return '—'
  return new Date(iso).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true })
}

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })
}

function fmtHours(h: number | null | undefined): string {
  if (h == null) return '—'
  return `${h.toFixed(2)}h`
}

const STATUS_COLORS: Record<string, string> = {
  absent: 'text-red-400 bg-red-500/10 border-red-500/30',
  partial: 'text-yellow-400 bg-yellow-500/10 border-yellow-500/30',
  in_progress: 'text-blue-400 bg-blue-500/10 border-blue-500/30',
  present: 'text-green-400 bg-green-500/10 border-green-500/30',
}
const STATUS_LABEL: Record<string, string> = {
  absent: 'Absent', partial: 'Partial', in_progress: 'In Progress', present: 'Present',
}

// ── interfaces ─────────────────────────────────────────────────────────

interface MonthlySummary {
  working_days_elapsed: number
  days_present: number
  absent_days: number
  avg_hours: number
}

// ── sub-components ─────────────────────────────────────────────────────

function AttendanceCard({ record, loading }: { record: AttendanceRecord | null; loading: boolean }) {
  const attStatus = record?.status ?? 'absent'
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-3 gap-3">
        <div className="rounded-xl bg-white/[0.04] border border-white/10 p-4 text-center">
          <p className="text-[10px] text-gray-400 uppercase tracking-widest mb-1.5">Punch In</p>
          <p className={`text-lg font-bold ${record?.punch_in ? 'text-green-400' : 'text-gray-600'}`}>
            {loading ? '…' : formatTime(record?.punch_in ?? null)}
          </p>
        </div>
        <div className="rounded-xl bg-white/[0.04] border border-white/10 p-4 text-center">
          <p className="text-[10px] text-gray-400 uppercase tracking-widest mb-1.5">Punch Out</p>
          <p className={`text-lg font-bold ${record?.punch_out ? 'text-red-400' : 'text-gray-600'}`}>
            {loading ? '…' : formatTime(record?.punch_out ?? null)}
          </p>
        </div>
        <div className="rounded-xl bg-white/[0.04] border border-white/10 p-4 text-center">
          <p className="text-[10px] text-gray-400 uppercase tracking-widest mb-1.5">Work Hours</p>
          <p className={`text-lg font-bold ${
            record?.effective_hours == null ? 'text-gray-600'
            : record.effective_hours >= 8 ? 'text-green-400'
            : record.effective_hours >= 5 ? 'text-yellow-400' : 'text-red-400'
          }`}>
            {loading ? '…' : fmtHours(record?.effective_hours)}
          </p>
        </div>
      </div>

      {/* Work hours progress bar */}
      {record?.effective_hours != null && (
        <div>
          <div className="flex justify-between text-xs text-gray-400 mb-1.5 font-medium">
            <span>0h</span>
            <span>{record.effective_hours.toFixed(2)}h worked / 9h target</span>
            <span>9h</span>
          </div>
          <div className="h-3 bg-white/[0.08] rounded-full overflow-hidden border border-white/[0.08]">
            <div
              className={`h-full rounded-full transition-all ${
                record.effective_hours >= 8 ? 'bg-gradient-to-r from-green-600 to-green-400'
                : record.effective_hours >= 5 ? 'bg-gradient-to-r from-yellow-600 to-yellow-400'
                : 'bg-gradient-to-r from-red-600 to-red-400'
              }`}
              style={{ width: `${Math.min(100, (record.effective_hours / 9) * 100)}%` }}
            />
          </div>
          <div className="flex justify-between mt-1">
            <span className={`text-xs font-semibold ${STATUS_COLORS[attStatus].split(' ')[0]}`}>
              {STATUS_LABEL[attStatus]}
            </span>
            <span className="text-xs text-gray-500">
              {record.punch_out ? 'Lunch deducted if &gt; 5h' : 'Still in progress'}
            </span>
          </div>
        </div>
      )}

      {/* IP + location */}
      {(record?.ip_address || record?.location) && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
          {record?.ip_address && (
            <div className="flex items-center gap-2 px-3 py-2.5 rounded-xl bg-white/[0.04] border border-white/10">
              <Wifi size={13} className="text-[#F47B35] flex-shrink-0" />
              <div className="min-w-0">
                <p className="text-[10px] text-gray-400 uppercase tracking-widest font-medium">Punch-in IP</p>
                <p className="text-sm font-mono text-gray-200 truncate">{record.ip_address}</p>
              </div>
            </div>
          )}
          {record?.location && (
            <div className="flex items-center gap-2 px-3 py-2.5 rounded-xl bg-white/[0.04] border border-white/10">
              <MapPin size={13} className="text-[#F47B35] flex-shrink-0" />
              <div className="min-w-0">
                <p className="text-[10px] text-gray-400 uppercase tracking-widest font-medium">Punch-in Location</p>
                <p className="text-sm font-mono text-gray-200 truncate">{record.location}</p>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  )
}

// ── main component ─────────────────────────────────────────────────────

export default function TimePage() {
  const [todayRecord, setTodayRecord] = useState<AttendanceRecord | null>(null)
  const [weekRecords, setWeekRecords] = useState<AttendanceRecord[]>([])
  const [monthlySummary, setMonthlySummary] = useState<MonthlySummary | null>(null)
  const [history, setHistory] = useState<AttendanceRecord[]>([])
  const [loading, setLoading] = useState(true)

  function localDateStr(d = new Date()): string {
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  }

  // Calendar lookup
  const [calDate, setCalDate] = useState(() => localDateStr())
  const [calRecord, setCalRecord] = useState<AttendanceRecord | null | undefined>(undefined)
  const [calLoading, setCalLoading] = useState(false)

  // History pagination
  const [histPage, setHistPage] = useState(0)
  const HIST_PAGE_SIZE = 7

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const [today, week, summary, hist] = await Promise.all([
        api.get<AttendanceRecord>('/attendance/today').catch(() => null),
        api.get<AttendanceRecord[]>('/attendance/week').catch(() => []),
        api.get<MonthlySummary>('/attendance/monthly-summary').catch(() => null),
        api.get<AttendanceRecord[]>('/attendance/history').catch(() => []),
      ])
      setTodayRecord(today as AttendanceRecord | null)
      setWeekRecords(week as AttendanceRecord[])
      setMonthlySummary(summary as MonthlySummary | null)
      setHistory(hist as AttendanceRecord[])
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { load() }, [load])

  // Calendar date lookup
  async function lookupDate() {
    setCalLoading(true)
    try {
      const r = await api.get<AttendanceRecord | null>(`/attendance/date/${calDate}`).catch(() => null)
      setCalRecord(r as AttendanceRecord | null)
    } finally { setCalLoading(false) }
  }

  // ── Weekly bar chart data ──────────────────────────────────────────
  const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
  const todayDayIndex = new Date().getDay() === 0 ? 6 : new Date().getDay() - 1
  const MAX_BAR_PX = 100
  const MAX_HOURS = 9

  const weekData = DAYS.map((day, i) => {
    const record = weekRecords.find(r => {
      const d = new Date(r.date)
      const dayIdx = d.getDay() === 0 ? 6 : d.getDay() - 1
      return dayIdx === i
    })
    return {
      day,
      hours: record?.effective_hours ?? 0,
      status: record?.status ?? (i < 5 && i <= todayDayIndex ? 'absent' : 'none'),
      isToday: i === todayDayIndex,
      isWeekend: i >= 5,
      hasRecord: !!record,
    }
  })

  const attStatus = todayRecord?.status ?? 'absent'
  const histSlice = history.slice(histPage * HIST_PAGE_SIZE, (histPage + 1) * HIST_PAGE_SIZE)
  const totalHistPages = Math.ceil(history.length / HIST_PAGE_SIZE)
  const showLoading = useDelayedLoading(loading)

  return (
    <AppLayout title="My Attendance">
      <div className="max-w-5xl mx-auto px-4 md:px-8 py-6 space-y-5">

        {/* ── TODAY ── */}
        <div className="rounded-2xl bg-[#111827] border border-white/[0.07] p-6">
          <div className="flex items-center gap-2 mb-5">
            <Clock size={16} className="text-[#F47B35]" />
            <h3 className="font-bold text-base text-transparent bg-clip-text bg-gradient-to-r from-[#F47B35] to-[#FF9A5C]">
              Today
            </h3>
            <span className="ml-auto text-xs text-gray-400 font-medium">
              {new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
            </span>
            {!loading && (
              <span className={`text-xs font-bold px-3 py-1 rounded-full border ${STATUS_COLORS[attStatus]}`}>
                {STATUS_LABEL[attStatus]}
              </span>
            )}
          </div>
          {showLoading ? (
            <div className="flex items-center justify-center h-20">
              <div className="w-6 h-6 border-2 border-[#F47B35]/30 border-t-[#F47B35] rounded-full animate-spin" />
            </div>
          ) : (
            <AttendanceCard record={todayRecord} loading={false} />
          )}
        </div>

        {/* ── WEEKLY BAR CHART ── */}
        <div className="rounded-2xl bg-[#111827] border border-white/[0.07] p-6">
          <div className="flex items-center gap-2 mb-6">
            <Calendar size={16} className="text-[#F47B35]" />
            <h3 className="font-bold text-base text-transparent bg-clip-text bg-gradient-to-r from-[#F47B35] to-[#FF9A5C]">
              This Week
            </h3>
            <span className="ml-auto text-xs text-gray-500">Target: {MAX_HOURS}h / day</span>
          </div>

          {/* Bar chart */}
          <div className="flex gap-3 items-end">
            {weekData.map((d, i) => {
              const barH = d.hours > 0 ? Math.min(MAX_BAR_PX, Math.max(6, (d.hours / MAX_HOURS) * MAX_BAR_PX)) : (d.hasRecord ? 6 : 4)
              const barColor = d.isToday
                ? 'bg-gradient-to-t from-[#F47B35] to-[#FF9A5C]'
                : d.isWeekend
                ? 'bg-white/[0.06]'
                : d.status === 'present' ? 'bg-gradient-to-t from-green-600 to-green-400'
                : d.status === 'partial' ? 'bg-gradient-to-t from-yellow-600 to-yellow-400'
                : d.hours > 0 ? 'bg-gradient-to-t from-blue-600 to-blue-400'
                : 'bg-white/[0.06]'
              return (
                <div key={i} className="flex-1 flex flex-col items-center">
                  {/* Bar */}
                  <div className="w-full flex items-end justify-center overflow-hidden" style={{ height: `${MAX_BAR_PX}px` }}>
                    <div
                      className={`w-full rounded-t-lg transition-all ${barColor}`}
                      style={{ height: `${barH}px` }}
                    />
                  </div>
                  {/* Hours label — below bar, always visible */}
                  <span className={`text-[10px] font-semibold mt-1.5 h-4 text-center ${d.isToday ? 'text-[#F47B35]' : 'text-gray-300'}`}>
                    {d.hours > 0 ? `${d.hours.toFixed(1)}h` : ''}
                  </span>
                  {/* Day label */}
                  <span className={`text-xs font-bold mt-0.5 ${d.isToday ? 'text-[#F47B35]' : 'text-gray-400'}`}>
                    {d.day}
                  </span>
                </div>
              )
            })}
          </div>

          {/* Legend */}
          <div className="flex gap-4 mt-4 text-xs text-gray-500 flex-wrap">
            <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded bg-gradient-to-r from-green-600 to-green-400 inline-block" /> Full day (≥8h)</span>
            <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded bg-gradient-to-r from-yellow-600 to-yellow-400 inline-block" /> Partial</span>
            <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded bg-gradient-to-r from-[#F47B35] to-[#FF9A5C] inline-block" /> Today</span>
            <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded bg-white/[0.06] inline-block border border-white/10" /> No data</span>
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
            <div className="flex items-center justify-center h-20">
              <div className="w-6 h-6 border-2 border-[#F47B35]/30 border-t-[#F47B35] rounded-full animate-spin" />
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {[
                {
                  label: 'Working Days',
                  value: String(monthlySummary?.working_days_elapsed ?? 0),
                  sub: 'weekdays elapsed',
                  color: 'text-blue-300',
                },
                {
                  label: 'Present Days',
                  value: String(monthlySummary?.days_present ?? 0),
                  sub: 'days checked in',
                  color: 'text-green-400',
                },
                {
                  label: 'Absent Days',
                  value: String(monthlySummary?.absent_days ?? 0),
                  sub: 'days missed',
                  color: (monthlySummary?.absent_days ?? 0) > 0 ? 'text-red-400' : 'text-gray-400',
                },
                {
                  label: 'Avg Hours',
                  value: monthlySummary?.avg_hours ? `${monthlySummary.avg_hours}h` : '—',
                  sub: 'per present day',
                  color: (monthlySummary?.avg_hours ?? 0) >= 8 ? 'text-green-400' : 'text-yellow-400',
                },
              ].map(item => (
                <div key={item.label} className="rounded-xl bg-white/[0.04] border border-white/10 p-4 text-center">
                  <p className={`text-2xl font-bold ${item.color}`}>{item.value}</p>
                  <p className="text-xs text-gray-300 mt-1 font-semibold uppercase tracking-wide">{item.label}</p>
                  <p className="text-[10px] text-gray-600 mt-0.5">{item.sub}</p>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* ── CALENDAR DATE LOOKUP ── */}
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
              <p className="text-gray-500 text-sm">No attendance record found for <strong className="text-gray-300">{calDate}</strong>.</p>
            </div>
          )}
          {calRecord && (
            <div className="space-y-3">
              <div className="flex items-center gap-2 mb-3">
                <p className="text-sm text-gray-300 font-semibold">{formatDate(calRecord.date)}</p>
                <span className={`text-xs font-bold px-2.5 py-0.5 rounded-full border ${STATUS_COLORS[calRecord.status]}`}>
                  {STATUS_LABEL[calRecord.status]}
                </span>
              </div>
              <AttendanceCard record={calRecord} loading={false} />
            </div>
          )}
        </div>

        {/* ── CHECK-IN LOCATION HISTORY ── */}
        <div className="rounded-2xl bg-[#111827] border border-white/[0.07] p-6">
          <div className="flex items-center gap-2 mb-5">
            <MapPin size={16} className="text-[#F47B35]" />
            <h3 className="font-bold text-base text-transparent bg-clip-text bg-gradient-to-r from-[#F47B35] to-[#FF9A5C]">
              Check-in Location History
            </h3>
            <span className="ml-auto text-xs text-gray-500">{history.length} records</span>
          </div>

          {showLoading ? (
            <div className="flex items-center justify-center h-20">
              <div className="w-6 h-6 border-2 border-[#F47B35]/30 border-t-[#F47B35] rounded-full animate-spin" />
            </div>
          ) : history.length === 0 ? (
            <p className="text-sm text-gray-500 text-center py-6">No attendance history yet.</p>
          ) : (
            <>
              <div className="divide-y divide-white/[0.06] rounded-xl overflow-hidden border border-white/10">
                {/* Header */}
                <div className="grid grid-cols-12 gap-2 px-4 py-2 bg-white/[0.03]">
                  <span className="col-span-3 text-[10px] font-bold text-gray-500 uppercase tracking-wider">Date</span>
                  <span className="col-span-2 text-[10px] font-bold text-gray-500 uppercase tracking-wider">Punch In</span>
                  <span className="col-span-2 text-[10px] font-bold text-gray-500 uppercase tracking-wider">Punch Out</span>
                  <span className="col-span-1 text-[10px] font-bold text-gray-500 uppercase tracking-wider">Hours</span>
                  <span className="col-span-2 text-[10px] font-bold text-gray-500 uppercase tracking-wider">IP Address</span>
                  <span className="col-span-2 text-[10px] font-bold text-gray-500 uppercase tracking-wider">Location</span>
                </div>
                {histSlice.map(r => (
                  <div key={r.id} className="grid grid-cols-12 gap-2 px-4 py-3 hover:bg-white/[0.02] transition">
                    <div className="col-span-3">
                      <p className="text-xs font-semibold text-white">
                        {new Date(r.date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
                      </p>
                      <p className="text-[10px] text-gray-500">
                        {new Date(r.date).toLocaleDateString('en-IN', { weekday: 'long' })}
                      </p>
                      {r.notes === 'auto_closed' && (
                        <span className="inline-flex items-center gap-1 mt-0.5 text-[9px] font-bold px-1.5 py-0.5 rounded bg-yellow-500/15 text-yellow-400 border border-yellow-500/30">
                          ⚠ Auto-closed
                        </span>
                      )}
                    </div>
                    <p className="col-span-2 text-xs font-mono text-green-400 self-center">{formatTime(r.punch_in)}</p>
                    <div className="col-span-2 self-center">
                      <p className={`text-xs font-mono ${r.notes === 'auto_closed' ? 'text-yellow-400' : 'text-red-400'}`}>
                        {formatTime(r.punch_out)}
                      </p>
                      {r.notes === 'auto_closed' && (
                        <p className="text-[9px] text-yellow-500/70">10:30 AM auto</p>
                      )}
                    </div>
                    <p className={`col-span-1 text-xs font-bold self-center ${
                      r.effective_hours == null ? 'text-gray-600'
                      : r.effective_hours >= 8 ? 'text-green-400'
                      : r.effective_hours >= 5 ? 'text-yellow-400' : 'text-red-400'
                    }`}>{fmtHours(r.effective_hours)}</p>
                    <div className="col-span-2 self-center min-w-0">
                      {r.ip_address
                        ? <p className="text-xs font-mono text-gray-300 truncate">{r.ip_address}</p>
                        : <p className="text-xs text-gray-600">—</p>}
                    </div>
                    <div className="col-span-2 self-center min-w-0">
                      {r.location
                        ? <p className="text-xs font-mono text-gray-300 truncate" title={r.location}>{r.location}</p>
                        : <p className="text-xs text-gray-600">—</p>}
                    </div>
                  </div>
                ))}
              </div>

              {/* Pagination */}
              {totalHistPages > 1 && (
                <div className="flex items-center justify-between mt-4">
                  <button
                    onClick={() => setHistPage(p => Math.max(0, p - 1))}
                    disabled={histPage === 0}
                    className="flex items-center gap-1 px-3 py-1.5 rounded-lg border border-white/10 text-gray-400 hover:text-white hover:border-white/20 disabled:opacity-30 text-xs transition"
                  >
                    <ChevronLeft size={14} /> Prev
                  </button>
                  <span className="text-xs text-gray-500">
                    Page {histPage + 1} of {totalHistPages}
                  </span>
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
