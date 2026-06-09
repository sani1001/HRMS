import { useState, useEffect, useCallback, FormEvent, ChangeEvent, KeyboardEvent } from 'react'
import { HelpCircle, Send, ChevronDown, ChevronUp, MessageSquare, CheckCircle2, X } from 'lucide-react'
import { api } from '../../utils/api'
import AppLayout from '../../components/AppLayout'
import { useDelayedLoading } from '../../hooks/useDelayedLoading'

// ── Types ─────────────────────────────────────────────────────────────────────

type TicketCategory = 'software' | 'hardware' | 'network' | 'access' | 'other'

interface TicketComment {
  id: number
  ticket_id: number
  author_id: number
  author_name: string
  content: string
  created_at: string
}

interface Ticket {
  id: number
  ticket_number: string
  user_id: number
  raised_by_name: string
  raised_by_email: string
  category: TicketCategory
  priority: string
  subject: string
  description: string | null
  status: string
  created_at: string
  updated_at: string | null
  comments: TicketComment[]
}

type FormState = { subject: string; description: string; priority: string }

// ── Constants ─────────────────────────────────────────────────────────────────

const CATEGORIES: { value: TicketCategory; label: string; emoji: string; desc: string }[] = [
  { value: 'software', label: 'Software Install',    emoji: '💾',  desc: 'App install, licence, updates' },
  { value: 'hardware', label: 'Hardware Issue',       emoji: '🖥️',  desc: 'Laptop, peripheral, printer' },
  { value: 'network',  label: 'Network / VPN',        emoji: '🌐',  desc: 'Internet, VPN, Wi-Fi' },
  { value: 'access',   label: 'Access / Permissions', emoji: '🔑',  desc: 'Login, accounts, drives' },
  { value: 'other',    label: 'Other IT Support',     emoji: '🛠️',  desc: 'Any other IT request' },
]

const STATUS_STYLES: Record<string, string> = {
  open:        'text-blue-400 bg-blue-500/10 border-blue-500/20',
  in_progress: 'text-yellow-400 bg-yellow-500/10 border-yellow-500/20',
  resolved:    'text-green-400 bg-green-500/10 border-green-500/20',
  closed:      'text-gray-400 bg-white/[0.07] border-white/10',
}

const STATUS_LABELS: Record<string, string> = {
  open: 'Open', in_progress: 'In Progress', resolved: 'Resolved', closed: 'Closed',
}

const PRIORITY_STYLES: Record<string, string> = {
  high: 'text-red-400', medium: 'text-yellow-400', low: 'text-gray-500',
}

const EMPTY_FORM: FormState = { subject: '', description: '', priority: 'medium' }

// ── Helpers ───────────────────────────────────────────────────────────────────

function timeAgo(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime()
  const mins = Math.floor(diff / 60000)
  if (mins < 1) return 'just now'
  if (mins < 60) return `${mins}m ago`
  const hrs = Math.floor(mins / 60)
  if (hrs < 24) return `${hrs}h ago`
  return `${Math.floor(hrs / 24)}d ago`
}

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
}

// ── Component ─────────────────────────────────────────────────────────────────

export default function ITTicketPage() {
  const [tickets, setTickets] = useState<Ticket[]>([])
  const [loading, setLoading] = useState(true)
  const [selectedCat, setSelectedCat] = useState<TicketCategory | null>(null)
  const [showForm, setShowForm] = useState(false)
  const [form, setForm] = useState<FormState>(EMPTY_FORM)
  const [submitting, setSubmitting] = useState(false)
  const [submitted, setSubmitted] = useState(false)
  const [formError, setFormError] = useState('')
  const [expandedTicket, setExpandedTicket] = useState<number | null>(null)
  const [commentTexts, setCommentTexts] = useState<Record<number, string>>({})
  const [commentLoading, setCommentLoading] = useState<Record<number, boolean>>({})
  const [closingTicket, setClosingTicket] = useState<Record<number, boolean>>({})

  const loadTickets = useCallback(async () => {
    try {
      const data = await api.get<Ticket[]>('/it-support/my')
      setTickets(data)
      const urlTicketId = new URLSearchParams(window.location.search).get('ticket')
      if (urlTicketId) {
        const id = parseInt(urlTicketId, 10)
        if (!isNaN(id)) {
          setExpandedTicket(id)
          setTimeout(() => document.getElementById(`my-ticket-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 100)
        }
      }
    } catch {
      // no tickets yet — silent
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { loadTickets() }, [loadTickets])

  // count of tickets per category
  const catCounts: Record<string, number> = {}
  for (const t of tickets) {
    catCounts[t.category] = (catCounts[t.category] ?? 0) + 1
  }

  const displayedTickets = selectedCat
    ? tickets.filter((t: Ticket) => t.category === selectedCat)
    : tickets

  function handleCatClick(cat: TicketCategory) {
    if (selectedCat === cat) {
      setSelectedCat(null)
      setShowForm(false)
    } else {
      setSelectedCat(cat)
      setShowForm(true)
      setFormError('')
    }
  }

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (!form.subject.trim() || !selectedCat) return
    setSubmitting(true)
    setFormError('')
    try {
      const created = await api.post<Ticket>('/it-support/', {
        category: selectedCat,
        priority: form.priority,
        subject: form.subject.trim(),
        description: form.description.trim() || null,
      })
      setTickets((prev: Ticket[]) => [created, ...prev])
      setSubmitted(true)
      setTimeout(() => {
        setSubmitted(false)
        setShowForm(false)
        setForm(EMPTY_FORM)
      }, 2000)
    } catch (err: unknown) {
      setFormError(err instanceof Error ? err.message : 'Failed to submit ticket')
    } finally {
      setSubmitting(false)
    }
  }

  async function handleAddComment(ticketId: number) {
    const text = commentTexts[ticketId]?.trim()
    if (!text) return
    setCommentLoading((prev: Record<number, boolean>) => ({ ...prev, [ticketId]: true }))
    try {
      const comment = await api.post<TicketComment>(`/it-support/${ticketId}/comments`, { content: text })
      setTickets((prev: Ticket[]) =>
        prev.map((t: Ticket) =>
          t.id === ticketId ? { ...t, comments: [...t.comments, comment] } : t
        )
      )
      setCommentTexts((prev: Record<number, string>) => ({ ...prev, [ticketId]: '' }))
    } catch { /* silent */ } finally {
      setCommentLoading((prev: Record<number, boolean>) => ({ ...prev, [ticketId]: false }))
    }
  }

  async function handleAcceptClose(ticketId: number) {
    setClosingTicket(prev => ({ ...prev, [ticketId]: true }))
    try {
      await api.patch(`/it-support/${ticketId}/status`, { status: 'closed' })
      setTickets(prev => prev.map(t => t.id === ticketId ? { ...t, status: 'closed' } : t))
    } catch { /* silent */ } finally {
      setClosingTicket(prev => ({ ...prev, [ticketId]: false }))
    }
  }

  const activeCatMeta = CATEGORIES.find(c => c.value === selectedCat)
  const showLoading = useDelayedLoading(loading)

  return (
    <AppLayout title="IT Support">
      <div className="max-w-4xl mx-auto px-4 md:px-8 py-6">

        {/* ── Category Icons ── */}
        <div className="grid grid-cols-5 gap-3 mb-6">
          {CATEGORIES.map(cat => {
            const count = catCounts[cat.value] ?? 0
            const isActive = selectedCat === cat.value
            return (
              <button
                key={cat.value}
                onClick={() => handleCatClick(cat.value)}
                className={`relative rounded-2xl border p-4 text-center transition group ${
                  isActive
                    ? 'bg-[#F47B35]/10 border-[#F47B35]/60 shadow-[0_0_0_1px_rgba(244,123,53,0.3)]'
                    : 'bg-[#111827] border-white/[0.07] hover:border-[#F47B35]/40 hover:bg-[#1a1f2e]'
                }`}
              >
                <span className={`absolute -top-2 -right-2 min-w-[20px] h-5 px-1.5 rounded-full text-[10px] font-bold flex items-center justify-center ${
                  count > 0 ? 'bg-[#F47B35] text-white' : 'bg-white/10 text-gray-500'
                }`}>
                  {count}
                </span>
                <div className="text-2xl mb-1.5">{cat.emoji}</div>
                <p className={`text-[10px] font-semibold leading-tight transition ${isActive ? 'text-[#F47B35]' : 'text-gray-400 group-hover:text-white'}`}>
                  {cat.label}
                </p>
                <p className="text-[9px] text-gray-600 mt-0.5 leading-tight hidden sm:block">{cat.desc}</p>
              </button>
            )
          })}
        </div>

        {!showForm && (
          <p className="text-xs text-gray-600 mb-5 text-center">
            Click a category above to raise a new IT support ticket.
          </p>
        )}

        {/* ── Ticket Form Modal ── */}
        {showForm && activeCatMeta && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
            <div className="w-full max-w-lg rounded-2xl bg-[#111827] border border-[#F47B35]/30 shadow-2xl">
              <div className="flex items-center justify-between px-6 py-4 border-b border-white/[0.07]">
                <h3 className="font-bold text-white flex items-center gap-2">
                  <HelpCircle size={16} className="text-[#F47B35]" />
                  Raise IT Support Ticket
                  <span className="text-[#F47B35] text-sm font-normal">
                    — {activeCatMeta.emoji} {activeCatMeta.label}
                  </span>
                </h3>
                <button
                  onClick={() => { setShowForm(false); setSelectedCat(null); setFormError('') }}
                  className="text-gray-500 hover:text-white transition"
                >
                  <X size={18} />
                </button>
              </div>

              <div className="p-6">
                {submitted ? (
                  <div className="flex items-center gap-3 py-4 text-green-400">
                    <CheckCircle2 size={20} />
                    <span className="font-semibold">Ticket raised! IT team has been notified via email.</span>
                  </div>
                ) : (
                  <form onSubmit={handleSubmit} className="space-y-4">
                    <div className="w-1/2">
                      <label className="block text-[10px] font-bold tracking-widest uppercase text-gray-500 mb-1.5">Priority</label>
                      <select
                        value={form.priority}
                        onChange={(e: ChangeEvent<HTMLSelectElement>) =>
                          setForm((f: FormState) => ({ ...f, priority: e.target.value }))
                        }
                        className="w-full bg-[#111827] border border-white/[0.12] rounded-xl px-4 py-2.5 text-sm text-white outline-none focus:border-[#F47B35]/60 transition [color-scheme:dark]"
                      >
                        <option className="bg-[#111827] text-white" value="low">Low</option>
                        <option className="bg-[#111827] text-white" value="medium">Medium</option>
                        <option className="bg-[#111827] text-white" value="high">High</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-[10px] font-bold tracking-widest uppercase text-gray-500 mb-1.5">Subject</label>
                      <input
                        type="text"
                        value={form.subject}
                        onChange={(e: ChangeEvent<HTMLInputElement>) =>
                          setForm((f: FormState) => ({ ...f, subject: e.target.value }))
                        }
                        placeholder="Brief description of the issue"
                        className="w-full bg-white/[0.04] border border-white/[0.12] rounded-xl px-4 py-2.5 text-sm text-white placeholder-gray-700 outline-none focus:border-[#F47B35]/60 transition"
                      />
                    </div>

                    <div>
                      <label className="block text-[10px] font-bold tracking-widest uppercase text-gray-500 mb-1.5">Description</label>
                      <textarea
                        rows={3}
                        value={form.description}
                        onChange={(e: ChangeEvent<HTMLTextAreaElement>) =>
                          setForm((f: FormState) => ({ ...f, description: e.target.value }))
                        }
                        placeholder="Provide details — what happened, what you were trying to do, any error messages…"
                        className="w-full bg-white/[0.04] border border-white/[0.12] rounded-xl px-4 py-2.5 text-sm text-white placeholder-gray-700 outline-none focus:border-[#F47B35]/60 transition resize-none"
                      />
                    </div>

                    {formError && <p className="text-red-400 text-xs">{formError}</p>}

                    <div className="flex gap-2 pt-1">
                      <button
                        type="submit"
                        disabled={!form.subject.trim() || submitting}
                        className="flex items-center gap-2 px-6 py-3 rounded-xl bg-gradient-to-r from-[#F47B35] to-[#E8561E] text-white font-bold text-sm transition disabled:opacity-50 hover:from-[#FF9A5C] hover:to-[#F47B35]"
                      >
                        <Send size={14} />
                        {submitting ? 'Submitting…' : 'Submit Ticket'}
                      </button>
                      <button
                        type="button"
                        onClick={() => { setShowForm(false); setSelectedCat(null); setFormError('') }}
                        className="px-4 py-3 rounded-xl border border-white/10 text-gray-400 text-sm hover:text-white transition"
                      >
                        Cancel
                      </button>
                    </div>
                  </form>
                )}
              </div>
            </div>
          </div>
        )}

        {/* ── My Tickets ── */}
        <div className="rounded-2xl bg-[#111827] border border-white/[0.07] p-5">
          <div className="flex items-center justify-between mb-4">
            <h3 className="font-bold text-white">
              My Tickets
              {selectedCat && (
                <span className="ml-2 text-[#F47B35] text-sm font-normal">
                  — {activeCatMeta?.emoji} {activeCatMeta?.label}
                </span>
              )}
            </h3>
            {selectedCat && (
              <button
                onClick={() => setSelectedCat(null)}
                className="text-[10px] text-gray-500 hover:text-white transition"
              >
                Show all
              </button>
            )}
          </div>

          {showLoading ? (
            <p className="text-gray-600 text-xs text-center py-6">Loading…</p>
          ) : displayedTickets.length === 0 ? (
            <p className="text-gray-600 text-xs text-center py-6">
              {selectedCat
                ? `No ${activeCatMeta?.label} tickets yet.`
                : 'No tickets yet. Click a category above to raise one.'}
            </p>
          ) : (
            <div className="space-y-3">
              {displayedTickets.map((ticket: Ticket) => {
                const cat = CATEGORIES.find(c => c.value === ticket.category)
                const isExpanded = expandedTicket === ticket.id
                return (
                  <div key={ticket.id} id={`my-ticket-${ticket.id}`} className="rounded-xl bg-white/[0.04] border border-white/10 overflow-hidden">

                    {/* Ticket summary row */}
                    <div
                      onClick={() => setExpandedTicket(isExpanded ? null : ticket.id)}
                      className="flex items-center gap-4 p-3.5 cursor-pointer hover:bg-white/[0.03] transition"
                    >
                      <div className="text-xl flex-shrink-0">{cat?.emoji ?? '🛠️'}</div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 mb-0.5 flex-wrap">
                          <span className="text-[10px] font-mono text-[#F47B35]">{ticket.ticket_number}</span>
                          <span className={`text-[10px] font-bold ${PRIORITY_STYLES[ticket.priority] ?? 'text-gray-400'}`}>
                            {ticket.priority}
                          </span>
                          <span className="text-[10px] text-gray-600">{formatDate(ticket.created_at)}</span>
                        </div>
                        <p className="text-sm font-semibold text-white truncate">{ticket.subject}</p>
                        <p className="text-[10px] text-gray-600">{cat?.label}</p>
                      </div>
                      <div className="flex items-center gap-2 flex-shrink-0">
                        {ticket.comments.length > 0 && (
                          <span className="flex items-center gap-1 text-[10px] text-gray-500">
                            <MessageSquare size={11} />
                            {ticket.comments.length}
                          </span>
                        )}
                        <span className={`text-[10px] font-bold px-2.5 py-1 rounded-full border ${STATUS_STYLES[ticket.status] ?? STATUS_STYLES['closed']}`}>
                          {STATUS_LABELS[ticket.status] ?? ticket.status}
                        </span>
                        {isExpanded
                          ? <ChevronUp size={14} className="text-gray-500" />
                          : <ChevronDown size={14} className="text-gray-500" />
                        }
                      </div>
                    </div>

                    {/* Expanded: description + IT team comments */}
                    {isExpanded && (
                      <div className="border-t border-white/[0.07] px-4 pb-4 pt-3 space-y-4">

                        {/* Raised-by info */}
                        <div className="flex items-center gap-2 text-[11px] text-gray-500">
                          <span className="font-semibold text-gray-400">Raised by:</span>
                          <span>{ticket.raised_by_name}</span>
                          {ticket.raised_by_email && (
                            <span className="text-gray-600">({ticket.raised_by_email})</span>
                          )}
                        </div>

                        {ticket.description && (
                          <div>
                            <p className="text-[10px] font-bold tracking-widest uppercase text-gray-600 mb-1">Description</p>
                            <p className="text-sm text-gray-400 whitespace-pre-wrap leading-relaxed">{ticket.description}</p>
                          </div>
                        )}

                        {/* Accept resolution — lets IT manager delete the ticket */}
                        {ticket.status === 'resolved' && (
                          <div className="flex items-center gap-3 p-3 rounded-xl bg-green-500/5 border border-green-500/20">
                            <CheckCircle2 size={16} className="text-green-400 flex-shrink-0" />
                            <div className="flex-1 min-w-0">
                              <p className="text-xs font-semibold text-green-300">Issue Resolved</p>
                              <p className="text-[10px] text-gray-500 mt-0.5">If your issue is fixed, accept the resolution to close this ticket.</p>
                            </div>
                            <button
                              onClick={() => handleAcceptClose(ticket.id)}
                              disabled={closingTicket[ticket.id]}
                              className="flex-shrink-0 px-3 py-1.5 rounded-lg bg-green-500/20 hover:bg-green-500/30 border border-green-500/30 text-green-300 text-[11px] font-bold transition disabled:opacity-50"
                            >
                              {closingTicket[ticket.id] ? 'Closing…' : 'Accept & Close'}
                            </button>
                          </div>
                        )}

                        <div>
                          <p className="text-[10px] font-bold tracking-widest uppercase text-gray-600 mb-2 flex items-center gap-1.5">
                            <MessageSquare size={11} /> Updates from IT Team
                          </p>

                          {ticket.comments.length === 0 ? (
                            <p className="text-[11px] text-gray-700 italic mb-3">No updates yet.</p>
                          ) : (
                            <div className="space-y-2 mb-3">
                              {ticket.comments.map((c: TicketComment) => (
                                <div key={c.id} className="bg-[#0f1623] rounded-lg px-3 py-2.5">
                                  <div className="flex items-center gap-2 mb-1">
                                    <span className="text-[10px] font-semibold text-[#F47B35]">{c.author_name}</span>
                                    <span className="text-[10px] text-gray-600">{timeAgo(c.created_at)}</span>
                                  </div>
                                  <p className="text-xs text-gray-300 leading-relaxed">{c.content}</p>
                                </div>
                              ))}
                            </div>
                          )}

                          {ticket.status === 'closed' ? (
                            <div className="flex items-center justify-center py-2 px-3 rounded-lg bg-white/[0.03] border border-white/[0.07]">
                              <p className="text-[10px] text-gray-600">This ticket is closed — no further comments allowed.</p>
                            </div>
                          ) : (
                            <div className="flex gap-2">
                              <input
                                type="text"
                                value={commentTexts[ticket.id] ?? ''}
                                onChange={(e: ChangeEvent<HTMLInputElement>) =>
                                  setCommentTexts((prev: Record<number, string>) => ({ ...prev, [ticket.id]: e.target.value }))
                                }
                                onKeyDown={(e: KeyboardEvent<HTMLInputElement>) => {
                                  if (e.key === 'Enter') handleAddComment(ticket.id)
                                }}
                                placeholder="Add a comment or update…"
                                className="flex-1 bg-white/[0.04] border border-white/[0.10] rounded-lg px-3 py-2 text-xs text-white placeholder-gray-700 outline-none focus:border-[#F47B35]/40 transition"
                              />
                              <button
                                onClick={() => handleAddComment(ticket.id)}
                                disabled={!commentTexts[ticket.id]?.trim() || commentLoading[ticket.id]}
                                className="px-3 py-2 rounded-lg bg-[#F47B35]/80 hover:bg-[#F47B35] disabled:opacity-40 transition"
                              >
                                <Send size={12} className="text-white" />
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    )}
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
