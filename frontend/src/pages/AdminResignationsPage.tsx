import { useState, useEffect } from 'react'
import AppLayout from '../components/AppLayout'
import { api } from '../utils/api'
import { CheckCircle2, XCircle } from 'lucide-react'
import { useDelayedLoading } from '../hooks/useDelayedLoading'

interface ResignationRow {
  id: number
  employee_name: string
  employee_email: string
  employee_role: string
  raised_by_name: string
  raised_by_role: string
  reason: string | null
  notice_days: number
  submitted_at: string | null
  hr_approved_at: string | null
}

export default function AdminResignationsPage() {
  const [rows, setRows] = useState<ResignationRow[]>([])
  const [loading, setLoading] = useState(true)
  const [acting, setActing] = useState<number | null>(null)

  const load = () => {
    setLoading(true)
    api.get<ResignationRow[]>('/resignation/admin-queue')
      .then(setRows)
      .catch(() => {})
      .finally(() => setLoading(false))
  }

  useEffect(() => { load() }, [])

  const act = async (id: number, action: 'admin-approve' | 'admin-reject') => {
    if (action === 'admin-approve' && !confirm('Approve this resignation? The employee will be moved to notice period.')) return
    if (action === 'admin-reject' && !confirm('Reject this resignation request?')) return
    setActing(id)
    try {
      await api.post(`/resignation/${id}/${action}`)
      load()
    } catch {}
    setActing(null)
  }

  const showLoading = useDelayedLoading(loading)

  return (
    <AppLayout title="Resignation Approvals">
      <div className="max-w-4xl mx-auto px-4 md:px-8 py-6">

        <p className="mb-5 px-4 py-3 rounded-xl bg-blue-500/10 border border-blue-500/20 text-blue-400 text-xs">
          Requests that already cleared HR review (regular employees) or were raised directly by HR (Project Managers). Approving here starts the notice period.
        </p>

        <div className="rounded-2xl bg-[#111827] border border-white/[0.07] overflow-hidden">
          {showLoading ? (
            <div className="flex items-center justify-center py-16">
              <div className="w-6 h-6 border-2 border-[#F47B35]/30 border-t-[#F47B35] rounded-full animate-spin" />
            </div>
          ) : rows.length === 0 ? (
            <div className="text-center py-16 text-gray-600 text-sm">No requests awaiting Admin approval</div>
          ) : (
            <div className="divide-y divide-white/[0.04]">
              {rows.map(r => (
                <div key={r.id} className="p-5 flex flex-col sm:flex-row sm:items-start gap-4">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className="font-semibold text-white">{r.employee_name}</p>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full border text-gray-400 bg-white/5 border-white/10 capitalize">
                        {r.employee_role?.replace('_', ' ')}
                      </span>
                    </div>
                    <p className="text-[10px] text-gray-500 mt-0.5">{r.employee_email}</p>
                    <p className="text-[10px] text-gray-500 mt-0.5">
                      Raised by <span className="text-gray-300">{r.raised_by_name}</span>
                      {r.hr_approved_at && <span className="text-green-400"> · HR approved {new Date(r.hr_approved_at).toLocaleDateString('en-IN')}</span>}
                    </p>
                    <div className="flex flex-wrap gap-4 mt-3 text-xs">
                      <div>
                        <p className="text-gray-600 text-[10px] uppercase tracking-widest">Notice Period</p>
                        <p className="text-white font-semibold">{r.notice_days} days</p>
                      </div>
                      {r.submitted_at && (
                        <div>
                          <p className="text-gray-600 text-[10px] uppercase tracking-widest">Submitted</p>
                          <p className="text-gray-400">{new Date(r.submitted_at).toLocaleDateString('en-IN')}</p>
                        </div>
                      )}
                    </div>
                    {r.reason && <p className="text-xs text-gray-500 mt-2 italic">"{r.reason}"</p>}
                  </div>
                  <div className="flex gap-2 flex-shrink-0">
                    <button
                      disabled={acting === r.id}
                      onClick={() => act(r.id, 'admin-approve')}
                      className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-green-500/10 border border-green-500/20 text-green-400 text-xs font-bold hover:bg-green-500/20 transition disabled:opacity-50">
                      <CheckCircle2 size={13} /> Approve
                    </button>
                    <button
                      disabled={acting === r.id}
                      onClick={() => act(r.id, 'admin-reject')}
                      className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-red-500/10 border border-red-500/20 text-red-400 text-xs font-bold hover:bg-red-500/20 transition disabled:opacity-50">
                      <XCircle size={13} /> Reject
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </AppLayout>
  )
}
