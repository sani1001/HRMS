import { useState, useEffect } from 'react'
import AppLayout from '../../components/AppLayout'
import { api } from '../../utils/api'
import { ChevronLeft, ChevronRight, Check, X, Search, MessageCircle, Send, XCircle, Wifi, Home, Download } from 'lucide-react'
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
  work_mode?: string | null
  punch_in: string | null
  punch_out: string | null
}

function isoToLocalHHMM(iso: string | null): string {
  if (!iso) return ''
  const d = new Date(iso)
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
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

  // Monthly Excel export
  const [exportMonth, setExportMonth] = useState(() => localDateStr().slice(0, 7))
  const [exporting, setExporting] = useState(false)
  const [exportError, setExportError] = useState('')

  // WFH/WFO selection modal state
  const [wfModal, setWfModal] = useState<{ userId: number; employeeName: string } | null>(null)
  const [selectedMode, setSelectedMode] = useState<'wfo' | 'wfh'>('wfo')

  // Edit clock in/out modal state
  const [editModal, setEditModal] = useState<{ userId: number; employeeName: string; punchIn: string; punchOut: string } | null>(null)
  const [savingTimes, setSavingTimes] = useState(false)
  const [editError, setEditError] = useState('')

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

  const mark = async (userId: number, status: 'present' | 'absent', work_mode?: string) => {
    setMarking(userId)
    try {
      await api.post('/hr/attendance/mark', { user_id: userId, date, status, work_mode: work_mode ?? null })
      setEmployees(prev =>
        prev.map(e => e.user_id === userId
          ? { ...e, status, work_mode: status === 'present' ? (work_mode ?? null) : null }
          : e
        )
      )
    } catch {}
    setMarking(null)
  }

  const openPresentModal = (userId: number, employeeName: string) => {
    setSelectedMode('wfo')
    setWfModal({ userId, employeeName })
  }

  const openEditModal = (e: EmployeeAttendance) => {
    setEditError('')
    setEditModal({
      userId: e.user_id,
      employeeName: e.employee_name,
      punchIn: isoToLocalHHMM(e.punch_in),
      punchOut: isoToLocalHHMM(e.punch_out),
    })
  }

  const saveTimes = async () => {
    if (!editModal) return
    setSavingTimes(true)
    setEditError('')
    try {
      await api.patch(`/hr/attendance/${editModal.userId}/edit-times`, {
        date,
        punch_in: editModal.punchIn || null,
        punch_out: editModal.punchOut || null,
      })
      setEditModal(null)
      load(date)
    } catch (e: unknown) {
      setEditError(e instanceof Error ? e.message : 'Failed to save')
    } finally {
      setSavingTimes(false)
    }
  }

  const confirmPresent = async () => {
    if (!wfModal) return
    setWfModal(null)
    await mark(wfModal.userId, 'present', selectedMode)
  }

  const handleExport = async () => {
    setExporting(true)
    setExportError('')
    try {
      const [y, m] = exportMonth.split('-').map(Number)
      await api.downloadFile(`/hr/attendance/export-monthly?year=${y}&month=${m}`, `Attendance_${exportMonth}.xlsx`)
    } catch (e: unknown) {
      setExportError(e instanceof Error ? e.message : 'Export failed')
    } finally {
      setExporting(false)
    }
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
          <button onClick={() => shiftDate(-1)} className="p-2 rounded-xl bg-white/[0.04] border border-white/[0.07] text-gray-400 hover:text-white transition">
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
          <button onClick={() => shiftDate(1)} disabled={isToday}
            className="p-2 rounded-xl bg-white/[0.04] border border-white/[0.07] text-gray-400 hover:text-white transition disabled:opacity-30">
            <ChevronRight size={16} />
          </button>
          {!isToday && (
            <button onClick={() => setDate(localDateStr())}
              className="px-3 py-1.5 rounded-xl bg-[#F47B35]/10 border border-[#F47B35]/30 text-[#F47B35] text-xs font-semibold hover:bg-[#F47B35]/20 transition">
              Today
            </button>
          )}
          <div className="flex-1 min-w-48 relative">
            <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500 pointer-events-none" />
            <input type="text" value={search} onChange={e => setSearch(e.target.value)} placeholder="Search employee…"
              className="w-full pl-8 pr-3 py-2 rounded-xl bg-[#111827] border border-white/[0.07] text-sm text-white placeholder-gray-600 outline-none focus:border-[#F47B35]/60" />
          </div>
        </div>

        {/* Monthly Excel export */}
        <div className="flex items-center gap-3 mb-5 flex-wrap px-4 py-3 rounded-xl bg-white/[0.02] border border-white/[0.06]">
          <span className="text-xs font-semibold text-gray-400">Export monthly attendance</span>
          <input
            type="month"
            value={exportMonth}
            max={localDateStr().slice(0, 7)}
            onChange={e => setExportMonth(e.target.value)}
            className="px-3 py-2 rounded-xl bg-[#111827] border border-white/[0.07] text-sm text-white outline-none focus:border-[#F47B35]/60 [color-scheme:dark]"
          />
          <button
            onClick={handleExport}
            disabled={exporting || !exportMonth}
            className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-[#F47B35] to-[#E8561E] text-white text-xs font-bold hover:from-[#FF9A5C] hover:to-[#F47B35] transition disabled:opacity-50"
          >
            {exporting
              ? <div className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
              : <Download size={13} />}
            {exporting ? 'Preparing…' : 'Download Excel'}
          </button>
          {exportError && <span className="text-xs text-red-400">{exportError}</span>}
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
                      <td className="px-4 py-3 font-semibold text-white">
                        <button onClick={() => openEditModal(e)} className="hover:text-[#F47B35] hover:underline transition text-left" title="Edit clock in / clock out time">
                          {e.employee_name}
                        </button>
                      </td>
                      <td className="px-4 py-3 text-gray-400 text-xs">{e.department ?? '—'}</td>
                      <td className="px-4 py-3 text-gray-400 text-xs">{e.designation ?? '—'}</td>
                      <td className="px-4 py-3">
                        {e.status === 'present' && (
                          <div className="flex flex-col gap-1">
                            <span className="flex items-center gap-1.5 text-xs font-bold text-green-400">
                              <span className="w-2 h-2 rounded-full bg-green-400" /> Present
                            </span>
                            {e.work_mode && (
                              <span className={`inline-flex items-center gap-1 text-[10px] font-semibold px-1.5 py-0.5 rounded-md w-fit ${
                                e.work_mode === 'wfo'
                                  ? 'text-purple-300 bg-purple-500/10'
                                  : 'text-cyan-300 bg-cyan-500/10'
                              }`}>
                                {e.work_mode === 'wfo' ? <Wifi size={9} /> : <Home size={9} />}
                                {e.work_mode === 'wfo' ? 'WFO' : 'WFH'}
                              </span>
                            )}
                          </div>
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
                          <button onClick={() => openCommentModal(e.attendance_id!, e.employee_name)}
                            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold transition bg-white/[0.04] border border-white/[0.08] text-gray-400 hover:bg-[#F47B35]/10 hover:text-[#F47B35] hover:border-[#F47B35]/30">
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
                            onClick={() => openPresentModal(e.user_id, e.employee_name)}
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

      {/* ── Edit Clock In / Clock Out Modal ── */}
      {editModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
          <div className="w-full max-w-sm rounded-2xl bg-[#111827] border border-[#F47B35]/30 shadow-2xl">
            <div className="px-6 py-4 border-b border-white/[0.07]">
              <h3 className="font-bold text-white">Edit Clock In / Clock Out</h3>
              <p className="text-xs text-gray-500 mt-0.5">{editModal.employeeName} · {new Date(date + 'T00:00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' })}</p>
            </div>
            <div className="p-6 space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <label className="text-xs text-gray-400 space-y-1.5 block">
                  Clock In
                  <input
                    type="time"
                    value={editModal.punchIn}
                    onChange={ev => setEditModal({ ...editModal, punchIn: ev.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-white/[0.05] border border-white/[0.07] text-sm text-white outline-none focus:border-[#F47B35]/60 [color-scheme:dark]"
                  />
                </label>
                <label className="text-xs text-gray-400 space-y-1.5 block">
                  Clock Out
                  <input
                    type="time"
                    value={editModal.punchOut}
                    onChange={ev => setEditModal({ ...editModal, punchOut: ev.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-white/[0.05] border border-white/[0.07] text-sm text-white outline-none focus:border-[#F47B35]/60 [color-scheme:dark]"
                  />
                </label>
              </div>
              {editError && <p className="text-xs text-red-400">{editError}</p>}
              <div className="flex gap-2 pt-1">
                <button
                  onClick={saveTimes}
                  disabled={savingTimes}
                  className="flex-1 py-2.5 rounded-xl bg-gradient-to-r from-[#F47B35] to-[#E8561E] text-white font-bold text-sm disabled:opacity-50 transition hover:from-[#FF9A5C] hover:to-[#F47B35] flex items-center justify-center gap-2"
                >
                  {savingTimes ? 'Saving…' : 'Save'}
                </button>
                <button onClick={() => setEditModal(null)} disabled={savingTimes}
                  className="px-4 py-2.5 rounded-xl border border-white/10 text-gray-400 text-sm hover:text-white transition">
                  Cancel
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── WFH / WFO Modal ── */}
      {wfModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
          <div className="w-full max-w-sm rounded-2xl bg-[#111827] border border-[#F47B35]/30 shadow-2xl">
            <div className="px-6 py-4 border-b border-white/[0.07]">
              <h3 className="font-bold text-white">Mark as Present</h3>
              <p className="text-xs text-gray-500 mt-0.5">{wfModal.employeeName} · {new Date(date + 'T00:00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' })}</p>
            </div>
            <div className="p-6 space-y-4">
              <p className="text-sm text-gray-400">Select work mode for this employee:</p>
              <div className="grid grid-cols-2 gap-3">
                <button
                  onClick={() => setSelectedMode('wfo')}
                  className={`flex flex-col items-center gap-2 p-4 rounded-xl border-2 transition ${
                    selectedMode === 'wfo'
                      ? 'border-purple-500 bg-purple-500/15 text-purple-300'
                      : 'border-white/[0.1] bg-white/[0.03] text-gray-400 hover:border-purple-500/40 hover:text-purple-300'
                  }`}
                >
                  <Wifi size={22} />
                  <span className="text-sm font-bold">WFO</span>
                  <span className="text-[10px] text-center leading-tight opacity-70">Work From Office</span>
                </button>
                <button
                  onClick={() => setSelectedMode('wfh')}
                  className={`flex flex-col items-center gap-2 p-4 rounded-xl border-2 transition ${
                    selectedMode === 'wfh'
                      ? 'border-cyan-500 bg-cyan-500/15 text-cyan-300'
                      : 'border-white/[0.1] bg-white/[0.03] text-gray-400 hover:border-cyan-500/40 hover:text-cyan-300'
                  }`}
                >
                  <Home size={22} />
                  <span className="text-sm font-bold">WFH</span>
                  <span className="text-[10px] text-center leading-tight opacity-70">Work From Home</span>
                </button>
              </div>
              <div className="flex gap-2 pt-1">
                <button
                  onClick={confirmPresent}
                  disabled={marking !== null}
                  className="flex-1 py-2.5 rounded-xl bg-gradient-to-r from-[#F47B35] to-[#E8561E] text-white font-bold text-sm disabled:opacity-50 transition hover:from-[#FF9A5C] hover:to-[#F47B35] flex items-center justify-center gap-2"
                >
                  <Check size={14} />
                  {marking !== null ? 'Saving…' : 'Confirm Present'}
                </button>
                <button onClick={() => setWfModal(null)}
                  className="px-4 py-2.5 rounded-xl border border-white/10 text-gray-400 text-sm hover:text-white transition">
                  Cancel
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── Comment Modal ── */}
      {commentModal && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-4" style={{ background: 'rgba(0,0,0,0.7)' }}>
          <div className="w-full max-w-lg rounded-2xl border border-white/[0.1] flex flex-col" style={{ background: '#111827', maxHeight: '80vh' }}>
            <div className="flex items-center justify-between px-5 py-4 border-b border-white/[0.07]">
              <div>
                <h3 className="font-bold text-white text-[15px]">Attendance Notes</h3>
                <p className="text-xs text-gray-500 mt-0.5">{commentModal.employeeName} · {new Date(date + 'T00:00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' })}</p>
              </div>
              <button onClick={closeCommentModal} className="p-1.5 rounded-lg hover:bg-white/[0.07] text-gray-400 hover:text-white transition">
                <XCircle size={18} />
              </button>
            </div>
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
            <form onSubmit={handleModalCommentSubmit} className="flex gap-2 px-5 py-4 border-t border-white/[0.07]">
              <input type="text" value={modalCommentText} onChange={e => setModalCommentText(e.target.value)}
                placeholder="Add a note or annotation…"
                className="flex-1 px-3 py-2.5 rounded-xl bg-white/[0.05] border border-white/[0.07] text-sm text-white placeholder-gray-600 outline-none focus:border-[#F47B35]/50 transition" />
              <button type="submit" disabled={!modalCommentText.trim() || modalSubmitting}
                className="px-4 py-2.5 rounded-xl bg-[#F47B35] hover:bg-[#e0692a] text-white disabled:opacity-40 transition flex items-center gap-1.5 text-xs font-bold">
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
