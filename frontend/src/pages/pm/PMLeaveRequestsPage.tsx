import { useState, useEffect } from 'react'
import AppLayout from '../../components/AppLayout'
import { api } from '../../utils/api'
import { CheckCircle, XCircle, Clock, Filter } from 'lucide-react'
import { useDelayedLoading } from '../../hooks/useDelayedLoading'

interface LeaveRequest {
  id: number
  user_id: number
  employee_name: string
  employee_email: string | null
  designation: string | null
  department: string | null
  leave_type: string
  start_date: string
  end_date: string
  reason: string | null
  status: string
  days: number
}

const STATUS_META: Record<string, { label: string; color: string; bg: string; border: string }> = {
  pending:     { label: 'Pending',      color: 'text-yellow-400', bg: 'bg-yellow-500/10', border: 'border-yellow-500/20' },
  pm_approved: { label: 'PM Approved',  color: 'text-blue-400',   bg: 'bg-blue-500/10',   border: 'border-blue-500/20' },
  pm_rejected: { label: 'PM Rejected',  color: 'text-red-400',    bg: 'bg-red-500/10',    border: 'border-red-500/20' },
  approved:    { label: 'HR Approved',  color: 'text-green-400',  bg: 'bg-green-500/10',  border: 'border-green-500/20' },
  rejected:    { label: 'HR Rejected',  color: 'text-red-400',    bg: 'bg-red-500/10',    border: 'border-red-500/20' },
}

const TABS = [
  { key: 'pending',  label: 'Awaiting My Approval' },
  { key: 'all',      label: 'All Requests' },
  { key: 'approved', label: 'Approved' },
]

function initials(name: string) {
  return name.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2)
}

function leaveLabel(t: string) {
  return t.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase())
}

export default function PMLeaveRequestsPage() {
  const [tab, setTab] = useState('pending')
  const [leaves, setLeaves] = useState<LeaveRequest[]>([])
  const [loading, setLoading] = useState(true)
  const [actionId, setActionId] = useState<number | null>(null)
  const [error, setError] = useState('')

  const loadLeaves = async () => {
    setLoading(true)
    try {
      const data = await api.get<LeaveRequest[]>('/pm/leaves')
      setLeaves(data)
    } catch {
      setError('Failed to load leave requests')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { loadLeaves() }, [])

  const showLoading = useDelayedLoading(loading)

  const filtered = tab === 'pending'
    ? leaves.filter(l => l.status === 'pending')
    : tab === 'approved'
    ? leaves.filter(l => l.status === 'approved')
    : leaves

  const pendingCount = leaves.filter(l => l.status === 'pending').length

  const handleApprove = async (id: number) => {
    setActionId(id); setError('')
    try {
      await api.post(`/pm/leaves/${id}/approve`, {})
      setLeaves(prev => prev.map(l => l.id === id ? { ...l, status: 'pm_approved' } : l))
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Failed to approve')
    } finally { setActionId(null) }
  }

  const handleReject = async (id: number) => {
    setActionId(id); setError('')
    try {
      await api.post(`/pm/leaves/${id}/reject`, {})
      setLeaves(prev => prev.map(l => l.id === id ? { ...l, status: 'pm_rejected' } : l))
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Failed to reject')
    } finally { setActionId(null) }
  }

  return (
    <AppLayout title="Leave Requests">
      <div className="max-w-5xl mx-auto px-4 md:px-8 py-6">

        {/* Header */}
        <div className="flex items-center justify-between mb-6">
          <div>
            <h2 className="text-lg font-bold text-white">Team Leave Requests</h2>
            <p className="text-xs text-gray-500 mt-0.5">Review and approve leave requests from your team members</p>
          </div>
          {pendingCount > 0 && (
            <span className="px-3 py-1 rounded-full bg-yellow-500/15 border border-yellow-500/30 text-yellow-400 text-xs font-bold">
              {pendingCount} awaiting approval
            </span>
          )}
        </div>

        {/* Tabs */}
        <div className="flex gap-1 p-1 rounded-xl bg-white/[0.04] border border-white/[0.07] mb-5 w-fit">
          {TABS.map(t => (
            <button
              key={t.key}
              onClick={() => setTab(t.key)}
              className={`px-4 py-2 rounded-lg text-xs font-semibold transition ${
                tab === t.key
                  ? 'bg-[#F47B35] text-white shadow'
                  : 'text-gray-400 hover:text-white'
              }`}
            >
              {t.label}
              {t.key === 'pending' && pendingCount > 0 && (
                <span className="ml-1.5 px-1.5 py-0.5 rounded-full bg-white/20 text-white text-[10px]">
                  {pendingCount}
                </span>
              )}
            </button>
          ))}
        </div>

        {error && (
          <div className="mb-4 px-4 py-3 rounded-xl bg-red-500/10 border border-red-500/20 text-red-400 text-sm">{error}</div>
        )}

        {loading ? (
          <div className="flex items-center justify-center h-48">
            {showLoading && <div className="w-8 h-8 border-2 border-[#F47B35]/30 border-t-[#F47B35] rounded-full animate-spin" />}
          </div>
        ) : filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-48 text-gray-600">
            <Filter size={28} className="mb-3 opacity-40" />
            <p className="text-sm">
              {tab === 'pending' ? 'No pending requests — your team is all caught up!' : 'No requests found.'}
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {filtered.map(lv => {
              const meta = STATUS_META[lv.status] ?? { label: lv.status, color: 'text-gray-400', bg: 'bg-white/5', border: 'border-white/10' }
              const isActing = actionId === lv.id
              return (
                <div key={lv.id} className="rounded-2xl bg-[#111827] border border-white/[0.07] p-5">
                  <div className="flex items-start gap-4">
                    {/* Avatar */}
                    <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#F47B35] to-[#E8561E] flex items-center justify-center text-sm font-bold text-white flex-shrink-0">
                      {initials(lv.employee_name)}
                    </div>

                    {/* Info */}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <p className="text-sm font-bold text-white">{lv.employee_name}</p>
                        {lv.designation && <span className="text-[10px] text-gray-500">{lv.designation}</span>}
                        {lv.department && <span className="text-[10px] text-gray-600">· {lv.department}</span>}
                      </div>
                      <div className="flex items-center gap-3 mt-1.5 flex-wrap">
                        <span className="text-xs font-semibold text-[#F47B35]">{leaveLabel(lv.leave_type)}</span>
                        <span className="text-xs text-gray-400">{lv.start_date} → {lv.end_date}</span>
                        <span className="text-xs text-gray-500">{lv.days} day{lv.days > 1 ? 's' : ''}</span>
                        <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${meta.color} ${meta.bg} ${meta.border}`}>
                          {meta.label}
                        </span>
                      </div>
                      {lv.reason && (
                        <p className="text-xs text-gray-500 italic mt-1">"{lv.reason}"</p>
                      )}
                    </div>

                    {/* Actions */}
                    {lv.status === 'pending' && (
                      <div className="flex gap-2 flex-shrink-0">
                        <button
                          onClick={() => handleApprove(lv.id)}
                          disabled={isActing}
                          className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-green-500/15 border border-green-500/25 text-green-400 text-xs font-bold hover:bg-green-500/25 transition disabled:opacity-50"
                        >
                          <CheckCircle size={14} />
                          {isActing ? '…' : 'Approve'}
                        </button>
                        <button
                          onClick={() => handleReject(lv.id)}
                          disabled={isActing}
                          className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-red-500/10 border border-red-500/20 text-red-400 text-xs font-bold hover:bg-red-500/20 transition disabled:opacity-50"
                        >
                          <XCircle size={14} />
                          {isActing ? '…' : 'Reject'}
                        </button>
                      </div>
                    )}
                    {lv.status === 'pm_approved' && (
                      <div className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-blue-500/10 border border-blue-500/20 text-blue-400 text-xs font-semibold flex-shrink-0">
                        <Clock size={13} /> Awaiting HR
                      </div>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>
    </AppLayout>
  )
}
