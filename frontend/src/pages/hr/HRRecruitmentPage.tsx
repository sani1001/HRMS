import { useState, useEffect, useRef } from 'react'
import AppLayout from '../../components/AppLayout'
import { api } from '../../utils/api'
import {
  Plus, Trash2, X, ChevronRight, Mail, Phone,
  FileText, Upload, CheckCircle2, Calendar, ExternalLink,
  ChevronDown, User,
} from 'lucide-react'
import { useDelayedLoading } from '../../hooks/useDelayedLoading'

interface Candidate {
  id: number
  name: string
  email: string | null
  phone: string | null
  position: string | null
  resume_url: string | null
  status: string
  source: string | null
  offer_letter_released: boolean
  expected_joining_date: string | null
  notes: string | null
  applied_at: string | null
}

const PIPELINE: { key: string; label: string; color: string; bg: string; border: string }[] = [
  { key: 'applied',              label: 'Applied',            color: 'text-blue-400',    bg: 'bg-blue-500/10',    border: 'border-blue-500/20' },
  { key: 'cv_screened',         label: 'CV Screened',        color: 'text-cyan-400',    bg: 'bg-cyan-500/10',    border: 'border-cyan-500/20' },
  { key: 'phone_screen',        label: 'Phone Screen',       color: 'text-indigo-400',  bg: 'bg-indigo-500/10',  border: 'border-indigo-500/20' },
  { key: 'technical_interview', label: 'Tech Interview',     color: 'text-purple-400',  bg: 'bg-purple-500/10',  border: 'border-purple-500/20' },
  { key: 'hr_interview',        label: 'HR Interview',       color: 'text-violet-400',  bg: 'bg-violet-500/10',  border: 'border-violet-500/20' },
  { key: 'offer_released',      label: 'Offer Released',     color: 'text-orange-400',  bg: 'bg-orange-500/10',  border: 'border-orange-500/20' },
  { key: 'joining',             label: 'Joining',            color: 'text-green-400',   bg: 'bg-green-500/10',   border: 'border-green-500/20' },
]
const REJECTED = { key: 'rejected', label: 'Rejected', color: 'text-red-400', bg: 'bg-red-500/10', border: 'border-red-500/20' }
const ALL_STAGES = [...PIPELINE, REJECTED]

const SOURCES = ['LinkedIn', 'Naukri', 'Indeed', 'Referral', 'Walk-in', 'Direct', 'Campus', 'Other']

interface CandForm {
  name: string; email: string; phone: string; position: string
  resume_url: string; status: string; source: string
  offer_letter_released: boolean; expected_joining_date: string; notes: string
}

const BLANK: CandForm = {
  name: '', email: '', phone: '', position: '', resume_url: '',
  status: 'applied', source: '', offer_letter_released: false,
  expected_joining_date: '', notes: '',
}

function stageInfo(key: string) {
  return ALL_STAGES.find(s => s.key === key) ?? { key, label: key, color: 'text-gray-400', bg: 'bg-white/5', border: 'border-white/10' }
}

function nextStage(key: string): string | null {
  const idx = PIPELINE.findIndex(s => s.key === key)
  if (idx === -1 || idx === PIPELINE.length - 1) return null
  return PIPELINE[idx + 1].key
}

export default function HRRecruitmentPage() {
  const [candidates, setCandidates] = useState<Candidate[]>([])
  const [loading, setLoading] = useState(true)
  const [activeStage, setActiveStage] = useState<string>('all')
  const [showModal, setShowModal] = useState(false)
  const [editCand, setEditCand] = useState<Candidate | null>(null)
  const [form, setForm] = useState<CandForm>({ ...BLANK })
  const [saving, setSaving] = useState(false)
  const [moving, setMoving] = useState<number | null>(null)
  const [uploadingCv, setUploadingCv] = useState<number | null>(null)
  const cvInputRefs = useRef<Record<number, HTMLInputElement | null>>({})

  const load = () => api.get<Candidate[]>('/hr/recruitment/candidates').then(setCandidates).catch(() => {})

  useEffect(() => {
    setLoading(true)
    load().finally(() => setLoading(false))
  }, [])

  const openModal = (c?: Candidate) => {
    setEditCand(c ?? null)
    setForm(c ? {
      name: c.name, email: c.email ?? '', phone: c.phone ?? '',
      position: c.position ?? '', resume_url: c.resume_url ?? '',
      status: c.status, source: c.source ?? '',
      offer_letter_released: c.offer_letter_released,
      expected_joining_date: c.expected_joining_date ?? '',
      notes: c.notes ?? '',
    } : { ...BLANK })
    setShowModal(true)
  }

  const save = async () => {
    setSaving(true)
    try {
      const body = {
        ...form,
        email: form.email || null,
        phone: form.phone || null,
        position: form.position || null,
        resume_url: form.resume_url || null,
        source: form.source || null,
        expected_joining_date: form.expected_joining_date || null,
        notes: form.notes || null,
      }
      if (editCand) await api.patch(`/hr/recruitment/candidates/${editCand.id}`, body)
      else await api.post('/hr/recruitment/candidates', body)
      setShowModal(false)
      load()
    } catch {}
    setSaving(false)
  }

  const remove = async (id: number) => {
    if (!confirm('Delete this candidate?')) return
    await api.delete(`/hr/recruitment/candidates/${id}`)
    setCandidates(prev => prev.filter(c => c.id !== id))
  }

  const moveToStage = async (id: number, status: string) => {
    setMoving(id)
    try {
      await api.patch(`/hr/recruitment/candidates/${id}`, { name: candidates.find(c => c.id === id)!.name, status })
      setCandidates(prev => prev.map(c => c.id === id ? { ...c, status } : c))
    } catch {}
    setMoving(null)
  }

  const handleCvUpload = async (candidateId: number, file: File) => {
    setUploadingCv(candidateId)
    try {
      const fd = new FormData()
      fd.append('file', file)
      const token = sessionStorage.getItem('access_token')
      const res = await fetch(`/api/v1/hr/recruitment/candidates/${candidateId}/upload-cv`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: fd,
      })
      if (!res.ok) { const err = await res.json(); throw new Error(err.detail || 'Upload failed') }
      const { resume_url } = await res.json()
      setCandidates(prev => prev.map(c => c.id === candidateId ? { ...c, resume_url } : c))
    } catch (e: unknown) {
      alert(e instanceof Error ? e.message : 'Upload failed')
    } finally {
      setUploadingCv(null)
    }
  }

  const counts = ALL_STAGES.reduce((acc, s) => {
    acc[s.key] = candidates.filter(c => c.status === s.key).length
    return acc
  }, {} as Record<string, number>)

  const displayed = activeStage === 'all'
    ? candidates.filter(c => c.status !== 'rejected')
    : candidates.filter(c => c.status === activeStage)

  const showLoading = useDelayedLoading(loading)

  return (
    <AppLayout title="Recruitment">
      <div className="max-w-6xl mx-auto px-4 md:px-8 py-6">

        {/* Pipeline stage overview */}
        <div className="rounded-2xl bg-[#111827] border border-white/[0.07] p-4 mb-5">
          <div className="flex items-center gap-2 mb-3">
            <p className="text-[10px] font-bold tracking-widest uppercase text-gray-500">Hiring Pipeline</p>
            <span className="ml-auto text-xs text-gray-500">{candidates.filter(c => c.status !== 'rejected').length} active</span>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              onClick={() => setActiveStage('all')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold border transition ${
                activeStage === 'all'
                  ? 'bg-[#F47B35]/20 border-[#F47B35]/40 text-[#F47B35]'
                  : 'bg-white/[0.04] border-white/10 text-gray-400 hover:text-white'
              }`}>
              All Active
              <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-bold ${activeStage === 'all' ? 'bg-[#F47B35]/30' : 'bg-white/10'}`}>
                {candidates.filter(c => c.status !== 'rejected').length}
              </span>
            </button>
            {PIPELINE.map((stage, i) => (
              <div key={stage.key} className="flex items-center gap-1">
                {i > 0 && <ChevronRight size={10} className="text-gray-600 flex-shrink-0" />}
                <button
                  onClick={() => setActiveStage(stage.key)}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold border transition ${
                    activeStage === stage.key
                      ? `${stage.bg} ${stage.border} ${stage.color}`
                      : 'bg-white/[0.04] border-white/10 text-gray-400 hover:text-white'
                  }`}>
                  {stage.label}
                  <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-bold ${
                    activeStage === stage.key ? stage.bg : 'bg-white/10'
                  }`}>
                    {counts[stage.key] ?? 0}
                  </span>
                </button>
              </div>
            ))}
            <button
              onClick={() => setActiveStage('rejected')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold border transition ml-1 ${
                activeStage === 'rejected'
                  ? 'bg-red-500/10 border-red-500/20 text-red-400'
                  : 'bg-white/[0.04] border-white/10 text-gray-400 hover:text-white'
              }`}>
              Rejected
              <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-bold ${activeStage === 'rejected' ? 'bg-red-500/20' : 'bg-white/10'}`}>
                {counts['rejected'] ?? 0}
              </span>
            </button>
          </div>
        </div>

        {/* Candidates list */}
        <div className="flex items-center justify-between mb-4">
          <p className="text-sm text-gray-400">
            {displayed.length} candidate{displayed.length !== 1 ? 's' : ''}
            {activeStage !== 'all' && ` — ${stageInfo(activeStage).label}`}
          </p>
          <button onClick={() => openModal()}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#F47B35] to-[#E8561E] text-white font-bold text-sm hover:from-[#FF9A5C] hover:to-[#F47B35] transition">
            <Plus size={15} /> Add Candidate
          </button>
        </div>

        {showLoading ? (
          <div className="flex items-center justify-center py-20">
            <div className="w-6 h-6 border-2 border-[#F47B35]/30 border-t-[#F47B35] rounded-full animate-spin" />
          </div>
        ) : displayed.length === 0 ? (
          <div className="rounded-2xl bg-[#111827] border border-white/[0.07] py-16 text-center text-gray-600 text-sm">
            No candidates in this stage yet
          </div>
        ) : (
          <div className="space-y-3">
            {displayed.map(c => {
              const stage = stageInfo(c.status)
              const next = nextStage(c.status)
              return (
                <div key={c.id} className="rounded-2xl bg-[#111827] border border-white/[0.07] p-4 hover:border-white/[0.12] transition">
                  <div className="flex flex-col sm:flex-row sm:items-start gap-3">

                    {/* Avatar + name */}
                    <div className="flex items-start gap-3 flex-1 min-w-0">
                      <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#F47B35]/20 to-[#F47B35]/5 border border-[#F47B35]/20 flex items-center justify-center flex-shrink-0">
                        <User size={15} className="text-[#F47B35]" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="font-bold text-white text-sm">{c.name}</p>
                          <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${stage.color} ${stage.bg} ${stage.border}`}>
                            {stage.label}
                          </span>
                          {c.offer_letter_released && (
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full border text-orange-400 bg-orange-500/10 border-orange-500/20 flex items-center gap-1">
                              <CheckCircle2 size={9} /> Offer Sent
                            </span>
                          )}
                        </div>
                        {c.position && <p className="text-xs text-[#F47B35]/80 mt-0.5">{c.position}</p>}
                        <div className="flex flex-wrap gap-3 mt-1.5 text-[10px] text-gray-500">
                          {c.email && <span className="flex items-center gap-1"><Mail size={9} />{c.email}</span>}
                          {c.phone && <span className="flex items-center gap-1"><Phone size={9} />{c.phone}</span>}
                          {c.source && <span className="flex items-center gap-1">via {c.source}</span>}
                          {c.applied_at && <span className="flex items-center gap-1"><Calendar size={9} />{new Date(c.applied_at).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}</span>}
                          {c.expected_joining_date && (
                            <span className="flex items-center gap-1 text-green-400/70"><Calendar size={9} />Joining: {c.expected_joining_date}</span>
                          )}
                        </div>
                        {c.notes && <p className="text-[10px] text-gray-600 mt-1 italic">"{c.notes}"</p>}
                      </div>
                    </div>

                    {/* Actions */}
                    <div className="flex flex-wrap items-center gap-2 flex-shrink-0">
                      {/* CV */}
                      <input
                        type="file"
                        accept=".pdf,.jpg,.jpeg,.png"
                        className="hidden"
                        ref={el => { cvInputRefs.current[c.id] = el }}
                        onChange={e => {
                          const f = e.target.files?.[0]
                          if (f) handleCvUpload(c.id, f)
                          e.target.value = ''
                        }}
                      />
                      {uploadingCv === c.id ? (
                        <span className="flex items-center gap-1 text-[10px] text-[#F47B35] px-2">
                          <div className="w-3 h-3 border border-[#F47B35]/30 border-t-[#F47B35] rounded-full animate-spin" />
                          Uploading…
                        </span>
                      ) : c.resume_url ? (
                        <div className="flex items-center gap-1">
                          <a href={c.resume_url} target="_blank" rel="noopener noreferrer"
                            className="flex items-center gap-1 px-2.5 py-1 rounded-lg border border-green-500/20 bg-green-500/10 text-green-400 text-[10px] font-bold hover:bg-green-500/20 transition">
                            <FileText size={10} /> CV <ExternalLink size={9} />
                          </a>
                          <button onClick={() => cvInputRefs.current[c.id]?.click()}
                            className="p-1.5 rounded-lg hover:bg-white/[0.07] text-gray-500 hover:text-white transition" title="Replace CV">
                            <Upload size={11} />
                          </button>
                        </div>
                      ) : (
                        <button onClick={() => cvInputRefs.current[c.id]?.click()}
                          className="flex items-center gap-1 px-2.5 py-1 rounded-lg border border-white/10 bg-white/[0.04] text-gray-400 hover:text-white text-[10px] font-bold transition">
                          <Upload size={10} /> Upload CV
                        </button>
                      )}

                      {/* Move to next stage */}
                      {next && c.status !== 'rejected' && (
                        <button
                          disabled={moving === c.id}
                          onClick={() => moveToStage(c.id, next)}
                          className="flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[#F47B35]/20 bg-[#F47B35]/10 text-[#F47B35] text-[10px] font-bold hover:bg-[#F47B35]/20 transition disabled:opacity-50">
                          <ChevronRight size={10} /> {stageInfo(next).label}
                        </button>
                      )}

                      {/* Reject */}
                      {c.status !== 'rejected' && c.status !== 'joining' && (
                        <button
                          onClick={() => moveToStage(c.id, 'rejected')}
                          disabled={moving === c.id}
                          className="px-2.5 py-1 rounded-lg border border-red-500/20 bg-red-500/10 text-red-400 text-[10px] font-bold hover:bg-red-500/20 transition disabled:opacity-50">
                          Reject
                        </button>
                      )}

                      {/* Edit */}
                      <button onClick={() => openModal(c)}
                        className="px-2.5 py-1 rounded-lg border border-white/10 bg-white/[0.04] text-gray-400 hover:text-white text-[10px] font-bold transition">
                        Edit
                      </button>

                      {/* Delete */}
                      <button onClick={() => remove(c.id)}
                        className="p-1.5 rounded-lg hover:bg-red-500/10 text-gray-500 hover:text-red-400 transition">
                        <Trash2 size={12} />
                      </button>
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
        )}

        {/* Add/Edit Modal */}
        {showModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
            <div className="w-full max-w-lg rounded-2xl bg-[#111827] border border-[#F47B35]/30 shadow-2xl max-h-[90vh] overflow-y-auto">
              <div className="flex items-center justify-between px-6 py-4 border-b border-white/[0.07]">
                <h3 className="font-bold text-white">{editCand ? 'Edit Candidate' : 'Add Candidate'}</h3>
                <button onClick={() => setShowModal(false)} className="text-gray-500 hover:text-white transition"><X size={18} /></button>
              </div>
              <div className="p-6 space-y-3">

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[10px] font-bold tracking-widest uppercase text-gray-500 mb-1.5">Full Name *</label>
                    <input value={form.name} onChange={e => setForm(p => ({ ...p, name: e.target.value }))}
                      className="w-full bg-white/[0.04] border border-white/[0.12] rounded-xl px-3 py-2 text-sm text-white outline-none focus:border-[#F47B35]/60" />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold tracking-widests uppercase text-gray-500 mb-1.5">Position Applied For</label>
                    <input value={form.position} onChange={e => setForm(p => ({ ...p, position: e.target.value }))}
                      placeholder="e.g. Software Engineer"
                      className="w-full bg-white/[0.04] border border-white/[0.12] rounded-xl px-3 py-2 text-sm text-white outline-none focus:border-[#F47B35]/60" />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[10px] font-bold tracking-widests uppercase text-gray-500 mb-1.5">Email</label>
                    <input type="email" value={form.email} onChange={e => setForm(p => ({ ...p, email: e.target.value }))}
                      className="w-full bg-white/[0.04] border border-white/[0.12] rounded-xl px-3 py-2 text-sm text-white outline-none focus:border-[#F47B35]/60" />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold tracking-widests uppercase text-gray-500 mb-1.5">Phone</label>
                    <input value={form.phone} onChange={e => setForm(p => ({ ...p, phone: e.target.value }))}
                      className="w-full bg-white/[0.04] border border-white/[0.12] rounded-xl px-3 py-2 text-sm text-white outline-none focus:border-[#F47B35]/60" />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[10px] font-bold tracking-widests uppercase text-gray-500 mb-1.5">Stage</label>
                    <div className="relative">
                      <select value={form.status} onChange={e => setForm(p => ({ ...p, status: e.target.value }))}
                        className="w-full bg-white/[0.04] border border-white/[0.12] rounded-xl px-3 py-2 text-sm text-white outline-none focus:border-[#F47B35]/60 [color-scheme:dark] appearance-none">
                        {ALL_STAGES.map(s => <option key={s.key} value={s.key}>{s.label}</option>)}
                      </select>
                      <ChevronDown size={13} className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-500 pointer-events-none" />
                    </div>
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold tracking-widests uppercase text-gray-500 mb-1.5">Source</label>
                    <div className="relative">
                      <select value={form.source} onChange={e => setForm(p => ({ ...p, source: e.target.value }))}
                        className="w-full bg-white/[0.04] border border-white/[0.12] rounded-xl px-3 py-2 text-sm text-white outline-none focus:border-[#F47B35]/60 [color-scheme:dark] appearance-none">
                        <option value="">— Select —</option>
                        {SOURCES.map(s => <option key={s} value={s}>{s}</option>)}
                      </select>
                      <ChevronDown size={13} className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-500 pointer-events-none" />
                    </div>
                  </div>
                </div>

                <div>
                  <label className="block text-[10px] font-bold tracking-widests uppercase text-gray-500 mb-1.5">Expected Joining Date</label>
                  <input type="date" value={form.expected_joining_date}
                    onChange={e => setForm(p => ({ ...p, expected_joining_date: e.target.value }))}
                    className="w-full bg-white/[0.04] border border-white/[0.12] rounded-xl px-3 py-2 text-sm text-white outline-none focus:border-[#F47B35]/60 [color-scheme:dark]" />
                </div>

                <label className="flex items-center gap-3 p-3 rounded-xl border border-white/[0.07] bg-white/[0.02] cursor-pointer hover:bg-white/[0.04] transition">
                  <input type="checkbox" checked={form.offer_letter_released}
                    onChange={e => setForm(p => ({ ...p, offer_letter_released: e.target.checked }))}
                    className="w-4 h-4 rounded accent-[#F47B35]" />
                  <div>
                    <p className="text-sm font-semibold text-white">Offer Letter Released</p>
                    <p className="text-[10px] text-gray-500 mt-0.5">Check if the offer letter has been sent to the candidate</p>
                  </div>
                </label>

                <div>
                  <label className="block text-[10px] font-bold tracking-widests uppercase text-gray-500 mb-1.5">Notes</label>
                  <textarea rows={2} value={form.notes} onChange={e => setForm(p => ({ ...p, notes: e.target.value }))}
                    className="w-full bg-white/[0.04] border border-white/[0.12] rounded-xl px-3 py-2 text-sm text-white outline-none focus:border-[#F47B35]/60 resize-none" />
                </div>

                <div className="flex gap-2 pt-1">
                  <button onClick={save} disabled={saving || !form.name}
                    className="flex-1 py-2.5 rounded-xl bg-gradient-to-r from-[#F47B35] to-[#E8561E] text-white font-bold text-sm disabled:opacity-50 transition hover:from-[#FF9A5C] hover:to-[#F47B35]">
                    {saving ? 'Saving…' : (editCand ? 'Save Changes' : 'Add Candidate')}
                  </button>
                  <button onClick={() => setShowModal(false)}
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
