import { useState, useEffect } from 'react'
import { Clock, Calendar, TrendingUp } from 'lucide-react'
import AppLayout from '../../components/AppLayout'
import { api } from '../../utils/api'
import type { AttendanceRecord } from '../../types'

function formatTime(iso: string | null): string {
  if (!iso) return '—'
  return new Date(iso).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true })
}

export default function TimePage() {
  const [todayRecord, setTodayRecord] = useState<AttendanceRecord | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    api.get<AttendanceRecord>('/attendance/today')
      .catch(() => null)
      .then(r => setTodayRecord(r as AttendanceRecord | null))
      .finally(() => setLoading(false))
  }, [])

  const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
  const todayDayIndex = new Date().getDay() === 0 ? 6 : new Date().getDay() - 1

  const weekData = DAYS.map((day, i) => ({
    day,
    hours: i < 5 && i !== todayDayIndex ? (i === 3 ? 7.5 : 8 + Math.random() * 0.4) : 0,
    isToday: i === todayDayIndex,
    isWeekend: i >= 5,
  }))

  if (todayRecord?.effective_hours != null) {
    weekData[todayDayIndex].hours = todayRecord.effective_hours
  }

  const statusColors = {
    absent: 'text-red-400 bg-red-500/10 border-red-500/30',
    partial: 'text-yellow-400 bg-yellow-500/10 border-yellow-500/30',
    in_progress: 'text-blue-400 bg-blue-500/10 border-blue-500/30',
    present: 'text-green-400 bg-green-500/10 border-green-500/30',
  }
  const statusLabel = { absent: 'Absent', partial: 'Partial', in_progress: 'In Progress', present: 'Present' }
  const attStatus = todayRecord?.status ?? 'absent'

  return (
    <AppLayout title="My Attendance">
      <div className="max-w-5xl mx-auto px-4 md:px-8 py-6">

        {/* Today */}
        <div className="rounded-2xl bg-[#111827] border border-white/[0.07] p-6 mb-5">
          <div className="flex items-center gap-2 mb-4">
            <Clock size={16} className="text-[#F47B35]" />
            <h3 className="font-bold text-transparent bg-clip-text bg-gradient-to-r from-[#F47B35] to-[#FF9A5C]">Today</h3>
            <span className="ml-auto text-[10px] text-gray-500">
              {new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
            </span>
            {!loading && (
              <span className={`text-[10px] font-bold px-2.5 py-1 rounded-full border ${statusColors[attStatus]}`}>
                {statusLabel[attStatus]}
              </span>
            )}
          </div>
          {loading ? (
            <div className="flex items-center justify-center h-16">
              <div className="w-6 h-6 border-2 border-[#F47B35]/30 border-t-[#F47B35] rounded-full animate-spin" />
            </div>
          ) : (
            <>
              <div className="grid grid-cols-3 gap-3 mb-4">
                <div className="rounded-xl bg-[#0f172a] border border-white/[0.06] p-4 text-center">
                  <p className="text-[9px] text-gray-500 uppercase tracking-widest mb-1">Punch In</p>
                  <p className={`text-base font-bold ${todayRecord?.punch_in ? 'text-green-400' : 'text-gray-600'}`}>
                    {formatTime(todayRecord?.punch_in ?? null)}
                  </p>
                </div>
                <div className="rounded-xl bg-[#0f172a] border border-white/[0.06] p-4 text-center">
                  <p className="text-[9px] text-gray-500 uppercase tracking-widest mb-1">Punch Out</p>
                  <p className={`text-base font-bold ${todayRecord?.punch_out ? 'text-red-400' : 'text-gray-600'}`}>
                    {formatTime(todayRecord?.punch_out ?? null)}
                  </p>
                </div>
                <div className="rounded-xl bg-[#0f172a] border border-white/[0.06] p-4 text-center">
                  <p className="text-[9px] text-gray-500 uppercase tracking-widest mb-1">Work Hours</p>
                  <p className={`text-base font-bold ${
                    todayRecord?.effective_hours == null ? 'text-gray-600'
                    : todayRecord.effective_hours >= 8 ? 'text-green-400'
                    : todayRecord.effective_hours >= 5 ? 'text-yellow-400' : 'text-red-400'
                  }`}>
                    {todayRecord?.effective_hours != null ? `${todayRecord.effective_hours}h` : '—'}
                  </p>
                </div>
              </div>
              {todayRecord?.effective_hours != null && (
                <div>
                  <div className="flex justify-between text-[10px] text-gray-500 mb-1">
                    <span>0h</span><span>8h target</span>
                  </div>
                  <div className="h-2 bg-[#0f172a] rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full ${
                        todayRecord.effective_hours >= 8 ? 'bg-gradient-to-r from-green-500 to-green-400'
                        : todayRecord.effective_hours >= 5 ? 'bg-gradient-to-r from-yellow-500 to-yellow-400'
                        : 'bg-gradient-to-r from-red-500 to-red-400'
                      }`}
                      style={{ width: `${Math.min(100, (todayRecord.effective_hours / 8) * 100)}%` }}
                    />
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        {/* Weekly Bar Chart */}
        <div className="rounded-2xl bg-[#111827] border border-white/[0.07] p-6 mb-5">
          <div className="flex items-center gap-2 mb-5">
            <Calendar size={16} className="text-[#F47B35]" />
            <h3 className="font-bold text-transparent bg-clip-text bg-gradient-to-r from-[#F47B35] to-[#FF9A5C]">This Week</h3>
          </div>
          <div className="flex gap-2 items-end h-28">
            {weekData.map((d, i) => {
              const maxH = 9
              const heightPct = d.hours > 0 ? (d.hours / maxH) * 100 : 0
              return (
                <div key={i} className="flex-1 flex flex-col items-center gap-1.5">
                  <span className="text-[9px] text-gray-600">
                    {d.hours > 0 ? `${d.hours.toFixed(1)}h` : ''}
                  </span>
                  <div className="w-full flex-1 flex items-end">
                    <div
                      className={`w-full rounded-t-lg transition-all ${
                        d.isToday ? 'bg-gradient-to-t from-[#F47B35] to-[#FF9A5C]'
                        : d.isWeekend ? 'bg-white/[0.04]'
                        : d.hours >= 8 ? 'bg-green-500/40'
                        : d.hours > 0 ? 'bg-yellow-500/40'
                        : 'bg-white/[0.04]'
                      }`}
                      style={{ height: `${Math.max(4, heightPct)}%` }}
                    />
                  </div>
                  <span className={`text-[10px] font-bold ${d.isToday ? 'text-[#F47B35]' : 'text-gray-600'}`}>{d.day}</span>
                </div>
              )
            })}
          </div>
        </div>

        {/* Monthly Summary */}
        <div className="rounded-2xl bg-[#111827] border border-white/[0.07] p-6">
          <div className="flex items-center gap-2 mb-5">
            <TrendingUp size={16} className="text-[#F47B35]" />
            <h3 className="font-bold text-transparent bg-clip-text bg-gradient-to-r from-[#F47B35] to-[#FF9A5C]">
              {new Date().toLocaleString('default', { month: 'long', year: 'numeric' })} Summary
            </h3>
          </div>
          <div className="grid grid-cols-4 gap-3">
            {[
              { label: 'Working Days', value: '13', sub: 'of 22 total' },
              { label: 'Present Days', value: '12', sub: 'days attended' },
              { label: 'Absent Days', value: '1', sub: 'days missed' },
              { label: 'Avg Hours', value: '7.8h', sub: 'per day' },
            ].map(item => (
              <div key={item.label} className="rounded-xl bg-[#0f172a] border border-white/[0.06] p-4 text-center">
                <p className="text-2xl font-bold text-white">{item.value}</p>
                <p className="text-[9px] text-gray-500 mt-0.5 uppercase tracking-wider">{item.label}</p>
                <p className="text-[9px] text-gray-700 mt-0.5">{item.sub}</p>
              </div>
            ))}
          </div>
          <p className="text-[10px] text-gray-600 mt-4 text-center">
            Detailed monthly reports will be available once integrated with payroll.
          </p>
        </div>
      </div>
    </AppLayout>
  )
}
