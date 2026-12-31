import { useState, useEffect, useRef } from 'react'
import AppLayout from '../../components/AppLayout'
import { api } from '../../utils/api'
import { Plus, X, FileText, ExternalLink, Check, ChevronRight } from 'lucide-react'
import { useDelayedLoading } from '../../hooks/useDelayedLoading'

interface HistoryEntry { id: number; text: string; created_at: string | null }
interface Interviewer { id: number; name: string; department: string | null }
interface Candidate {
  id: number
  name: string
  email: string | null
  phone: string | null
  position: string | null
  resume_url: string | null
  status: string
  interviewer: Interviewer | null
  interview_date: string | null
  offer_letter_released: boolean
  offer_letter_url: string | null
  offer_ctc: string | null
  offer_manager: string | null
  expected_joining_date: string | null
  rejection_rating: number | null
  notes: string | null
  applied_at: string | null
  history: HistoryEntry[]
}
interface EmployeeOption { id: number; first_name: string; last_name: string; department: string | null }

const STAGES: { id: string; label: string; short: string; color: string; bar: string; border: string }[] = [
  { id: 'cv', label: 'CV Uploaded', short: 'CV', color: 'text-gray-300', bar: 'bg-gray-500', border: 'border-gray-500/30' },
  { id: 'telephonic', label: 'Telephonic Interview', short: 'Phone', color: 'text-sky-400', bar: 'bg-sky-500', border: 'border-sky-500/30' },
  { id: 'technical', label: 'Technical Interview', short: 'Tech', color: 'text-[#F47B35]', bar: 'bg-[#F47B35]', border: 'border-[#F47B35]/30' },
  { id: 'hr', label: 'HR Interview', short: 'HR', color: 'text-purple-400', bar: 'bg-purple-500', border: 'border-purple-500/30' },
  { id: 'selected', label: 'Selected', short: 'Selected', color: 'text-green-400', bar: 'bg-green-500', border: 'border-green-500/30' },
]
const NEXT_STAGE: Record<string, string> = { cv: 'telephonic', telephonic: 'technical', technical: 'hr', hr: 'selected' }
const ADVANCE_LABEL: Record<string, string> = {
  cv: 'Move to Telephonic Interview',
  telephonic: 'Mark Telephonic Complete — Move to Technical',
  technical: 'Mark Technical Complete — Move to HR',
  hr: 'Mark HR Complete — Select Candidate',
}

type EmailKind = 'transition' | 'reject' | 'offer'
interface EmailDraft { kind: EmailKind; to: string; subject: string; body: string; toStatus?: string }
interface OfferForm { designation: string; joiningDate: string; ctc: string; manager: string; fileName: string; file: File | null }

export default function HRRecruitmentPage() {
  const [view, setView] = useState<'pipeline' | 'archived'>('pipeline')
  const [candidates, setCandidates] = useState<Candidate[]>([])
  const [employees, setEmployees] = useState<EmployeeOption[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const [drawerId, setDrawerId] = useState<number | null>(null)
  const [interviewerBusy, setInterviewerBusy] = useState(false)
  const [interviewerPickId, setInterviewerPickId] = useState('')
  const [interviewerPickDate, setInterviewerPickDate] = useState('')

  const [addOpen, setAddOpen] = useState(false)
  const [addForm, setAddForm] = useState({ name: '', role: '', email: '', phone: '', cvFile: null as File | null, cvFileName: '' })
  const [addSubmitting, setAddSubmitting] = useState(false)
  const cvInputRef = useRef<HTMLInputElement>(null)

  const [rejectModal, setRejectModal] = useState<{ rating: number; comment: string } | null>(null)
  const [offerModal, setOfferModal] = useState<OfferForm | null>(null)
  const offerFileRef = useRef<HTMLInputElement>(null)
  const [emailModal, setEmailModal] = useState<EmailDraft | null>(null)
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [sending, setSending] = useState(false)

  const [deleteId, setDeleteId] = useState<number | null>(null)
  const [toast, setToast] = useState('')

  const load = () => {
    setLoading(true); setError('')
    api.get<Candidate[]>('/hr/recruitment/candidates')
      .then(setCandidates)
      .catch(e => setError(e instanceof Error ? e.message : 'Failed to load candidates'))
      .finally(() => setLoading(false))
  }

  useEffect(() => {
    load()
    api.get<EmployeeOption[]>('/hr/employees').then(data => setEmployees(data)).catch(() => {})
  }, [])

  const showLoading = useDelayedLoading(loading)
  const showToast = (msg: string) => { setToast(msg); setTimeout(() => setToast(''), 2600) }

  const cand = (id: number | null) => candidates.find(c => c.id === id) ?? null
  const drawerCand = cand(drawerId)

  useEffect(() => {
    setInterviewerPickId(drawerCand?.interviewer?.id ? String(drawerCand.interviewer.id) : '')
    setInterviewerPickDate(drawerCand?.interview_date ?? '')
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [drawerId])

  const active = candidates.filter(c => c.status !== 'rejected')
  const archived = candidates.filter(c => c.status === 'rejected')

  // ── Add Candidate ──────────────────────────────────────────────────────
  const openAdd = () => {
    setAddForm({ name: '', role: '', email: '', phone: '', cvFile: null, cvFileName: '' })
    setError('')
    setAddOpen(true)
  }
  const pickCv = () => cvInputRef.current?.click()
  const onCvPicked = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0]
    if (f) setAddForm(p => ({ ...p, cvFile: f, cvFileName: f.name }))
  }
  const submitAdd = async () => {
    if (!addForm.name.trim() || !addForm.role.trim() || !addForm.email.trim()) return
    setAddSubmitting(true); setError('')
    try {
      const created = await api.post<{ id: number }>('/hr/recruitment/candidates', {
        name: addForm.name.trim(), position: addForm.role.trim(),
        email: addForm.email.trim(), phone: addForm.phone.trim() || null,
      })
      if (addForm.cvFile) {
        const fd = new FormData()
        fd.append('file', addForm.cvFile)
        await api.postForm(`/hr/recruitment/candidates/${created.id}/upload-cv`, fd)
      }
      setAddOpen(false)
      load()
      showToast('Candidate added.')
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Failed to add candidate')
    } finally {
      setAddSubmitting(false)
    }
  }

  // ── Interviewer assignment ─────────────────────────────────────────────
  const submitInterviewer = async () => {
    if (!drawerCand || !interviewerPickId || !interviewerPickDate) return
    setInterviewerBusy(true); setError('')
    try {
      await api.patch(`/hr/recruitment/candidates/${drawerCand.id}/interviewer`, {
        interviewer_id: Number(interviewerPickId), interview_date: interviewerPickDate,
      })
      load()
      showToast('Interviewer assigned — they have been emailed the interview date.')
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Failed to assign interviewer')
    } finally {
      setInterviewerBusy(false)
    }
  }

  const clearInterviewer = async () => {
    if (!drawerCand) return
    setInterviewerBusy(true); setError('')
    try {
      await api.patch(`/hr/recruitment/candidates/${drawerCand.id}/interviewer`, { interviewer_id: null })
      load()
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Failed to clear interviewer')
    } finally {
      setInterviewerBusy(false)
    }
  }

  // ── Email drafting (mirrors the stage-specific templates HR reviews before sending) ──
  function buildEmail(c: Candidate, kind: EmailKind, toStatus?: string, offer?: OfferForm, reject?: { rating: number; comment: string }): EmailDraft {
    void reject
    const role = c.position || 'the role'
    if (kind === 'transition') {
      if (toStatus === 'telephonic') return { kind, toStatus, to: c.email ?? '', subject: `Telephonic Interview — ${role} at PulseHR`, body: `Hi ${c.name},\n\nThank you for applying for the ${role} position at PulseHR. Our HR team will call you shortly to schedule a brief telephonic interview.\n\nBest regards,\nPulseHR HR Team` }
      if (toStatus === 'technical') { const iv = c.interviewer; return { kind, toStatus, to: c.email ?? '', subject: `Technical Interview Scheduled — ${role}`, body: `Hi ${c.name},\n\nCongratulations on clearing the telephonic round. Your technical interview has been scheduled with ${iv ? `${iv.name}${iv.department ? ` (${iv.department} team)` : ''}` : 'our team'}. You will be contacted with the time slot shortly.\n\nBest regards,\nPulseHR HR Team` } }
      if (toStatus === 'hr') return { kind, toStatus, to: c.email ?? '', subject: `HR Interview — Final Round for ${role}`, body: `Hi ${c.name},\n\nGreat news — you've cleared the technical round. The final HR interview will be scheduled shortly. Our team will reach out with the details.\n\nBest regards,\nPulseHR HR Team` }
      return { kind, toStatus: 'selected', to: c.email ?? '', subject: `Congratulations — Offer for ${role}`, body: `Hi ${c.name},\n\nWe're delighted to let you know you've been selected for the ${role} role at PulseHR. Our HR team will follow up shortly with your offer letter and onboarding details.\n\nWarm regards,\nPulseHR HR Team` }
    }
    if (kind === 'offer' && offer) {
      return { kind, to: c.email ?? '', subject: `Your Offer Letter — ${offer.designation || role} at PulseHR`, body: `Hi ${c.name},\n\nPlease find attached your official offer letter for the ${offer.designation || role} role.\n\nJoining Date: ${offer.joiningDate || 'TBD'}\nCTC: ${offer.ctc || 'As discussed'}\nReporting Manager: ${offer.manager || 'TBD'}\nAttachment: ${offer.fileName || 'Offer_Letter.pdf'}\n\nWelcome to PulseHR!\n\nWarm regards,\nPulseHR HR Team` }
    }
    return { kind: 'reject', to: c.email ?? '', subject: `Update on your application — ${role}`, body: `Hi ${c.name},\n\nThank you for the time you invested in interviewing with PulseHR for the ${role} role. After careful consideration, we will not be moving forward at this time. We wish you the very best in your search.\n\nBest regards,\nPulseHR HR Team` }
  }

  const dAdvanceClick = () => {
    if (!drawerCand) return
    const to = NEXT_STAGE[drawerCand.status]
    if (!to) return
    setEmailModal(buildEmail(drawerCand, 'transition', to))
  }
  const dOfferClick = () => {
    if (!drawerCand) return
    setOfferModal({ designation: drawerCand.position || '', joiningDate: '', ctc: '', manager: drawerCand.interviewer?.name || '', fileName: '', file: null })
  }
  const dRejectClick = () => setRejectModal({ rating: 5, comment: '' })

  const pickOfferFile = () => offerFileRef.current?.click()
  const onOfferFilePicked = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0]
    if (f) setOfferModal(p => p ? { ...p, file: f, fileName: f.name } : p)
  }
  const continueOffer = () => {
    if (!drawerCand || !offerModal || !offerModal.joiningDate || !offerModal.fileName) return
    setEmailModal(buildEmail(drawerCand, 'offer', undefined, offerModal))
  }

  const continueReject = () => {
    if (!drawerCand || !rejectModal || !rejectModal.comment.trim()) return
    setEmailModal(buildEmail(drawerCand, 'reject', undefined, undefined, rejectModal))
  }

  const doSend = async () => {
    if (!drawerCand || !emailModal) return
    setSending(true); setError('')
    try {
      if (emailModal.kind === 'transition') {
        await api.post(`/hr/recruitment/candidates/${drawerCand.id}/transition`, {
          to_status: emailModal.toStatus, email_to: emailModal.to, email_subject: emailModal.subject, email_body: emailModal.body,
        })
        showToast(`Email sent. Candidate moved to ${STAGES.find(s => s.id === emailModal.toStatus)?.label}.`)
      } else if (emailModal.kind === 'reject' && rejectModal) {
        await api.post(`/hr/recruitment/candidates/${drawerCand.id}/reject`, {
          rating: rejectModal.rating, comment: rejectModal.comment,
          email_to: emailModal.to, email_subject: emailModal.subject, email_body: emailModal.body,
        })
        showToast(`Rejection email sent to ${drawerCand.email}. Candidate archived.`)
        setDrawerId(null)
      } else if (emailModal.kind === 'offer' && offerModal) {
        const fd = new FormData()
        fd.append('designation', offerModal.designation)
        fd.append('joining_date', offerModal.joiningDate)
        fd.append('ctc', offerModal.ctc)
        fd.append('manager', offerModal.manager)
        fd.append('email_to', emailModal.to)
        fd.append('email_subject', emailModal.subject)
        fd.append('email_body', emailModal.body)
        if (offerModal.file) fd.append('file', offerModal.file)
        await api.postForm(`/hr/recruitment/candidates/${drawerCand.id}/offer`, fd)
        showToast(`Offer email sent to ${drawerCand.email}.`)
      }
      setEmailModal(null); setConfirmOpen(false); setRejectModal(null); setOfferModal(null)
      load()
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Failed to send')
      setConfirmOpen(false)
    } finally {
      setSending(false)
    }
  }

  const confirmDelete = async () => {
    if (!deleteId) return
    try {
      await api.delete(`/hr/recruitment/candidates/${deleteId}`)
      showToast('Candidate deleted from archive.')
    } catch {} finally {
      setDeleteId(null)
      load()
    }
  }

  if (showLoading) {
    return (
      <AppLayout title="Recruitment">
        <div className="flex items-center justify-center h-64">
          <div className="w-8 h-8 border-2 border-[#F47B35]/30 border-t-[#F47B35] rounded-full animate-spin" />
        </div>
      </AppLayout>
    )
  }

  return (
    <AppLayout title="Recruitment">
      <div className="px-4 md:px-8 py-6 h-full flex flex-col">

        <div className="flex items-center justify-between mb-5 flex-shrink-0">
          <div className="flex gap-1 p-1 rounded-xl bg-[#111827] border border-white/[0.07] w-fit">
            {([['pipeline', 'Pipeline'], ['archived', `Archived (${archived.length})`]] as const).map(([key, label]) => (
              <button key={key} onClick={() => setView(key)}
                className={`px-4 py-2 rounded-lg text-sm font-semibold transition ${view === key ? 'bg-[#F47B35] text-white shadow-[0_2px_8px_rgba(244,123,53,0.3)]' : 'text-gray-400 hover:text-white'}`}>
                {label}
              </button>
            ))}
          </div>
          <button onClick={openAdd}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#F47B35] to-[#E8561E] text-white font-bold text-sm hover:from-[#FF9A5C] hover:to-[#F47B35] transition">
            <Plus size={15} /> Add Candidate
          </button>
        </div>

        {error && <div className="mb-4 px-4 py-3 rounded-xl bg-red-500/10 border border-red-500/20 text-red-400 text-sm flex-shrink-0">{error}</div>}

        {/* Pipeline */}
        {view === 'pipeline' && (
          <div className="overflow-x-auto pb-2">
            <div className="flex gap-4 items-start" style={{ minWidth: 'max-content' }}>
              {STAGES.map(st => {
                const list = active.filter(c => c.status === st.id)
                return (
                  <div key={st.id} className="w-64 flex-shrink-0 bg-[#111827] border border-white/[0.07] rounded-2xl flex flex-col max-h-[70vh]">
                    <div className={`px-3.5 pt-3.5 pb-2.5 border-b-2 ${st.border} flex items-center justify-between flex-shrink-0`}>
                      <span className={`text-[13px] font-extrabold ${st.color}`}>{st.label}</span>
                      <span className="text-[11px] font-bold text-gray-400 bg-white/[0.04] px-2 py-0.5 rounded-full">{list.length}</span>
                    </div>
                    <div className="p-2.5 flex flex-col gap-2.5 overflow-y-auto">
                      {list.map(c => (
                        <button key={c.id} onClick={() => setDrawerId(c.id)} className="text-left bg-white/[0.04] hover:bg-white/[0.07] border border-white/[0.08] rounded-xl p-3 transition min-h-[86px]">
                          <p className="text-[13.5px] font-bold text-white">{c.name}</p>
                          <p className="text-xs text-gray-500 mt-0.5">{c.position || '—'}</p>
                          {c.interviewer && (
                            <span className="inline-block mt-2 text-[11px] font-bold text-[#F47B35] bg-[#F47B35]/10 px-2 py-0.5 rounded-md">
                              {c.interviewer.name}{c.interviewer.department ? ` · ${c.interviewer.department}` : ''}
                              {c.interview_date && ` · ${new Date(c.interview_date).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })}`}
                            </span>
                          )}
                        </button>
                      ))}
                      {list.length === 0 && <p className="text-center text-[11px] text-gray-600 py-4">No candidates</p>}
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        )}

        {/* Archived */}
        {view === 'archived' && (
          <div className="flex-1 overflow-auto">
            <div className="rounded-2xl bg-[#111827] border border-white/[0.07] overflow-hidden">
              <div className="hidden sm:grid grid-cols-[1.3fr_1.1fr_1fr_0.6fr_1.6fr_70px_60px] px-4 py-3 bg-white/[0.02] text-[10px] font-bold uppercase tracking-widest text-gray-500">
                <div>Candidate</div><div>Role</div><div>Stage at Exit</div><div>Rating</div><div>Notes</div><div>CV</div><div />
              </div>
              <div className="divide-y divide-white/[0.04]">
                {archived.map(row => (
                  <div key={row.id} className="grid grid-cols-1 sm:grid-cols-[1.3fr_1.1fr_1fr_0.6fr_1.6fr_70px_60px] gap-1 sm:gap-0 px-4 py-3.5 items-center text-sm">
                    <div className="font-bold text-white">{row.name}</div>
                    <div className="text-gray-400">{row.position || '—'}</div>
                    <div className="text-gray-400">{[...row.history].reverse().find(h => h.text.startsWith('Rejected'))?.text.match(/at (.+?) stage/)?.[1] ?? '—'}</div>
                    <div className="font-extrabold text-[#F47B35]">{row.rejection_rating ?? '—'}/10</div>
                    <div className="text-gray-500 truncate">{row.notes || '—'}</div>
                    <div>
                      {row.resume_url ? (
                        <a href={row.resume_url} target="_blank" rel="noopener noreferrer" download
                          className="flex items-center gap-1 text-[11px] font-bold text-[#F47B35] hover:text-[#FF9A5C] transition">
                          <FileText size={12} /> View <ExternalLink size={10} />
                        </a>
                      ) : (
                        <span className="text-[11px] text-gray-600">—</span>
                      )}
                    </div>
                    <button onClick={() => setDeleteId(row.id)} className="text-red-400 text-[11.5px] font-bold hover:text-red-300 justify-self-end">Delete</button>
                  </div>
                ))}
                {archived.length === 0 && <div className="py-10 text-center text-gray-600 text-sm">No archived candidates yet.</div>}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Drawer */}
      {drawerCand && (
        <>
          <div onClick={() => setDrawerId(null)} className="fixed inset-0 bg-black/60 z-40" />
          <div className="fixed top-0 right-0 bottom-0 w-full max-w-md bg-[#0d1420] border-l border-white/10 z-50 overflow-y-auto p-6">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-lg font-extrabold text-white">{drawerCand.name}</p>
                <p className="text-sm text-gray-500 mt-0.5">{drawerCand.position}</p>
              </div>
              <button onClick={() => setDrawerId(null)} className="text-gray-500 hover:text-white transition p-1"><X size={18} /></button>
            </div>

            <div className="flex flex-wrap gap-x-4 gap-y-1 mt-3.5 text-xs text-gray-400">
              {drawerCand.email && <span>{drawerCand.email}</span>}
              {drawerCand.phone && <span>{drawerCand.phone}</span>}
            </div>

            {drawerCand.resume_url && (
              <a href={drawerCand.resume_url} target="_blank" rel="noopener noreferrer" download
                className="mt-4 flex items-center justify-between bg-white/[0.04] border border-white/10 rounded-xl px-3.5 py-3 hover:border-[#F47B35]/40 transition">
                <span className="flex items-center gap-2 text-sm font-semibold text-white"><FileText size={14} /> Resume</span>
                <span className="text-[11px] font-bold text-[#F47B35] flex items-center gap-1">View / Download <ExternalLink size={11} /></span>
              </a>
            )}

            {/* Stepper */}
            <div className="mt-6 flex items-center">
              {STAGES.map((st, i) => {
                const idx = STAGES.findIndex(s => s.id === drawerCand.status)
                const done = i < idx, cur = i === idx
                return (
                  <div key={st.id} className="flex items-center flex-1 last:flex-none">
                    <div className={`w-6 h-6 rounded-full flex-shrink-0 flex items-center justify-center text-[11px] font-extrabold ${
                      done ? 'bg-green-500 text-[#0a0f1c]' : cur ? `${st.bar} text-[#0a0f1c]` : 'bg-white/[0.07] text-gray-600 border border-white/10'
                    }`}>
                      {done ? <Check size={12} /> : i + 1}
                    </div>
                    {i < STAGES.length - 1 && <div className={`flex-1 h-0.5 mx-0.5 ${i < idx ? 'bg-green-500' : 'bg-white/10'}`} />}
                  </div>
                )
              })}
            </div>
            <div className="flex justify-between mt-1.5">
              {STAGES.map(st => <span key={st.id} className="text-[9px] font-bold text-gray-600 w-12 text-center">{st.short}</span>)}
            </div>

            {/* Interviewer */}
            {drawerCand.status === 'telephonic' && (
              <div className="mt-5 bg-white/[0.03] border border-white/10 rounded-xl p-3.5">
                <p className="text-[11.5px] font-bold text-white mb-2">Assign Technical Interviewer</p>
                {drawerCand.interviewer && (
                  <p className="text-[11px] text-gray-400 mb-2">
                    Currently <span className="text-[#F47B35] font-bold">{drawerCand.interviewer.name}</span>
                    {drawerCand.interview_date && <> — interview on <span className="text-white font-semibold">{new Date(drawerCand.interview_date).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}</span></>}
                    . <button onClick={clearInterviewer} disabled={interviewerBusy} className="text-red-400 hover:text-red-300 underline">Clear</button>
                  </p>
                )}
                <select value={interviewerPickId} onChange={e => setInterviewerPickId(e.target.value)} disabled={interviewerBusy}
                  className="w-full bg-[#0d1420] border border-white/[0.12] rounded-lg px-3 py-2 text-sm text-white outline-none focus:border-[#F47B35]/60 [color-scheme:dark] mb-2">
                  <option value="">Select from respective team…</option>
                  {employees.map(e => <option key={e.id} value={e.id}>{e.first_name} {e.last_name}{e.department ? ` — ${e.department}` : ''}</option>)}
                </select>
                <label className="block text-[10px] font-bold text-gray-500 mb-1">Interview Date</label>
                <input type="date" value={interviewerPickDate} onChange={e => setInterviewerPickDate(e.target.value)} disabled={interviewerBusy}
                  className="w-full bg-[#0d1420] border border-white/[0.12] rounded-lg px-3 py-2 text-sm text-white outline-none focus:border-[#F47B35]/60 [color-scheme:dark] mb-2.5" />
                <button onClick={submitInterviewer} disabled={interviewerBusy || !interviewerPickId || !interviewerPickDate}
                  className="w-full py-2 rounded-lg bg-[#F47B35] text-white text-xs font-bold disabled:opacity-40 hover:bg-[#FF9A5C] transition">
                  {interviewerBusy ? 'Assigning…' : 'Assign & Email Interviewer'}
                </button>
              </div>
            )}
            {drawerCand.interviewer && drawerCand.status !== 'telephonic' && (
              <p className="mt-4 text-xs text-gray-400">
                Technical Interviewer: <span className="text-[#F47B35] font-bold">{drawerCand.interviewer.name}{drawerCand.interviewer.department ? ` (${drawerCand.interviewer.department})` : ''}</span>
                {drawerCand.interview_date && <> — {new Date(drawerCand.interview_date).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}</>}
              </p>
            )}

            {/* History */}
            <div className="mt-6">
              <p className="text-[11.5px] font-bold text-white mb-2">History</p>
              <div className="space-y-0">
                {[...drawerCand.history].reverse().map(h => (
                  <div key={h.id} className="py-2.5 border-t border-white/[0.06] flex justify-between gap-3">
                    <span className="text-[12.5px] text-gray-300">{h.text}</span>
                    <span className="text-[10.5px] text-gray-600 whitespace-nowrap">{h.created_at ? new Date(h.created_at).toLocaleDateString('en-IN') : ''}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Actions */}
            <div className="mt-6 flex flex-col gap-2.5">
              {NEXT_STAGE[drawerCand.status] && !(drawerCand.status === 'telephonic' && !drawerCand.interviewer) && (
                <button onClick={dAdvanceClick} className="text-center bg-[#F47B35] text-white font-extrabold text-[13.5px] py-3 rounded-xl hover:bg-[#FF9A5C] transition flex items-center justify-center gap-1.5">
                  {ADVANCE_LABEL[drawerCand.status]} <ChevronRight size={14} />
                </button>
              )}
              {drawerCand.status === 'selected' && (
                <button onClick={dOfferClick} className="text-center bg-green-500/15 border border-green-500 text-green-400 font-extrabold text-[13.5px] py-3 rounded-xl hover:bg-green-500/25 transition">
                  {drawerCand.offer_letter_released ? 'Resend Offer Letter' : 'Send Offer Letter'}
                </button>
              )}
              {drawerCand.status !== 'selected' && (
                <button onClick={dRejectClick} className="text-center border border-red-800 text-red-300 font-bold text-[13px] py-3 rounded-xl hover:bg-red-500/10 transition">
                  Reject Candidate
                </button>
              )}
            </div>
          </div>
        </>
      )}

      {/* Add Candidate modal */}
      {addOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl bg-[#111827] border border-[#F47B35]/30 shadow-2xl">
            <div className="flex items-center justify-between px-6 py-4 border-b border-white/[0.07]">
              <h3 className="font-bold text-white">Add Candidate</h3>
              <button onClick={() => setAddOpen(false)} className="text-gray-500 hover:text-white transition"><X size={18} /></button>
            </div>
            <div className="p-6 space-y-3">
              <input placeholder="Full name" value={addForm.name} onChange={e => setAddForm(p => ({ ...p, name: e.target.value }))}
                className="w-full bg-white/[0.04] border border-white/[0.12] rounded-xl px-3.5 py-2.5 text-sm text-white placeholder-gray-600 outline-none focus:border-[#F47B35]/60" />
              <input placeholder="Position applied for" value={addForm.role} onChange={e => setAddForm(p => ({ ...p, role: e.target.value }))}
                className="w-full bg-white/[0.04] border border-white/[0.12] rounded-xl px-3.5 py-2.5 text-sm text-white placeholder-gray-600 outline-none focus:border-[#F47B35]/60" />
              <input placeholder="Email" value={addForm.email} onChange={e => setAddForm(p => ({ ...p, email: e.target.value }))}
                className="w-full bg-white/[0.04] border border-white/[0.12] rounded-xl px-3.5 py-2.5 text-sm text-white placeholder-gray-600 outline-none focus:border-[#F47B35]/60" />
              <input placeholder="Phone" value={addForm.phone} onChange={e => setAddForm(p => ({ ...p, phone: e.target.value }))}
                className="w-full bg-white/[0.04] border border-white/[0.12] rounded-xl px-3.5 py-2.5 text-sm text-white placeholder-gray-600 outline-none focus:border-[#F47B35]/60" />
              <button onClick={pickCv} className="w-full border border-dashed border-white/20 rounded-xl p-4 text-center hover:border-[#F47B35]/40 transition">
                <p className="text-[13px] font-bold text-gray-300">{addForm.cvFileName || 'Click to attach CV'}</p>
                <p className="text-[11px] text-gray-600 mt-0.5">PDF, JPG, or PNG</p>
              </button>
              <input ref={cvInputRef} type="file" accept=".pdf,.jpg,.jpeg,.png" className="hidden" onChange={onCvPicked} />
            </div>
            <div className="flex gap-2 px-6 pb-6">
              <button onClick={() => setAddOpen(false)} className="flex-1 py-2.5 rounded-xl border border-white/10 text-gray-400 text-sm font-bold hover:text-white transition">Cancel</button>
              <button onClick={submitAdd} disabled={addSubmitting || !addForm.name.trim() || !addForm.role.trim() || !addForm.email.trim()}
                className="flex-1 py-2.5 rounded-xl bg-gradient-to-r from-[#F47B35] to-[#E8561E] text-white font-bold text-sm disabled:opacity-40 transition">
                {addSubmitting ? 'Adding…' : 'Add Candidate'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Reject modal */}
      {rejectModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
          <div className="w-full max-w-sm rounded-2xl bg-[#111827] border border-[#F47B35]/30 shadow-2xl p-6">
            <h3 className="font-bold text-white mb-1">Reject Candidate</h3>
            <p className="text-xs text-gray-500 mb-4">Rate the candidate and leave a note for future reference. This will archive them.</p>
            <p className="text-[12.5px] font-bold text-white mb-2">Rating: {rejectModal.rating} / 10</p>
            <input type="range" min={1} max={10} value={rejectModal.rating} onChange={e => setRejectModal(p => p ? { ...p, rating: Number(e.target.value) } : p)} className="w-full mb-4" />
            <textarea rows={3} placeholder="Reason / interview notes (required)" value={rejectModal.comment}
              onChange={e => setRejectModal(p => p ? { ...p, comment: e.target.value } : p)}
              className="w-full bg-white/[0.04] border border-white/[0.12] rounded-xl px-3.5 py-2.5 text-sm text-white placeholder-gray-600 outline-none focus:border-[#F47B35]/60 resize-none" />
            <div className="flex gap-2 mt-4">
              <button onClick={() => setRejectModal(null)} className="flex-1 py-2.5 rounded-xl border border-white/10 text-gray-400 text-sm font-bold hover:text-white transition">Cancel</button>
              <button onClick={continueReject} disabled={!rejectModal.comment.trim()} className="flex-1 py-2.5 rounded-xl bg-red-900 text-red-100 font-bold text-sm disabled:opacity-40 transition">Continue</button>
            </div>
          </div>
        </div>
      )}

      {/* Offer modal */}
      {offerModal && drawerCand && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl bg-[#111827] border border-[#F47B35]/30 shadow-2xl max-h-[88vh] overflow-y-auto">
            <div className="p-6">
              <h3 className="font-bold text-white">Offer Details — {drawerCand.name}</h3>
              <p className="text-xs text-gray-500 mt-1 mb-4">Fill in the offer letter and joining details before sending.</p>
              <div className="space-y-3">
                <div>
                  <label className="block text-[10.5px] font-bold text-gray-500 mb-1">DESIGNATION</label>
                  <input value={offerModal.designation} onChange={e => setOfferModal(p => p ? { ...p, designation: e.target.value } : p)}
                    className="w-full bg-white/[0.04] border border-white/[0.12] rounded-xl px-3.5 py-2.5 text-sm text-white outline-none focus:border-[#F47B35]/60" />
                </div>
                <div>
                  <label className="block text-[10.5px] font-bold text-gray-500 mb-1">JOINING DATE</label>
                  <input type="date" value={offerModal.joiningDate} onChange={e => setOfferModal(p => p ? { ...p, joiningDate: e.target.value } : p)}
                    className="w-full bg-white/[0.04] border border-white/[0.12] rounded-xl px-3.5 py-2.5 text-sm text-white outline-none focus:border-[#F47B35]/60 [color-scheme:dark]" />
                </div>
                <div>
                  <label className="block text-[10.5px] font-bold text-gray-500 mb-1">CTC / PACKAGE</label>
                  <input placeholder="e.g. ₹12,00,000 per annum" value={offerModal.ctc} onChange={e => setOfferModal(p => p ? { ...p, ctc: e.target.value } : p)}
                    className="w-full bg-white/[0.04] border border-white/[0.12] rounded-xl px-3.5 py-2.5 text-sm text-white placeholder-gray-600 outline-none focus:border-[#F47B35]/60" />
                </div>
                <div>
                  <label className="block text-[10.5px] font-bold text-gray-500 mb-1">REPORTING MANAGER</label>
                  <input value={offerModal.manager} onChange={e => setOfferModal(p => p ? { ...p, manager: e.target.value } : p)}
                    className="w-full bg-white/[0.04] border border-white/[0.12] rounded-xl px-3.5 py-2.5 text-sm text-white outline-none focus:border-[#F47B35]/60" />
                </div>
                <button onClick={pickOfferFile} className="w-full border border-dashed border-white/20 rounded-xl p-4 text-center hover:border-[#F47B35]/40 transition">
                  <p className="text-[13px] font-bold text-gray-300">{offerModal.fileName || 'Click to attach signed offer letter'}</p>
                  <p className="text-[11px] text-gray-600 mt-0.5">PDF, JPG, or PNG</p>
                </button>
                <input ref={offerFileRef} type="file" accept=".pdf,.jpg,.jpeg,.png" className="hidden" onChange={onOfferFilePicked} />
              </div>
              <div className="flex gap-2 mt-5">
                <button onClick={() => setOfferModal(null)} className="flex-1 py-2.5 rounded-xl border border-white/10 text-gray-400 text-sm font-bold hover:text-white transition">Cancel</button>
                <button onClick={continueOffer} disabled={!offerModal.joiningDate || !offerModal.fileName}
                  className="flex-1 py-2.5 rounded-xl bg-green-600 text-white font-bold text-sm disabled:opacity-40 transition">Continue to Send</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Email preview modal */}
      {emailModal && !confirmOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
          <div className="w-full max-w-lg rounded-2xl bg-[#111827] border border-[#F47B35]/30 shadow-2xl p-6">
            <h3 className="font-bold text-white">Notification Email</h3>
            <p className="text-xs text-gray-500 mt-1 mb-4">Review before sending. This is the only send action for this step.</p>
            <label className="block text-[10.5px] font-bold text-gray-500 mb-1">TO</label>
            <input value={emailModal.to} onChange={e => setEmailModal(p => p ? { ...p, to: e.target.value } : p)}
              className="w-full mb-3 bg-white/[0.04] border border-white/[0.12] rounded-xl px-3.5 py-2.5 text-sm text-white outline-none focus:border-[#F47B35]/60" />
            <label className="block text-[10.5px] font-bold text-gray-500 mb-1">SUBJECT</label>
            <input value={emailModal.subject} onChange={e => setEmailModal(p => p ? { ...p, subject: e.target.value } : p)}
              className="w-full mb-3 bg-white/[0.04] border border-white/[0.12] rounded-xl px-3.5 py-2.5 text-sm text-white outline-none focus:border-[#F47B35]/60" />
            <label className="block text-[10.5px] font-bold text-gray-500 mb-1">MESSAGE</label>
            <textarea rows={7} value={emailModal.body} onChange={e => setEmailModal(p => p ? { ...p, body: e.target.value } : p)}
              className="w-full bg-white/[0.04] border border-white/[0.12] rounded-xl px-3.5 py-2.5 text-[12.5px] text-white outline-none focus:border-[#F47B35]/60 resize-y whitespace-pre-wrap" />
            <div className="flex gap-2 mt-4">
              <button onClick={() => setEmailModal(null)} className="flex-1 py-2.5 rounded-xl border border-white/10 text-gray-400 text-sm font-bold hover:text-white transition">Cancel</button>
              <button onClick={() => setConfirmOpen(true)} disabled={!emailModal.to.trim()}
                className="flex-1 py-2.5 rounded-xl bg-gradient-to-r from-[#F47B35] to-[#E8561E] text-white font-bold text-sm disabled:opacity-40 transition">Send</button>
            </div>
          </div>
        </div>
      )}

      {/* Confirm send modal */}
      {confirmOpen && emailModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm">
          <div className="w-full max-w-xs rounded-2xl bg-[#111827] border border-white/10 shadow-2xl p-6 text-center">
            <div className="w-11 h-11 rounded-full bg-[#F47B35]/15 flex items-center justify-center mx-auto mb-3 text-[#F47B35] text-lg">!</div>
            <p className="font-bold text-white mb-1.5">Send this email now?</p>
            <p className="text-[12.5px] text-gray-500 mb-5">To: {emailModal.to}</p>
            <div className="flex gap-2">
              <button onClick={() => setConfirmOpen(false)} className="flex-1 py-2.5 rounded-xl border border-white/10 text-gray-400 text-sm font-bold hover:text-white transition">Back</button>
              <button onClick={doSend} disabled={sending}
                className="flex-1 py-2.5 rounded-xl bg-gradient-to-r from-[#F47B35] to-[#E8561E] text-white font-bold text-sm disabled:opacity-40 transition">
                {sending ? 'Sending…' : 'Confirm & Send'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete confirm modal */}
      {deleteId !== null && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm">
          <div className="w-full max-w-xs rounded-2xl bg-[#111827] border border-white/10 shadow-2xl p-6 text-center">
            <p className="font-bold text-white mb-1.5">Delete this candidate?</p>
            <p className="text-[12.5px] text-gray-500 mb-5">{cand(deleteId)?.name} will be permanently removed from the archive.</p>
            <div className="flex gap-2">
              <button onClick={() => setDeleteId(null)} className="flex-1 py-2.5 rounded-xl border border-white/10 text-gray-400 text-sm font-bold hover:text-white transition">Cancel</button>
              <button onClick={confirmDelete} className="flex-1 py-2.5 rounded-xl bg-red-900 text-red-100 font-bold text-sm transition">Delete</button>
            </div>
          </div>
        </div>
      )}

      {toast && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 bg-[#141b2c] border border-green-700 text-green-200 px-5 py-3 rounded-xl text-sm font-bold z-50 shadow-2xl">
          {toast}
        </div>
      )}
    </AppLayout>
  )
}
