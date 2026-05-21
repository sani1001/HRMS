import { useState } from 'react'
import { HelpCircle, Plus, X, Send } from 'lucide-react'
import AppLayout from '../../components/AppLayout'

type TicketCategory = 'software' | 'hardware' | 'network' | 'access' | 'other'

const CATEGORIES: { value: TicketCategory; label: string; emoji: string; desc: string }[] = [
  { value: 'software', label: 'Software Install', emoji: '💾', desc: 'App install, licence, updates' },
  { value: 'hardware', label: 'Hardware Issue', emoji: '🖥', desc: 'Laptop, peripheral, printer' },
  { value: 'network', label: 'Network / VPN', emoji: '🌐', desc: 'Internet, VPN, Wi-Fi' },
  { value: 'access', label: 'Access / Permissions', emoji: '🔑', desc: 'Login, accounts, drives' },
  { value: 'other', label: 'Other IT Support', emoji: '🛠', desc: 'Any other IT request' },
]

const MOCK_TICKETS = [
  { id: 'IT-001', category: 'software' as TicketCategory, subject: 'Adobe Creative Suite installation', status: 'open', date: '2026-05-10', priority: 'medium' },
  { id: 'IT-002', category: 'access' as TicketCategory, subject: 'VPN access for remote work', status: 'resolved', date: '2026-04-28', priority: 'high' },
  { id: 'IT-003', category: 'hardware' as TicketCategory, subject: 'Keyboard not responding properly', status: 'in_progress', date: '2026-05-08', priority: 'low' },
]

const STATUS_STYLES: Record<string, string> = {
  open: 'text-blue-400 bg-blue-500/10 border-blue-500/20',
  in_progress: 'text-yellow-400 bg-yellow-500/10 border-yellow-500/20',
  resolved: 'text-green-400 bg-green-500/10 border-green-500/20',
  closed: 'text-gray-400 bg-white/[0.07] border-white/10',
}

const STATUS_LABELS: Record<string, string> = {
  open: 'Open', in_progress: 'In Progress', resolved: 'Resolved', closed: 'Closed',
}

const PRIORITY_STYLES: Record<string, string> = {
  high: 'text-red-400', medium: 'text-yellow-400', low: 'text-gray-500',
}

export default function ITTicketPage() {
  const [showForm, setShowForm] = useState(false)
  const [form, setForm] = useState({ category: 'software' as TicketCategory, subject: '', description: '', priority: 'medium' })
  const [submitted, setSubmitted] = useState(false)

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!form.subject.trim()) return
    setSubmitted(true)
    setTimeout(() => {
      setSubmitted(false)
      setShowForm(false)
      setForm({ category: 'software', subject: '', description: '', priority: 'medium' })
    }, 2000)
  }

  return (
    <AppLayout title="IT Support">
      <div className="max-w-4xl mx-auto px-4 md:px-8 py-6">

        {/* Category quick-pick */}
        <div className="grid grid-cols-5 gap-3 mb-6">
          {CATEGORIES.map(cat => (
            <button
              key={cat.value}
              onClick={() => { setForm(f => ({ ...f, category: cat.value })); setShowForm(true) }}
              className="rounded-2xl bg-[#111827] border border-white/[0.07] p-4 text-center hover:border-[#F47B35]/40 hover:bg-[#1a1f2e] transition group"
            >
              <div className="text-2xl mb-1.5">{cat.emoji}</div>
              <p className="text-[10px] font-semibold text-gray-400 group-hover:text-white transition leading-tight">{cat.label}</p>
              <p className="text-[9px] text-gray-600 mt-0.5 leading-tight hidden sm:block">{cat.desc}</p>
            </button>
          ))}
        </div>

        {/* New Ticket Toggle */}
        <div className="flex gap-3 mb-5">
          <button
            onClick={() => setShowForm(v => !v)}
            className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#F47B35] to-[#E8561E] text-white font-bold text-sm hover:from-[#FF9A5C] hover:to-[#F47B35] transition"
          >
            {showForm ? <X size={16} /> : <Plus size={16} />}
            {showForm ? 'Cancel' : 'Raise New Ticket'}
          </button>
        </div>

        {/* Ticket Form */}
        {showForm && (
          <div className="rounded-2xl bg-[#111827] border border-[#F47B35]/30 p-6 mb-5">
            <h3 className="font-bold text-white mb-4 flex items-center gap-2">
              <HelpCircle size={16} className="text-[#F47B35]" /> Raise IT Support Ticket
            </h3>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-[10px] font-bold tracking-widest uppercase text-gray-500 mb-1.5">Category</label>
                  <select
                    value={form.category}
                    onChange={e => setForm(f => ({ ...f, category: e.target.value as TicketCategory }))}
                    className="w-full bg-white/[0.04] border border-white/[0.12] rounded-xl px-4 py-2.5 text-sm text-white outline-none focus:border-[#F47B35]/60 transition"
                  >
                    {CATEGORIES.map(c => <option key={c.value} value={c.value}>{c.emoji} {c.label}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] font-bold tracking-widest uppercase text-gray-500 mb-1.5">Priority</label>
                  <select
                    value={form.priority}
                    onChange={e => setForm(f => ({ ...f, priority: e.target.value }))}
                    className="w-full bg-white/[0.04] border border-white/[0.12] rounded-xl px-4 py-2.5 text-sm text-white outline-none focus:border-[#F47B35]/60 transition"
                  >
                    <option value="low">Low</option>
                    <option value="medium">Medium</option>
                    <option value="high">High</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-[10px] font-bold tracking-widest uppercase text-gray-500 mb-1.5">Subject</label>
                <input
                  type="text"
                  value={form.subject}
                  onChange={e => setForm(f => ({ ...f, subject: e.target.value }))}
                  placeholder="Brief description of the issue"
                  className="w-full bg-white/[0.04] border border-white/[0.12] rounded-xl px-4 py-2.5 text-sm text-white placeholder-gray-700 outline-none focus:border-[#F47B35]/60 transition"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold tracking-widest uppercase text-gray-500 mb-1.5">Description</label>
                <textarea
                  rows={3}
                  value={form.description}
                  onChange={e => setForm(f => ({ ...f, description: e.target.value }))}
                  placeholder="Provide details — what happened, what you were trying to do, any error messages..."
                  className="w-full bg-white/[0.04] border border-white/[0.12] rounded-xl px-4 py-2.5 text-sm text-white placeholder-gray-700 outline-none focus:border-[#F47B35]/60 transition resize-none"
                />
              </div>
              <button
                type="submit"
                disabled={!form.subject.trim() || submitted}
                className="flex items-center gap-2 px-6 py-3 rounded-xl bg-gradient-to-r from-[#F47B35] to-[#E8561E] text-white font-bold text-sm transition disabled:opacity-50 hover:from-[#FF9A5C] hover:to-[#F47B35]"
              >
                <Send size={14} />
                {submitted ? 'Ticket Raised!' : 'Submit Ticket'}
              </button>
            </form>
          </div>
        )}

        {/* My Tickets */}
        <div className="rounded-2xl bg-[#111827] border border-white/[0.07] p-5">
          <h3 className="font-bold text-white mb-4">My Tickets</h3>
          {MOCK_TICKETS.length === 0 ? (
            <p className="text-gray-600 text-xs text-center py-6">No tickets yet.</p>
          ) : (
            <div className="space-y-3">
              {MOCK_TICKETS.map(ticket => {
                const cat = CATEGORIES.find(c => c.value === ticket.category)
                return (
                  <div key={ticket.id} className="flex items-center gap-4 p-3.5 rounded-xl bg-white/[0.04] border border-white/10 hover:border-white/20 transition cursor-pointer">
                    <div className="text-xl flex-shrink-0">{cat?.emoji ?? '🛠'}</div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 mb-0.5">
                        <span className="text-[10px] font-mono text-[#F47B35]">{ticket.id}</span>
                        <span className={`text-[10px] font-bold ${PRIORITY_STYLES[ticket.priority]}`}>
                          {ticket.priority}
                        </span>
                        <span className="text-[10px] text-gray-600">{ticket.date}</span>
                      </div>
                      <p className="text-sm font-semibold text-white truncate">{ticket.subject}</p>
                      <p className="text-[10px] text-gray-600">{cat?.label}</p>
                    </div>
                    <span className={`text-[10px] font-bold px-2.5 py-1 rounded-full border flex-shrink-0 ${STATUS_STYLES[ticket.status]}`}>
                      {STATUS_LABELS[ticket.status]}
                    </span>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      </div>
    </AppLayout>
  )
}
