import { useState } from 'react'
import { Calendar, Plus, Clock, X } from 'lucide-react'
import AppLayout from '../../components/AppLayout'

const LEAVE_BALANCES = [
  { type: 'Annual Leave', total: 21, used: 5, color: 'from-blue-500 to-blue-600' },
  { type: 'Sick Leave', total: 12, used: 2, color: 'from-green-500 to-green-600' },
  { type: 'Casual Leave', total: 7, used: 1, color: 'from-purple-500 to-purple-600' },
]

const LEAVE_HISTORY = [
  { type: 'Sick Leave', from: '2026-04-10', to: '2026-04-11', days: 2, status: 'approved' },
  { type: 'Annual Leave', from: '2026-03-20', to: '2026-03-24', days: 5, status: 'approved' },
  { type: 'Casual Leave', from: '2026-02-14', to: '2026-02-14', days: 1, status: 'approved' },
]

const HOLIDAYS = [
  { date: '2026-08-15', name: 'Independence Day', type: 'National Holiday' },
  { date: '2026-10-02', name: 'Gandhi Jayanti', type: 'National Holiday' },
  { date: '2026-10-24', name: 'Diwali', type: 'Festival' },
  { date: '2026-11-01', name: 'Kannada Rajyotsava', type: 'State Holiday' },
  { date: '2026-12-25', name: 'Christmas', type: 'Festival' },
]

const STATUS_STYLES = {
  approved: 'text-green-400 bg-green-500/10 border-green-500/20',
  rejected: 'text-red-400 bg-red-500/10 border-red-500/20',
  pending: 'text-yellow-400 bg-yellow-500/10 border-yellow-500/20',
}

export default function LeavePage() {
  const [showApply, setShowApply] = useState(false)
  const [applyForm, setApplyForm] = useState({ type: 'Annual Leave', from: '', to: '', reason: '' })

  return (
    <AppLayout title="Leave & Holidays">
      <div className="max-w-5xl mx-auto px-4 md:px-8 py-6">

        {/* Leave Balance Cards */}
        <div className="grid grid-cols-3 gap-4 mb-6">
          {LEAVE_BALANCES.map(lb => {
            const remaining = lb.total - lb.used
            const pct = (lb.used / lb.total) * 100
            return (
              <div key={lb.type} className="rounded-2xl bg-[#111827] border border-white/[0.07] p-5">
                <p className="text-xs font-bold text-gray-400 mb-2">{lb.type}</p>
                <div className="flex items-end gap-1 mb-3">
                  <span className="text-3xl font-bold text-white">{remaining}</span>
                  <span className="text-gray-500 text-sm pb-1">/ {lb.total} days left</span>
                </div>
                <div className="h-1.5 bg-white/[0.07] rounded-full overflow-hidden">
                  <div className={`h-full rounded-full bg-gradient-to-r ${lb.color}`} style={{ width: `${pct}%` }} />
                </div>
                <p className="text-[10px] text-gray-600 mt-1">{lb.used} used this year</p>
              </div>
            )
          })}
        </div>

        {/* Apply button */}
        <div className="flex gap-3 mb-5">
          <button
            onClick={() => setShowApply(v => !v)}
            className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#F47B35] to-[#E8561E] text-white font-bold text-sm hover:from-[#FF9A5C] hover:to-[#F47B35] transition"
          >
            {showApply ? <X size={16} /> : <Plus size={16} />}
            {showApply ? 'Cancel' : 'Apply for Leave'}
          </button>
        </div>

        {/* Apply Form */}
        {showApply && (
          <div className="rounded-2xl bg-[#111827] border border-[#F47B35]/30 p-6 mb-5">
            <h3 className="font-bold text-white mb-4">New Leave Application</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-4">
              <div>
                <label className="block text-[10px] font-bold tracking-widest uppercase text-gray-500 mb-1.5">Leave Type</label>
                <select
                  value={applyForm.type}
                  onChange={e => setApplyForm(f => ({ ...f, type: e.target.value }))}
                  className="w-full bg-white/[0.04] border border-white/[0.12] rounded-xl px-4 py-2.5 text-sm text-white outline-none focus:border-[#F47B35]/60 transition"
                >
                  {LEAVE_BALANCES.map(l => <option key={l.type}>{l.type}</option>)}
                </select>
              </div>
              <div />
              <div>
                <label className="block text-[10px] font-bold tracking-widest uppercase text-gray-500 mb-1.5">From Date</label>
                <input type="date" value={applyForm.from}
                  onChange={e => setApplyForm(f => ({ ...f, from: e.target.value }))}
                  className="w-full bg-white/[0.04] border border-white/[0.12] rounded-xl px-4 py-2.5 text-sm text-white outline-none focus:border-[#F47B35]/60 transition" />
              </div>
              <div>
                <label className="block text-[10px] font-bold tracking-widest uppercase text-gray-500 mb-1.5">To Date</label>
                <input type="date" value={applyForm.to}
                  onChange={e => setApplyForm(f => ({ ...f, to: e.target.value }))}
                  className="w-full bg-white/[0.04] border border-white/[0.12] rounded-xl px-4 py-2.5 text-sm text-white outline-none focus:border-[#F47B35]/60 transition" />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-[10px] font-bold tracking-widest uppercase text-gray-500 mb-1.5">Reason</label>
                <textarea rows={2} value={applyForm.reason}
                  onChange={e => setApplyForm(f => ({ ...f, reason: e.target.value }))}
                  placeholder="Brief reason for leave..."
                  className="w-full bg-white/[0.04] border border-white/[0.12] rounded-xl px-4 py-2.5 text-sm text-white placeholder-gray-700 outline-none focus:border-[#F47B35]/60 transition resize-none" />
              </div>
            </div>
            <div className="p-3 rounded-xl bg-blue-500/10 border border-blue-500/20 text-blue-400 text-xs mb-4">
              Leave applications require manager approval. You will be notified once reviewed.
            </div>
            <button
              disabled={!applyForm.from || !applyForm.to}
              className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-[#F47B35] to-[#E8561E] text-white font-bold text-sm transition disabled:opacity-50 hover:from-[#FF9A5C] hover:to-[#F47B35]"
            >
              Submit Application
            </button>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">

          {/* Leave History */}
          <div className="rounded-2xl bg-[#111827] border border-white/[0.07] p-5">
            <h3 className="font-bold text-white mb-4 flex items-center gap-2">
              <Clock size={16} className="text-[#F47B35]" /> My Leave History
            </h3>
            <div className="space-y-2">
              {LEAVE_HISTORY.map((leave, i) => (
                <div key={i} className="flex items-center gap-3 p-3.5 rounded-xl bg-white/[0.04] border border-white/10">
                  <div className={`w-2 h-2 rounded-full flex-shrink-0 ${
                    leave.status === 'approved' ? 'bg-green-400' : leave.status === 'rejected' ? 'bg-red-400' : 'bg-yellow-400'
                  }`} />
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-semibold text-white">{leave.type}</p>
                    <p className="text-[10px] text-gray-500">{leave.from} → {leave.to} · {leave.days} day{leave.days > 1 ? 's' : ''}</p>
                  </div>
                  <span className={`text-[10px] font-bold px-2.5 py-1 rounded-full border capitalize ${STATUS_STYLES[leave.status as keyof typeof STATUS_STYLES]}`}>
                    {leave.status}
                  </span>
                </div>
              ))}
            </div>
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
