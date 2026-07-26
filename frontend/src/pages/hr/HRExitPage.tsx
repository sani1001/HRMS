import { useState, useEffect } from 'react'
import AppLayout from '../../components/AppLayout'
import { api } from '../../utils/api'
import { XCircle, CheckCircle2, Clock, UserPlus, X } from 'lucide-react'
import { useDelayedLoading } from '../../hooks/useDelayedLoading'

interface ResignationRow {
  id: number
  employee_name: string
  employee_email: string
  raised_by_name: string
  status: string
  reason: string | null
  notice_days: number
  submitted_at: string | null
  notice_end_date: string | null
  account_status: string
}

interface EligibleTarget {
  id: number
  name: string
  email: string
  role: string
  has_active_request: boolean
}

const STATUS_STYLES: Record<string, string> = {
  pending_hr: 'text-yellow-400 bg-yellow-500/10 border-yellow-500/20',
  pending_admin: 'text-blue-400 bg-blue-500/10 border-blue-500/20',
  accepted: 'text-green-400 bg-green-500/10 border-green-500/20',
  rejected: 'text-red-400 bg-red-500/10 border-red-500/20',
}

const STATUS_LABELS: Record<string, string> = {
  pending_hr: 'Awaiting HR',
  pending_admin: 'Awaiting Admin',
  accepted: 'Accepted',
  rejected: 'Rejected',
}

export default function HRExitPage() {
  const [rows, setRows] = useState<ResignationRow[]>([])
  const [loading, setLoading] = useState(true)
  const [rejecting, setRejecting] = useState<number | null>(null)
  const [accepting, setAccepting] = useState<number | null>(null)

  const [showRaise, setShowRaise] = useState(false)
  const [targets, setTargets] = useState<EligibleTarget[]>([])
  const [targetId, setTargetId] = useState<number | ''>('')
  const [reason, setReason] = useState('')
  const [noticeDays, setNoticeDays] = useState(30)
  const [submitting, setSubmitting] = useState(false)
  const [raiseError, setRaiseError] = useState('')

  const load = () => {
    setLoading(true)
    api.get<ResignationRow[]>('/hr/exit')
      .then(setRows)
      .catch(() => {})
      .finally(() => setLoading(false))
  }

  useEffect(() => { load() }, [])

  const openRaise = () => {
    setRaiseError(''); setTargetId(''); setReason(''); setNoticeDays(30)
    api.get<EligibleTarget[]>('/resignation/eligible-targets').then(setTargets).catch(() => setTargets([]))
    setShowRaise(true)
  }

  const submitRaise = async () => {
    if (!targetId) { setRaiseError('Select a Project Manager.'); return }
    setSubmitting(true); setRaiseError('')
    try {
      await api.post('/resignation/raise', { target_user_id: targetId, reason: reason.trim() || null, notice_days: noticeDays })
      setShowRaise(false)
      load()
    } catch (e: unknown) {
      setRaiseError(e instanceof Error ? e.message : 'Failed to raise resignation request')
    } finally {
      setSubmitting(false)
    }
  }

  const accept = async (id: number) => {
    if (!confirm('Approve this resignation? It will move to Admin for final approval.')) return
    setAccepting(id)
    try {
      await api.post(`/hr/exit/${id}/accept`)
      load()
    } catch {}
    setAccepting(null)
  }

  const reject = async (id: number) => {
    if (!confirm('Reject this resignation request?')) return
    setRejecting(id)
    try {
      await api.post(`/hr/exit/${id}/reject`)
      load()
    } catch {}
    setRejecting(null)
  }

  const showLoading = useDelayedLoading(loading)
  return (
    <AppLayout title="Resignation">
      <div className="max-w-5xl mx-auto px-4 md:px-8 py-6">

        <div className="flex items-center justify-between mb-5">
          <p className="text-xs text-gray-500">{rows.length} record{rows.length !== 1 ? 's' : ''}</p>
          <button
            onClick={openRaise}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#F47B35] to-[#E8561E] text-white font-bold text-sm hover:from-[#FF9A5C] hover:to-[#F47B35] transition"
          >
            <UserPlus size={15} /> Raise for Project Manager
          </button>
        </div>

        <p className="mb-4 px-4 py-3 rounded-xl bg-blue-500/10 border border-blue-500/20 text-blue-400 text-xs">
          A Project Manager cannot resign themselves — HR raises the request on their behalf here, and it goes straight to Admin for final approval.
        </p>

        <div className="rounded-2xl bg-[#111827] border border-white/[0.07] overflow-hidden">
          {showLoading ? (
            <div className="flex items-center justify-center py-16">
              <div className="w-6 h-6 border-2 border-[#F47B35]/30 border-t-[#F47B35] rounded-full animate-spin" />
            </div>
          ) : rows.length === 0 ? (
            <div className="text-center py-16 text-gray-600 text-sm">No resignation records</div>
          ) : (
            <div className="divide-y divide-white/[0.04]">
              {rows.map(r => (
                <div key={r.id} className="p-5 flex flex-col sm:flex-row sm:items-start gap-4">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className="font-semibold text-white">{r.employee_name}</p>
                      <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${STATUS_STYLES[r.status] ?? ''}`}>
                        {STATUS_LABELS[r.status] ?? r.status}
                      </span>
                      <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border capitalize ${
                        r.account_status === 'notice_period' ? 'text-orange-400 bg-orange-500/10 border-orange-500/20' : 'text-gray-400 bg-white/5 border-white/10'
                      }`}>
                        {r.account_status?.replace('_', ' ')}
                      </span>
                    </div>
                    <p className="text-[10px] text-gray-500 mt-0.5">{r.employee_email}</p>
                    <p className="text-[10px] text-gray-500 mt-0.5">Raised by <span className="text-gray-300">{r.raised_by_name}</span></p>
                    <div className="flex flex-wrap gap-4 mt-3 text-xs">
                      <div>
                        <p className="text-gray-600 text-[10px] uppercase tracking-widest">Notice Period</p>
                        <p className="text-white font-semibold">{r.notice_days} days</p>
                      </div>
                      {r.submitted_at && (
                        <div>
                          <p className="text-gray-600 text-[10px] uppercase tracking-widest">Submitted</p>
                          <p className="text-gray-400">{new Date(r.submitted_at).toLocaleDateString('en-IN')}</p>
                        </div>
                      )}
                      {r.notice_end_date && (
                        <div>
                          <p className="text-gray-600 text-[10px] uppercase tracking-widest">Last Day</p>
                          <p className="text-[#F47B35] font-semibold">{r.notice_end_date}</p>
                        </div>
                      )}
                    </div>
                    {r.reason && <p className="text-xs text-gray-500 mt-2 italic">"{r.reason}"</p>}
                  </div>
                  <div className="flex gap-2 flex-shrink-0">
                    {r.status === 'pending_hr' && (
                      <>
                        <button
                          disabled={accepting === r.id}
                          onClick={() => accept(r.id)}
                          className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-green-500/10 border border-green-500/20 text-green-400 text-xs font-bold hover:bg-green-500/20 transition disabled:opacity-50">
                          <CheckCircle2 size={13} /> {accepting === r.id ? 'Approving…' : 'Approve'}
                        </button>
                        <button
                          disabled={rejecting === r.id}
                          onClick={() => reject(r.id)}
                          className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-red-500/10 border border-red-500/20 text-red-400 text-xs font-bold hover:bg-red-500/20 transition disabled:opacity-50">
                          <XCircle size={13} /> {rejecting === r.id ? 'Rejecting…' : 'Reject'}
                        </button>
                      </>
                    )}
                    {r.status === 'pending_admin' && (
                      <span className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/[0.04] border border-white/10 text-gray-400 text-[10px] font-semibold">
                        <Clock size={12} /> Awaiting Admin
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Raise Resignation modal */}
      {showRaise && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl bg-[#111827] border border-[#F47B35]/30 shadow-2xl">
            <div className="flex items-center justify-between px-6 py-4 border-b border-white/[0.07]">
              <h3 className="font-bold text-white">Raise Resignation — Project Manager</h3>
              <button onClick={() => setShowRaise(false)} className="text-gray-500 hover:text-white transition">
                <X size={18} />
              </button>
            </div>
            <div className="p-6 space-y-4">
              <div>
                <label className="block text-[10px] font-bold tracking-widest uppercase text-gray-500 mb-1.5">
                  Project Manager <span className="text-red-400">*</span>
                </label>
                <select
                  value={targetId}
                  onChange={e => setTargetId(e.target.value ? Number(e.target.value) : '')}
                  className="w-full bg-[#111827] border border-white/[0.12] rounded-xl px-4 py-2.5 text-sm text-white outline-none focus:border-[#F47B35]/60 transition [color-scheme:dark]"
                >
                  <option value="">— Select —</option>
                  {targets.map(t => (
                    <option key={t.id} value={t.id} disabled={t.has_active_request}>
                      {t.name}{t.has_active_request ? ' (already has an active request)' : ''}
                    </option>
                  ))}
                </select>
                {targets.length === 0 && (
                  <p className="text-[10px] text-gray-600 mt-1.5">No Project Managers available.</p>
                )}
              </div>
              <div>
                <label className="block text-[10px] font-bold tracking-widest uppercase text-gray-500 mb-1.5">Notice Period (days)</label>
                <input
                  type="number" min={0} value={noticeDays}
                  onChange={e => setNoticeDays(Number(e.target.value))}
                  className="w-full bg-white/[0.04] border border-white/[0.12] rounded-xl px-4 py-2.5 text-sm text-white outline-none focus:border-[#F47B35]/60 transition"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold tracking-widest uppercase text-gray-500 mb-1.5">Reason</label>
                <textarea rows={2} value={reason} onChange={e => setReason(e.target.value)}
                  placeholder="Brief reason (optional)…"
                  className="w-full bg-white/[0.04] border border-white/[0.12] rounded-xl px-4 py-2.5 text-sm text-white placeholder-gray-700 outline-none focus:border-[#F47B35]/60 transition resize-none" />
              </div>
              {raiseError && <p className="text-red-400 text-xs">{raiseError}</p>}
              <div className="flex gap-2">
                <button
                  onClick={submitRaise}
                  disabled={submitting || !targetId}
                  className="flex-1 px-6 py-2.5 rounded-xl bg-gradient-to-r from-[#F47B35] to-[#E8561E] text-white font-bold text-sm transition disabled:opacity-50 hover:from-[#FF9A5C] hover:to-[#F47B35]"
                >
                  {submitting ? 'Submitting…' : 'Submit'}
                </button>
                <button onClick={() => setShowRaise(false)} className="px-4 py-2.5 rounded-xl border border-white/10 text-gray-400 text-sm hover:text-white transition">
                  Cancel
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </AppLayout>
  )
}
