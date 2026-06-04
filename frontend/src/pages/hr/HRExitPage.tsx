import { useState, useEffect } from 'react'
import AppLayout from '../../components/AppLayout'
import { api } from '../../utils/api'
import { XCircle, CheckCircle2 } from 'lucide-react'
import { useDelayedLoading } from '../../hooks/useDelayedLoading'

interface ResignationRow {
  id: number
  employee_name: string
  employee_email: string
  status: string
  reason: string | null
  notice_days: number
  submitted_at: string | null
  accepted_at: string | null
  notice_end_date: string | null
  account_status: string
}

const STATUS_STYLES: Record<string, string> = {
  pending: 'text-yellow-400 bg-yellow-500/10 border-yellow-500/20',
  accepted: 'text-blue-400 bg-blue-500/10 border-blue-500/20',
  rejected: 'text-red-400 bg-red-500/10 border-red-500/20',
  withdrawn: 'text-gray-400 bg-white/5 border-white/10',
}

export default function HRExitPage() {
  const [rows, setRows] = useState<ResignationRow[]>([])
  const [loading, setLoading] = useState(true)
  const [rejecting, setRejecting] = useState<number | null>(null)
  const [accepting, setAccepting] = useState<number | null>(null)

  const load = () => {
    setLoading(true)
    api.get<ResignationRow[]>('/hr/exit')
      .then(setRows)
      .catch(() => {})
      .finally(() => setLoading(false))
  }

  useEffect(() => { load() }, [])

  const accept = async (id: number) => {
    if (!confirm('Accept this resignation? The employee will be notified and moved to notice period.')) return
    setAccepting(id)
    try {
      await api.post(`/hr/exit/${id}/accept`)
      load()
    } catch {}
    setAccepting(null)
  }

  const reject = async (id: number) => {
    if (!confirm('Reject this resignation? The employee account will be set back to active.')) return
    setRejecting(id)
    try {
      await api.post(`/hr/exit/${id}/reject`)
      load()
    } catch {}
    setRejecting(null)
  }

  const showLoading = useDelayedLoading(loading)
  return (
    <AppLayout title="Exit Formality">
      <div className="max-w-5xl mx-auto px-4 md:px-8 py-6">

        <div className="rounded-2xl bg-[#111827] border border-white/[0.07] overflow-hidden">
          {showLoading ? (
            <div className="flex items-center justify-center py-16">
              <div className="w-6 h-6 border-2 border-[#F47B35]/30 border-t-[#F47B35] rounded-full animate-spin" />
            </div>
          ) : rows.length === 0 ? (
            <div className="text-center py-16 text-gray-600 text-sm">No resignation records</div>
          ) : (
            <div className="divide-y divide-white/[0.04]">
              {rows.map(r => (
                <div key={r.id} className="p-5 flex flex-col sm:flex-row sm:items-start gap-4">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className="font-semibold text-white">{r.employee_name}</p>
                      <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border capitalize ${STATUS_STYLES[r.status] ?? ''}`}>
                        {r.status}
                      </span>
                      <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border capitalize ${
                        r.account_status === 'notice_period' ? 'text-orange-400 bg-orange-500/10 border-orange-500/20' : 'text-gray-400 bg-white/5 border-white/10'
                      }`}>
                        {r.account_status?.replace('_', ' ')}
                      </span>
                    </div>
                    <p className="text-[10px] text-gray-500 mt-0.5">{r.employee_email}</p>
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
                      {r.notice_end_date && (
                        <div>
                          <p className="text-gray-600 text-[10px] uppercase tracking-widest">Last Day</p>
                          <p className="text-[#F47B35] font-semibold">{r.notice_end_date}</p>
                        </div>
                      )}
                    </div>
                    {r.reason && <p className="text-xs text-gray-500 mt-2 italic">"{r.reason}"</p>}
                  </div>
                  <div className="flex gap-2 flex-shrink-0">
                    {r.status === 'pending' && (
                      <button
                        disabled={accepting === r.id}
                        onClick={() => accept(r.id)}
                        className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-green-500/10 border border-green-500/20 text-green-400 text-xs font-bold hover:bg-green-500/20 transition disabled:opacity-50">
                        <CheckCircle2 size={13} /> {accepting === r.id ? 'Approving…' : 'Approve'}
                      </button>
                    )}
                    {(r.status === 'pending' || r.status === 'accepted') && (
                      <button
                        disabled={rejecting === r.id}
                        onClick={() => reject(r.id)}
                        className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-red-500/10 border border-red-500/20 text-red-400 text-xs font-bold hover:bg-red-500/20 transition disabled:opacity-50">
                        <XCircle size={13} /> {rejecting === r.id ? 'Rejecting…' : 'Reject'}
                      </button>
                    )}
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
