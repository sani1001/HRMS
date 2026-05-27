import { useState, useEffect } from 'react'
import AppLayout from '../../components/AppLayout'
import { api } from '../../utils/api'
import { Plus, Briefcase, Users, Trash2, Edit2, X, ChevronDown } from 'lucide-react'
import { useDelayedLoading } from '../../hooks/useDelayedLoading'

interface Job {
  id: number
  title: string
  department: string | null
  location: string | null
  job_type: string
  status: string
  positions: number
  description: string | null
  requirements: string | null
  created_at: string | null
  candidate_count: number
}

interface Candidate {
  id: number
  job_opening_id: number | null
  job_title: string | null
  name: string
  email: string | null
  phone: string | null
  resume_url: string | null
  status: string
  source: string | null
  notes: string | null
  applied_at: string | null
}

const CANDIDATE_STATUSES = ['applied', 'shortlisted', 'interviewing', 'offered', 'rejected', 'hired']
const CAND_STATUS_COLOR: Record<string, string> = {
  applied: 'text-blue-400 bg-blue-500/10 border-blue-500/20',
  shortlisted: 'text-yellow-400 bg-yellow-500/10 border-yellow-500/20',
  interviewing: 'text-purple-400 bg-purple-500/10 border-purple-500/20',
  offered: 'text-orange-400 bg-orange-500/10 border-orange-500/20',
  rejected: 'text-red-400 bg-red-500/10 border-red-500/20',
  hired: 'text-green-400 bg-green-500/10 border-green-500/20',
}
const JOB_STATUS_COLOR: Record<string, string> = {
  open: 'text-green-400 bg-green-500/10 border-green-500/20',
  on_hold: 'text-yellow-400 bg-yellow-500/10 border-yellow-500/20',
  closed: 'text-gray-400 bg-white/5 border-white/10',
}

const BLANK_JOB = { title: '', department: '', location: '', job_type: 'full_time', status: 'open', positions: 1, description: '', requirements: '' }
const BLANK_CAND = { job_opening_id: '', name: '', email: '', phone: '', resume_url: '', status: 'applied', source: '', notes: '' }

export default function HRRecruitmentPage() {
  const [tab, setTab] = useState<'jobs' | 'candidates'>('jobs')
  const [jobs, setJobs] = useState<Job[]>([])
  const [candidates, setCandidates] = useState<Candidate[]>([])
  const [loading, setLoading] = useState(true)
  const [showJobModal, setShowJobModal] = useState(false)
  const [showCandModal, setShowCandModal] = useState(false)
  const [editJob, setEditJob] = useState<Job | null>(null)
  const [editCand, setEditCand] = useState<Candidate | null>(null)
  const [jobForm, setJobForm] = useState({ ...BLANK_JOB })
  const [candForm, setCandForm] = useState({ ...BLANK_CAND })
  const [saving, setSaving] = useState(false)

  const loadJobs = () => api.get<Job[]>('/hr/recruitment/jobs').then(setJobs).catch(() => {})
  const loadCands = () => api.get<Candidate[]>('/hr/recruitment/candidates').then(setCandidates).catch(() => {})

  useEffect(() => {
    setLoading(true)
    Promise.all([loadJobs(), loadCands()]).finally(() => setLoading(false))
  }, [])

  const openJobModal = (j?: Job) => {
    setEditJob(j ?? null)
    setJobForm(j ? {
      title: j.title, department: j.department ?? '', location: j.location ?? '',
      job_type: j.job_type, status: j.status, positions: j.positions,
      description: j.description ?? '', requirements: j.requirements ?? '',
    } : { ...BLANK_JOB })
    setShowJobModal(true)
  }

  const saveJob = async () => {
    setSaving(true)
    try {
      const body = { ...jobForm, positions: Number(jobForm.positions), department: jobForm.department || null, location: jobForm.location || null, description: jobForm.description || null, requirements: jobForm.requirements || null }
      if (editJob) await api.patch(`/hr/recruitment/jobs/${editJob.id}`, body)
      else await api.post('/hr/recruitment/jobs', body)
      setShowJobModal(false)
      loadJobs()
    } catch {}
    setSaving(false)
  }

  const deleteJob = async (id: number) => {
    if (!confirm('Delete this job opening and all its candidates?')) return
    await api.delete(`/hr/recruitment/jobs/${id}`)
    loadJobs(); loadCands()
  }

  const openCandModal = (c?: Candidate) => {
    setEditCand(c ?? null)
    setCandForm(c ? {
      job_opening_id: String(c.job_opening_id ?? ''), name: c.name, email: c.email ?? '',
      phone: c.phone ?? '', resume_url: c.resume_url ?? '', status: c.status,
      source: c.source ?? '', notes: c.notes ?? '',
    } : { ...BLANK_CAND })
    setShowCandModal(true)
  }

  const saveCand = async () => {
    setSaving(true)
    try {
      const body = { ...candForm, job_opening_id: candForm.job_opening_id ? Number(candForm.job_opening_id) : null, email: candForm.email || null, phone: candForm.phone || null, resume_url: candForm.resume_url || null, source: candForm.source || null, notes: candForm.notes || null }
      if (editCand) await api.patch(`/hr/recruitment/candidates/${editCand.id}`, body)
      else await api.post('/hr/recruitment/candidates', body)
      setShowCandModal(false)
      loadCands()
    } catch {}
    setSaving(false)
  }

  const deleteCand = async (id: number) => {
    if (!confirm('Delete this candidate?')) return
    await api.delete(`/hr/recruitment/candidates/${id}`)
    loadCands()
  }

  const showLoading = useDelayedLoading(loading)
  return (
    <AppLayout title="Recruitment">
      <div className="max-w-6xl mx-auto px-4 md:px-8 py-6">

        {/* Tabs */}
        <div className="flex gap-1 mb-5 p-1 bg-[#111827] rounded-xl border border-white/[0.07] w-fit">
          {([['jobs', Briefcase, 'Job Openings'], ['candidates', Users, 'Candidates']] as const).map(([key, Icon, label]) => (
            <button key={key} onClick={() => setTab(key)}
              className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-bold transition ${tab === key ? 'bg-[#F47B35] text-white' : 'text-gray-400 hover:text-white'}`}>
              <Icon size={14} /> {label}
            </button>
          ))}
        </div>

        {showLoading ? (
          <div className="flex items-center justify-center py-20">
            <div className="w-6 h-6 border-2 border-[#F47B35]/30 border-t-[#F47B35] rounded-full animate-spin" />
          </div>
        ) : tab === 'jobs' ? (
          <>
            <div className="flex justify-end mb-4">
              <button onClick={() => openJobModal()}
                className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#F47B35] to-[#E8561E] text-white font-bold text-sm hover:from-[#FF9A5C] hover:to-[#F47B35] transition">
                <Plus size={15} /> New Job
              </button>
            </div>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {jobs.map(j => (
                <div key={j.id} className="rounded-2xl bg-[#111827] border border-white/[0.07] p-5">
                  <div className="flex items-start justify-between mb-2">
                    <h3 className="font-bold text-white text-sm leading-tight flex-1">{j.title}</h3>
                    <span className={`ml-2 text-[10px] font-bold px-2 py-0.5 rounded-full border flex-shrink-0 capitalize ${JOB_STATUS_COLOR[j.status] ?? ''}`}>{j.status}</span>
                  </div>
                  <p className="text-[10px] text-gray-500 mb-3">{j.department ?? '—'} · {j.location ?? 'Remote'} · {j.job_type.replace('_', ' ')}</p>
                  <div className="flex items-center gap-3 text-xs text-gray-400 mb-4">
                    <span>{j.positions} position{j.positions !== 1 ? 's' : ''}</span>
                    <span className="text-[#F47B35]">{j.candidate_count} applicant{j.candidate_count !== 1 ? 's' : ''}</span>
                  </div>
                  <div className="flex gap-2">
                    <button onClick={() => openJobModal(j)}
                      className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white/[0.04] border border-white/10 text-gray-400 hover:text-white text-xs transition">
                      <Edit2 size={11} /> Edit
                    </button>
                    <button onClick={() => deleteJob(j.id)}
                      className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-red-500/10 border border-red-500/20 text-red-400 text-xs hover:bg-red-500/20 transition">
                      <Trash2 size={11} /> Delete
                    </button>
                  </div>
                </div>
              ))}
            </div>
            {jobs.length === 0 && <div className="text-center py-16 text-gray-600 text-sm">No job openings yet</div>}
          </>
        ) : (
          <>
            <div className="flex justify-end mb-4">
              <button onClick={() => openCandModal()}
                className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#F47B35] to-[#E8561E] text-white font-bold text-sm hover:from-[#FF9A5C] hover:to-[#F47B35] transition">
                <Plus size={15} /> Add Candidate
              </button>
            </div>
            <div className="rounded-2xl bg-[#111827] border border-white/[0.07] overflow-hidden">
              {candidates.length === 0 ? (
                <div className="text-center py-16 text-gray-600 text-sm">No candidates yet</div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-white/[0.07]">
                        {['Candidate', 'Job', 'Status', 'Source', 'Applied', ''].map(h => (
                          <th key={h} className="text-left px-4 py-3 text-[10px] font-bold tracking-widest uppercase text-gray-500">{h}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {candidates.map(c => (
                        <tr key={c.id} className="border-b border-white/[0.04] hover:bg-white/[0.02] transition">
                          <td className="px-4 py-3">
                            <p className="font-semibold text-white">{c.name}</p>
                            <p className="text-[10px] text-gray-500">{c.email}</p>
                          </td>
                          <td className="px-4 py-3 text-gray-400 text-xs">{c.job_title ?? '—'}</td>
                          <td className="px-4 py-3">
                            <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border capitalize ${CAND_STATUS_COLOR[c.status] ?? ''}`}>
                              {c.status}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-gray-500 text-xs">{c.source ?? '—'}</td>
                          <td className="px-4 py-3 text-gray-500 text-xs">
                            {c.applied_at ? new Date(c.applied_at).toLocaleDateString('en-IN') : '—'}
                          </td>
                          <td className="px-4 py-3">
                            <div className="flex gap-1.5">
                              <button onClick={() => openCandModal(c)}
                                className="p-1.5 rounded-lg hover:bg-white/[0.07] text-gray-400 hover:text-white transition">
                                <Edit2 size={12} />
                              </button>
                              <button onClick={() => deleteCand(c.id)}
                                className="p-1.5 rounded-lg hover:bg-red-500/10 text-gray-400 hover:text-red-400 transition">
                                <Trash2 size={12} />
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
          </>
        )}

        {/* Job Modal */}
        {showJobModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
            <div className="w-full max-w-lg rounded-2xl bg-[#111827] border border-[#F47B35]/30 shadow-2xl max-h-[90vh] overflow-y-auto">
              <div className="flex items-center justify-between px-6 py-4 border-b border-white/[0.07]">
                <h3 className="font-bold text-white">{editJob ? 'Edit Job' : 'New Job Opening'}</h3>
                <button onClick={() => setShowJobModal(false)} className="text-gray-500 hover:text-white transition"><X size={18} /></button>
              </div>
              <div className="p-6 space-y-3">
                {[{ label: 'Job Title', key: 'title' }, { label: 'Department', key: 'department' }, { label: 'Location', key: 'location' }].map(f => (
                  <div key={f.key}>
                    <label className="block text-[10px] font-bold tracking-widest uppercase text-gray-500 mb-1.5">{f.label}</label>
                    <input value={jobForm[f.key as keyof typeof jobForm] as string}
                      onChange={e => setJobForm(p => ({ ...p, [f.key]: e.target.value }))}
                      className="w-full bg-white/[0.04] border border-white/[0.12] rounded-xl px-3 py-2 text-sm text-white outline-none focus:border-[#F47B35]/60" />
                  </div>
                ))}
                <div className="grid grid-cols-3 gap-3">
                  {[
                    { label: 'Type', key: 'job_type', opts: ['full_time', 'part_time', 'contract', 'intern'] },
                    { label: 'Status', key: 'status', opts: ['open', 'on_hold', 'closed'] },
                  ].map(f => (
                    <div key={f.key} className="col-span-1">
                      <label className="block text-[10px] font-bold tracking-widest uppercase text-gray-500 mb-1.5">{f.label}</label>
                      <select value={jobForm[f.key as keyof typeof jobForm] as string}
                        onChange={e => setJobForm(p => ({ ...p, [f.key]: e.target.value }))}
                        className="w-full bg-white/[0.04] border border-white/[0.12] rounded-xl px-2 py-2 text-sm text-white outline-none focus:border-[#F47B35]/60 [color-scheme:dark]">
                        {f.opts.map(o => <option key={o} value={o}>{o.replace('_', ' ')}</option>)}
                      </select>
                    </div>
                  ))}
                  <div>
                    <label className="block text-[10px] font-bold tracking-widest uppercase text-gray-500 mb-1.5">Positions</label>
                    <input type="number" min={1} value={jobForm.positions}
                      onChange={e => setJobForm(p => ({ ...p, positions: +e.target.value }))}
                      className="w-full bg-white/[0.04] border border-white/[0.12] rounded-xl px-3 py-2 text-sm text-white outline-none focus:border-[#F47B35]/60" />
                  </div>
                </div>
                {[{ label: 'Description', key: 'description' }, { label: 'Requirements', key: 'requirements' }].map(f => (
                  <div key={f.key}>
                    <label className="block text-[10px] font-bold tracking-widest uppercase text-gray-500 mb-1.5">{f.label}</label>
                    <textarea rows={2} value={jobForm[f.key as keyof typeof jobForm] as string}
                      onChange={e => setJobForm(p => ({ ...p, [f.key]: e.target.value }))}
                      className="w-full bg-white/[0.04] border border-white/[0.12] rounded-xl px-3 py-2 text-sm text-white outline-none focus:border-[#F47B35]/60 resize-none" />
                  </div>
                ))}
                <div className="flex gap-2 pt-1">
                  <button onClick={saveJob} disabled={saving || !jobForm.title}
                    className="flex-1 py-2.5 rounded-xl bg-gradient-to-r from-[#F47B35] to-[#E8561E] text-white font-bold text-sm disabled:opacity-50 transition hover:from-[#FF9A5C] hover:to-[#F47B35]">
                    {saving ? 'Saving…' : 'Save'}
                  </button>
                  <button onClick={() => setShowJobModal(false)}
                    className="px-4 py-2.5 rounded-xl border border-white/10 text-gray-400 text-sm hover:text-white transition">Cancel</button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Candidate Modal */}
        {showCandModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
            <div className="w-full max-w-lg rounded-2xl bg-[#111827] border border-[#F47B35]/30 shadow-2xl max-h-[90vh] overflow-y-auto">
              <div className="flex items-center justify-between px-6 py-4 border-b border-white/[0.07]">
                <h3 className="font-bold text-white">{editCand ? 'Edit Candidate' : 'Add Candidate'}</h3>
                <button onClick={() => setShowCandModal(false)} className="text-gray-500 hover:text-white transition"><X size={18} /></button>
              </div>
              <div className="p-6 space-y-3">
                <div>
                  <label className="block text-[10px] font-bold tracking-widest uppercase text-gray-500 mb-1.5">Job Opening</label>
                  <div className="relative">
                    <select value={candForm.job_opening_id}
                      onChange={e => setCandForm(p => ({ ...p, job_opening_id: e.target.value }))}
                      className="w-full bg-white/[0.04] border border-white/[0.12] rounded-xl px-3 py-2 text-sm text-white outline-none focus:border-[#F47B35]/60 appearance-none [color-scheme:dark]">
                      <option value="">— None —</option>
                      {jobs.map(j => <option key={j.id} value={j.id}>{j.title}</option>)}
                    </select>
                    <ChevronDown size={13} className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-500 pointer-events-none" />
                  </div>
                </div>
                {[{ label: 'Full Name', key: 'name' }, { label: 'Email', key: 'email' }, { label: 'Phone', key: 'phone' }, { label: 'Resume URL', key: 'resume_url' }, { label: 'Source (LinkedIn, Naukri…)', key: 'source' }].map(f => (
                  <div key={f.key}>
                    <label className="block text-[10px] font-bold tracking-widests uppercase text-gray-500 mb-1.5">{f.label}</label>
                    <input value={candForm[f.key as keyof typeof candForm] as string}
                      onChange={e => setCandForm(p => ({ ...p, [f.key]: e.target.value }))}
                      className="w-full bg-white/[0.04] border border-white/[0.12] rounded-xl px-3 py-2 text-sm text-white outline-none focus:border-[#F47B35]/60" />
                  </div>
                ))}
                <div>
                  <label className="block text-[10px] font-bold tracking-widests uppercase text-gray-500 mb-1.5">Status</label>
                  <select value={candForm.status} onChange={e => setCandForm(p => ({ ...p, status: e.target.value }))}
                    className="w-full bg-white/[0.04] border border-white/[0.12] rounded-xl px-3 py-2 text-sm text-white outline-none focus:border-[#F47B35]/60 [color-scheme:dark]">
                    {CANDIDATE_STATUSES.map(s => <option key={s} value={s}>{s}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] font-bold tracking-widests uppercase text-gray-500 mb-1.5">Notes</label>
                  <textarea rows={2} value={candForm.notes}
                    onChange={e => setCandForm(p => ({ ...p, notes: e.target.value }))}
                    className="w-full bg-white/[0.04] border border-white/[0.12] rounded-xl px-3 py-2 text-sm text-white outline-none focus:border-[#F47B35]/60 resize-none" />
                </div>
                <div className="flex gap-2 pt-1">
                  <button onClick={saveCand} disabled={saving || !candForm.name}
                    className="flex-1 py-2.5 rounded-xl bg-gradient-to-r from-[#F47B35] to-[#E8561E] text-white font-bold text-sm disabled:opacity-50 transition hover:from-[#FF9A5C] hover:to-[#F47B35]">
                    {saving ? 'Saving…' : 'Save'}
                  </button>
                  <button onClick={() => setShowCandModal(false)}
                    className="px-4 py-2.5 rounded-xl border border-white/10 text-gray-400 text-sm hover:text-white transition">Cancel</button>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </AppLayout>
  )
}
