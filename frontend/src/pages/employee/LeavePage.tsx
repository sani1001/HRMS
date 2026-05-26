import { useState, useEffect } from 'react'
import { Calendar, Plus, Clock, X } from 'lucide-react'
import AppLayout from '../../components/AppLayout'
import { api } from '../../utils/api'

interface LeaveRecord {
  id: number
  leave_type: string
  start_date: string
  end_date: string
  reason: string | null
  status: string
  days: number
}

const LEAVE_TYPES = ['casual', 'sick', 'earned', 'maternity', 'paternity', 'other']

const HOLIDAYS = [
  { date: '2026-08-15', name: 'Independence Day', type: 'National Holiday' },
  { date: '2026-10-02', name: 'Gandhi Jayanti', type: 'National Holiday' },
  { date: '2026-10-24', name: 'Diwali', type: 'Festival' },
  { date: '2026-11-01', name: 'Kannada Rajyotsava', type: 'State Holiday' },
  { date: '2026-12-25', name: 'Christmas', type: 'Festival' },
]

const STATUS_STYLES: Record<string, string> = {
  approved: 'text-green-400 bg-green-500/10 border-green-500/20',
  rejected: 'text-red-400 bg-red-500/10 border-red-500/20',
  pending: 'text-yellow-400 bg-yellow-500/10 border-yellow-500/20',
}

export default function LeavePage() {
  const [showApply, setShowApply] = useState(false)
  const [applyForm, setApplyForm] = useState({ type: 'casual', from: '', to: '', reason: '' })
  const [leaves, setLeaves] = useState<LeaveRecord[]>([])
  const [submitting, setSubmitting] = useState(false)
  const [formError, setFormError] = useState('')

  const loadLeaves = () => {
    api.get<LeaveRecord[]>('/leaves/my').then(setLeaves).catch(() => {})
  }

  useEffect(() => { loadLeaves() }, [])

  const handleSubmit = async () => {
    setFormError('')
    if (!applyForm.from || !applyForm.to) { setFormError('Please select dates'); return }
    if (applyForm.to < applyForm.from) { setFormError('End date must be after start date'); return }
    setSubmitting(true)
    try {
      await api.post('/leaves/', {
        leave_type: applyForm.type,
        start_date: applyForm.from,
        end_date: applyForm.to,
        reason: applyForm.reason || null,
      })
      setShowApply(false)
      setApplyForm({ type: 'casual', from: '', to: '', reason: '' })
      loadLeaves()
    } catch (e: unknown) {
      setFormError(e instanceof Error ? e.message : 'Failed to submit')
    } finally {
      setSubmitting(false)
    }
  }

  const pending = leaves.filter(l => l.status === 'pending').length
  const approved = leaves.filter(l => l.status === 'approved').length

  return (
    <AppLayout title="Leave & Holidays">
      <div className="max-w-5xl mx-auto px-4 md:px-8 py-6">

        {/* Summary Cards */}
        <div className="grid grid-cols-3 gap-4 mb-6">
          {[
            { label: 'Total Requests', value: leaves.length, color: 'from-blue-500 to-blue-600' },
            { label: 'Approved', value: approved, color: 'from-green-500 to-green-600' },
            { label: 'Pending', value: pending, color: 'from-yellow-500 to-yellow-600' },
          ].map(card => (
            <div key={card.label} className="rounded-2xl bg-[#111827] border border-white/[0.07] p-5">
              <p className="text-xs font-bold text-gray-400 mb-2">{card.label}</p>
              <p className="text-3xl font-bold text-white">{card.value}</p>
              <div className="h-1.5 bg-white/[0.07] rounded-full overflow-hidden mt-3">
                <div className={`h-full rounded-full bg-gradient-to-r ${card.color}`}
                  style={{ width: leaves.length ? `${(card.value / leaves.length) * 100}%` : '0%' }} />
              </div>
            </div>
          ))}
        </div>

        {/* Apply button */}
        <div className="flex gap-3 mb-5">
          <button
            onClick={() => { setShowApply(true); setFormError('') }}
            className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#F47B35] to-[#E8561E] text-white font-bold text-sm hover:from-[#FF9A5C] hover:to-[#F47B35] transition"
          >
            <Plus size={16} />
            Apply for Leave
          </button>
        </div>

        {/* Apply Modal */}
        {showApply && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
            <div className="w-full max-w-lg rounded-2xl bg-[#111827] border border-[#F47B35]/30 shadow-2xl">
              <div className="flex items-center justify-between px-6 py-4 border-b border-white/[0.07]">
                <h3 className="font-bold text-white">New Leave Application</h3>
                <button onClick={() => setShowApply(false)} className="text-gray-500 hover:text-white transition">
                  <X size={18} />
                </button>
              </div>
              <div className="p-6 space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="sm:col-span-2">
                    <label className="block text-[10px] font-bold tracking-widests uppercase text-gray-500 mb-1.5">Leave Type</label>
                    <select
                      value={applyForm.type}
                      onChange={e => setApplyForm(f => ({ ...f, type: e.target.value }))}
                      className="w-full bg-white/[0.04] border border-white/[0.12] rounded-xl px-4 py-2.5 text-sm text-white outline-none focus:border-[#F47B35]/60 transition [color-scheme:dark] capitalize"
                    >
                      {LEAVE_TYPES.map(t => <option key={t} value={t} className="capitalize">{t}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold tracking-widests uppercase text-gray-500 mb-1.5">From Date</label>
                    <input type="date" value={applyForm.from}
                      onChange={e => setApplyForm(f => ({ ...f, from: e.target.value }))}
                      className="w-full bg-white/[0.04] border border-white/[0.12] rounded-xl px-4 py-2.5 text-sm text-white outline-none focus:border-[#F47B35]/60 transition [color-scheme:dark]" />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold tracking-widests uppercase text-gray-500 mb-1.5">To Date</label>
                    <input type="date" value={applyForm.to}
                      onChange={e => setApplyForm(f => ({ ...f, to: e.target.value }))}
                      className="w-full bg-white/[0.04] border border-white/[0.12] rounded-xl px-4 py-2.5 text-sm text-white outline-none focus:border-[#F47B35]/60 transition [color-scheme:dark]" />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-[10px] font-bold tracking-widests uppercase text-gray-500 mb-1.5">Reason</label>
                    <textarea rows={2} value={applyForm.reason}
                      onChange={e => setApplyForm(f => ({ ...f, reason: e.target.value }))}
                      placeholder="Brief reason for leave..."
                      className="w-full bg-white/[0.04] border border-white/[0.12] rounded-xl px-4 py-2.5 text-sm text-white placeholder-gray-700 outline-none focus:border-[#F47B35]/60 transition resize-none" />
                  </div>
                </div>
                {formError && <p className="text-red-400 text-xs">{formError}</p>}
                <div className="p-3 rounded-xl bg-blue-500/10 border border-blue-500/20 text-blue-400 text-xs">
                  Leave applications require HR approval. You will be notified once reviewed.
                </div>
                <div className="flex gap-2">
                  <button
                    onClick={handleSubmit}
                    disabled={submitting || !applyForm.from || !applyForm.to}
                    className="flex-1 px-6 py-2.5 rounded-xl bg-gradient-to-r from-[#F47B35] to-[#E8561E] text-white font-bold text-sm transition disabled:opacity-50 hover:from-[#FF9A5C] hover:to-[#F47B35]"
                  >
                    {submitting ? 'Submitting…' : 'Submit Application'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowApply(false)}
                    className="px-4 py-2.5 rounded-xl border border-white/10 text-gray-400 text-sm hover:text-white transition"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">

          {/* Leave History */}
          <div className="rounded-2xl bg-[#111827] border border-white/[0.07] p-5">
            <h3 className="font-bold text-white mb-4 flex items-center gap-2">
              <Clock size={16} className="text-[#F47B35]" /> My Leave History
            </h3>
            {leaves.length === 0 ? (
              <p className="text-gray-600 text-sm text-center py-6">No leave requests yet</p>
            ) : (
              <div className="space-y-2">
                {leaves.map(leave => (
                  <div key={leave.id} className="flex items-center gap-3 p-3.5 rounded-xl bg-white/[0.04] border border-white/10">
                    <div className={`w-2 h-2 rounded-full flex-shrink-0 ${
                      leave.status === 'approved' ? 'bg-green-400' : leave.status === 'rejected' ? 'bg-red-400' : 'bg-yellow-400'
                    }`} />
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-semibold text-white capitalize">{leave.leave_type.replace('_', ' ')}</p>
                      <p className="text-[10px] text-gray-500">{leave.start_date} → {leave.end_date} · {leave.days} day{leave.days > 1 ? 's' : ''}</p>
                      {leave.reason && <p className="text-[10px] text-gray-600 italic mt-0.5">"{leave.reason}"</p>}
                    </div>
                    <span className={`text-[10px] font-bold px-2.5 py-1 rounded-full border capitalize ${STATUS_STYLES[leave.status] ?? ''}`}>
                      {leave.status}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Upcoming Holidays */}
          <div className="rounded-2xl bg-[#111827] border border-white/[0.07] p-5">
            <h3 className="font-bold text-white mb-4 flex items-center gap-2">
              <Calendar size={16} className="text-[#F47B35]" /> Upcoming Holidays
            </h3>
            <div className="space-y-2">
              {HOLIDAYS.map((h, i) => (
                <div key={i} className="flex items-center gap-3 p-3 rounded-xl bg-white/[0.04] border border-white/10">
                  <div className="w-12 text-center flex-shrink-0">
                    <p className="text-[9px] text-gray-600 uppercase">
                      {new Date(h.date).toLocaleString('default', { month: 'short' })}
                    </p>
                    <p className="text-lg font-bold text-[#F47B35]">{new Date(h.date).getDate()}</p>
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-white">{h.name}</p>
                    <p className="text-[10px] text-gray-500">{h.type}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </AppLayout>
  )
}
