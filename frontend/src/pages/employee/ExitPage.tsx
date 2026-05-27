import { useState, useEffect, useCallback } from 'react'
import { LogOut, Clock, AlertTriangle, CheckCircle, RotateCcw, FileText } from 'lucide-react'
import AppLayout from '../../components/AppLayout'
import { api } from '../../utils/api'
import { useDelayedLoading } from '../../hooks/useDelayedLoading'
import type { Resignation } from '../../types'

function useCountdown(endDate: string | null) {
  const [timeLeft, setTimeLeft] = useState('')
  const [daysLeft, setDaysLeft] = useState(0)
  const [pct, setPct] = useState(0)

  useEffect(() => {
    if (!endDate) return
    const tick = () => {
      const now = Date.now()
      const end = new Date(endDate).getTime()
      const diff = end - now
      if (diff <= 0) { setTimeLeft('Expired'); setDaysLeft(0); setPct(100); return }
      const d = Math.floor(diff / 86400000)
      const h = Math.floor((diff % 86400000) / 3600000)
      const m = Math.floor((diff % 3600000) / 60000)
      const s = Math.floor((diff % 60000) / 1000)
      setTimeLeft(`${d}d ${h}h ${m}m ${s}s`)
      setDaysLeft(d)
    }
    tick()
    const id = setInterval(tick, 1000)
    return () => clearInterval(id)
  }, [endDate])

  useEffect(() => {
    if (!endDate) return
    // estimate total notice period from accepted_at — approximate with 30 days
    const end = new Date(endDate).getTime()
    const total = 30 * 86400000
    const start = end - total
    const elapsed = Date.now() - start
    setPct(Math.min(100, Math.max(0, (elapsed / total) * 100)))
  }, [endDate, timeLeft])

  return { timeLeft, daysLeft, pct }
}

export default function ExitPage() {
  const [resignation, setResignation] = useState<Resignation | null | undefined>(undefined)
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [withdrawing, setWithdrawing] = useState(false)
  const [error, setError] = useState('')
  const [reason, setReason] = useState('')
  const [noticeDays, setNoticeDays] = useState(30)
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [withdrawConfirm, setWithdrawConfirm] = useState(false)

  const { timeLeft, daysLeft, pct } = useCountdown(resignation?.notice_end_date ?? null)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const res = await api.get<Resignation | null>('/resignation/status')
      setResignation(res)
    } catch { setResignation(null) }
    finally { setLoading(false) }
  }, [])

  useEffect(() => { load() }, [load])

  async function handleSubmit() {
    setSubmitting(true); setError('')
    try {
      const res = await api.post<Resignation>('/resignation/submit', { reason: reason.trim() || null, notice_days: noticeDays })
      setResignation(res)
      setConfirmOpen(false)
    } catch (e: unknown) { setError(e instanceof Error ? e.message : 'Failed to submit') }
    finally { setSubmitting(false) }
  }

  async function handleWithdraw() {
    setWithdrawing(true); setError('')
    try {
      await api.post<Resignation>('/resignation/withdraw')
      setResignation(null)
      setWithdrawConfirm(false)
      window.location.reload()
    } catch (e: unknown) { setError(e instanceof Error ? e.message : 'Failed to withdraw') }
    finally { setWithdrawing(false) }
  }

  const showLoading = useDelayedLoading(loading)
  if (loading) {
    return (
      <AppLayout title="Exit Formality">
        <div className="flex items-center justify-center h-64">
          {showLoading && <div className="w-8 h-8 border-2 border-[#F47B35]/30 border-t-[#F47B35] rounded-full animate-spin" />}
        </div>
      </AppLayout>
    )
  }

  return (
    <AppLayout title="Exit Formality">
      <div className="max-w-2xl mx-auto px-4 md:px-8 py-8 space-y-6">

        {error && (
          <div className="px-4 py-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-400 text-sm flex justify-between">
            <span>{error}</span>
            <button onClick={() => setError('')} className="text-red-400 hover:text-red-300">✕</button>
          </div>
        )}

        {/* ── No active resignation ── */}
        {!resignation && (
          <div className="rounded-2xl bg-[#111827] border border-white/[0.07] overflow-hidden">
            <div className="px-6 py-4 border-b border-white/5 flex items-center gap-2">
              <LogOut size={16} className="text-red-400" />
              <h2 className="font-bold text-white">Submit Resignation</h2>
            </div>
            <div className="px-6 py-5 space-y-4">
              <div className="px-4 py-3 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-300 text-xs">
                <strong>Important:</strong> Once your resignation is accepted by HR, your notice period will begin. You may withdraw before the notice period ends.
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-400 uppercase tracking-wider mb-1.5">Reason (optional)</label>
                <textarea
                  rows={4}
                  value={reason}
                  onChange={e => setReason(e.target.value)}
                  placeholder="Share your reason for leaving…"
                  className="w-full bg-white/[0.04] border border-white/[0.15] rounded-xl px-4 py-3 text-sm text-white placeholder-gray-600 outline-none focus:border-[#F47B35]/50 resize-none transition"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-400 uppercase tracking-wider mb-1.5">Notice Period</label>
                <select
                  value={noticeDays}
                  onChange={e => setNoticeDays(Number(e.target.value))}
                  className="w-full bg-[#1e293b] border border-white/[0.15] rounded-xl px-4 py-2.5 text-sm text-white outline-none focus:border-[#F47B35] transition [color-scheme:dark]"
                >
                  <option value={15}>15 days</option>
                  <option value={30}>30 days</option>
                  <option value={45}>45 days</option>
                  <option value={60}>60 days</option>
                  <option value={90}>90 days</option>
                </select>
              </div>

              <button
                onClick={() => setConfirmOpen(true)}
                className="w-full py-3 rounded-xl bg-gradient-to-r from-red-600 to-red-500 hover:from-red-500 hover:to-red-400 text-white font-bold text-sm transition"
              >
                Submit Resignation
              </button>
            </div>
          </div>
        )}

        {/* ── Pending (waiting for HR) ── */}
        {resignation?.status === 'pending' && (
          <div className="rounded-2xl bg-[#111827] border border-amber-500/20 overflow-hidden">
            <div className="px-6 py-4 border-b border-white/5 flex items-center gap-2">
              <Clock size={16} className="text-amber-400" />
              <h2 className="font-bold text-white">Resignation Pending</h2>
              <span className="ml-auto text-xs px-2.5 py-1 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/30 font-semibold">Awaiting HR Review</span>
            </div>
            <div className="px-6 py-5 space-y-3">
              <p className="text-sm text-gray-400">Your resignation has been submitted and is waiting for HR approval. You will receive an email once it is reviewed.</p>
              {resignation.reason && (
                <div className="flex items-start gap-2 px-4 py-3 rounded-xl bg-white/[0.04] border border-white/10">
                  <FileText size={13} className="text-gray-500 mt-0.5 flex-shrink-0" />
                  <p className="text-xs text-gray-400 italic">"{resignation.reason}"</p>
                </div>
              )}
              <div className="grid grid-cols-2 gap-3 text-center">
                <div className="rounded-xl bg-white/[0.04] border border-white/10 p-3">
                  <p className="text-[9px] text-gray-500 uppercase tracking-widest mb-1">Submitted</p>
                  <p className="text-sm font-semibold text-white">
                    {resignation.submitted_at ? new Date(resignation.submitted_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '—'}
                  </p>
                </div>
                <div className="rounded-xl bg-white/[0.04] border border-white/10 p-3">
                  <p className="text-[9px] text-gray-500 uppercase tracking-widest mb-1">Notice Period</p>
                  <p className="text-sm font-semibold text-white">{resignation.notice_days} days</p>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ── Accepted / Notice period active ── */}
        {resignation?.status === 'accepted' && (
          <div className="rounded-2xl bg-[#111827] border border-orange-500/20 overflow-hidden">
            <div className="px-6 py-4 border-b border-white/5 flex items-center gap-2">
              <AlertTriangle size={16} className="text-orange-400" />
              <h2 className="font-bold text-white">Notice Period Active</h2>
              <span className="ml-auto text-xs px-2.5 py-1 rounded-full bg-orange-500/20 text-orange-300 border border-orange-500/30 font-semibold">
                {daysLeft} days left
              </span>
            </div>
            <div className="px-6 py-5 space-y-4">
              <p className="text-sm text-gray-400">
                Your resignation has been accepted. Your last working day is{' '}
                <strong className="text-white">
                  {resignation.notice_end_date ? new Date(resignation.notice_end_date).toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }) : '—'}
                </strong>.
              </p>

              {/* Countdown */}
              <div className="flex items-center justify-center py-4 rounded-xl bg-white/[0.04] border border-orange-500/20">
                <div className="text-center">
                  <p className="text-[9px] text-gray-500 uppercase tracking-widest mb-1">Time Remaining</p>
                  <p className="font-mono text-2xl font-bold text-orange-300 tracking-widest">{timeLeft}</p>
                </div>
              </div>

              {/* Progress bar */}
              <div>
                <div className="flex justify-between text-[10px] text-gray-500 mb-1.5">
                  <span>Notice started</span>
                  <span>{Math.round(pct)}% elapsed</span>
                  <span>Last day</span>
                </div>
                <div className="h-2 bg-white/[0.08] rounded-full overflow-hidden">
                  <div className="h-full rounded-full bg-gradient-to-r from-orange-600 to-orange-400 transition-all"
                    style={{ width: `${pct}%` }} />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 text-center">
                <div className="rounded-xl bg-white/[0.04] border border-white/10 p-3">
                  <p className="text-[9px] text-gray-500 uppercase tracking-widest mb-1">Accepted On</p>
                  <p className="text-xs font-semibold text-white">
                    {resignation.accepted_at ? new Date(resignation.accepted_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }) : '—'}
                  </p>
                </div>
                <div className="rounded-xl bg-white/[0.04] border border-white/10 p-3">
                  <p className="text-[9px] text-gray-500 uppercase tracking-widest mb-1">Last Working Day</p>
                  <p className="text-xs font-semibold text-orange-300">
                    {resignation.notice_end_date ? new Date(resignation.notice_end_date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }) : '—'}
                  </p>
                </div>
              </div>

              <button
                onClick={() => setWithdrawConfirm(true)}
                className="w-full flex items-center justify-center gap-2 py-3 rounded-xl border border-blue-500/30 text-blue-400 hover:bg-blue-500/10 font-semibold text-sm transition"
              >
                <RotateCcw size={15} />
                Withdraw Resignation
              </button>

              <p className="text-[10px] text-gray-600 text-center">
                Withdrawing before your last day will cancel the notice period and restore normal access.
              </p>
            </div>
          </div>
        )}

        {/* How it works */}
        <div className="bg-white/[0.02] border border-white/[0.06] rounded-2xl px-6 py-5">
          <h3 className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-3">How the Exit Process Works</h3>
          <ol className="text-xs text-gray-500 space-y-2 list-decimal list-inside">
            <li>Submit your resignation with an optional reason and notice period.</li>
            <li>HR or Project Manager receives an email notification and reviews it.</li>
            <li>Once accepted, your notice period timer begins immediately.</li>
            <li>You may withdraw your resignation at any time before the notice period ends.</li>
            <li>If not withdrawn, your account will be placed on hold after the notice period.</li>
          </ol>
        </div>
      </div>

      {/* Submit confirmation modal */}
      {confirmOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 px-4">
          <div className="bg-[#111827] border border-white/10 rounded-2xl p-6 max-w-sm w-full space-y-4">
            <div className="flex items-center gap-2">
              <AlertTriangle size={18} className="text-red-400" />
              <h3 className="font-bold text-white">Confirm Resignation</h3>
            </div>
            <p className="text-sm text-gray-400">Are you sure you want to submit your resignation? HR will be notified immediately.</p>
            <div className="flex gap-3">
              <button onClick={() => setConfirmOpen(false)} className="flex-1 py-2.5 rounded-xl border border-white/10 text-gray-400 hover:text-white text-sm transition">Cancel</button>
              <button onClick={handleSubmit} disabled={submitting}
                className="flex-1 py-2.5 rounded-xl bg-gradient-to-r from-red-600 to-red-500 text-white font-bold text-sm transition disabled:opacity-50">
                {submitting ? 'Submitting…' : 'Confirm'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Withdraw confirmation modal */}
      {withdrawConfirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 px-4">
          <div className="bg-[#111827] border border-white/10 rounded-2xl p-6 max-w-sm w-full space-y-4">
            <div className="flex items-center gap-2">
              <CheckCircle size={18} className="text-blue-400" />
              <h3 className="font-bold text-white">Withdraw Resignation</h3>
            </div>
            <p className="text-sm text-gray-400">This will cancel your notice period and restore your account to active status. HR will be notified.</p>
            <div className="flex gap-3">
              <button onClick={() => setWithdrawConfirm(false)} className="flex-1 py-2.5 rounded-xl border border-white/10 text-gray-400 hover:text-white text-sm transition">Cancel</button>
              <button onClick={handleWithdraw} disabled={withdrawing}
                className="flex-1 py-2.5 rounded-xl bg-gradient-to-r from-blue-600 to-blue-500 text-white font-bold text-sm transition disabled:opacity-50">
                {withdrawing ? 'Processing…' : 'Withdraw'}
              </button>
            </div>
          </div>
        </div>
      )}
    </AppLayout>
  )
}
