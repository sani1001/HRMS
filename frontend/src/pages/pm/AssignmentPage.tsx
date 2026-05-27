import { useState, useEffect } from 'react'
import { Plus, UserCheck, X, UserMinus } from 'lucide-react'
import AppLayout from '../../components/AppLayout'
import { api } from '../../utils/api'

interface Assignment {
  id: number
  user_id: number
  user_name: string
  project_id: number
  project_name: string
  role: string
  assigned_from: string
  assigned_until: string | null
  is_active: boolean
  notes: string | null
}
interface Project { id: number; name: string; status: string }
interface Employee { id: number; name: string; role: string }

const ROLES = ['developer', 'designer', 'tester', 'lead', 'analyst', 'devops', 'other']

const EMPTY_FORM = {
  user_id: '', project_id: '', role: 'developer', assigned_from: '', assigned_until: '', notes: ''
}

export default function AssignmentPage() {
  const [assignments, setAssignments] = useState<Assignment[]>([])
  const [projects, setProjects] = useState<Project[]>([])
  const [employees, setEmployees] = useState<Employee[]>([])
  const [showModal, setShowModal] = useState(false)
  const [form, setForm] = useState(EMPTY_FORM)
  const [filterProject, setFilterProject] = useState('all')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')

  const load = () => {
    api.get<Assignment[]>('/pm/assignments?active_only=false').then(setAssignments).catch(() => {})
    api.get<Project[]>('/pm/projects').then(setProjects).catch(() => {})
    api.get<Employee[]>('/pm/employees').then(setEmployees).catch(() => {})
  }
  useEffect(() => { load() }, [])

  const handleSubmit = async () => {
    if (!form.user_id || !form.project_id || !form.assigned_from) {
      setError('Employee, project and start date are required')
      return
    }
    setSubmitting(true)
    try {
      await api.post('/pm/assignments', {
        user_id: Number(form.user_id),
        project_id: Number(form.project_id),
        role: form.role,
        assigned_from: form.assigned_from,
        assigned_until: form.assigned_until || null,
        notes: form.notes || null,
      })
      setShowModal(false)
      setForm(EMPTY_FORM)
      load()
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Failed to assign')
    } finally {
      setSubmitting(false)
    }
  }

  const handleDeactivate = async (id: number) => {
    await api.patch(`/pm/assignments/${id}`, { is_active: false }).catch(() => {})
    load()
  }

  const filtered = filterProject === 'all'
    ? assignments
    : assignments.filter(a => String(a.project_id) === filterProject)

  const active = assignments.filter(a => a.is_active)

  return (
    <AppLayout title="Employee Assignment">
      <div className="max-w-5xl mx-auto px-4 md:px-8 py-6">

        {/* Stats */}
        <div className="grid grid-cols-3 gap-4 mb-6">
          {[
            { label: 'Total Assignments', value: assignments.length, color: 'from-blue-500 to-blue-600' },
            { label: 'Currently Active', value: active.length, color: 'from-green-500 to-green-600' },
            { label: 'Projects Covered', value: new Set(active.map(a => a.project_id)).size, color: 'from-[#F47B35] to-[#E8561E]' },
          ].map(card => (
            <div key={card.label} className="rounded-2xl bg-[#111827] border border-white/[0.07] p-4">
              <p className="text-[10px] font-bold text-gray-500 uppercase tracking-widest mb-1">{card.label}</p>
              <p className="text-3xl font-bold text-white">{card.value}</p>
              <div className="h-1 bg-white/[0.07] rounded-full mt-2 overflow-hidden">
                <div className={`h-full rounded-full bg-gradient-to-r ${card.color}`} style={{ width: '60%' }} />
              </div>
            </div>
          ))}
        </div>

        {/* Controls */}
        <div className="flex flex-wrap items-center gap-2 mb-5">
          <button onClick={() => { setForm(EMPTY_FORM); setError(''); setShowModal(true) }}
            className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#F47B35] to-[#E8561E] text-white font-bold text-sm hover:from-[#FF9A5C] hover:to-[#F47B35] transition">
            <Plus size={16} /> Assign Employee
          </button>
          <select value={filterProject} onChange={e => setFilterProject(e.target.value)}
            className="bg-white/[0.04] border border-white/[0.12] rounded-xl px-4 py-2.5 text-sm text-white outline-none [color-scheme:dark]">
            <option value="all">All Projects</option>
            {projects.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </div>

        {/* Table */}
        <div className="rounded-2xl bg-[#111827] border border-white/[0.07] overflow-hidden">
          {filtered.length === 0 ? (
            <div className="text-center py-12 text-gray-600">
              <UserCheck size={36} className="mx-auto mb-2 opacity-30" />
              <p className="text-sm">No assignments found</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="border-b border-white/[0.07]">
                    {['Employee', 'Project', 'Role', 'From', 'Until', 'Status', ''].map(h => (
                      <th key={h} className="text-left px-4 py-3 text-[10px] font-bold text-gray-500 uppercase tracking-widest">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {filtered.map(a => (
                    <tr key={a.id} className="border-b border-white/[0.04] hover:bg-white/[0.02] transition">
                      <td className="px-4 py-3 text-sm text-white font-medium">{a.user_name}</td>
                      <td className="px-4 py-3 text-sm text-gray-300">{a.project_name}</td>
                      <td className="px-4 py-3 text-sm text-gray-400 capitalize">{a.role}</td>
                      <td className="px-4 py-3 text-xs text-gray-500">{a.assigned_from}</td>
                      <td className="px-4 py-3 text-xs text-gray-500">{a.assigned_until ?? '—'}</td>
                      <td className="px-4 py-3">
                        <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${a.is_active ? 'text-green-400 bg-green-500/10 border-green-500/20' : 'text-gray-500 bg-gray-500/10 border-gray-500/20'}`}>
                          {a.is_active ? 'Active' : 'Inactive'}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        {a.is_active && (
                          <button onClick={() => handleDeactivate(a.id)} title="Deactivate"
                            className="p-1.5 rounded-lg hover:bg-red-500/10 text-gray-600 hover:text-red-400 transition">
                            <UserMinus size={13} />
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {showModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
            <div className="w-full max-w-md rounded-2xl bg-[#111827] border border-[#F47B35]/30 shadow-2xl">
              <div className="flex items-center justify-between px-6 py-4 border-b border-white/[0.07]">
                <h3 className="font-bold text-white">Assign Employee to Project</h3>
                <button onClick={() => setShowModal(false)} className="text-gray-500 hover:text-white transition"><X size={18} /></button>
              </div>
              <div className="p-6 space-y-4">
                <div>
                  <label className="block text-[10px] font-bold tracking-widests uppercase text-gray-500 mb-1.5">Employee *</label>
                  <select value={form.user_id} onChange={e => setForm(f => ({ ...f, user_id: e.target.value }))}
                    className="w-full bg-white/[0.04] border border-white/[0.12] rounded-xl px-4 py-2.5 text-sm text-white outline-none focus:border-[#F47B35]/60 transition [color-scheme:dark]">
                    <option value="">Select employee…</option>
                    {employees.map(e => <option key={e.id} value={e.id}>{e.name}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] font-bold tracking-widests uppercase text-gray-500 mb-1.5">Project *</label>
                  <select value={form.project_id} onChange={e => setForm(f => ({ ...f, project_id: e.target.value }))}
                    className="w-full bg-white/[0.04] border border-white/[0.12] rounded-xl px-4 py-2.5 text-sm text-white outline-none focus:border-[#F47B35]/60 transition [color-scheme:dark]">
                    <option value="">Select project…</option>
                    {projects.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] font-bold tracking-widests uppercase text-gray-500 mb-1.5">Role</label>
                  <select value={form.role} onChange={e => setForm(f => ({ ...f, role: e.target.value }))}
                    className="w-full bg-white/[0.04] border border-white/[0.12] rounded-xl px-4 py-2.5 text-sm text-white outline-none focus:border-[#F47B35]/60 transition [color-scheme:dark] capitalize">
                    {ROLES.map(r => <option key={r} value={r} className="capitalize">{r}</option>)}
                  </select>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-[10px] font-bold tracking-widests uppercase text-gray-500 mb-1.5">From *</label>
                    <input type="date" value={form.assigned_from} onChange={e => setForm(f => ({ ...f, assigned_from: e.target.value }))}
                      className="w-full bg-white/[0.04] border border-white/[0.12] rounded-xl px-4 py-2.5 text-sm text-white outline-none focus:border-[#F47B35]/60 transition [color-scheme:dark]" />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold tracking-widests uppercase text-gray-500 mb-1.5">Until</label>
                    <input type="date" value={form.assigned_until} onChange={e => setForm(f => ({ ...f, assigned_until: e.target.value }))}
                      className="w-full bg-white/[0.04] border border-white/[0.12] rounded-xl px-4 py-2.5 text-sm text-white outline-none focus:border-[#F47B35]/60 transition [color-scheme:dark]" />
                  </div>
                </div>
                <div>
                  <label className="block text-[10px] font-bold tracking-widests uppercase text-gray-500 mb-1.5">Notes</label>
                  <textarea rows={2} value={form.notes} onChange={e => setForm(f => ({ ...f, notes: e.target.value }))}
                    placeholder="Optional notes…"
                    className="w-full bg-white/[0.04] border border-white/[0.12] rounded-xl px-4 py-2.5 text-sm text-white placeholder-gray-700 outline-none focus:border-[#F47B35]/60 transition resize-none" />
                </div>
                {error && <p className="text-red-400 text-xs">{error}</p>}
                <div className="flex gap-2">
                  <button onClick={handleSubmit} disabled={submitting}
                    className="flex-1 px-6 py-2.5 rounded-xl bg-gradient-to-r from-[#F47B35] to-[#E8561E] text-white font-bold text-sm transition disabled:opacity-50 hover:from-[#FF9A5C] hover:to-[#F47B35]">
                    {submitting ? 'Assigning…' : 'Assign'}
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
