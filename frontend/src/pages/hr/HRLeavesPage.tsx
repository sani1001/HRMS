import { useState, useEffect } from 'react'
import AppLayout from '../../components/AppLayout'
import { api } from '../../utils/api'
import { CheckCircle2, XCircle, ChevronDown } from 'lucide-react'
import { useDelayedLoading } from '../../hooks/useDelayedLoading'

interface LeaveRecord {
  id: number
  user_id: number
  employee_name: string
  employee_email: string
  leave_type: string
  start_date: string
  end_date: string
  reason: string | null
  status: string
  days: number
}

const STATUS_STYLES: Record<string, string> = {
  pending: 'text-yellow-400 bg-yellow-500/10 border-yellow-500/20',
  approved: 'text-green-400 bg-green-500/10 border-green-500/20',
  rejected: 'text-red-400 bg-red-500/10 border-red-500/20',
}

export default function HRLeavesPage() {
  const [leaves, setLeaves] = useState<LeaveRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [filter, setFilter] = useState('pending')
  const [acting, setActing] = useState<number | null>(null)

  const load = (s: string) => {
    setLoading(true)
    const p = s ? `?status=${s}` : ''
    api.get<LeaveRecord[]>(`/hr/leaves${p}`)
      .then(setLeaves)
      .catch(() => {})
      .finally(() => setLoading(false))
  }

  useEffect(() => { load(filter) }, [filter])

  const act = async (id: number, action: 'approve' | 'reject') => {
    setActing(id)
    try {
      await api.post(`/hr/leaves/${id}/${action}`)
      load(filter)
    } catch {}
    setActing(null)
  }

  const showLoading = useDelayedLoading(loading)
  return (
    <AppLayout title="Leave Approval">
      <div className="max-w-5xl mx-auto px-4 md:px-8 py-6">

        <div className="flex items-center gap-3 mb-5">
          <div className="relative">
            <select value={filter} onChange={e => setFilter(e.target.value)}
              className="pl-3 pr-8 py-2.5 rounded-xl bg-[#111827] border border-white/[0.07] text-sm text-white outline-none focus:border-[#F47B35]/60 appearance-none [color-scheme:dark]">
              <option value="">All</option>
              <option value="pending">Pending</option>
              <option value="approved">Approved</option>
              <option value="rejected">Rejected</option>
            </select>
            <ChevronDown size={13} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-500 pointer-events-none" />
          </div>
          <span className="text-xs text-gray-500">{leaves.length} record{leaves.length !== 1 ? 's' : ''}</span>
        </div>

        <div className="rounded-2xl bg-[#111827] border border-white/[0.07] overflow-hidden">
          {showLoading ? (
            <div className="flex items-center justify-center py-16">
              <div className="w-6 h-6 border-2 border-[#F47B35]/30 border-t-[#F47B35] rounded-full animate-spin" />
            </div>
          ) : leaves.length === 0 ? (
            <div className="text-center py-16 text-gray-600 text-sm">No leave requests</div>
          ) : (
            <div className="divide-y divide-white/[0.04]">
              {leaves.map(lv => (
                <div key={lv.id} className="p-4 flex flex-col sm:flex-row sm:items-center gap-3">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className="font-semibold text-white">{lv.employee_name}</p>
                      <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border capitalize ${STATUS_STYLES[lv.status] ?? ''}`}>
                        {lv.status}
                      </span>
                    </div>
                    <p className="text-[10px] text-gray-500 mt-0.5">{lv.employee_email}</p>
                    <div className="flex flex-wrap gap-3 mt-2 text-xs text-gray-400">
                      <span className="capitalize font-semibold text-white/70">{lv.leave_type.replace('_', ' ')}</span>
                      <span>{lv.start_date} → {lv.end_date}</span>
                      <span className="text-[#F47B35]">{lv.days} day{lv.days !== 1 ? 's' : ''}</span>
                    </div>
                    {lv.reason && <p className="text-xs text-gray-500 mt-1 italic">"{lv.reason}"</p>}
                  </div>
                  {lv.status === 'pending' && (
                    <div className="flex gap-2 flex-shrink-0">
                      <button
                        disabled={acting === lv.id}
                        onClick={() => act(lv.id, 'approve')}
                        className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-green-500/10 border border-green-500/20 text-green-400 text-xs font-bold hover:bg-green-500/20 transition disabled:opacity-50">
                        <CheckCircle2 size={13} /> Approve
                      </button>
                      <button
                        disabled={acting === lv.id}
                        onClick={() => act(lv.id, 'reject')}
                        className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-red-500/10 border border-red-500/20 text-red-400 text-xs font-bold hover:bg-red-500/20 transition disabled:opacity-50">
                        <XCircle size={13} /> Reject
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </AppLayout>
  )
}
