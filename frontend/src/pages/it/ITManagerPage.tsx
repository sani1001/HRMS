import { useState, useEffect, useCallback, ChangeEvent, KeyboardEvent } from 'react'
import {
  Ticket, ChevronDown, ChevronUp, MessageSquare, Send,
  RefreshCw, Filter, Trash2, User, AlertTriangle,
} from 'lucide-react'
import { api } from '../../utils/api'
import AppLayout from '../../components/AppLayout'
import { useDelayedLoading } from '../../hooks/useDelayedLoading'

// ── Types ─────────────────────────────────────────────────────────────────────

interface TicketComment {
  id: number
  ticket_id: number
  author_id: number
  author_name: string
  content: string
  created_at: string
}

interface ITTicket {
  id: number
  ticket_number: string
  user_id: number
  raised_by_name: string
  raised_by_email: string
  category: string
  priority: string
  subject: string
  description: string | null
  status: string
  created_at: string
  updated_at: string | null
  comments: TicketComment[]
}

interface TicketStats {
  open: number
  in_progress: number
  resolved: number
  closed: number
  total: number
}

// ── Constants ─────────────────────────────────────────────────────────────────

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

const CATEGORY_EMOJIS: Record<string, string> = {
  software: '💾', hardware: '🖥️', network: '🌐', access: '🔑', other: '🛠️',
}

const CATEGORY_LABELS: Record<string, string> = {
  software: 'Software', hardware: 'Hardware', network: 'Network / VPN',
  access: 'Access', other: 'Other',
}

const STAT_CARDS = [
  { key: 'open',        label: 'Open',        color: 'from-blue-500 to-blue-600',     dot: 'bg-blue-400' },
  { key: 'in_progress', label: 'In Progress',  color: 'from-yellow-500 to-yellow-600', dot: 'bg-yellow-400' },
  { key: 'resolved',    label: 'Resolved',     color: 'from-green-500 to-green-600',   dot: 'bg-green-400' },
  { key: 'closed',      label: 'Closed',       color: 'from-gray-500 to-gray-600',     dot: 'bg-gray-400' },
]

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

export default function ITManagerPage() {
  const [tickets, setTickets] = useState<ITTicket[]>([])
  const [stats, setStats] = useState<TicketStats | null>(null)
  const [loading, setLoading] = useState(true)
  const [expandedId, setExpandedId] = useState<number | null>(null)

  const [filterStatus, setFilterStatus] = useState('')
  const [filterPriority, setFilterPriority] = useState('')
  const [filterCategory, setFilterCategory] = useState('')

  const [commentTexts, setCommentTexts] = useState<Record<number, string>>({})
  const [commentLoading, setCommentLoading] = useState<Record<number, boolean>>({})
  const [statusUpdating, setStatusUpdating] = useState<Record<number, boolean>>({})
  const [deleteConfirm, setDeleteConfirm] = useState<ITTicket | null>(null)
  const [deleting, setDeleting] = useState(false)

  const fetchAll = useCallback(async () => {
    setLoading(true)
    try {
      const params = new URLSearchParams()
      if (filterStatus) params.set('status', filterStatus)
      if (filterPriority) params.set('priority', filterPriority)
      if (filterCategory) params.set('category', filterCategory)
      const [t, s] = await Promise.all([
        api.get<ITTicket[]>(`/it-support/all?${params}`),
        api.get<TicketStats>('/it-support/stats'),
      ])
      setTickets(t)
      setStats(s)
    } catch { /* silent */ } finally {
      setLoading(false)
    }
  }, [filterStatus, filterPriority, filterCategory])

  useEffect(() => { fetchAll() }, [fetchAll])

  async function handleStatusChange(ticketId: number, newStatus: string) {
    setStatusUpdating(prev => ({ ...prev, [ticketId]: true }))
    try {
      const updated = await api.patch<ITTicket>(`/it-support/${ticketId}/status`, { status: newStatus })
      setTickets(prev => prev.map(t => t.id === ticketId ? { ...t, status: updated.status } : t))
      // refresh stats
      const s = await api.get<TicketStats>('/it-support/stats')
      setStats(s)
    } catch { /* silent */ } finally {
      setStatusUpdating(prev => ({ ...prev, [ticketId]: false }))
    }
  }

  async function handleAddComment(ticketId: number) {
    const text = commentTexts[ticketId]?.trim()
    if (!text) return
    setCommentLoading(prev => ({ ...prev, [ticketId]: true }))
    try {
      const comment = await api.post<TicketComment>(`/it-support/${ticketId}/comments`, { content: text })
      setTickets(prev =>
        prev.map(t => t.id === ticketId ? { ...t, comments: [...t.comments, comment] } : t)
      )
      setCommentTexts(prev => ({ ...prev, [ticketId]: '' }))
    } catch { /* silent */ } finally {
      setCommentLoading(prev => ({ ...prev, [ticketId]: false }))
    }
  }

  async function handleDelete() {
    if (!deleteConfirm) return
    setDeleting(true)
    try {
      await api.delete(`/it-support/${deleteConfirm.id}`)
      setTickets(prev => prev.filter(t => t.id !== deleteConfirm.id))
      const s = await api.get<TicketStats>('/it-support/stats')
      setStats(s)
      setDeleteConfirm(null)
    } catch { /* silent */ } finally {
      setDeleting(false)
    }
  }

  const showLoading = useDelayedLoading(loading)

  return (
    <AppLayout title="IT Ticket Management">

      {/* ── Delete Confirmation Modal ── */}
      {deleteConfirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl bg-[#111827] border border-red-500/30 shadow-2xl p-6 space-y-4">
            <div className="flex items-center gap-3 text-red-400">
              <AlertTriangle size={20} />
              <h3 className="font-bold text-white">Delete Ticket</h3>
            </div>
            <div className="rounded-xl bg-white/[0.04] border border-white/[0.07] p-4 space-y-1">
              <p className="text-[10px] font-mono text-[#F47B35]">{deleteConfirm.ticket_number}</p>
              <p className="text-sm font-semibold text-white">{deleteConfirm.subject}</p>
              <p className="text-[11px] text-gray-500 flex items-center gap-1.5 mt-1">
                <User size={11} /> Raised by {deleteConfirm.raised_by_name}
              </p>
            </div>
            <p className="text-sm text-gray-400">
              This ticket has been closed and the employee has accepted the resolution.
              Permanently delete this ticket? <span className="text-red-400 font-semibold">This cannot be undone.</span>
            </p>
            <div className="flex gap-3 pt-1">
              <button
                onClick={handleDelete}
                disabled={deleting}
                className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-red-500/90 hover:bg-red-500 text-white text-sm font-bold transition disabled:opacity-50"
              >
                <Trash2 size={14} />
                {deleting ? 'Deleting…' : 'Yes, Delete Permanently'}
              </button>
              <button
                onClick={() => setDeleteConfirm(null)}
                disabled={deleting}
                className="px-4 py-2.5 rounded-xl border border-white/10 text-gray-400 text-sm hover:text-white transition"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="max-w-5xl mx-auto px-4 md:px-8 py-6 space-y-6">

        {/* ── Stats ── */}
        {stats && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {STAT_CARDS.map(c => {
              const isActive = filterStatus === c.key
              return (
                <button
                  key={c.key}
                  onClick={() => setFilterStatus(isActive ? '' : c.key)}
                  className={`rounded-2xl p-4 text-left transition border ${
                    isActive
                      ? 'bg-[#F47B35]/10 border-[#F47B35]/40 ring-1 ring-[#F47B35]/30'
                      : 'bg-[#111827] border-white/[0.07] hover:border-white/20'
                  }`}
                >
                  <div className={`w-2 h-2 rounded-full ${c.dot} mb-2`} />
                  <p className="text-2xl font-bold text-white">{stats[c.key as keyof TicketStats]}</p>
                  <p className={`text-[11px] mt-0.5 ${isActive ? 'text-[#F47B35]' : 'text-gray-500'}`}>{c.label}</p>
                  {isActive && <p className="text-[9px] text-[#F47B35]/60 mt-1">Click to clear filter</p>}
                </button>
              )
            })}
          </div>
        )}

        {/* ── Filters ── */}
        <div className="flex flex-wrap items-center gap-3">
          <Filter size={14} className="text-gray-500 flex-shrink-0" />

          <div className="relative">
            <select
              value={filterStatus}
              onChange={(e: ChangeEvent<HTMLSelectElement>) => setFilterStatus(e.target.value)}
              className="pl-3 pr-7 py-2 rounded-xl bg-[#111827] border border-white/[0.07] text-xs text-white outline-none focus:border-[#F47B35]/60 appearance-none [color-scheme:dark]"
            >
              <option className="bg-[#111827]" value="">All Statuses</option>
              <option className="bg-[#111827]" value="open">Open</option>
              <option className="bg-[#111827]" value="in_progress">In Progress</option>
              <option className="bg-[#111827]" value="resolved">Resolved</option>
              <option className="bg-[#111827]" value="closed">Closed</option>
            </select>
            <ChevronDown size={11} className="absolute right-2 top-1/2 -translate-y-1/2 text-gray-500 pointer-events-none" />
          </div>

          <div className="relative">
            <select
              value={filterPriority}
              onChange={(e: ChangeEvent<HTMLSelectElement>) => setFilterPriority(e.target.value)}
              className="pl-3 pr-7 py-2 rounded-xl bg-[#111827] border border-white/[0.07] text-xs text-white outline-none focus:border-[#F47B35]/60 appearance-none [color-scheme:dark]"
            >
              <option className="bg-[#111827]" value="">All Priorities</option>
              <option className="bg-[#111827]" value="high">High</option>
              <option className="bg-[#111827]" value="medium">Medium</option>
              <option className="bg-[#111827]" value="low">Low</option>
            </select>
            <ChevronDown size={11} className="absolute right-2 top-1/2 -translate-y-1/2 text-gray-500 pointer-events-none" />
          </div>

          <div className="relative">
            <select
              value={filterCategory}
              onChange={(e: ChangeEvent<HTMLSelectElement>) => setFilterCategory(e.target.value)}
              className="pl-3 pr-7 py-2 rounded-xl bg-[#111827] border border-white/[0.07] text-xs text-white outline-none focus:border-[#F47B35]/60 appearance-none [color-scheme:dark]"
            >
              <option className="bg-[#111827]" value="">All Categories</option>
              <option className="bg-[#111827]" value="software">Software</option>
              <option className="bg-[#111827]" value="hardware">Hardware</option>
              <option className="bg-[#111827]" value="network">Network / VPN</option>
              <option className="bg-[#111827]" value="access">Access</option>
              <option className="bg-[#111827]" value="other">Other</option>
            </select>
            <ChevronDown size={11} className="absolute right-2 top-1/2 -translate-y-1/2 text-gray-500 pointer-events-none" />
          </div>

          <button
            onClick={fetchAll}
            className="ml-auto p-2 rounded-xl bg-[#111827] border border-white/[0.07] text-gray-400 hover:text-[#F47B35] transition"
            title="Refresh"
          >
            <RefreshCw size={14} />
          </button>

          <span className="text-xs text-gray-600">{tickets.length} ticket{tickets.length !== 1 ? 's' : ''}</span>
        </div>

        {/* ── Ticket List ── */}
        <div className="rounded-2xl bg-[#111827] border border-white/[0.07] overflow-hidden">
          {showLoading ? (
            <div className="flex items-center justify-center py-16">
              <div className="w-6 h-6 border-2 border-[#F47B35]/30 border-t-[#F47B35] rounded-full animate-spin" />
            </div>
          ) : tickets.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 gap-3">
              <Ticket size={32} className="text-gray-700" />
              <p className="text-gray-600 text-sm">No tickets found</p>
            </div>
          ) : (
            <div className="divide-y divide-white/[0.04]">
              {tickets.map(ticket => {
                const isExpanded = expandedId === ticket.id
                const emoji = CATEGORY_EMOJIS[ticket.category] ?? '🛠️'
                const catLabel = CATEGORY_LABELS[ticket.category] ?? ticket.category

                return (
                  <div key={ticket.id}>
                    {/* Summary row */}
                    <div
                      onClick={() => setExpandedId(isExpanded ? null : ticket.id)}
                      className="flex items-center gap-4 p-4 cursor-pointer hover:bg-white/[0.03] transition"
                    >
                      <div className="text-lg flex-shrink-0">{emoji}</div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 mb-0.5 flex-wrap">
                          <span className="text-[10px] font-mono text-[#F47B35]">{ticket.ticket_number}</span>
                          <span className={`text-[10px] font-bold capitalize ${PRIORITY_STYLES[ticket.priority] ?? 'text-gray-400'}`}>
                            {ticket.priority}
                          </span>
                          <span className="text-[10px] text-gray-600">{catLabel}</span>
                          <span className="text-[10px] text-gray-600">{formatDate(ticket.created_at)}</span>
                        </div>
                        <p className="text-sm font-semibold text-white truncate">{ticket.subject}</p>
                        <div className="flex items-center gap-1 mt-0.5">
                          <User size={10} className="text-gray-600 flex-shrink-0" />
                          <span className="text-[10px] text-gray-500 truncate">{ticket.raised_by_name}</span>
                          {ticket.raised_by_email && (
                            <span className="text-[10px] text-gray-600 truncate hidden sm:inline">· {ticket.raised_by_email}</span>
                          )}
                        </div>
                      </div>
                      <div className="flex items-center gap-2 flex-shrink-0">
                        {ticket.comments.length > 0 && (
                          <span className="flex items-center gap-1 text-[10px] text-gray-500">
                            <MessageSquare size={11} /> {ticket.comments.length}
                          </span>
                        )}
                        <span className={`text-[10px] font-bold px-2.5 py-1 rounded-full border ${STATUS_STYLES[ticket.status] ?? STATUS_STYLES['closed']}`}>
                          {STATUS_LABELS[ticket.status] ?? ticket.status}
                        </span>
                        {ticket.status === 'closed' && (
                          <button
                            onClick={e => { e.stopPropagation(); setDeleteConfirm(ticket) }}
                            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-red-500/20 bg-red-500/10 text-red-400 text-[10px] font-bold hover:bg-red-500/20 transition"
                            title="Delete ticket"
                          >
                            <Trash2 size={13} />
                            Delete
                          </button>
                        )}
                        {isExpanded
                          ? <ChevronUp size={14} className="text-gray-500" />
                          : <ChevronDown size={14} className="text-gray-500" />
                        }
                      </div>
                    </div>

                    {/* Expanded detail */}
                    {isExpanded && (
                      <div
                        className="border-t border-white/[0.07] px-5 pb-5 pt-4 space-y-4 bg-[#0d1523]"
                        onClick={e => e.stopPropagation()}
                      >
                        {/* Raised-by banner */}
                        <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-white/[0.03] border border-white/[0.06]">
                          <User size={13} className="text-[#F47B35] flex-shrink-0" />
                          <span className="text-[11px] text-gray-400">
                            Raised by <span className="font-semibold text-white">{ticket.raised_by_name}</span>
                            {ticket.raised_by_email && (
                              <span className="text-gray-600"> · {ticket.raised_by_email}</span>
                            )}
                          </span>
                          <span className="ml-auto text-[10px] text-gray-600">{formatDate(ticket.created_at)}</span>
                        </div>

                        {ticket.description && (
                          <div>
                            <p className="text-[10px] font-bold tracking-widest uppercase text-gray-600 mb-1">Description</p>
                            <p className="text-sm text-gray-400 whitespace-pre-wrap leading-relaxed">{ticket.description}</p>
                          </div>
                        )}

                        {/* Status control */}
                        <div className="flex items-center gap-3">
                          <p className="text-[10px] font-bold tracking-widest uppercase text-gray-600">Change Status</p>
                          <div className="relative">
                            <select
                              value={ticket.status}
                              disabled={statusUpdating[ticket.id]}
                              onChange={(e: ChangeEvent<HTMLSelectElement>) => handleStatusChange(ticket.id, e.target.value)}
                              className="pl-3 pr-7 py-1.5 rounded-lg bg-[#111827] border border-white/[0.12] text-xs text-white outline-none focus:border-[#F47B35]/60 appearance-none [color-scheme:dark] disabled:opacity-50"
                            >
                              <option className="bg-[#111827]" value="open">Open</option>
                              <option className="bg-[#111827]" value="in_progress">In Progress</option>
                              <option className="bg-[#111827]" value="resolved">Resolved</option>
                              <option className="bg-[#111827]" value="closed">Closed</option>
                            </select>
                            <ChevronDown size={10} className="absolute right-2 top-1/2 -translate-y-1/2 text-gray-500 pointer-events-none" />
                          </div>
                          {statusUpdating[ticket.id] && (
                            <div className="w-3 h-3 border border-[#F47B35]/40 border-t-[#F47B35] rounded-full animate-spin" />
                          )}
                        </div>

                        {/* Comments */}
                        <div>
                          <p className="text-[10px] font-bold tracking-widest uppercase text-gray-600 mb-2 flex items-center gap-1.5">
                            <MessageSquare size={11} /> Comments
                          </p>
                          {ticket.comments.length === 0 ? (
                            <p className="text-[11px] text-gray-700 italic mb-3">No comments yet.</p>
                          ) : (
                            <div className="space-y-2 mb-3">
                              {ticket.comments.map(c => (
                                <div key={c.id} className="bg-[#111827] rounded-lg px-3 py-2.5 border border-white/[0.06]">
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
                              <p className="text-[10px] text-gray-600">Ticket is closed — comments disabled.</p>
                            </div>
                          ) : (
                            <div className="flex gap-2">
                              <input
                                type="text"
                                value={commentTexts[ticket.id] ?? ''}
                                onChange={(e: ChangeEvent<HTMLInputElement>) =>
                                  setCommentTexts(prev => ({ ...prev, [ticket.id]: e.target.value }))
                                }
                                onKeyDown={(e: KeyboardEvent<HTMLInputElement>) => {
                                  if (e.key === 'Enter') handleAddComment(ticket.id)
                                }}
                                placeholder="Reply to this ticket…"
                                className="flex-1 bg-[#111827] border border-white/[0.10] rounded-lg px-3 py-2 text-xs text-white placeholder-gray-700 outline-none focus:border-[#F47B35]/40 transition"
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
