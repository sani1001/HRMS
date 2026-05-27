import { useState, useEffect, KeyboardEvent, ChangeEvent } from 'react'
import { Plus, X, Trash2, ChevronDown, ChevronUp, MessageSquare, Send } from 'lucide-react'
import AppLayout from '../../components/AppLayout'
import { api } from '../../utils/api'

interface Comment { id: number; content: string; author_name: string; created_at: string }
interface Task {
  id: number
  project_id: number
  project_name: string
  title: string
  description: string | null
  assignee_id: number | null
  assignee_name: string | null
  status: string
  priority: string
  due_date: string | null
  comments: Comment[]
}
interface Project { id: number; name: string }
interface Employee { id: number; name: string }

const STATUSES = ['todo', 'in_progress', 'done', 'blocked']
const PRIORITIES = ['low', 'medium', 'high', 'critical']

const STATUS_STYLE: Record<string, string> = {
  todo: 'text-gray-400 bg-gray-500/10 border-gray-500/20',
  in_progress: 'text-blue-400 bg-blue-500/10 border-blue-500/20',
  done: 'text-green-400 bg-green-500/10 border-green-500/20',
  blocked: 'text-red-400 bg-red-500/10 border-red-500/20',
}
const PRIORITY_STYLE: Record<string, string> = {
  low: 'text-gray-400',
  medium: 'text-yellow-400',
  high: 'text-orange-400',
  critical: 'text-red-400',
}

const EMPTY_FORM = { project_id: '', title: '', description: '', assignee_id: '', status: 'todo', priority: 'medium', due_date: '' }

export default function TasksPage() {
  const [tasks, setTasks] = useState<Task[]>([])
  const [projects, setProjects] = useState<Project[]>([])
  const [employees, setEmployees] = useState<Employee[]>([])
  const [showModal, setShowModal] = useState(false)
  const [editTask, setEditTask] = useState<Task | null>(null)
  const [form, setForm] = useState(EMPTY_FORM)
  const [filterProject, setFilterProject] = useState('all')
  const [filterStatus, setFilterStatus] = useState('all')
  const [expanded, setExpanded] = useState<number | null>(null)
  const [comments, setComments] = useState<Record<number, string>>({})
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')

  const load = (projectId?: string) => {
    const qs = projectId && projectId !== 'all' ? `?project_id=${projectId}` : ''
    api.get<Task[]>(`/pm/tasks${qs}`).then(setTasks).catch(() => {})
    api.get<Project[]>('/pm/projects').then(setProjects).catch(() => {})
    api.get<Employee[]>('/pm/employees').then(setEmployees).catch(() => {})
  }

  useEffect(() => { load() }, [])

  const handleProjectFilter = (val: string) => {
    setFilterProject(val)
    load(val)
  }

  const openCreate = () => {
    setEditTask(null)
    setForm({ ...EMPTY_FORM, project_id: filterProject !== 'all' ? filterProject : '' })
    setError('')
    setShowModal(true)
  }

  const openEdit = (t: Task) => {
    setEditTask(t)
    setForm({
      project_id: String(t.project_id), title: t.title, description: t.description ?? '',
      assignee_id: t.assignee_id ? String(t.assignee_id) : '',
      status: t.status, priority: t.priority, due_date: t.due_date ?? '',
    })
    setError('')
    setShowModal(true)
  }

  const handleSubmit = async () => {
    if (!form.project_id || !form.title.trim()) { setError('Project and title are required'); return }
    setSubmitting(true)
    try {
      const payload = {
        project_id: Number(form.project_id),
        title: form.title.trim(),
        description: form.description || null,
        assignee_id: form.assignee_id ? Number(form.assignee_id) : null,
        status: form.status,
        priority: form.priority,
        due_date: form.due_date || null,
      }
      if (editTask) {
        await api.patch(`/pm/tasks/${editTask.id}`, payload)
      } else {
        await api.post('/pm/tasks', payload)
      }
      setShowModal(false)
      load(filterProject)
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Failed to save')
    } finally {
      setSubmitting(false)
    }
  }

  const handleDelete = async (id: number) => {
    if (!confirm('Delete this task?')) return
    await api.delete(`/pm/tasks/${id}`).catch(() => {})
    load(filterProject)
  }

  const handleStatusChange = async (task: Task, newStatus: string) => {
    await api.patch(`/pm/tasks/${task.id}`, { ...task, project_id: task.project_id, status: newStatus, assignee_id: task.assignee_id, due_date: task.due_date }).catch(() => {})
    load(filterProject)
  }

  const handleComment = async (taskId: number) => {
    const content = (comments[taskId] ?? '').trim()
    if (!content) return
    await api.post(`/pm/tasks/${taskId}/comments`, { content }).catch(() => {})
    setComments((prev: Record<number, string>) => ({ ...prev, [taskId]: '' }))
    load(filterProject)
  }

  const filtered = tasks.filter(t => filterStatus === 'all' || t.status === filterStatus)

  const counts = STATUSES.reduce((acc, s) => ({ ...acc, [s]: tasks.filter(t => t.status === s).length }), {} as Record<string, number>)

  return (
    <AppLayout title="Tasks">
      <div className="max-w-6xl mx-auto px-4 md:px-8 py-6">

        {/* Status counts */}
        <div className="grid grid-cols-4 gap-3 mb-6">
          {STATUSES.map(s => (
            <button key={s} onClick={() => setFilterStatus(filterStatus === s ? 'all' : s)}
              className={`rounded-2xl bg-[#111827] border p-4 text-left transition ${filterStatus === s ? 'border-[#F47B35]/40' : 'border-white/[0.07]'}`}>
              <p className="text-[10px] font-bold text-gray-500 uppercase tracking-widest capitalize mb-1">{s.replace('_', ' ')}</p>
              <p className={`text-2xl font-bold ${STATUS_STYLE[s]?.split(' ')[0] ?? 'text-white'}`}>{counts[s] ?? 0}</p>
            </button>
          ))}
        </div>

        {/* Controls */}
        <div className="flex flex-wrap items-center gap-2 mb-5">
          <button onClick={openCreate}
            className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#F47B35] to-[#E8561E] text-white font-bold text-sm hover:from-[#FF9A5C] hover:to-[#F47B35] transition">
            <Plus size={16} /> New Task
          </button>
          <select value={filterProject} onChange={e => handleProjectFilter(e.target.value)}
            className="bg-white/[0.04] border border-white/[0.12] rounded-xl px-4 py-2.5 text-sm text-white outline-none [color-scheme:dark]">
            <option value="all">All Projects</option>
            {projects.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </div>

        {/* Task List */}
        {filtered.length === 0 ? (
          <div className="text-center py-16 text-gray-600">
            <p className="text-sm">No tasks found</p>
          </div>
        ) : (
          <div className="space-y-2">
            {filtered.map(task => (
              <div key={task.id} className="rounded-2xl bg-[#111827] border border-white/[0.07] overflow-hidden">
                <div className="flex items-center gap-3 p-4">
                  <div className={`w-2 h-2 rounded-full flex-shrink-0 ${
                    task.status === 'done' ? 'bg-green-400' : task.status === 'in_progress' ? 'bg-blue-400' : task.status === 'blocked' ? 'bg-red-400' : 'bg-gray-500'
                  }`} />
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-semibold text-white">{task.title}</p>
                    <p className="text-[10px] text-gray-500">
                      {task.project_name} {task.assignee_name ? `· ${task.assignee_name}` : ''} {task.due_date ? `· Due ${task.due_date}` : ''}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className={`text-[10px] font-bold ${PRIORITY_STYLE[task.priority] ?? ''}`}>
                      {task.priority.toUpperCase()}
                    </span>
                    <select value={task.status}
                      onChange={(e: ChangeEvent<HTMLSelectElement>) => handleStatusChange(task, e.target.value)}
                      onClick={e => e.stopPropagation()}
                      className={`text-[10px] font-bold px-2 py-0.5 rounded-full border outline-none [color-scheme:dark] cursor-pointer ${STATUS_STYLE[task.status] ?? ''}`}>
                      {STATUSES.map(s => <option key={s} value={s} className="capitalize">{s.replace('_', ' ')}</option>)}
                    </select>
                    <span className="text-[10px] text-gray-600 flex items-center gap-0.5">
                      <MessageSquare size={10} /> {task.comments.length}
                    </span>
                    <button onClick={() => openEdit(task)}
                      className="text-[10px] text-gray-500 hover:text-white transition px-1.5 py-0.5 rounded border border-white/10 hover:border-white/20">
                      Edit
                    </button>
                    <button onClick={() => handleDelete(task.id)}
                      className="p-1.5 rounded-lg hover:bg-red-500/10 text-gray-600 hover:text-red-400 transition">
                      <Trash2 size={12} />
                    </button>
                    <button onClick={() => setExpanded(expanded === task.id ? null : task.id)}
                      className="text-gray-500 hover:text-white transition">
                      {expanded === task.id ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                    </button>
                  </div>
                </div>

                {expanded === task.id && (
                  <div className="border-t border-white/[0.07] p-4 space-y-3">
                    {task.description && (
                      <p className="text-xs text-gray-400">{task.description}</p>
                    )}
                    <div className="space-y-2">
                      <p className="text-[10px] font-bold text-gray-500 uppercase tracking-widest">Comments</p>
                      {task.comments.length === 0 ? (
                        <p className="text-xs text-gray-600">No comments yet</p>
                      ) : (
                        task.comments.map(c => (
                          <div key={c.id} className="flex gap-2">
                            <div className="w-5 h-5 rounded-full bg-gradient-to-br from-[#F47B35] to-[#E8561E] flex items-center justify-center text-[8px] font-bold text-white flex-shrink-0 mt-0.5">
                              {c.author_name.split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase()}
                            </div>
                            <div className="flex-1">
                              <p className="text-[10px] font-semibold text-gray-400">{c.author_name} · {new Date(c.created_at).toLocaleDateString()}</p>
                              <p className="text-xs text-gray-300">{c.content}</p>
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                    <div className="flex gap-2">
                      <input
                        value={comments[task.id] ?? ''}
                        onChange={(e: ChangeEvent<HTMLInputElement>) => setComments((prev: Record<number, string>) => ({ ...prev, [task.id]: e.target.value }))}
                        onKeyDown={(e: KeyboardEvent<HTMLInputElement>) => { if (e.key === 'Enter') handleComment(task.id) }}
                        placeholder="Add a comment…"
                        className="flex-1 bg-white/[0.04] border border-white/[0.12] rounded-xl px-3 py-2 text-sm text-white placeholder-gray-700 outline-none focus:border-[#F47B35]/60 transition"
                      />
                      <button onClick={() => handleComment(task.id)}
                        className="p-2 rounded-xl bg-[#F47B35]/20 text-[#F47B35] hover:bg-[#F47B35]/30 transition">
                        <Send size={14} />
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}

        {showModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
            <div className="w-full max-w-lg rounded-2xl bg-[#111827] border border-[#F47B35]/30 shadow-2xl">
              <div className="flex items-center justify-between px-6 py-4 border-b border-white/[0.07]">
                <h3 className="font-bold text-white">{editTask ? 'Edit Task' : 'New Task'}</h3>
                <button onClick={() => setShowModal(false)} className="text-gray-500 hover:text-white transition"><X size={18} /></button>
              </div>
              <div className="p-6 space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="sm:col-span-2">
                    <label className="block text-[10px] font-bold tracking-widests uppercase text-gray-500 mb-1.5">Title *</label>
                    <input value={form.title} onChange={e => setForm(f => ({ ...f, title: e.target.value }))}
                      placeholder="Task title…"
                      className="w-full bg-white/[0.04] border border-white/[0.12] rounded-xl px-4 py-2.5 text-sm text-white placeholder-gray-700 outline-none focus:border-[#F47B35]/60 transition" />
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
                    <label className="block text-[10px] font-bold tracking-widests uppercase text-gray-500 mb-1.5">Assignee</label>
                    <select value={form.assignee_id} onChange={e => setForm(f => ({ ...f, assignee_id: e.target.value }))}
                      className="w-full bg-white/[0.04] border border-white/[0.12] rounded-xl px-4 py-2.5 text-sm text-white outline-none focus:border-[#F47B35]/60 transition [color-scheme:dark]">
                      <option value="">Unassigned</option>
                      {employees.map(e => <option key={e.id} value={e.id}>{e.name}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold tracking-widests uppercase text-gray-500 mb-1.5">Status</label>
                    <select value={form.status} onChange={e => setForm(f => ({ ...f, status: e.target.value }))}
                      className="w-full bg-white/[0.04] border border-white/[0.12] rounded-xl px-4 py-2.5 text-sm text-white outline-none focus:border-[#F47B35]/60 transition [color-scheme:dark] capitalize">
                      {STATUSES.map(s => <option key={s} value={s} className="capitalize">{s.replace('_', ' ')}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold tracking-widests uppercase text-gray-500 mb-1.5">Priority</label>
                    <select value={form.priority} onChange={e => setForm(f => ({ ...f, priority: e.target.value }))}
                      className="w-full bg-white/[0.04] border border-white/[0.12] rounded-xl px-4 py-2.5 text-sm text-white outline-none focus:border-[#F47B35]/60 transition [color-scheme:dark] capitalize">
                      {PRIORITIES.map(p => <option key={p} value={p} className="capitalize">{p}</option>)}
                    </select>
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-[10px] font-bold tracking-widests uppercase text-gray-500 mb-1.5">Due Date</label>
                    <input type="date" value={form.due_date} onChange={e => setForm(f => ({ ...f, due_date: e.target.value }))}
                      className="w-full bg-white/[0.04] border border-white/[0.12] rounded-xl px-4 py-2.5 text-sm text-white outline-none focus:border-[#F47B35]/60 transition [color-scheme:dark]" />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-[10px] font-bold tracking-widests uppercase text-gray-500 mb-1.5">Description</label>
                    <textarea rows={2} value={form.description} onChange={e => setForm(f => ({ ...f, description: e.target.value }))}
                      placeholder="Task details…"
                      className="w-full bg-white/[0.04] border border-white/[0.12] rounded-xl px-4 py-2.5 text-sm text-white placeholder-gray-700 outline-none focus:border-[#F47B35]/60 transition resize-none" />
                  </div>
                </div>
                {error && <p className="text-red-400 text-xs">{error}</p>}
                <div className="flex gap-2">
                  <button onClick={handleSubmit} disabled={submitting}
                    className="flex-1 px-6 py-2.5 rounded-xl bg-gradient-to-r from-[#F47B35] to-[#E8561E] text-white font-bold text-sm transition disabled:opacity-50 hover:from-[#FF9A5C] hover:to-[#F47B35]">
                    {submitting ? 'Saving…' : editTask ? 'Save Changes' : 'Create Task'}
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
