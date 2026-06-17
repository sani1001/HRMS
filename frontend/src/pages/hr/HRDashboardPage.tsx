import { useState, useEffect } from 'react'
import AppLayout from '../../components/AppLayout'
import { api } from '../../utils/api'
import { useDelayedLoading } from '../../hooks/useDelayedLoading'
import {
  Users, UserCheck, UserMinus, Clock, Calendar, CreditCard,
  Briefcase, AlertCircle, TrendingUp, Building2, Cake, CheckCircle2,
} from 'lucide-react'

interface BirthdayReminder {
  employee_id: number
  employee_name: string
  photo_url: string | null
  department: string | null
  reminder_id: number | null
  acknowledged: boolean
  acknowledged_at: string | null
}

interface DashboardData {
  headcount: number
  on_hold: number
  on_notice: number
  present_today: number
  on_leave_today: number
  absent_today: number
  attendance_rate: number
  pending_leaves: number
  pending_claims: number
  pending_resignations: number
  new_hires_this_month: number
  open_it_tickets: number
  salary_published_this_month: number
  open_jobs: number
  total_candidates: number
  avg_hours_this_month: number
  dept_distribution: { department: string; count: number }[]
  attendance_trend: { date: string; present: number }[]
  role_distribution: { role: string; count: number }[]
  claims_by_status: Record<string, number>
}

function KPI({
  icon: Icon, label, value, sub, color = 'text-[#F47B35]', alert = false,
}: {
  icon: React.ElementType; label: string; value: string | number; sub?: string
  color?: string; alert?: boolean
}) {
  return (
    <div className={`rounded-2xl bg-[#111827] border p-5 ${alert ? 'border-yellow-500/30' : 'border-white/[0.07]'}`}>
      <div className="flex items-start justify-between mb-3">
        <p className="text-[10px] font-bold tracking-widest uppercase text-gray-500">{label}</p>
        <Icon size={16} className={color} />
      </div>
      <p className="text-3xl font-bold text-white">{value}</p>
      {sub && <p className="text-[10px] text-gray-600 mt-1">{sub}</p>}
    </div>
  )
}

export default function HRDashboardPage() {
  const [data, setData] = useState<DashboardData | null>(null)
  const [loading, setLoading] = useState(true)
  const [birthdays, setBirthdays] = useState<BirthdayReminder[]>([])
  const [ackLoading, setAckLoading] = useState<number | null>(null)

  useEffect(() => {
    api.get<DashboardData>('/hr/dashboard')
      .then(setData)
      .catch(() => {})
      .finally(() => setLoading(false))
    api.get<BirthdayReminder[]>('/hr/birthday-reminders/today')
      .then(setBirthdays)
      .catch(() => {})
  }, [])

  async function handleAcknowledge(reminder: BirthdayReminder) {
    if (!reminder.reminder_id || reminder.acknowledged) return
    setAckLoading(reminder.employee_id)
    try {
      await api.post(`/hr/birthday-reminders/${reminder.reminder_id}/acknowledge`, {})
      setBirthdays(prev => prev.map(b =>
        b.employee_id === reminder.employee_id
          ? { ...b, acknowledged: true, acknowledged_at: new Date().toISOString() }
          : b
      ))
    } catch { /* silent */ }
    finally { setAckLoading(null) }
  }

  const maxTrend = data ? Math.max(...data.attendance_trend.map(t => t.present), 1) : 1
  const showLoading = useDelayedLoading(loading)

  return (
    <AppLayout title="HR Dashboard">
      <div className="max-w-7xl mx-auto px-4 md:px-8 py-6 space-y-6">

        {showLoading && (
          <div className="flex items-center justify-center py-20">
            <div className="w-8 h-8 border-2 border-[#F47B35]/30 border-t-[#F47B35] rounded-full animate-spin" />
          </div>
        )}

        {data && (
          <>
            {/* Headcount KPIs */}
            <div>
              <p className="text-[10px] font-bold tracking-widest uppercase text-gray-500 mb-3">Headcount</p>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                <KPI icon={Users} label="Total" value={data.headcount} />
                <KPI icon={UserCheck} label="Present" value={data.present_today} color="text-green-400"
                  sub={`${data.attendance_rate}% rate`} />
                <KPI icon={Calendar} label="On Leave" value={data.on_leave_today} color="text-blue-400" />
                <KPI icon={UserMinus} label="Absent" value={data.absent_today} color="text-red-400" />
                <KPI icon={AlertCircle} label="On Hold" value={data.on_hold} color="text-yellow-400" alert={data.on_hold > 0} />
                <KPI icon={Clock} label="Notice Period" value={data.on_notice} color="text-orange-400" />
              </div>
            </div>

            {/* Pending Actions */}
            <div>
              <p className="text-[10px] font-bold tracking-widest uppercase text-gray-500 mb-3">Pending Actions</p>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <KPI icon={Calendar} label="Leave Requests" value={data.pending_leaves}
                  color="text-yellow-400" alert={data.pending_leaves > 0} />
                <KPI icon={CreditCard} label="Claims" value={data.pending_claims}
                  color="text-yellow-400" alert={data.pending_claims > 0} />
                <KPI icon={AlertCircle} label="Resignations" value={data.pending_resignations}
                  color="text-red-400" alert={data.pending_resignations > 0} />
                <KPI icon={AlertCircle} label="IT Tickets" value={data.open_it_tickets}
                  color="text-orange-400" />
              </div>
            </div>

            {/* Recruitment + Salary */}
            <div>
              <p className="text-[10px] font-bold tracking-widest uppercase text-gray-500 mb-3">Recruitment & Payroll</p>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <KPI icon={Briefcase} label="Open Jobs" value={data.open_jobs} color="text-purple-400" />
                <KPI icon={Users} label="Total Candidates" value={data.total_candidates} color="text-purple-400" />
                <KPI icon={TrendingUp} label="New Hires (Month)" value={data.new_hires_this_month} color="text-green-400" />
                <KPI icon={CreditCard} label="Slips Published" value={data.salary_published_this_month} color="text-green-400" />
              </div>
            </div>

            {/* Charts row */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">

              {/* Attendance trend */}
              <div className="lg:col-span-2 rounded-2xl bg-[#111827] border border-white/[0.07] p-5 overflow-hidden">
                <p className="text-xs font-bold text-white mb-4 flex items-center gap-2">
                  <TrendingUp size={14} className="text-[#F47B35]" /> 7-Day Attendance Trend
                </p>
                <div className="flex gap-1.5">
                  {data.attendance_trend.map(t => {
                    const pct = (t.present / maxTrend) * 100
                    const day = new Date(t.date).toLocaleDateString('en-IN', { weekday: 'short' })
                    return (
                      <div key={t.date} className="flex-1 flex flex-col items-center gap-1">
                        <span className="text-[9px] text-gray-500 leading-none">{t.present}</span>
                        <div className="w-full overflow-hidden rounded-t-md" style={{ height: '72px' }}>
                          <div className="w-full h-full flex items-end">
                            <div
                              className="w-full rounded-t-md bg-gradient-to-t from-[#F47B35] to-[#FF9A5C] transition-all"
                              style={{ height: `${Math.max(pct, 4)}%` }}
                            />
                          </div>
                        </div>
                        <span className="text-[9px] text-gray-500 leading-none">{day}</span>
                      </div>
                    )
                  })}
                </div>
              </div>

              {/* Dept distribution */}
              <div className="rounded-2xl bg-[#111827] border border-white/[0.07] p-5">
                <p className="text-xs font-bold text-white mb-4 flex items-center gap-2">
                  <Building2 size={14} className="text-[#F47B35]" /> Dept Distribution
                </p>
                {data.dept_distribution.length === 0 ? (
                  <p className="text-xs text-gray-600">No profile data yet</p>
                ) : (
                  <div className="space-y-2">
                    {data.dept_distribution.map(d => {
                      const pct = Math.round((d.count / data.headcount) * 100) || 0
                      return (
                        <div key={d.department}>
                          <div className="flex justify-between text-[10px] text-gray-400 mb-1">
                            <span className="truncate">{d.department}</span>
                            <span>{d.count}</span>
                          </div>
                          <div className="h-1.5 bg-white/[0.07] rounded-full overflow-hidden">
                            <div className="h-full rounded-full bg-gradient-to-r from-[#F47B35] to-[#FF9A5C]" style={{ width: `${pct}%` }} />
                          </div>
                        </div>
                      )
                    })}
                  </div>
                )}
              </div>
            </div>

            {/* Claims by status */}
            <div className="rounded-2xl bg-[#111827] border border-white/[0.07] p-5">
              <p className="text-xs font-bold text-white mb-4">Claims Pipeline</p>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {[
                  { key: 'submitted', label: 'Submitted', color: 'bg-yellow-500' },
                  { key: 'manager_approved', label: 'Mgr Approved', color: 'bg-blue-500' },
                  { key: 'finance_approved', label: 'Finance OK', color: 'bg-purple-500' },
                  { key: 'paid', label: 'Paid', color: 'bg-green-500' },
                ].map(s => (
                  <div key={s.key} className="rounded-xl bg-white/[0.04] border border-white/10 p-4">
                    <div className={`w-2 h-2 rounded-full ${s.color} mb-2`} />
                    <p className="text-2xl font-bold text-white">{data.claims_by_status[s.key] ?? 0}</p>
                    <p className="text-[10px] text-gray-500 mt-0.5">{s.label}</p>
                  </div>
                ))}
              </div>
            </div>
          </>
        )}

        {/* ── Birthday Reminders ── */}
        {birthdays.length > 0 && (
          <div className="rounded-2xl border border-pink-500/20 p-5" style={{ background: 'linear-gradient(135deg,rgba(236,72,153,.07),rgba(168,85,247,.07))' }}>
            <div className="flex items-center gap-3 mb-4">
              <div className="w-8 h-8 rounded-xl flex items-center justify-center bg-pink-500/15">
                <Cake size={15} className="text-pink-400" />
              </div>
              <div>
                <h2 className="font-extrabold text-[15px] text-white">Birthdays Today</h2>
                <p className="text-[11px] text-pink-300/60 mt-0.5">Hourly reminders sent until cake order is confirmed</p>
              </div>
              <span className="ml-auto text-xs font-bold px-2.5 py-1 rounded-full bg-pink-500/15 text-pink-300 border border-pink-500/20">
                {birthdays.filter(b => !b.acknowledged).length} pending
              </span>
            </div>
            <div className="space-y-3">
              {birthdays.map(b => (
                <div
                  key={b.employee_id}
                  className={`flex items-center gap-4 px-4 py-3 rounded-xl border transition ${
                    b.acknowledged
                      ? 'border-green-500/20 bg-green-500/[0.06]'
                      : 'border-pink-500/20 bg-pink-500/[0.06]'
                  }`}
                >
                  {/* Avatar */}
                  <div className="w-9 h-9 rounded-full bg-gradient-to-br from-pink-500 to-purple-500 flex items-center justify-center text-[11px] font-extrabold text-white flex-shrink-0">
                    {b.employee_name.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2)}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="font-bold text-sm text-white truncate">{b.employee_name}</p>
                    {b.department && <p className="text-[11px] text-gray-500 truncate">{b.department}</p>}
                  </div>
                  {b.acknowledged ? (
                    <span className="flex items-center gap-1.5 text-xs font-bold text-green-400">
                      <CheckCircle2 size={14} /> Cake Ordered
                    </span>
                  ) : (
                    <button
                      onClick={() => handleAcknowledge(b)}
                      disabled={ackLoading === b.employee_id || !b.reminder_id}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-pink-500/20 border border-pink-500/30 text-pink-300 hover:bg-pink-500/30 transition disabled:opacity-50"
                    >
                      {ackLoading === b.employee_id
                        ? <span className="w-3 h-3 border border-pink-300/30 border-t-pink-300 rounded-full animate-spin" />
                        : <Cake size={12} />}
                      Cake Ordered
                    </button>
                  )}
                </div>
              ))}
            </div>
            <p className="text-[10px] text-gray-600 mt-3">
              Clicking "Cake Ordered" stops all further email reminders for that employee today.
            </p>
          </div>
        )}
      </div>
    </AppLayout>
  )
}
