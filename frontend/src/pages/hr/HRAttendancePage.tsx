import { useState, useEffect } from 'react'
import AppLayout from '../../components/AppLayout'
import { api } from '../../utils/api'
import { Edit2, X, Search } from 'lucide-react'
import { useDelayedLoading } from '../../hooks/useDelayedLoading'

interface AttRecord {
  id: number
  user_id: number
  employee_name: string
  date: string
  punch_in: string | null
  punch_out: string | null
  hours: number | null
  notes: string | null
  location: string | null
}

export default function HRAttendancePage() {
  const [records, setRecords] = useState<AttRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [fromDate, setFromDate] = useState(() => {
    const d = new Date()
    d.setDate(d.getDate() - 6)
    return d.toISOString().slice(0, 10)
  })
  const [toDate, setToDate] = useState(() => new Date().toISOString().slice(0, 10))
  const [search, setSearch] = useState('')
  const [editRec, setEditRec] = useState<AttRecord | null>(null)
  const [editForm, setEditForm] = useState({ punch_in: '', punch_out: '', notes: '' })
  const [saving, setSaving] = useState(false)

  const load = () => {
    setLoading(true)
    api.get<AttRecord[]>(`/hr/attendance?from_date=${fromDate}&to_date=${toDate}`)
      .then(setRecords)
      .catch(() => {})
      .finally(() => setLoading(false))
  }

  useEffect(() => { load() }, [fromDate, toDate])

  useEffect(() => {
    const searchParam = new URLSearchParams(window.location.search).get('search')
    if (searchParam) {
      setSearch(searchParam)
      setTimeout(() => document.getElementById('attendance-search')?.focus(), 300)
    }
  }, [])

  const openEdit = (r: AttRecord) => {
    setEditRec(r)
    setEditForm({
      punch_in: r.punch_in ? `${r.date}T${r.punch_in}` : '',
      punch_out: r.punch_out ? `${r.date}T${r.punch_out}` : '',
      notes: r.notes ?? '',
    })
  }

  const saveEdit = async () => {
    if (!editRec) return
    setSaving(true)
    try {
      await api.patch(`/hr/attendance/${editRec.id}`, {
        punch_in: editForm.punch_in || null,
        punch_out: editForm.punch_out || null,
        notes: editForm.notes || null,
      })
      setEditRec(null)
      load()
    } catch {}
    setSaving(false)
  }

  const filtered = search.trim()
    ? records.filter(r => r.employee_name.toLowerCase().includes(search.trim().toLowerCase()))
    : records

  const showLoading = useDelayedLoading(loading)
  return (
    <AppLayout title="Attendance Regulation">
      <div className="max-w-6xl mx-auto px-4 md:px-8 py-6">

        <div className="flex flex-wrap gap-3 mb-5 items-end">
          {[
            { label: 'From', value: fromDate, set: setFromDate },
            { label: 'To', value: toDate, set: setToDate },
          ].map(f => (
            <div key={f.label}>
              <label className="block text-[10px] font-bold tracking-widest uppercase text-gray-500 mb-1">{f.label}</label>
              <input type="date" value={f.value} onChange={e => f.set(e.target.value)}
                className="px-3 py-2 rounded-xl bg-[#111827] border border-white/[0.07] text-sm text-white outline-none focus:border-[#F47B35]/60 [color-scheme:dark]" />
            </div>
          ))}
          {/* Employee search */}
          <div className="flex-1 min-w-48">
            <label className="block text-[10px] font-bold tracking-widest uppercase text-gray-500 mb-1">Employee</label>
            <div className="relative">
              <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500 pointer-events-none" />
              <input
                id="attendance-search"
                type="text"
                value={search}
                onChange={e => setSearch(e.target.value)}
                placeholder="Search by name…"
                className="w-full pl-8 pr-8 py-2 rounded-xl bg-[#111827] border border-white/[0.07] text-sm text-white placeholder-gray-600 outline-none focus:border-[#F47B35]/60 transition"
              />
              {search && (
                <button onClick={() => setSearch('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-500 hover:text-white transition">
                  <X size={13} />
                </button>
              )}
            </div>
          </div>
          <div className="pb-0.5">
            <span className="text-xs text-gray-500">
              {search ? `${filtered.length} / ${records.length}` : `${records.length}`} records
            </span>
          </div>
        </div>

        <div className="rounded-2xl bg-[#111827] border border-white/[0.07] overflow-hidden">
          {showLoading ? (
            <div className="flex items-center justify-center py-16">
              <div className="w-6 h-6 border-2 border-[#F47B35]/30 border-t-[#F47B35] rounded-full animate-spin" />
            </div>
          ) : filtered.length === 0 ? (
            <div className="text-center py-16 text-gray-600 text-sm">
              {search ? `No records found for "${search}"` : 'No attendance records'}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-white/[0.07]">
                    {['Employee', 'Date', 'Punch In', 'Punch Out', 'Hours', 'Notes', ''].map(h => (
                      <th key={h} className="text-left px-4 py-3 text-[10px] font-bold tracking-widest uppercase text-gray-500">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {filtered.map(r => (
                    <tr key={r.id} className="border-b border-white/[0.04] hover:bg-white/[0.02] transition">
                      <td className="px-4 py-3 font-semibold text-white">{r.employee_name}</td>
                      <td className="px-4 py-3 text-gray-400">{r.date}</td>
                      <td className="px-4 py-3 text-green-400">{r.punch_in ?? '—'}</td>
                      <td className="px-4 py-3 text-red-400">{r.punch_out ?? '—'}</td>
                      <td className="px-4 py-3 text-[#F47B35]">{r.hours != null ? `${r.hours}h` : '—'}</td>
                      <td className="px-4 py-3 text-gray-500 text-xs max-w-32 truncate">{r.notes ?? '—'}</td>
                      <td className="px-4 py-3">
                        <button onClick={() => openEdit(r)}
                          className="p-1.5 rounded-lg hover:bg-white/[0.07] text-gray-400 hover:text-white transition">
                          <Edit2 size={13} />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Edit Modal */}
        {editRec && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
            <div className="w-full max-w-md rounded-2xl bg-[#111827] border border-[#F47B35]/30 shadow-2xl">
              <div className="flex items-center justify-between px-6 py-4 border-b border-white/[0.07]">
                <div>
                  <h3 className="font-bold text-white">Correct Attendance</h3>
                  <p className="text-[10px] text-gray-500 mt-0.5">{editRec.employee_name} — {editRec.date}</p>
                </div>
                <button onClick={() => setEditRec(null)} className="text-gray-500 hover:text-white transition"><X size={18} /></button>
              </div>
              <div className="p-6 space-y-4">
                {[
                  { label: 'Punch In (IST)', key: 'punch_in' },
                  { label: 'Punch Out (IST)', key: 'punch_out' },
                ].map(f => (
                  <div key={f.key}>
                    <label className="block text-[10px] font-bold tracking-widest uppercase text-gray-500 mb-1.5">{f.label}</label>
                    <input type="datetime-local"
                      value={editForm[f.key as 'punch_in' | 'punch_out']}
                      onChange={e => setEditForm(p => ({ ...p, [f.key]: e.target.value }))}
                      className="w-full bg-white/[0.04] border border-white/[0.12] rounded-xl px-3 py-2 text-sm text-white outline-none focus:border-[#F47B35]/60 [color-scheme:dark]" />
                  </div>
                ))}
                <div>
                  <label className="block text-[10px] font-bold tracking-widest uppercase text-gray-500 mb-1.5">Notes</label>
                  <input value={editForm.notes} onChange={e => setEditForm(p => ({ ...p, notes: e.target.value }))}
                    placeholder="Reason for correction..."
                    className="w-full bg-white/[0.04] border border-white/[0.12] rounded-xl px-3 py-2 text-sm text-white placeholder-gray-700 outline-none focus:border-[#F47B35]/60" />
                </div>
                <div className="flex gap-2 pt-1">
                  <button onClick={saveEdit} disabled={saving}
                    className="flex-1 py-2.5 rounded-xl bg-gradient-to-r from-[#F47B35] to-[#E8561E] text-white font-bold text-sm disabled:opacity-50 transition hover:from-[#FF9A5C] hover:to-[#F47B35]">
                    {saving ? 'Saving…' : 'Save'}
                  </button>
                  <button onClick={() => setEditRec(null)}
                    className="px-4 py-2.5 rounded-xl border border-white/10 text-gray-400 text-sm hover:text-white transition">
                    Cancel
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </AppLayout>
  )
}
