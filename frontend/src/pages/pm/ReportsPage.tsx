import { useState, useEffect } from 'react'
import { BarChart2, CheckSquare, Briefcase, Users, Clock } from 'lucide-react'
import AppLayout from '../../components/AppLayout'
import { api } from '../../utils/api'
import { useDelayedLoading } from '../../hooks/useDelayedLoading'

interface Summary {
  projects: {
    total: number
    by_status: Record<string, number>
  }
  tasks: {
    total: number
    by_status: Record<string, number>
    by_priority: Record<string, number>
  }
  assignments: { active: number }
  teams: { total: number }
}

interface ProjectReport {
  id: number
  name: string
  status: string
  client_name: string | null
  start_date: string | null
  end_date: string | null
  tasks_total: number
  tasks_done: number
  tasks_blocked: number
  members: number
  completion_pct: number
}

const STATUS_COLOR: Record<string, string> = {
  planning: 'bg-blue-500',
  active: 'bg-green-500',
  on_hold: 'bg-yellow-500',
  completed: 'bg-gray-500',
}
const TASK_STATUS_COLOR: Record<string, string> = {
  todo: 'bg-gray-500',
  in_progress: 'bg-blue-500',
  done: 'bg-green-500',
  blocked: 'bg-red-500',
}
const PRIORITY_COLOR: Record<string, string> = {
  low: 'bg-gray-500',
  medium: 'bg-yellow-500',
  high: 'bg-orange-500',
  critical: 'bg-red-500',
}

export default function ReportsPage() {
  const [summary, setSummary] = useState<Summary | null>(null)
  const [projectReports, setProjectReports] = useState<ProjectReport[]>([])

  useEffect(() => {
    api.get<Summary>('/pm/reports/summary').then(setSummary).catch(() => {})
    api.get<ProjectReport[]>('/pm/reports/projects').then(setProjectReports).catch(() => {})
  }, [])

  const showLoading = useDelayedLoading(!summary)
  if (!summary) return (
    <AppLayout title="Reports">
      <div className="flex items-center justify-center h-64">
        {showLoading && <div className="w-8 h-8 border-2 border-[#F47B35]/30 border-t-[#F47B35] rounded-full animate-spin" />}
      </div>
    </AppLayout>
  )

  const kpis = [
    { label: 'Total Projects', value: summary.projects.total, icon: Briefcase, color: 'from-blue-500 to-blue-600' },
    { label: 'Active Tasks', value: summary.tasks.by_status.in_progress ?? 0, icon: Clock, color: 'from-[#F47B35] to-[#E8561E]' },
    { label: 'Tasks Completed', value: summary.tasks.by_status.done ?? 0, icon: CheckSquare, color: 'from-green-500 to-green-600' },
    { label: 'Active Teams', value: summary.teams.total, icon: Users, color: 'from-purple-500 to-purple-600' },
  ]

  return (
    <AppLayout title="Reports">
      <div className="max-w-6xl mx-auto px-4 md:px-8 py-6 space-y-6">

        {/* KPI Cards */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          {kpis.map(k => (
            <div key={k.label} className="rounded-2xl bg-[#111827] border border-white/[0.07] p-5">
              <div className="flex items-center justify-between mb-3">
                <p className="text-[10px] font-bold text-gray-500 uppercase tracking-widest">{k.label}</p>
                <div className={`w-8 h-8 rounded-xl bg-gradient-to-br ${k.color} flex items-center justify-center`}>
                  <k.icon size={14} className="text-white" />
                </div>
              </div>
              <p className="text-3xl font-bold text-white">{k.value}</p>
            </div>
          ))}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* Project Status Distribution */}
          <div className="rounded-2xl bg-[#111827] border border-white/[0.07] p-5">
            <h3 className="font-bold text-white mb-4 flex items-center gap-2">
              <Briefcase size={16} className="text-[#F47B35]" /> Project Status
            </h3>
            <div className="space-y-3">
              {Object.entries(summary.projects.by_status).map(([status, count]) => {
                const pct = summary.projects.total > 0 ? Math.round((count / summary.projects.total) * 100) : 0
                return (
                  <div key={status}>
                    <div className="flex justify-between text-xs mb-1">
                      <span className="text-gray-400 capitalize">{status.replace('_', ' ')}</span>
                      <span className="text-gray-500">{count} ({pct}%)</span>
                    </div>
                    <div className="h-2 bg-white/[0.07] rounded-full overflow-hidden">
                      <div className={`h-full rounded-full ${STATUS_COLOR[status] ?? 'bg-gray-500'} transition-all`}
                        style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                )
              })}
            </div>
          </div>

          {/* Task Status Distribution */}
          <div className="rounded-2xl bg-[#111827] border border-white/[0.07] p-5">
            <h3 className="font-bold text-white mb-4 flex items-center gap-2">
              <CheckSquare size={16} className="text-[#F47B35]" /> Task Status
            </h3>
            <div className="space-y-3">
              {Object.entries(summary.tasks.by_status).map(([status, count]) => {
                const pct = summary.tasks.total > 0 ? Math.round((count / summary.tasks.total) * 100) : 0
                return (
                  <div key={status}>
                    <div className="flex justify-between text-xs mb-1">
                      <span className="text-gray-400 capitalize">{status.replace('_', ' ')}</span>
                      <span className="text-gray-500">{count} ({pct}%)</span>
                    </div>
                    <div className="h-2 bg-white/[0.07] rounded-full overflow-hidden">
                      <div className={`h-full rounded-full ${TASK_STATUS_COLOR[status] ?? 'bg-gray-500'} transition-all`}
                        style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                )
              })}
            </div>
          </div>

          {/* Priority Distribution */}
          <div className="rounded-2xl bg-[#111827] border border-white/[0.07] p-5">
            <h3 className="font-bold text-white mb-4 flex items-center gap-2">
              <BarChart2 size={16} className="text-[#F47B35]" /> Task Priority
            </h3>
            <div className="grid grid-cols-2 gap-3">
              {Object.entries(summary.tasks.by_priority).map(([priority, count]) => (
                <div key={priority} className="rounded-xl bg-white/[0.03] border border-white/[0.06] p-3">
                  <div className="flex items-center gap-2 mb-1">
                    <div className={`w-2 h-2 rounded-full ${PRIORITY_COLOR[priority] ?? 'bg-gray-500'}`} />
                    <span className="text-[10px] text-gray-400 capitalize font-semibold">{priority}</span>
                  </div>
                  <p className="text-2xl font-bold text-white">{count}</p>
                </div>
              ))}
            </div>
          </div>

          {/* Quick Stats */}
          <div className="rounded-2xl bg-[#111827] border border-white/[0.07] p-5">
            <h3 className="font-bold text-white mb-4">Quick Stats</h3>
            <div className="space-y-3">
              {[
                { label: 'Blocked Tasks', value: summary.tasks.by_status.blocked ?? 0, color: 'text-red-400' },
                { label: 'Active Assignments', value: summary.assignments.active, color: 'text-green-400' },
                { label: 'Total Tasks', value: summary.tasks.total, color: 'text-blue-400' },
                {
                  label: 'Overall Completion',
                  value: `${summary.tasks.total > 0 ? Math.round(((summary.tasks.by_status.done ?? 0) / summary.tasks.total) * 100) : 0}%`,
                  color: 'text-[#F47B35]'
                },
              ].map(stat => (
                <div key={stat.label} className="flex items-center justify-between py-2 border-b border-white/[0.04] last:border-0">
                  <span className="text-sm text-gray-400">{stat.label}</span>
                  <span className={`text-lg font-bold ${stat.color}`}>{stat.value}</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Per-Project Progress */}
        {projectReports.length > 0 && (
          <div className="rounded-2xl bg-[#111827] border border-white/[0.07] p-5">
            <h3 className="font-bold text-white mb-4 flex items-center gap-2">
              <Briefcase size={16} className="text-[#F47B35]" /> Per-Project Progress
            </h3>
            <div className="space-y-4">
              {projectReports.map(p => (
                <div key={p.id}>
                  <div className="flex items-center justify-between mb-1.5">
                    <div>
                      <span className="text-sm font-semibold text-white">{p.name}</span>
                      {p.client_name && <span className="text-[10px] text-gray-500 ml-2">{p.client_name}</span>}
                    </div>
                    <div className="flex items-center gap-3 text-[10px] text-gray-500">
                      {p.tasks_blocked > 0 && <span className="text-red-400">{p.tasks_blocked} blocked</span>}
                      <span>{p.tasks_done}/{p.tasks_total} tasks</span>
                      <span className="font-bold text-white">{p.completion_pct}%</span>
                    </div>
                  </div>
                  <div className="h-2 bg-white/[0.07] rounded-full overflow-hidden">
                    <div className="h-full rounded-full bg-gradient-to-r from-[#F47B35] to-[#E8561E] transition-all"
                      style={{ width: `${p.completion_pct}%` }} />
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
