import { useState, useEffect } from 'react'
import { Plus, Briefcase, X, Edit2, Trash2, Users, CheckSquare, Calendar } from 'lucide-react'
import AppLayout from '../../components/AppLayout'
import { api } from '../../utils/api'

interface Project {
  id: number
  name: string
  description: string | null
  status: string
  client_name: string | null
  budget: number | null
  start_date: string | null
  end_date: string | null
  task_counts: { total: number; todo: number; in_progress: number; done: number; blocked: number }
  member_count: number
}

const STATUS_OPTIONS = ['planning', 'active', 'on_hold', 'completed']

const STATUS_STYLE: Record<string, string> = {
  planning: 'text-blue-400 bg-blue-500/10 border-blue-500/20',
  active: 'text-green-400 bg-green-500/10 border-green-500/20',
  on_hold: 'text-yellow-400 bg-yellow-500/10 border-yellow-500/20',
  completed: 'text-gray-400 bg-gray-500/10 border-gray-500/20',
}

const STATUS_DOT: Record<string, string> = {
  planning: 'bg-blue-400',
  active: 'bg-green-400',
  on_hold: 'bg-yellow-400',
  completed: 'bg-gray-400',
}

const EMPTY_FORM = { name: '', description: '', status: 'planning', client_name: '', budget: '', start_date: '', end_date: '' }

export default function ProjectsPage() {
  const [projects, setProjects] = useState<Project[]>([])
  const [showModal, setShowModal] = useState(false)
  const [editProject, setEditProject] = useState<Project | null>(null)
  const [form, setForm] = useState(EMPTY_FORM)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [filterStatus, setFilterStatus] = useState('all')

  const load = () => api.get<Project[]>('/pm/projects').then(setProjects).catch(() => {})

  useEffect(() => { load() }, [])

  const openCreate = () => { setEditProject(null); setForm(EMPTY_FORM); setError(''); setShowModal(true) }
  const openEdit = (p: Project) => {
    setEditProject(p)
    setForm({
      name: p.name, description: p.description ?? '', status: p.status,
      client_name: p.client_name ?? '', budget: p.budget != null ? String(p.budget) : '',
      start_date: p.start_date ?? '', end_date: p.end_date ?? '',
    })
    setError('')
    setShowModal(true)
  }

  const handleSubmit = async () => {
    if (!form.name.trim()) { setError('Project name is required'); return }
    setSubmitting(true)
    try {
      const payload = {
        name: form.name.trim(),
        description: form.description || null,
        status: form.status,
        client_name: form.client_name || null,
        budget: form.budget ? parseFloat(form.budget) : null,
        start_date: form.start_date || null,
        end_date: form.end_date || null,
      }
      if (editProject) {
        await api.patch(`/pm/projects/${editProject.id}`, payload)
      } else {
        await api.post('/pm/projects', payload)
      }
      setShowModal(false)
      load()
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Failed to save')
    } finally {
      setSubmitting(false)
    }
  }

  const handleDelete = async (id: number) => {
    if (!confirm('Delete this project? All tasks and assignments will be removed.')) return
    await api.delete(`/pm/projects/${id}`).catch(() => {})
    load()
  }

  const filtered = filterStatus === 'all' ? projects : projects.filter(p => p.status === filterStatus)

  const stats = [
    { label: 'Total', value: projects.length, color: 'from-blue-500 to-blue-600' },
    { label: 'Active', value: projects.filter(p => p.status === 'active').length, color: 'from-green-500 to-green-600' },
    { label: 'Planning', value: projects.filter(p => p.status === 'planning').length, color: 'from-purple-500 to-purple-600' },
    { label: 'Completed', value: projects.filter(p => p.status === 'completed').length, color: 'from-gray-500 to-gray-600' },
  ]

  return (
    <AppLayout title="Projects">
      <div className="max-w-6xl mx-auto px-4 md:px-8 py-6">

        {/* Stats */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mb-6">
          {stats.map(s => (
            <div key={s.label} className="rounded-2xl bg-[#111827] border border-white/[0.07] p-4">
              <p className="text-[10px] font-bold text-gray-500 uppercase tracking-widest mb-1">{s.label}</p>
              <p className="text-3xl font-bold text-white">{s.value}</p>
              <div className="h-1 bg-white/[0.07] rounded-full mt-2 overflow-hidden">
                <div className={`h-full rounded-full bg-gradient-to-r ${s.color}`}
                  style={{ width: projects.length ? `${(s.value / projects.length) * 100}%` : '0%' }} />
              </div>
            </div>
          ))}
        </div>

        {/* Controls */}
        <div className="flex flex-wrap items-center gap-2 mb-5">
          <button onClick={openCreate}
            className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#F47B35] to-[#E8561E] text-white font-bold text-sm hover:from-[#FF9A5C] hover:to-[#F47B35] transition">
            <Plus size={16} /> New Project
          </button>
          <div className="flex gap-1 bg-white/[0.04] rounded-xl p-1">
            {['all', ...STATUS_OPTIONS].map(s => (
              <button key={s} onClick={() => setFilterStatus(s)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition capitalize ${filterStatus === s ? 'bg-[#F47B35] text-white' : 'text-gray-400 hover:text-white'}`}>
                {s.replace('_', ' ')}
              </button>
            ))}
          </div>
        </div>

        {/* Project Grid */}
        {filtered.length === 0 ? (
          <div className="text-center py-16 text-gray-600">
            <Briefcase size={40} className="mx-auto mb-3 opacity-30" />
            <p className="text-sm">No projects found</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {filtered.map(p => {
              const completion = p.task_counts.total > 0
                ? Math.round((p.task_counts.done / p.task_counts.total) * 100)
                : 0
              return (
                <div key={p.id} className="rounded-2xl bg-[#111827] border border-white/[0.07] p-5 flex flex-col gap-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 mb-1">
                        <div className={`w-2 h-2 rounded-full flex-shrink-0 ${STATUS_DOT[p.status] ?? 'bg-gray-400'}`} />
                        <h3 className="font-bold text-white text-sm truncate">{p.name}</h3>
                      </div>
                      {p.client_name && <p className="text-[10px] text-gray-500 ml-4">{p.client_name}</p>}
                    </div>
                    <div className="flex items-center gap-1 flex-shrink-0">
                      <button onClick={() => openEdit(p)}
                        className="p-1.5 rounded-lg hover:bg-white/[0.07] text-gray-500 hover:text-white transition">
                        <Edit2 size={13} />
                      </button>
                      <button onClick={() => handleDelete(p.id)}
                        className="p-1.5 rounded-lg hover:bg-red-500/10 text-gray-500 hover:text-red-400 transition">
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </div>

                  {p.description && (
                    <p className="text-xs text-gray-500 line-clamp-2">{p.description}</p>
                  )}

                  <div className="flex items-center gap-2">
                    <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border capitalize ${STATUS_STYLE[p.status] ?? ''}`}>
                      {p.status.replace('_', ' ')}
                    </span>
                    {p.budget != null && (
                      <span className="text-[10px] text-gray-500">₹{p.budget.toLocaleString()}</span>
                    )}
                  </div>

                  {(p.start_date || p.end_date) && (
                    <div className="flex items-center gap-1 text-[10px] text-gray-500">
                      <Calendar size={10} />
                      {p.start_date ?? '—'} → {p.end_date ?? '—'}
                    </div>
                  )}

                  <div className="flex items-center gap-3 text-[10px] text-gray-500">
                    <span className="flex items-center gap-1"><CheckSquare size={10} /> {p.task_counts.total} tasks</span>
                    <span className="flex items-center gap-1"><Users size={10} /> {p.member_count} members</span>
                    {p.task_counts.blocked > 0 && (
                      <span className="text-red-400">{p.task_counts.blocked} blocked</span>
                    )}
                  </div>

                  <div>
                    <div className="flex justify-between text-[10px] text-gray-500 mb-1">
                      <span>Progress</span>
                      <span>{completion}%</span>
                    </div>
                    <div className="h-1.5 bg-white/[0.07] rounded-full overflow-hidden">
                      <div className="h-full rounded-full bg-gradient-to-r from-[#F47B35] to-[#E8561E] transition-all"
                        style={{ width: `${completion}%` }} />
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
        )}

        {/* Modal */}
        {showModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
            <div className="w-full max-w-lg rounded-2xl bg-[#111827] border border-[#F47B35]/30 shadow-2xl">
              <div className="flex items-center justify-between px-6 py-4 border-b border-white/[0.07]">
                <h3 className="font-bold text-white">{editProject ? 'Edit Project' : 'New Project'}</h3>
                <button onClick={() => setShowModal(false)} className="text-gray-500 hover:text-white transition"><X size={18} /></button>
              </div>
              <div className="p-6 space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="sm:col-span-2">
                    <label className="block text-[10px] font-bold tracking-widest uppercase text-gray-500 mb-1.5">Project Name *</label>
                    <input value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
                      placeholder="e.g. E-Commerce Platform"
                      className="w-full bg-white/[0.04] border border-white/[0.12] rounded-xl px-4 py-2.5 text-sm text-white placeholder-gray-700 outline-none focus:border-[#F47B35]/60 transition" />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold tracking-widest uppercase text-gray-500 mb-1.5">Status</label>
                    <select value={form.status} onChange={e => setForm(f => ({ ...f, status: e.target.value }))}
                      className="w-full bg-white/[0.04] border border-white/[0.12] rounded-xl px-4 py-2.5 text-sm text-white outline-none focus:border-[#F47B35]/60 transition [color-scheme:dark] capitalize">
                      {STATUS_OPTIONS.map(s => <option key={s} value={s} className="capitalize">{s.replace('_', ' ')}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold tracking-widest uppercase text-gray-500 mb-1.5">Client</label>
                    <input value={form.client_name} onChange={e => setForm(f => ({ ...f, client_name: e.target.value }))}
                      placeholder="Client name"
                      className="w-full bg-white/[0.04] border border-white/[0.12] rounded-xl px-4 py-2.5 text-sm text-white placeholder-gray-700 outline-none focus:border-[#F47B35]/60 transition" />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold tracking-widest uppercase text-gray-500 mb-1.5">Start Date</label>
                    <input type="date" value={form.start_date} onChange={e => setForm(f => ({ ...f, start_date: e.target.value }))}
                      className="w-full bg-white/[0.04] border border-white/[0.12] rounded-xl px-4 py-2.5 text-sm text-white outline-none focus:border-[#F47B35]/60 transition [color-scheme:dark]" />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold tracking-widests uppercase text-gray-500 mb-1.5">End Date</label>
                    <input type="date" value={form.end_date} onChange={e => setForm(f => ({ ...f, end_date: e.target.value }))}
                      className="w-full bg-white/[0.04] border border-white/[0.12] rounded-xl px-4 py-2.5 text-sm text-white outline-none focus:border-[#F47B35]/60 transition [color-scheme:dark]" />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-[10px] font-bold tracking-widests uppercase text-gray-500 mb-1.5">Budget (₹)</label>
                    <input type="number" value={form.budget} onChange={e => setForm(f => ({ ...f, budget: e.target.value }))}
                      placeholder="0"
                      className="w-full bg-white/[0.04] border border-white/[0.12] rounded-xl px-4 py-2.5 text-sm text-white placeholder-gray-700 outline-none focus:border-[#F47B35]/60 transition" />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-[10px] font-bold tracking-widests uppercase text-gray-500 mb-1.5">Description</label>
                    <textarea rows={2} value={form.description} onChange={e => setForm(f => ({ ...f, description: e.target.value }))}
                      placeholder="Brief project description..."
                      className="w-full bg-white/[0.04] border border-white/[0.12] rounded-xl px-4 py-2.5 text-sm text-white placeholder-gray-700 outline-none focus:border-[#F47B35]/60 transition resize-none" />
                  </div>
                </div>
                {error && <p className="text-red-400 text-xs">{error}</p>}
                <div className="flex gap-2">
                  <button onClick={handleSubmit} disabled={submitting}
                    className="flex-1 px-6 py-2.5 rounded-xl bg-gradient-to-r from-[#F47B35] to-[#E8561E] text-white font-bold text-sm transition disabled:opacity-50 hover:from-[#FF9A5C] hover:to-[#F47B35]">
                    {submitting ? 'Saving…' : editProject ? 'Save Changes' : 'Create Project'}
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
