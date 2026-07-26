import { useState, useEffect } from 'react'
import AppLayout from '../../components/AppLayout'
import { api } from '../../utils/api'
import { Plus, Edit2, Trash2, X, Calendar, Star, MapPin } from 'lucide-react'
import { useDelayedLoading } from '../../hooks/useDelayedLoading'

interface Holiday {
  id: number
  name: string
  date: string
  type: string
  year: number
  is_floating: boolean
  location: string | null
}

interface HolidayForm {
  name: string
  date: string
  type: string
  year: number
  location: string
}

type WorkLocation = 'bangalore' | 'kolkata'

const LOCATIONS: { value: WorkLocation; label: string }[] = [
  { value: 'bangalore', label: 'Bangalore' },
  { value: 'kolkata', label: 'Kolkata' },
]

const TYPES = ['National Holiday', 'Festival', 'State Holiday', 'Regional Holiday', 'Optional Holiday']

const TYPE_COLOR: Record<string, string> = {
  'National Holiday': 'text-blue-400 bg-blue-500/10 border-blue-500/20',
  'Festival':         'text-yellow-400 bg-yellow-500/10 border-yellow-500/20',
  'State Holiday':    'text-green-400 bg-green-500/10 border-green-500/20',
  'Regional Holiday': 'text-purple-400 bg-purple-500/10 border-purple-500/20',
  'Optional Holiday': 'text-gray-400 bg-gray-500/10 border-gray-500/20',
}

const MONTHS = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec']

function monthLabel(date: string) {
  const d = new Date(date)
  return MONTHS[d.getMonth()]
}
function dayLabel(date: string) {
  return new Date(date).getDate()
}

const blankForm = (year: number, location: WorkLocation): HolidayForm => ({ name: '', date: `${year}-01-01`, type: 'National Holiday', year, location })

export default function HRHolidaysPage() {
  const currentYear = new Date().getFullYear()
  const [year, setYear] = useState(currentYear)
  const [location, setLocation] = useState<WorkLocation>('bangalore')
  const [holidays, setHolidays] = useState<Holiday[]>([])
  const [loading, setLoading] = useState(true)
  const [showModal, setShowModal] = useState(false)
  const [editing, setEditing] = useState<Holiday | null>(null)
  const [form, setForm] = useState<HolidayForm>(blankForm(currentYear, 'bangalore'))
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [deleting, setDeleting] = useState<number | null>(null)
  const [togglingFloat, setTogglingFloat] = useState<number | null>(null)

  const load = () => {
    setLoading(true)
    api.get<Holiday[]>(`/hr/holidays?year=${year}&location=${location}`)
      .then(data => setHolidays(data.sort((a, b) => a.date.localeCompare(b.date))))
      .catch(() => {})
      .finally(() => setLoading(false))
  }

  useEffect(() => { load() }, [year, location])

  const showLoading = useDelayedLoading(loading)

  const openAdd = () => {
    setEditing(null)
    setForm(blankForm(year, location))
    setError('')
    setShowModal(true)
  }

  const openEdit = (h: Holiday) => {
    setEditing(h)
    // A legacy holiday (location not yet set) gets assigned to whichever
    // tab HR is editing it from, the moment they save.
    setForm({ name: h.name, date: h.date, type: h.type, year: h.year, location: (h.location as WorkLocation) ?? location })
    setError('')
    setShowModal(true)
  }

  const handleSave = async () => {
    if (!form.name.trim() || !form.date) { setError('Name and date are required'); return }
    setSaving(true); setError('')
    try {
      if (editing) {
        await api.put(`/hr/holidays/${editing.id}`, form)
      } else {
        await api.post('/hr/holidays', { ...form, year })
      }
      setShowModal(false)
      load()
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Failed to save')
    } finally { setSaving(false) }
  }

  const handleDelete = async (id: number) => {
    setDeleting(id)
    try {
      await api.delete(`/hr/holidays/${id}`)
      setHolidays(prev => prev.filter(h => h.id !== id))
    } catch {} finally { setDeleting(null) }
  }

  const handleToggleFloating = async (id: number) => {
    setTogglingFloat(id)
    try {
      const updated = await api.patch<Holiday>(`/hr/holidays/${id}/toggle-floating`, {})
      setHolidays(prev => prev.map(h => h.id === id ? updated : h))
    } catch {} finally { setTogglingFloat(null) }
  }

  // Year range: 2020 through 5 years ahead
  const yearOptions = Array.from({ length: currentYear - 2020 + 6 }, (_, i) => 2020 + i)

  return (
    <AppLayout title="Holiday Calendar">
      <div className="max-w-4xl mx-auto px-4 md:px-8 py-6">

        {/* Location tabs */}
        <div className="flex gap-1 p-1 rounded-xl bg-[#111827] border border-white/[0.07] w-fit mb-5">
          {LOCATIONS.map(loc => (
            <button
              key={loc.value}
              onClick={() => setLocation(loc.value)}
              className={`flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-semibold transition ${
                location === loc.value
                  ? 'bg-[#F47B35] text-white shadow-[0_2px_8px_rgba(244,123,53,0.3)]'
                  : 'text-gray-400 hover:text-white'
              }`}
            >
              <MapPin size={13} /> {loc.label}
            </button>
          ))}
        </div>

        {/* Header */}
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-3">
            {/* Prev year arrow */}
            <button
              onClick={() => setYear(y => Math.max(2020, y - 1))}
              disabled={year <= 2020}
              className="w-8 h-8 flex items-center justify-center rounded-lg bg-white/[0.04] border border-white/[0.07] text-gray-400 hover:text-white hover:border-white/20 disabled:opacity-30 transition">
              ‹
            </button>
            {/* Year dropdown */}
            <select
              value={year}
              onChange={e => setYear(Number(e.target.value))}
              className="bg-[#111827] border border-white/[0.12] rounded-xl px-4 py-1.5 text-sm font-bold text-white outline-none focus:border-[#F47B35]/60 transition [color-scheme:dark] cursor-pointer">
              {yearOptions.map(y => (
                <option key={y} value={y}>{y}</option>
              ))}
            </select>
            {/* Next year arrow */}
            <button
              onClick={() => setYear(y => Math.min(2020 + yearOptions.length - 1, y + 1))}
              disabled={year >= 2020 + yearOptions.length - 1}
              className="w-8 h-8 flex items-center justify-center rounded-lg bg-white/[0.04] border border-white/[0.07] text-gray-400 hover:text-white hover:border-white/20 disabled:opacity-30 transition">
              ›
            </button>
            <span className="text-xs text-gray-500">{holidays.length} holidays</span>
          </div>
          <button onClick={openAdd}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#F47B35] to-[#E8561E] text-white font-bold text-sm hover:from-[#FF9A5C] hover:to-[#F47B35] transition">
            <Plus size={15} /> Add Holiday
          </button>
        </div>

        {/* Holiday list */}
        {showLoading ? (
          <div className="flex items-center justify-center h-48">
            <div className="w-8 h-8 border-2 border-[#F47B35]/30 border-t-[#F47B35] rounded-full animate-spin" />
          </div>
        ) : holidays.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-48 text-gray-600">
            <Calendar size={28} className="mb-3 opacity-40" />
            <p className="text-sm">No holidays for {LOCATIONS.find(l => l.value === location)?.label} in {year}.</p>
            <button onClick={openAdd} className="mt-3 text-[#F47B35] text-sm font-semibold hover:underline">Add the first one →</button>
          </div>
        ) : (
          <div className="space-y-2">
            {holidays.map(h => (
              <div key={h.id} className={`flex items-center gap-4 p-4 rounded-2xl border transition group ${h.is_floating ? 'bg-orange-500/5 border-orange-500/20 hover:border-orange-500/40' : 'bg-[#111827] border-white/[0.07] hover:border-white/[0.12]'}`}>
                {/* Date badge */}
                <div className="w-12 text-center flex-shrink-0">
                  <p className="text-[9px] text-gray-600 uppercase font-bold">{monthLabel(h.date)}</p>
                  <p className="text-xl font-black text-[#F47B35] leading-tight">{dayLabel(h.date)}</p>
                </div>
                {/* Info */}
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <p className="text-sm font-bold text-white">{h.name}</p>
                    {h.is_floating && (
                      <span className="text-[9px] font-black uppercase tracking-wider text-orange-400 bg-orange-500/10 border border-orange-500/30 px-1.5 py-0.5 rounded-full">Floater</span>
                    )}
                    {!h.location && (
                      <span className="text-[9px] font-black uppercase tracking-wider text-gray-500 bg-white/5 border border-white/10 px-1.5 py-0.5 rounded-full" title="Applies to every office until edited">Shared</span>
                    )}
                  </div>
                  <span className={`inline-block mt-0.5 text-[10px] font-bold px-2 py-0.5 rounded-full border ${TYPE_COLOR[h.type] ?? 'text-gray-400 bg-white/5 border-white/10'}`}>
                    {h.type}
                  </span>
                </div>
                {/* Actions */}
                <div className="flex gap-1 opacity-0 group-hover:opacity-100 transition">
                  <button
                    onClick={() => handleToggleFloating(h.id)}
                    disabled={togglingFloat === h.id}
                    title={h.is_floating ? 'Remove from floating holidays' : 'Mark as floating holiday'}
                    className={`p-1.5 rounded-lg transition disabled:opacity-40 ${h.is_floating ? 'text-orange-400 hover:bg-orange-500/10' : 'text-gray-500 hover:bg-white/[0.07] hover:text-orange-400'}`}>
                    <Star size={13} fill={h.is_floating ? 'currentColor' : 'none'} />
                  </button>
                  <button onClick={() => openEdit(h)}
                    className="p-1.5 rounded-lg hover:bg-white/[0.07] text-gray-500 hover:text-white transition">
                    <Edit2 size={13} />
                  </button>
                  <button onClick={() => handleDelete(h.id)} disabled={deleting === h.id}
                    className="p-1.5 rounded-lg hover:bg-red-500/10 text-gray-500 hover:text-red-400 transition disabled:opacity-40">
                    <Trash2 size={13} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Add/Edit Modal */}
        {showModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
            <div className="w-full max-w-md rounded-2xl bg-[#111827] border border-[#F47B35]/30 shadow-2xl">
              <div className="flex items-center justify-between px-6 py-4 border-b border-white/[0.07]">
                <h3 className="font-bold text-white">
                  {editing ? 'Edit Holiday' : 'Add Holiday'}
                  <span className="ml-2 text-xs font-normal text-gray-500">— {LOCATIONS.find(l => l.value === form.location)?.label}</span>
                </h3>
                <button onClick={() => setShowModal(false)} className="text-gray-500 hover:text-white transition"><X size={18} /></button>
              </div>
              <div className="p-6 space-y-4">
                <div>
                  <label className="block text-[10px] font-bold tracking-widests uppercase text-gray-500 mb-1.5">Holiday Name</label>
                  <input value={form.name} onChange={e => setForm(p => ({ ...p, name: e.target.value }))}
                    placeholder="e.g. Diwali"
                    className="w-full bg-white/[0.04] border border-white/[0.12] rounded-xl px-4 py-2.5 text-sm text-white outline-none focus:border-[#F47B35]/60 transition" />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[10px] font-bold tracking-widests uppercase text-gray-500 mb-1.5">Date</label>
                    <input type="date" value={form.date} onChange={e => setForm(p => ({ ...p, date: e.target.value }))}
                      className="w-full bg-white/[0.04] border border-white/[0.12] rounded-xl px-4 py-2.5 text-sm text-white outline-none focus:border-[#F47B35]/60 transition [color-scheme:dark]" />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold tracking-widests uppercase text-gray-500 mb-1.5">Type</label>
                    <select value={form.type} onChange={e => setForm(p => ({ ...p, type: e.target.value }))}
                      className="w-full bg-[#111827] border border-white/[0.12] rounded-xl px-4 py-2.5 text-sm text-white outline-none focus:border-[#F47B35]/60 transition [color-scheme:dark]">
                      {TYPES.map(t => <option key={t} value={t}>{t}</option>)}
                    </select>
                  </div>
                </div>
                <div>
                  <label className="block text-[10px] font-bold tracking-widests uppercase text-gray-500 mb-1.5">Office</label>
                  <select value={form.location} onChange={e => setForm(p => ({ ...p, location: e.target.value }))}
                    className="w-full bg-[#111827] border border-white/[0.12] rounded-xl px-4 py-2.5 text-sm text-white outline-none focus:border-[#F47B35]/60 transition [color-scheme:dark]">
                    {LOCATIONS.map(l => <option key={l.value} value={l.value}>{l.label}</option>)}
                  </select>
                </div>
                {error && <p className="text-red-400 text-xs">{error}</p>}
                <div className="flex gap-2 pt-1">
                  <button onClick={handleSave} disabled={saving}
                    className="flex-1 py-2.5 rounded-xl bg-gradient-to-r from-[#F47B35] to-[#E8561E] text-white font-bold text-sm disabled:opacity-50 transition hover:from-[#FF9A5C] hover:to-[#F47B35]">
                    {saving ? 'Saving…' : editing ? 'Save Changes' : 'Add Holiday'}
                  </button>
                  <button onClick={() => setShowModal(false)}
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
