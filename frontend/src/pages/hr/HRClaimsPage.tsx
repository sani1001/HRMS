import { useState, useEffect } from 'react'
import AppLayout from '../../components/AppLayout'
import { api } from '../../utils/api'
import { ExternalLink, ChevronDown } from 'lucide-react'
import { useDelayedLoading } from '../../hooks/useDelayedLoading'

interface Claim {
  id: number
  employee_name: string
  employee_email: string
  claim_type: string
  amount: number
  claim_date: string
  description: string | null
  bill_url: string | null
  status: string
  submitted_at: string | null
}

const STATUS_OPTIONS = [
  { value: 'submitted', label: 'Submitted', color: 'text-yellow-400 bg-yellow-500/10 border-yellow-500/20' },
  { value: 'manager_approved', label: 'Mgr Approved', color: 'text-blue-400 bg-blue-500/10 border-blue-500/20' },
  { value: 'finance_approved', label: 'Finance OK', color: 'text-purple-400 bg-purple-500/10 border-purple-500/20' },
  { value: 'paid', label: 'Paid', color: 'text-green-400 bg-green-500/10 border-green-500/20' },
  { value: 'rejected', label: 'Rejected', color: 'text-red-400 bg-red-500/10 border-red-500/20' },
]

function statusColor(s: string) {
  return STATUS_OPTIONS.find(o => o.value === s)?.color ?? 'text-gray-400 bg-white/5 border-white/10'
}
function statusLabel(s: string) {
  return STATUS_OPTIONS.find(o => o.value === s)?.label ?? s
}

export default function HRClaimsPage() {
  const [claims, setClaims] = useState<Claim[]>([])
  const [loading, setLoading] = useState(true)
  const [filter, setFilter] = useState('submitted')
  const [updating, setUpdating] = useState<number | null>(null)

  const load = (s: string) => {
    setLoading(true)
    api.get<Claim[]>(`/hr/claims${s ? `?status=${s}` : ''}`)
      .then(setClaims)
      .catch(() => {})
      .finally(() => setLoading(false))
  }

  useEffect(() => { load(filter) }, [filter])

  const updateStatus = async (id: number, status: string) => {
    setUpdating(id)
    try {
      await api.patch(`/hr/claims/${id}/status`, { status })
      load(filter)
    } catch {}
    setUpdating(null)
  }

  const NEXT: Record<string, string[]> = {
    submitted: ['manager_approved', 'rejected'],
    manager_approved: ['finance_approved', 'rejected'],
    finance_approved: ['paid', 'rejected'],
    paid: [],
    rejected: [],
  }

  const showLoading = useDelayedLoading(loading)
  return (
    <AppLayout title="Claims Management">
      <div className="max-w-5xl mx-auto px-4 md:px-8 py-6">

        <div className="flex items-center gap-3 mb-5">
          <div className="relative">
            <select value={filter} onChange={e => setFilter(e.target.value)}
              className="pl-3 pr-8 py-2.5 rounded-xl bg-[#111827] border border-white/[0.07] text-sm text-white outline-none focus:border-[#F47B35]/60 appearance-none [color-scheme:dark]">
              <option value="">All</option>
              {STATUS_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
            <ChevronDown size={13} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-500 pointer-events-none" />
          </div>
          <span className="text-xs text-gray-500">{claims.length} claim{claims.length !== 1 ? 's' : ''}</span>
        </div>

        <div className="rounded-2xl bg-[#111827] border border-white/[0.07] overflow-hidden">
          {showLoading ? (
            <div className="flex items-center justify-center py-16">
              <div className="w-6 h-6 border-2 border-[#F47B35]/30 border-t-[#F47B35] rounded-full animate-spin" />
            </div>
          ) : claims.length === 0 ? (
            <div className="text-center py-16 text-gray-600 text-sm">No claims found</div>
          ) : (
            <div className="divide-y divide-white/[0.04]">
              {claims.map(c => (
                <div key={c.id} className="p-4 flex flex-col sm:flex-row sm:items-start gap-3">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className="font-semibold text-white">{c.employee_name}</p>
                      <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${statusColor(c.status)}`}>
                        {statusLabel(c.status)}
                      </span>
                    </div>
                    <p className="text-[10px] text-gray-500 mt-0.5">{c.employee_email}</p>
                    <div className="flex flex-wrap gap-3 mt-2 text-xs">
                      <span className="font-semibold text-white/70 capitalize">{c.claim_type.replace(/_/g, ' ')}</span>
                      <span className="text-[#F47B35] font-bold">₹{c.amount.toLocaleString('en-IN')}</span>
                      <span className="text-gray-500">{c.claim_date}</span>
                    </div>
                    {c.description && <p className="text-xs text-gray-500 mt-1 italic">"{c.description}"</p>}
                    {c.bill_url && (
                      <a href={c.bill_url} target="_blank" rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-[10px] text-[#F47B35] hover:text-[#FF9A5C] mt-1.5 transition">
                        <ExternalLink size={10} /> View Bill
                      </a>
                    )}
                  </div>
                  {NEXT[c.status] && NEXT[c.status].length > 0 && (
                    <div className="flex gap-2 flex-shrink-0 flex-wrap">
                      {NEXT[c.status].map(next => (
                        <button
                          key={next}
                          disabled={updating === c.id}
                          onClick={() => updateStatus(c.id, next)}
                          className={`px-3 py-1.5 rounded-lg text-xs font-bold transition disabled:opacity-50 border ${
                            next === 'rejected'
                              ? 'bg-red-500/10 border-red-500/20 text-red-400 hover:bg-red-500/20'
                              : 'bg-green-500/10 border-green-500/20 text-green-400 hover:bg-green-500/20'
                          }`}>
                          {statusLabel(next)}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </AppLayout>
  )
}
