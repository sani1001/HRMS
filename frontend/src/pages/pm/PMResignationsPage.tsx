import { useState, useEffect } from 'react'
import AppLayout from '../../components/AppLayout'
import { api } from '../../utils/api'
import { DoorOpen, Clock, X } from 'lucide-react'
import { useDelayedLoading } from '../../hooks/useDelayedLoading'

interface EligibleTarget {
  id: number
  name: string
  email: string
  role: string
  has_active_request: boolean
}

interface ResignationRow {
  id: number
  employee_name: string
  employee_email: string
  status: string
  reason: string | null
  notice_days: number
  submitted_at: string | null
  notice_end_date: string | null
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

function initials(name: string) {
  return name.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2)
}

export default function PMResignationsPage() {
  const [targets, setTargets] = useState<EligibleTarget[]>([])
  const [raised, setRaised] = useState<ResignationRow[]>([])
  const [loading, setLoading] = useState(true)

  const [showRaise, setShowRaise] = useState(false)
  const [activeTarget, setActiveTarget] = useState<EligibleTarget | null>(null)
  const [reason, setReason] = useState('')
  const [noticeDays, setNoticeDays] = useState(30)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')

  const load = () => {
    setLoading(true)
    Promise.all([
      api.get<EligibleTarget[]>('/resignation/eligible-targets'),
      api.get<ResignationRow[]>('/resignation/mine'),
    ]).then(([t, r]) => { setTargets(t); setRaised(r) })
      .catch(() => {})
      .finally(() => setLoading(false))
  }

  useEffect(() => { load() }, [])

  const openRaise = (t: EligibleTarget) => {
    setActiveTarget(t); setReason(''); setNoticeDays(30); setError(''); setShowRaise(true)
  }

  const submit = async () => {
    if (!activeTarget) return
    setSubmitting(true); setError('')
    try {
      await api.post('/resignation/raise', { target_user_id: activeTarget.id, reason: reason.trim() || null, notice_days: noticeDays })
      setShowRaise(false)
      load()
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Failed to raise resignation request')
    } finally {
      setSubmitting(false)
    }
  }

  const showLoading = useDelayedLoading(loading)

  if (showLoading) {
    return (
      <AppLayout title="Resignations">
        <div className="flex items-center justify-center h-64">
          <div className="w-8 h-8 border-2 border-[#F47B35]/30 border-t-[#F47B35] rounded-full animate-spin" />
        </div>
      </AppLayout>
    )
  }

  return (
    <AppLayout title="Resignations">
      <div className="max-w-4xl mx-auto px-4 md:px-8 py-6 space-y-6">

        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#F47B35]/15 border border-[#F47B35]/30 flex items-center justify-center flex-shrink-0">
            <DoorOpen size={18} className="text-[#F47B35]" />
          </div>
          <div>
            <h2 className="text-base font-bold text-white">Your Team</h2>
            <p className="text-xs text-gray-500 mt-0.5">If someone on your team has told you — verbally or in writing — that they want to resign, raise the request for them here. It goes to HR, then Admin, for approval.</p>
          </div>
        </div>

        <div className="rounded-2xl bg-[#111827] border border-white/[0.07] overflow-hidden">
          {targets.length === 0 ? (
            <div className="text-center py-12 text-gray-600 text-sm">No one reports to you yet.</div>
          ) : (
            <div className="divide-y divide-white/[0.04]">
              {targets.map(t => (
                <div key={t.id} className="px-5 py-3.5 flex items-center gap-3">
                  <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-[#F47B35] to-[#E8561E] flex items-center justify-center text-xs font-bold text-white flex-shrink-0">
                    {initials(t.name)}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-semibold text-white truncate">{t.name}</p>
                    <p className="text-[10px] text-gray-500 truncate">{t.email}</p>
                  </div>
                  {t.has_active_request ? (
                    <span className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/[0.04] border border-white/10 text-gray-400 text-[10px] font-semibold flex-shrink-0">
                      <Clock size={12} /> Request in progress
                    </span>
                  ) : (
                    <button
                      onClick={() => openRaise(t)}
                      className="px-3 py-1.5 rounded-lg bg-red-500/10 border border-red-500/25 text-red-400 text-xs font-bold hover:bg-red-500/20 transition flex-shrink-0"
                    >
                      Raise Resignation
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        <div>
          <h3 className="text-sm font-bold text-white mb-3">Requests You've Raised</h3>
          <div className="rounded-2xl bg-[#111827] border border-white/[0.07] overflow-hidden">
            {raised.length === 0 ? (
              <div className="text-center py-10 text-gray-600 text-sm">No requests raised yet</div>
            ) : (
              <div className="divide-y divide-white/[0.04]">
                {raised.map(r => (
                  <div key={r.id} className="px-5 py-3.5">
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className="text-sm font-semibold text-white">{r.employee_name}</p>
                      <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${STATUS_STYLES[r.status] ?? ''}`}>
                        {STATUS_LABELS[r.status] ?? r.status}
                      </span>
                    </div>
                    <p className="text-[10px] text-gray-500 mt-0.5">
                      {r.submitted_at && new Date(r.submitted_at).toLocaleDateString('en-IN')} · {r.notice_days} day notice
                      {r.notice_end_date && <> · Last day <span className="text-[#F47B35]">{r.notice_end_date}</span></>}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {showRaise && activeTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl bg-[#111827] border border-[#F47B35]/30 shadow-2xl">
            <div className="flex items-center justify-between px-6 py-4 border-b border-white/[0.07]">
              <h3 className="font-bold text-white">Raise Resignation — {activeTarget.name}</h3>
              <button onClick={() => setShowRaise(false)} className="text-gray-500 hover:text-white transition">
                <X size={18} />
              </button>
            </div>
            <div className="p-6 space-y-4">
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
              {error && <p className="text-red-400 text-xs">{error}</p>}
              <div className="flex gap-2">
                <button
                  onClick={submit}
                  disabled={submitting}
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
