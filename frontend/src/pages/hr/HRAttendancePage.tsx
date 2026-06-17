import { useState, useEffect } from 'react'
import AppLayout from '../../components/AppLayout'
import { api } from '../../utils/api'
import { ChevronLeft, ChevronRight, Check, X, Search, MessageCircle, Send, XCircle } from 'lucide-react'
import { useDelayedLoading } from '../../hooks/useDelayedLoading'
import type { AttendanceComment } from '../../types'

interface EmployeeAttendance {
  user_id: number
  employee_name: string
  department: string | null
  designation: string | null
  status: 'present' | 'absent' | 'not_marked'
  attendance_id: number | null
  comments_count: number
}

function localDateStr(d = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export default function HRAttendancePage() {
  const [date, setDate] = useState(() => localDateStr())
  const [employees, setEmployees] = useState<EmployeeAttendance[]>([])
  const [loading, setLoading] = useState(true)
  const [marking, setMarking] = useState<number | null>(null)
  const [search, setSearch] = useState('')

  // Comment modal state
  const [commentModal, setCommentModal] = useState<{ attendanceId: number; employeeName: string } | null>(null)
  const [modalComments, setModalComments] = useState<AttendanceComment[]>([])
  const [modalCommentText, setModalCommentText] = useState('')
  const [modalLoading, setModalLoading] = useState(false)
  const [modalSubmitting, setModalSubmitting] = useState(false)

  const load = (d: string) => {
    setLoading(true)
    api.get<EmployeeAttendance[]>(`/hr/attendance/daily?date=${d}`)
      .then(data => setEmployees(data.map(e => ({ ...e, comments_count: e.comments_count ?? 0 }))))
      .catch(() => {})
      .finally(() => setLoading(false))
  }

  useEffect(() => { load(date) }, [date])

  const mark = async (userId: number, status: 'present' | 'absent') => {
    setMarking(userId)
    try {
      await api.post('/hr/attendance/mark', { user_id: userId, date, status })
      setEmployees(prev =>
        prev.map(e => e.user_id === userId ? { ...e, status } : e)
      )
    } catch {}
    setMarking(null)
  }

  const shiftDate = (days: number) => {
    const d = new Date(date + 'T00:00:00')
    d.setDate(d.getDate() + days)
    setDate(localDateStr(d))
  }

  async function openCommentModal(attendanceId: number, employeeName: string) {
    setCommentModal({ attendanceId, employeeName })
    setModalComments([])
    setModalCommentText('')
    setModalLoading(true)
    try {
      const list = await api.get<AttendanceComment[]>(`/attendance/${attendanceId}/comments`)
      setModalComments(list)
    } catch { /* silent */ }
    finally { setModalLoading(false) }
  }

  function closeCommentModal() {
    // sync updated count back to table
    if (commentModal) {
      setEmployees(prev => prev.map(e =>
        e.attendance_id === commentModal.attendanceId
          ? { ...e, comments_count: modalComments.length }
          : e
      ))
    }
    setCommentModal(null)
  }

  async function handleModalCommentSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!modalCommentText.trim() || !commentModal) return
    setModalSubmitting(true)
    try {
      const c = await api.post<AttendanceComment>(`/attendance/${commentModal.attendanceId}/comments`, { comment: modalCommentText.trim() })
      setModalComments(prev => [...prev, c])
      setModalCommentText('')
    } catch { /* silent */ }
    finally { setModalSubmitting(false) }
  }

  const filtered = search.trim()
    ? employees.filter(e => e.employee_name.toLowerCase().includes(search.trim().toLowerCase()))
    : employees

  const present = employees.filter(e => e.status === 'present').length
  const absent = employees.filter(e => e.status === 'absent').length
  const notMarked = employees.filter(e => e.status === 'not_marked').length

  const showLoading = useDelayedLoading(loading)

  const displayDate = new Date(date + 'T00:00:00').toLocaleDateString('en-IN', {
    weekday: 'long', day: 'numeric', month: 'long', year: 'numeric',
  })
  const isToday = date === localDateStr()

  return (
    <AppLayout title="Attendance Regularization">
      <div className="max-w-5xl mx-auto px-4 md:px-8 py-6">

        {/* Date navigation */}
        <div className="flex items-center gap-3 mb-5 flex-wrap">
          <button
            onClick={() => shiftDate(-1)}
            className="p-2 rounded-xl bg-white/[0.04] border border-white/[0.07] text-gray-400 hover:text-white transition"
          >
            <ChevronLeft size={16} />
          </button>
          <div className="flex items-center gap-2">
            <input
              type="date"
              value={date}
              max={localDateStr()}
              onChange={e => setDate(e.target.value)}
              className="px-3 py-2 rounded-xl bg-[#111827] border border-white/[0.07] text-sm text-white outline-none focus:border-[#F47B35]/60 [color-scheme:dark]"
            />
            <span className="text-sm text-gray-400 hidden sm:block">{displayDate}</span>
          </div>
          <button
            onClick={() => shiftDate(1)}
            disabled={isToday}
            className="p-2 rounded-xl bg-white/[0.04] border border-white/[0.07] text-gray-400 hover:text-white transition disabled:opacity-30"
          >
            <ChevronRight size={16} />
          </button>
          {!isToday && (
            <button
              onClick={() => setDate(localDateStr())}
              className="px-3 py-1.5 rounded-xl bg-[#F47B35]/10 border border-[#F47B35]/30 text-[#F47B35] text-xs font-semibold hover:bg-[#F47B35]/20 transition"
            >
              Today
            </button>
          )}

          {/* Search */}
          <div className="flex-1 min-w-48 relative">
            <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Search employee…"
              className="w-full pl-8 pr-3 py-2 rounded-xl bg-[#111827] border border-white/[0.07] text-sm text-white placeholder-gray-600 outline-none focus:border-[#F47B35]/60"
            />
          </div>
        </div>

        {/* Summary chips */}
        {!loading && (
          <div className="flex gap-2 mb-4 flex-wrap">
            <span className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-green-500/10 border border-green-500/20 text-green-400 text-xs font-semibold">
              <Check size={11} /> {present} Present
            </span>
            <span className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-red-500/10 border border-red-500/20 text-red-400 text-xs font-semibold">
              <X size={11} /> {absent} Absent
            </span>
            <span className="px-3 py-1 rounded-full bg-white/[0.05] border border-white/[0.07] text-gray-400 text-xs font-semibold">
              {notMarked} Not Marked
            </span>
          </div>
        )}

        {/* Employee table */}
        <div className="rounded-2xl bg-[#111827] border border-white/[0.07] overflow-hidden">
          {showLoading ? (
            <div className="flex items-center justify-center py-16">
              <div className="w-6 h-6 border-2 border-[#F47B35]/30 border-t-[#F47B35] rounded-full animate-spin" />
            </div>
          ) : filtered.length === 0 ? (
            <div className="text-center py-16 text-gray-600 text-sm">
              {search ? `No employees found for "${search}"` : 'No employees found'}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-white/[0.07]">
                    {['Employee', 'Department', 'Designation', 'Status', 'Notes', 'Action'].map(h => (
                      <th key={h} className="text-left px-4 py-3 text-[10px] font-bold tracking-widest uppercase text-gray-500">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {filtered.map(e => (
                    <tr key={e.user_id} className="border-b border-white/[0.04] hover:bg-white/[0.02] transition">
                      <td className="px-4 py-3 font-semibold text-white">{e.employee_name}</td>
                      <td className="px-4 py-3 text-gray-400 text-xs">{e.department ?? '—'}</td>
                      <td className="px-4 py-3 text-gray-400 text-xs">{e.designation ?? '—'}</td>
                      <td className="px-4 py-3">
                        {e.status === 'present' && (
                          <span className="flex items-center gap-1.5 text-xs font-bold text-green-400">
                            <span className="w-2 h-2 rounded-full bg-green-400" /> Present
                          </span>
                        )}
                        {e.status === 'absent' && (
                          <span className="flex items-center gap-1.5 text-xs font-bold text-red-400">
                            <span className="w-2 h-2 rounded-full bg-red-400" /> Absent
                          </span>
                        )}
                        {e.status === 'not_marked' && (
                          <span className="text-xs text-gray-600">—</span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        {e.attendance_id ? (
                          <button
                            onClick={() => openCommentModal(e.attendance_id!, e.employee_name)}
                            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold transition bg-white/[0.04] border border-white/[0.08] text-gray-400 hover:bg-[#F47B35]/10 hover:text-[#F47B35] hover:border-[#F47B35]/30"
                          >
                            <MessageCircle size={12} />
                            {e.comments_count > 0 ? (
                              <span className="px-1.5 py-0.5 rounded-full bg-[#F47B35]/20 text-[#F47B35] text-[10px] font-bold">
                                {e.comments_count}
                              </span>
                            ) : 'View'}
                          </button>
                        ) : (
                          <span className="text-xs text-gray-700">—</span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <button
                            onClick={() => mark(e.user_id, 'present')}
                            disabled={marking === e.user_id || e.status === 'present'}
                            className={`flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                              e.status === 'present'
                                ? 'bg-green-500/20 text-green-400 border border-green-500/30 cursor-default'
                                : 'bg-white/[0.05] border border-white/[0.1] text-gray-300 hover:bg-green-500/15 hover:text-green-400 hover:border-green-500/30'
                            } disabled:opacity-50`}
                          >
                            <Check size={12} /> Present
                          </button>
                          <button
                            onClick={() => mark(e.user_id, 'absent')}
                            disabled={marking === e.user_id || e.status === 'absent'}
                            className={`flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                              e.status === 'absent'
                                ? 'bg-red-500/20 text-red-400 border border-red-500/30 cursor-default'
                                : 'bg-white/[0.05] border border-white/[0.1] text-gray-300 hover:bg-red-500/15 hover:text-red-400 hover:border-red-500/30'
                            } disabled:opacity-50`}
                          >
                            <X size={12} /> Absent
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

      </div>

      {/* ── Comment Modal ── */}
      {commentModal && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-4" style={{ background: 'rgba(0,0,0,0.7)' }}>
          <div className="w-full max-w-lg rounded-2xl border border-white/[0.1] flex flex-col" style={{ background: '#111827', maxHeight: '80vh' }}>
            {/* Modal header */}
            <div className="flex items-center justify-between px-5 py-4 border-b border-white/[0.07]">
              <div>
                <h3 className="font-bold text-white text-[15px]">Attendance Notes</h3>
                <p className="text-xs text-gray-500 mt-0.5">{commentModal.employeeName} · {new Date(date + 'T00:00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' })}</p>
              </div>
              <button onClick={closeCommentModal} className="p-1.5 rounded-lg hover:bg-white/[0.07] text-gray-400 hover:text-white transition">
                <XCircle size={18} />
              </button>
            </div>

            {/* Comments list */}
            <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4 min-h-0">
              {modalLoading ? (
                <div className="flex justify-center py-8">
                  <div className="w-5 h-5 border-2 border-[#F47B35]/30 border-t-[#F47B35] rounded-full animate-spin" />
                </div>
              ) : modalComments.length === 0 ? (
                <div className="text-center py-8">
                  <MessageCircle size={28} className="mx-auto text-gray-700 mb-2" />
                  <p className="text-sm text-gray-600">No notes yet for this employee.</p>
                </div>
              ) : (
                modalComments.map(c => (
                  <div key={c.id} className="flex gap-3">
                    <div className="w-8 h-8 rounded-full bg-gradient-to-br from-[#F47B35] to-[#E8561E] flex items-center justify-center text-[10px] font-extrabold text-white flex-shrink-0 mt-0.5">
                      {c.author_name.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2)}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-baseline gap-2">
                        <span className="text-[12px] font-bold text-white">{c.author_name}</span>
                        <span className="text-[10px] text-gray-500">
                          {new Date(c.created_at).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: true })}
                        </span>
                      </div>
                      <p className="text-sm text-gray-300 mt-1 break-words leading-relaxed">{c.comment}</p>
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* Add comment input */}
            <form onSubmit={handleModalCommentSubmit} className="flex gap-2 px-5 py-4 border-t border-white/[0.07]">
              <input
                type="text"
                value={modalCommentText}
                onChange={e => setModalCommentText(e.target.value)}
                placeholder="Add a note or annotation…"
                className="flex-1 px-3 py-2.5 rounded-xl bg-white/[0.05] border border-white/[0.07] text-sm text-white placeholder-gray-600 outline-none focus:border-[#F47B35]/50 transition"
              />
              <button
                type="submit"
                disabled={!modalCommentText.trim() || modalSubmitting}
                className="px-4 py-2.5 rounded-xl bg-[#F47B35] hover:bg-[#e0692a] text-white disabled:opacity-40 transition flex items-center gap-1.5 text-xs font-bold"
              >
                {modalSubmitting
                  ? <span className="w-3 h-3 border border-white/30 border-t-white rounded-full animate-spin" />
                  : <Send size={13} />}
                Send
              </button>
            </form>
          </div>
        </div>
      )}
    </AppLayout>
  )
}
