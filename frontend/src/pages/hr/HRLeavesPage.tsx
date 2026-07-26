import { useState, useEffect } from 'react'
import AppLayout from '../../components/AppLayout'
import { api } from '../../utils/api'
import { CheckCircle2, XCircle, ChevronDown, FileText, ExternalLink, RefreshCw, Clock } from 'lucide-react'
import { useDelayedLoading } from '../../hooks/useDelayedLoading'

interface LeaveRecord {
  id: number
  user_id: number
  employee_name: string
  employee_email: string
  leave_type: string
  start_date: string
  end_date: string
  reason: string | null
  document_url: string | null
  status: string
  days: number
}

interface EmployeeLeaveBalance {
  user_id: number
  employee_name: string
  department: string | null
  year: number
  casual_total: number
  casual_used: number
  casual_remaining: number
  sick_total: number
  sick_used: number
  sick_remaining: number
  paid_total: number
  paid_used: number
  paid_remaining: number
  comp_off_total: number
  comp_off_used: number
  comp_off_remaining: number
}

interface CompOffRequest {
  id: number
  user_id: number
  employee_name: string
  employee_email: string
  worked_date: string
  status: string
  created_at: string | null
}

interface CarryForwardResult {
  year: number
  source_year: number
  employees_checked: number
  balances_created: number
  balances_already_existed: number
  total_days_carried_forward: number
  details: { user_id: number; employee_name: string; days_carried_forward: number }[]
}

const STATUS_STYLES: Record<string, string> = {
  pending: 'text-yellow-400 bg-yellow-500/10 border-yellow-500/20',
  approved: 'text-green-400 bg-green-500/10 border-green-500/20',
  rejected: 'text-red-400 bg-red-500/10 border-red-500/20',
}

interface HRLeavesPageProps {
  // Admin's final-approval view reuses this page but only has access to the
  // /hr/leaves* routes (not leave-balances/comp-off-requests, which stay
  // HR-only) — hide the tabs it can't actually use.
  requestsOnly?: boolean
}

export default function HRLeavesPage({ requestsOnly = false }: HRLeavesPageProps = {}) {
  const [tab, setTab] = useState<'requests' | 'balances' | 'comp_off'>('requests')

  // Leave requests state
  const [leaves, setLeaves] = useState<LeaveRecord[]>([])
  const [loadingLeaves, setLoadingLeaves] = useState(true)
  const [filter, setFilter] = useState('pending')
  const [acting, setActing] = useState<number | null>(null)

  // Comp Off requests state
  const [compOffRequests, setCompOffRequests] = useState<CompOffRequest[]>([])
  const [loadingCompOff, setLoadingCompOff] = useState(false)
  const [compOffFilter, setCompOffFilter] = useState('pending')
  const [actingCompOff, setActingCompOff] = useState<number | null>(null)

  // Leave balances state
  const [balances, setBalances] = useState<EmployeeLeaveBalance[]>([])
  const [loadingBalances, setLoadingBalances] = useState(false)
  const [carryingForward, setCarryingForward] = useState(false)
  const [carryForwardResult, setCarryForwardResult] = useState<CarryForwardResult | null>(null)
  const [carryForwardError, setCarryForwardError] = useState('')

  const loadLeaves = (s: string) => {
    setLoadingLeaves(true)
    const p = s ? `?status=${s}` : ''
    api.get<LeaveRecord[]>(`/hr/leaves${p}`)
      .then(setLeaves)
      .catch(() => {})
      .finally(() => setLoadingLeaves(false))
  }

  const loadBalances = () => {
    setLoadingBalances(true)
    api.get<EmployeeLeaveBalance[]>('/hr/leave-balances')
      .then(setBalances)
      .catch(() => {})
      .finally(() => setLoadingBalances(false))
  }

  const loadCompOffRequests = (s: string) => {
    setLoadingCompOff(true)
    const p = s ? `?status=${s}` : ''
    api.get<CompOffRequest[]>(`/hr/comp-off-requests${p}`)
      .then(setCompOffRequests)
      .catch(() => {})
      .finally(() => setLoadingCompOff(false))
  }

  const runCarryForward = async () => {
    setCarryingForward(true)
    setCarryForwardError('')
    setCarryForwardResult(null)
    try {
      const result = await api.post<CarryForwardResult>('/hr/leave-balances/carry-forward')
      setCarryForwardResult(result)
      loadBalances()
    } catch (e: unknown) {
      setCarryForwardError(e instanceof Error ? e.message : 'Failed to carry forward leave balances')
    } finally {
      setCarryingForward(false)
    }
  }

  useEffect(() => { loadLeaves(filter) }, [filter])

  useEffect(() => {
    if (tab === 'balances' && balances.length === 0) loadBalances()
  }, [tab])

  useEffect(() => { if (tab === 'comp_off') loadCompOffRequests(compOffFilter) }, [tab, compOffFilter])

  const act = async (id: number, action: 'approve' | 'reject') => {
    setActing(id)
    try {
      await api.post(`/hr/leaves/${id}/${action}`)
      loadLeaves(filter)
    } catch {}
    setActing(null)
  }

  const actCompOff = async (id: number, action: 'approve' | 'reject') => {
    setActingCompOff(id)
    try {
      await api.post(`/hr/comp-off-requests/${id}/${action}`)
      loadCompOffRequests(compOffFilter)
      if (action === 'approve') loadBalances()
    } catch {}
    setActingCompOff(null)
  }

  const showLoadingLeaves = useDelayedLoading(loadingLeaves)
  const showLoadingBalances = useDelayedLoading(loadingBalances)
  const showLoadingCompOff = useDelayedLoading(loadingCompOff)

  return (
    <AppLayout title="Leave Approval">
      <div className="max-w-5xl mx-auto px-4 md:px-8 py-6">

        {/* Tab switcher */}
        <div className="flex gap-1 p-1 rounded-xl bg-[#111827] border border-white/[0.07] w-fit mb-5">
          {(requestsOnly
            ? ([['requests', 'Leave Requests']] as const)
            : ([['requests', 'Leave Requests'], ['balances', 'Leave Balances'], ['comp_off', 'Comp Off Requests']] as const)
          ).map(([key, label]) => (
            <button
              key={key}
              onClick={() => setTab(key)}
              className={`px-4 py-2 rounded-lg text-sm font-semibold transition ${
                tab === key
                  ? 'bg-[#F47B35] text-white shadow-[0_2px_8px_rgba(244,123,53,0.3)]'
                  : 'text-gray-400 hover:text-white'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {/* ── Leave Requests tab ── */}
        {tab === 'requests' && (
          <>
            <div className="flex items-center gap-3 mb-5">
              <div className="relative">
                <select value={filter} onChange={e => setFilter(e.target.value)}
                  className="pl-3 pr-8 py-2.5 rounded-xl bg-[#111827] border border-white/[0.07] text-sm text-white outline-none focus:border-[#F47B35]/60 appearance-none [color-scheme:dark]">
                  <option value="">All</option>
                  <option value="pending">Pending</option>
                  <option value="approved">Approved</option>
                  <option value="rejected">Rejected</option>
                </select>
                <ChevronDown size={13} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-500 pointer-events-none" />
              </div>
              <span className="text-xs text-gray-500">{leaves.length} record{leaves.length !== 1 ? 's' : ''}</span>
            </div>

            <div className="rounded-2xl bg-[#111827] border border-white/[0.07] overflow-hidden">
              {showLoadingLeaves ? (
                <div className="flex items-center justify-center py-16">
                  <div className="w-6 h-6 border-2 border-[#F47B35]/30 border-t-[#F47B35] rounded-full animate-spin" />
                </div>
              ) : leaves.length === 0 ? (
                <div className="text-center py-16 text-gray-600 text-sm">No leave requests</div>
              ) : (
                <div className="divide-y divide-white/[0.04]">
                  {leaves.map(lv => (
                    <div key={lv.id} className="p-4 flex flex-col sm:flex-row sm:items-center gap-3">
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <p className="font-semibold text-white">{lv.employee_name}</p>
                          <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border capitalize ${STATUS_STYLES[lv.status] ?? ''}`}>
                            {lv.status}
                          </span>
                        </div>
                        <p className="text-[10px] text-gray-500 mt-0.5">{lv.employee_email}</p>
                        <div className="flex flex-wrap gap-3 mt-2 text-xs text-gray-400">
                          <span className="capitalize font-semibold text-white/70">{lv.leave_type.replace('_', ' ')}</span>
                          <span>{lv.start_date} → {lv.end_date}</span>
                          <span className="text-[#F47B35]">{lv.days} day{lv.days !== 1 ? 's' : ''}</span>
                        </div>
                        {lv.reason && <p className="text-xs text-gray-500 mt-1 italic">"{lv.reason}"</p>}
                        {lv.document_url && (
                          <a
                            href={lv.document_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 mt-1 text-[10px] font-semibold text-blue-400 hover:text-blue-300 transition"
                          >
                            <FileText size={11} /> View Medical Document <ExternalLink size={10} />
                          </a>
                        )}
                      </div>
                      {lv.status === 'pending' && (
                        <div className="flex gap-2 flex-shrink-0">
                          <button
                            disabled={acting === lv.id}
                            onClick={() => act(lv.id, 'approve')}
                            className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-green-500/10 border border-green-500/20 text-green-400 text-xs font-bold hover:bg-green-500/20 transition disabled:opacity-50">
                            <CheckCircle2 size={13} /> Approve
                          </button>
                          <button
                            disabled={acting === lv.id}
                            onClick={() => act(lv.id, 'reject')}
                            className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-red-500/10 border border-red-500/20 text-red-400 text-xs font-bold hover:bg-red-500/20 transition disabled:opacity-50">
                            <XCircle size={13} /> Reject
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </>
        )}

        {/* ── Leave Balances tab ── */}
        {tab === 'balances' && (
          <>
            <div className="flex items-center justify-between mb-5 gap-3 flex-wrap">
              <span className="text-xs text-gray-500">{balances.length} employee{balances.length !== 1 ? 's' : ''}</span>
              <div className="flex items-center gap-3">
                <button
                  onClick={runCarryForward}
                  disabled={carryingForward}
                  className="flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-lg border border-[#F47B35]/30 text-[#F47B35] hover:bg-[#F47B35]/10 transition disabled:opacity-50"
                >
                  <RefreshCw size={12} className={carryingForward ? 'animate-spin' : ''} />
                  {carryingForward ? 'Carrying forward…' : 'Carry Forward Earned Leave'}
                </button>
                <button
                  onClick={loadBalances}
                  className="text-xs text-gray-500 hover:text-[#F47B35] transition"
                >
                  Refresh
                </button>
              </div>
            </div>

            {carryForwardError && (
              <div className="mb-4 px-4 py-3 rounded-xl bg-red-500/10 border border-red-500/20 text-red-400 text-xs">
                {carryForwardError}
              </div>
            )}

            {carryForwardResult && (
              <div className="mb-4 px-4 py-3 rounded-xl bg-green-500/10 border border-green-500/20 text-xs space-y-1">
                <p className="text-green-400 font-semibold">
                  Carry-forward for {carryForwardResult.year} (from {carryForwardResult.source_year}) complete.
                </p>
                <p className="text-gray-400">
                  {carryForwardResult.employees_checked} employee{carryForwardResult.employees_checked !== 1 ? 's' : ''} checked ·{' '}
                  {carryForwardResult.balances_created} new balance{carryForwardResult.balances_created !== 1 ? 's' : ''} created ·{' '}
                  {carryForwardResult.balances_already_existed} already existed (skipped) ·{' '}
                  <span className="text-green-400 font-semibold">{carryForwardResult.total_days_carried_forward} day(s) carried forward</span>
                </p>
                {carryForwardResult.details.length > 0 && (
                  <ul className="mt-1.5 space-y-0.5">
                    {carryForwardResult.details.map(d => (
                      <li key={d.user_id} className="text-gray-500">
                        {d.employee_name}: <span className="text-gray-300">{d.days_carried_forward} day(s)</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}

            <div className="rounded-2xl bg-[#111827] border border-white/[0.07] overflow-hidden">
              {showLoadingBalances ? (
                <div className="flex items-center justify-center py-16">
                  <div className="w-6 h-6 border-2 border-[#F47B35]/30 border-t-[#F47B35] rounded-full animate-spin" />
                </div>
              ) : balances.length === 0 ? (
                <div className="text-center py-16 text-gray-600 text-sm">No balance data</div>
              ) : (
                <>
                  {/* Table header */}
                  <div className="hidden sm:grid grid-cols-[1fr_100px_100px_100px_100px] gap-2 px-4 py-2.5 border-b border-white/[0.07] text-[10px] font-bold uppercase tracking-widest text-gray-600">
                    <div>Employee</div>
                    <div className="text-center">Casual</div>
                    <div className="text-center">Sick</div>
                    <div className="text-center">Paid/Earned</div>
                    <div className="text-center">Comp Off</div>
                  </div>

                  <div className="divide-y divide-white/[0.04]">
                    {balances.map(b => (
                      <div key={b.user_id} className="px-4 py-3 flex flex-col sm:grid sm:grid-cols-[1fr_100px_100px_100px_100px] gap-2 sm:items-center">
                        <div>
                          <p className="text-sm font-semibold text-white">{b.employee_name}</p>
                          {b.department && <p className="text-[10px] text-gray-500">{b.department}</p>}
                        </div>

                        {/* Mobile labels */}
                        <div className="flex gap-4 sm:contents">
                          <div className="text-center sm:text-center">
                            <p className="text-[10px] text-gray-600 sm:hidden">Casual</p>
                            <p className="text-sm font-bold text-white">{b.casual_remaining}</p>
                            <p className="text-[10px] text-gray-500">/ {b.casual_total}</p>
                          </div>
                          <div className="text-center sm:text-center">
                            <p className="text-[10px] text-gray-600 sm:hidden">Sick</p>
                            <p className="text-sm font-bold text-white">{b.sick_remaining}</p>
                            <p className="text-[10px] text-gray-500">/ {b.sick_total}</p>
                          </div>
                          <div className="text-center sm:text-center">
                            <p className="text-[10px] text-gray-600 sm:hidden">Paid/Earned</p>
                            {b.paid_total === 0 ? (
                              <p className="text-[10px] text-gray-600 italic">Not yet</p>
                            ) : (
                              <>
                                <p className="text-sm font-bold text-white">{b.paid_remaining}</p>
                                <p className="text-[10px] text-gray-500">/ {b.paid_total}</p>
                              </>
                            )}
                          </div>
                          <div className="text-center sm:text-center">
                            <p className="text-[10px] text-gray-600 sm:hidden">Comp Off</p>
                            {(b.comp_off_total ?? 0) === 0 ? (
                              <p className="text-[10px] text-gray-600 italic">None</p>
                            ) : (
                              <>
                                <p className="text-sm font-bold text-white">{b.comp_off_remaining}</p>
                                <p className="text-[10px] text-gray-500">/ {b.comp_off_total}</p>
                              </>
                            )}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </>
              )}
            </div>
          </>
        )}

        {/* ── Comp Off Requests tab ── */}
        {tab === 'comp_off' && (
          <>
            <div className="flex items-center gap-3 mb-5">
              <div className="relative">
                <select value={compOffFilter} onChange={e => setCompOffFilter(e.target.value)}
                  className="pl-3 pr-8 py-2.5 rounded-xl bg-[#111827] border border-white/[0.07] text-sm text-white outline-none focus:border-[#F47B35]/60 appearance-none [color-scheme:dark]">
                  <option value="">All</option>
                  <option value="pending">Pending</option>
                  <option value="approved">Approved</option>
                  <option value="rejected">Rejected</option>
                </select>
                <ChevronDown size={13} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-500 pointer-events-none" />
              </div>
              <span className="text-xs text-gray-500">{compOffRequests.length} record{compOffRequests.length !== 1 ? 's' : ''}</span>
            </div>

            <p className="mb-4 px-4 py-3 rounded-xl bg-blue-500/10 border border-blue-500/20 text-blue-400 text-xs">
              Auto-raised whenever an employee punches in on a Saturday or Sunday. Approving credits one Comp Off day to their balance.
            </p>

            <div className="rounded-2xl bg-[#111827] border border-white/[0.07] overflow-hidden">
              {showLoadingCompOff ? (
                <div className="flex items-center justify-center py-16">
                  <div className="w-6 h-6 border-2 border-[#F47B35]/30 border-t-[#F47B35] rounded-full animate-spin" />
                </div>
              ) : compOffRequests.length === 0 ? (
                <div className="text-center py-16 text-gray-600 text-sm">No Comp Off requests</div>
              ) : (
                <div className="divide-y divide-white/[0.04]">
                  {compOffRequests.map(req => (
                    <div key={req.id} className="p-4 flex flex-col sm:flex-row sm:items-center gap-3">
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <p className="font-semibold text-white">{req.employee_name}</p>
                          <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border capitalize ${STATUS_STYLES[req.status] ?? ''}`}>
                            {req.status}
                          </span>
                        </div>
                        <p className="text-[10px] text-gray-500 mt-0.5">{req.employee_email}</p>
                        <div className="flex flex-wrap gap-3 mt-2 text-xs text-gray-400">
                          <span className="flex items-center gap-1 text-white/70 font-semibold">
                            <Clock size={11} /> Worked {new Date(req.worked_date).toLocaleDateString('en-IN', { weekday: 'long', day: '2-digit', month: 'short', year: 'numeric' })}
                          </span>
                        </div>
                      </div>
                      {req.status === 'pending' && (
                        <div className="flex gap-2 flex-shrink-0">
                          <button
                            disabled={actingCompOff === req.id}
                            onClick={() => actCompOff(req.id, 'approve')}
                            className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-green-500/10 border border-green-500/20 text-green-400 text-xs font-bold hover:bg-green-500/20 transition disabled:opacity-50">
                            <CheckCircle2 size={13} /> Approve
                          </button>
                          <button
                            disabled={actingCompOff === req.id}
                            onClick={() => actCompOff(req.id, 'reject')}
                            className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-red-500/10 border border-red-500/20 text-red-400 text-xs font-bold hover:bg-red-500/20 transition disabled:opacity-50">
                            <XCircle size={13} /> Reject
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </>
        )}

      </div>
    </AppLayout>
  )
}
