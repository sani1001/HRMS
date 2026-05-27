import { useState, useEffect } from 'react'
import { TrendingUp } from 'lucide-react'
import AppLayout from '../../components/AppLayout'
import { api } from '../../utils/api'
import { useDelayedLoading } from '../../hooks/useDelayedLoading'

interface EmployeeProductivity {
  user_id: number
  name: string
  role: string
  tasks_total: number
  tasks_done: number
  tasks_in_progress: number
  tasks_blocked: number
  completion_rate: number
  projects_count: number
}

const ROLE_COLOR: Record<string, string> = {
  developer: 'text-blue-400',
  designer: 'text-purple-400',
  tester: 'text-yellow-400',
  project_manager: 'text-[#F47B35]',
  hr: 'text-green-400',
  director: 'text-red-400',
}

export default function ProductivityPage() {
  const [data, setData] = useState<EmployeeProductivity[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    api.get<EmployeeProductivity[]>('/pm/productivity')
      .then(setData)
      .catch(() => {})
      .finally(() => setLoading(false))
  }, [])

  const showLoading = useDelayedLoading(loading)
  if (loading) return (
    <AppLayout title="Productivity">
      <div className="flex items-center justify-center h-64">
        {showLoading && <div className="w-8 h-8 border-2 border-[#F47B35]/30 border-t-[#F47B35] rounded-full animate-spin" />}
      </div>
    </AppLayout>
  )

  const avgCompletion = data.length > 0
    ? Math.round(data.reduce((s, d) => s + d.completion_rate, 0) / data.length)
    : 0
  const topPerformer = data[0] ?? null
  const totalDone = data.reduce((s, d) => s + d.tasks_done, 0)

  return (
    <AppLayout title="Productivity">
      <div className="max-w-5xl mx-auto px-4 md:px-8 py-6 space-y-6">

        {/* Summary */}
        <div className="grid grid-cols-3 gap-4">
          {[
            { label: 'Team Members', value: data.length, color: 'from-blue-500 to-blue-600' },
            { label: 'Avg Completion', value: `${avgCompletion}%`, color: 'from-[#F47B35] to-[#E8561E]' },
            { label: 'Tasks Done', value: totalDone, color: 'from-green-500 to-green-600' },
          ].map(s => (
            <div key={s.label} className="rounded-2xl bg-[#111827] border border-white/[0.07] p-5">
              <p className="text-[10px] font-bold text-gray-500 uppercase tracking-widest mb-1">{s.label}</p>
              <p className="text-3xl font-bold text-white">{s.value}</p>
              <div className="h-1 bg-white/[0.07] rounded-full mt-2 overflow-hidden">
                <div className={`h-full rounded-full bg-gradient-to-r ${s.color}`} style={{ width: '70%' }} />
              </div>
            </div>
          ))}
        </div>

        {/* Top Performer */}
        {topPerformer && topPerformer.tasks_total > 0 && (
          <div className="rounded-2xl bg-gradient-to-r from-[#F47B35]/10 to-[#E8561E]/5 border border-[#F47B35]/20 p-5 flex items-center gap-4">
            <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-[#F47B35] to-[#E8561E] flex items-center justify-center text-sm font-bold text-white flex-shrink-0">
              {topPerformer.name.split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase()}
            </div>
            <div>
              <p className="text-[10px] font-bold text-[#F47B35] uppercase tracking-widest mb-0.5">Top Performer</p>
              <p className="text-sm font-bold text-white">{topPerformer.name}</p>
              <p className="text-xs text-gray-400">{topPerformer.completion_rate}% completion · {topPerformer.tasks_done}/{topPerformer.tasks_total} tasks done</p>
            </div>
            <TrendingUp size={28} className="ml-auto text-[#F47B35] opacity-50" />
          </div>
        )}

        {/* Employee Table */}
        {data.length === 0 ? (
          <div className="text-center py-16 text-gray-600">
            <TrendingUp size={40} className="mx-auto mb-3 opacity-30" />
            <p className="text-sm">No productivity data yet. Assign tasks to team members to see metrics here.</p>
          </div>
        ) : (
          <div className="rounded-2xl bg-[#111827] border border-white/[0.07] overflow-hidden">
            <div className="px-5 py-4 border-b border-white/[0.07]">
              <h3 className="font-bold text-white flex items-center gap-2">
                <TrendingUp size={16} className="text-[#F47B35]" /> Team Productivity
              </h3>
            </div>
            <div className="divide-y divide-white/[0.04]">
              {data.map((emp, idx) => (
                <div key={emp.user_id} className="px-5 py-4 flex items-center gap-4">
                  <div className="w-7 h-7 rounded-full bg-gradient-to-br from-[#F47B35]/20 to-[#E8561E]/10 border border-[#F47B35]/20 flex items-center justify-center text-[10px] font-bold text-[#F47B35] flex-shrink-0">
                    {idx + 1}
                  </div>
                  <div className="w-8 h-8 rounded-full bg-gradient-to-br from-[#F47B35] to-[#E8561E] flex items-center justify-center text-xs font-bold text-white flex-shrink-0">
                    {emp.name.split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase()}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between mb-1">
                      <div>
                        <span className="text-sm font-semibold text-white">{emp.name}</span>
                        <span className={`text-[10px] ml-2 capitalize ${ROLE_COLOR[emp.role] ?? 'text-gray-400'}`}>{emp.role.replace('_', ' ')}</span>
                      </div>
                      <span className="text-sm font-bold text-white">{emp.completion_rate}%</span>
                    </div>
                    <div className="h-1.5 bg-white/[0.07] rounded-full overflow-hidden mb-1.5">
                      <div className={`h-full rounded-full transition-all ${
                        emp.completion_rate >= 80 ? 'bg-gradient-to-r from-green-500 to-green-400' :
                        emp.completion_rate >= 50 ? 'bg-gradient-to-r from-[#F47B35] to-[#E8561E]' :
                        'bg-gradient-to-r from-yellow-500 to-yellow-400'
                      }`} style={{ width: `${emp.completion_rate}%` }} />
                    </div>
                    <div className="flex gap-3 text-[10px] text-gray-500">
                      <span>{emp.tasks_total} tasks</span>
                      <span className="text-green-400">{emp.tasks_done} done</span>
                      <span className="text-blue-400">{emp.tasks_in_progress} in progress</span>
                      {emp.tasks_blocked > 0 && <span className="text-red-400">{emp.tasks_blocked} blocked</span>}
                      <span>{emp.projects_count} project{emp.projects_count !== 1 ? 's' : ''}</span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </AppLayout>
  )
}
