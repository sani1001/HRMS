import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import AppLayout from '../../components/AppLayout'
import { api } from '../../utils/api'
import { Search, Edit2, PauseCircle, PlayCircle, X, ChevronDown } from 'lucide-react'
import { useDelayedLoading } from '../../hooks/useDelayedLoading'
import { useAuth } from '../../context/AuthContext'

interface Employee {
  id: number
  employee_id: string | null
  email: string
  first_name: string
  last_name: string
  role: string
  is_active: boolean
  account_status: string
  created_at: string
  department: string | null
  designation: string | null
  phone: string | null
  photo_url: string | null
  date_of_birth: string | null
  date_of_joining: string | null
  work_location: string | null
}

const ROLES = ['employee', 'intern', 'hr', 'project_manager', 'it_manager', 'product_owner', 'director']
const HR_ASSIGNABLE_ROLES = ['employee', 'intern']
const DEPTS = ['Engineering', 'HR', 'Finance', 'Sales', 'Optometry', 'Marketing']
const WORK_LOCATIONS = [
  { value: 'bangalore', label: 'Bangalore' },
  { value: 'kolkata', label: 'Kolkata' },
]

const STATUS_STYLES: Record<string, string> = {
  active: 'text-green-400 bg-green-500/10 border-green-500/20',
  on_hold: 'text-red-400 bg-red-500/10 border-red-500/20',
  notice_period: 'text-yellow-400 bg-yellow-500/10 border-yellow-500/20',
}

export default function HREmployeesPage() {
  const navigate = useNavigate()
  const { isAdmin, isProductOwner } = useAuth()
  const canEditEmployeeId = isAdmin || isProductOwner
  const [employees, setEmployees] = useState<Employee[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [filterRole, setFilterRole] = useState('')
  const [filterStatus, setFilterStatus] = useState('')
  const [editEmp, setEditEmp] = useState<Employee | null>(null)
  const [editForm, setEditForm] = useState({ employee_id: '', first_name: '', last_name: '', role: '', department: '', designation: '', phone: '', date_of_joining: '', gender: '', work_location: '' })
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const load = () => {
    setLoading(true)
    const params = new URLSearchParams()
    if (search) params.set('search', search)
    if (filterRole) params.set('role', filterRole)
    if (filterStatus) params.set('status', filterStatus)
    api.get<Employee[]>(`/hr/employees?${params}`)
      .then(setEmployees)
      .catch(() => {})
      .finally(() => setLoading(false))
  }

  useEffect(() => { load() }, [search, filterRole, filterStatus])

  const openEdit = (e: Employee) => {
    setEditEmp(e)
    setEditForm({
      employee_id: e.employee_id ?? '',
      first_name: e.first_name,
      last_name: e.last_name,
      role: e.role,
      department: e.department ?? '',
      designation: e.designation ?? '',
      phone: e.phone ?? '',
      date_of_joining: e.date_of_joining ?? '',
      gender: (e as Employee & { gender?: string }).gender ?? '',
      work_location: e.work_location ?? '',
    })
    setError('')
  }

  const saveEdit = async () => {
    if (!editEmp) return
    setSaving(true)
    try {
      await api.patch(`/hr/employees/${editEmp.id}`, {
        ...(canEditEmployeeId ? { employee_id: editForm.employee_id || null } : {}),
        first_name: editForm.first_name,
        last_name: editForm.last_name,
        role: editForm.role,
        department: editForm.department || null,
        designation: editForm.designation || null,
        phone: editForm.phone || null,
        date_of_joining: editForm.date_of_joining || null,
        gender: editForm.gender || null,
        work_location: editForm.work_location || null,
      })
      setEditEmp(null)
      load()
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Failed to save')
    } finally {
      setSaving(false)
    }
  }

  const toggleHold = async (emp: Employee) => {
    try {
      await api.post(`/hr/employees/${emp.id}/toggle-hold`)
      load()
    } catch {}
  }

  const initials = (e: Employee) =>
    `${e.first_name[0] ?? ''}${e.last_name[0] ?? ''}`.toUpperCase()

  const showLoading = useDelayedLoading(loading)
  return (
    <AppLayout title="Employee Management">
      <div className="max-w-7xl mx-auto px-4 md:px-8 py-6">

        {/* Filters */}
        <div className="flex flex-wrap gap-3 mb-5">
          <div className="relative flex-1 min-w-48">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500" />
            <input
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Search name or email..."
              className="w-full pl-8 pr-3 py-2.5 rounded-xl bg-[#111827] border border-white/[0.07] text-sm text-white placeholder-gray-600 outline-none focus:border-[#F47B35]/60"
            />
          </div>
          <div className="relative">
            <select value={filterRole} onChange={e => setFilterRole(e.target.value)}
              className="pl-3 pr-8 py-2.5 rounded-xl bg-[#111827] border border-white/[0.07] text-sm text-white outline-none focus:border-[#F47B35]/60 appearance-none [color-scheme:dark]">
              <option value="">All Roles</option>
              {ROLES.map(r => <option key={r} value={r}>{r}</option>)}
            </select>
            <ChevronDown size={13} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-500 pointer-events-none" />
          </div>
          <div className="relative">
            <select value={filterStatus} onChange={e => setFilterStatus(e.target.value)}
              className="pl-3 pr-8 py-2.5 rounded-xl bg-[#111827] border border-white/[0.07] text-sm text-white outline-none focus:border-[#F47B35]/60 appearance-none [color-scheme:dark]">
              <option value="">All Status</option>
              <option value="active">Active</option>
              <option value="on_hold">On Hold</option>
              <option value="notice_period">Notice Period</option>
            </select>
            <ChevronDown size={13} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-500 pointer-events-none" />
          </div>
        </div>

        {/* Table */}
        <div className="rounded-2xl bg-[#111827] border border-white/[0.07] overflow-hidden">
          {showLoading ? (
            <div className="flex items-center justify-center py-16">
              <div className="w-6 h-6 border-2 border-[#F47B35]/30 border-t-[#F47B35] rounded-full animate-spin" />
            </div>
          ) : employees.length === 0 ? (
            <div className="text-center py-16 text-gray-600 text-sm">No employees found</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-white/[0.07]">
                    {['Employee ID', 'Employee', 'Role', 'Department', 'Location', 'Status', 'Joined', 'Actions'].map(h => (
                      <th key={h} className="text-left px-4 py-3 text-[10px] font-bold tracking-widest uppercase text-gray-500">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {employees.map(emp => (
                    <tr key={emp.id} className="border-b border-white/[0.04] hover:bg-white/[0.02] transition">
                      <td className="px-4 py-3 text-gray-400 font-mono text-xs">{emp.employee_id ?? '—'}</td>
                      <td className="px-4 py-3">
                        <button
                          onClick={() => navigate(`/hr/employees/${emp.id}`)}
                          className="flex items-center gap-2.5 group text-left"
                        >
                          {emp.photo_url ? (
                            <img src={emp.photo_url} alt="" className="w-8 h-8 rounded-full object-cover flex-shrink-0" />
                          ) : (
                            <div className="w-8 h-8 rounded-full bg-gradient-to-br from-[#F47B35] to-[#E8561E] flex items-center justify-center text-xs font-bold text-white flex-shrink-0">
                              {initials(emp)}
                            </div>
                          )}
                          <div>
                            <p className="font-semibold text-white group-hover:text-[#F47B35] transition">{emp.first_name} {emp.last_name}</p>
                            <p className="text-[10px] text-gray-500">{emp.email}</p>
                          </div>
                        </button>
                      </td>
                      <td className="px-4 py-3 text-gray-400 capitalize">{emp.role.replace('_', ' ')}</td>
                      <td className="px-4 py-3 text-gray-400">{emp.department ?? '—'}</td>
                      <td className="px-4 py-3 text-gray-400 capitalize">{emp.work_location ?? '—'}</td>
                      <td className="px-4 py-3">
                        <span className={`text-[10px] font-bold px-2.5 py-1 rounded-full border capitalize ${STATUS_STYLES[emp.account_status] ?? 'text-gray-400 bg-white/5 border-white/10'}`}>
                          {emp.account_status.replace('_', ' ')}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-gray-500 text-xs">
                        {emp.date_of_joining ? new Date(emp.date_of_joining).toLocaleDateString('en-IN') : '—'}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-1.5">
                          <button onClick={() => openEdit(emp)}
                            className="p-1.5 rounded-lg hover:bg-white/[0.07] text-gray-400 hover:text-white transition" title="Edit">
                            <Edit2 size={13} />
                          </button>
                          <button onClick={() => toggleHold(emp)}
                            className={`p-1.5 rounded-lg transition ${emp.account_status === 'on_hold'
                              ? 'hover:bg-green-500/10 text-green-400'
                              : 'hover:bg-red-500/10 text-gray-400 hover:text-red-400'
                            }`}
                            title={emp.account_status === 'on_hold' ? 'Activate' : 'Place on Hold'}>
                            {emp.account_status === 'on_hold' ? <PlayCircle size={13} /> : <PauseCircle size={13} />}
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

        {/* Edit Modal */}
        {editEmp && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
            <div className="w-full max-w-lg rounded-2xl bg-[#111827] border border-[#F47B35]/30 shadow-2xl">
              <div className="flex items-center justify-between px-6 py-4 border-b border-white/[0.07]">
                <h3 className="font-bold text-white">Edit Employee</h3>
                <button onClick={() => setEditEmp(null)} className="text-gray-500 hover:text-white transition"><X size={18} /></button>
              </div>
              <div className="p-6 space-y-3">
                <div>
                  <label className="block text-[10px] font-bold tracking-widest uppercase text-gray-500 mb-1.5">Employee ID</label>
                  {canEditEmployeeId ? (
                    <input
                      value={editForm.employee_id}
                      onChange={e => setEditForm(p => ({ ...p, employee_id: e.target.value.toUpperCase() }))}
                      placeholder="e.g. PLS001"
                      className="w-full bg-white/[0.04] border border-white/[0.12] rounded-xl px-3 py-2 text-sm text-white font-mono outline-none focus:border-[#F47B35]/60"
                    />
                  ) : (
                    <div className="w-full bg-white/[0.02] border border-white/[0.07] rounded-xl px-3 py-2 text-sm text-gray-500 flex items-center justify-between cursor-not-allowed">
                      <span className="font-mono">{editEmp!.employee_id ?? '—'}</span>
                      <span className="text-[10px] text-gray-600 bg-white/[0.04] px-2 py-0.5 rounded-full">Managed by Admin</span>
                    </div>
                  )}
                </div>
                <div className="grid grid-cols-2 gap-3">
                  {[
                    { label: 'First Name', key: 'first_name' },
                    { label: 'Last Name', key: 'last_name' },
                    { label: 'Designation', key: 'designation' },
                    { label: 'Phone', key: 'phone' },
                  ].map(f => (
                    <div key={f.key}>
                      <label className="block text-[10px] font-bold tracking-widest uppercase text-gray-500 mb-1.5">{f.label}</label>
                      <input
                        value={editForm[f.key as keyof typeof editForm]}
                        onChange={e => setEditForm(p => ({ ...p, [f.key]: e.target.value }))}
                        className="w-full bg-white/[0.04] border border-white/[0.12] rounded-xl px-3 py-2 text-sm text-white outline-none focus:border-[#F47B35]/60"
                      />
                    </div>
                  ))}
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[10px] font-bold tracking-widest uppercase text-gray-500 mb-1.5">Role</label>
                    {HR_ASSIGNABLE_ROLES.includes(editEmp!.role) ? (
                      <select value={editForm.role} onChange={e => setEditForm(p => ({ ...p, role: e.target.value }))}
                        className="w-full bg-white/[0.04] border border-white/[0.12] rounded-xl px-3 py-2 text-sm text-white outline-none focus:border-[#F47B35]/60 [color-scheme:dark]">
                        {HR_ASSIGNABLE_ROLES.map(r => <option key={r} value={r}>{r}</option>)}
                      </select>
                    ) : (
                      <div className="w-full bg-white/[0.02] border border-white/[0.07] rounded-xl px-3 py-2 text-sm text-gray-500 flex items-center justify-between cursor-not-allowed">
                        <span className="capitalize">{editEmp!.role.replace(/_/g, ' ')}</span>
                        <span className="text-[10px] text-gray-600 bg-white/[0.04] px-2 py-0.5 rounded-full">Managed by Admin</span>
                      </div>
                    )}
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold tracking-widests uppercase text-gray-500 mb-1.5">Department</label>
                    <select value={editForm.department} onChange={e => setEditForm(p => ({ ...p, department: e.target.value }))}
                      className="w-full bg-white/[0.04] border border-white/[0.12] rounded-xl px-3 py-2 text-sm text-white outline-none focus:border-[#F47B35]/60 [color-scheme:dark]">
                      <option value="">— None —</option>
                      {DEPTS.map(d => <option key={d} value={d}>{d}</option>)}
                    </select>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[10px] font-bold tracking-widests uppercase text-gray-500 mb-1.5">Gender</label>
                    <select value={editForm.gender} onChange={e => setEditForm(p => ({ ...p, gender: e.target.value }))}
                      className="w-full bg-white/[0.04] border border-white/[0.12] rounded-xl px-3 py-2 text-sm text-white outline-none focus:border-[#F47B35]/60 [color-scheme:dark]">
                      <option value="">— Not set —</option>
                      <option value="male">Male</option>
                      <option value="female">Female</option>
                      <option value="other">Other</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold tracking-widests uppercase text-gray-500 mb-1.5">
                      Work Location <span className="text-gray-600 normal-case font-normal">(holiday calendar)</span>
                    </label>
                    <select value={editForm.work_location} onChange={e => setEditForm(p => ({ ...p, work_location: e.target.value }))}
                      className="w-full bg-white/[0.04] border border-white/[0.12] rounded-xl px-3 py-2 text-sm text-white outline-none focus:border-[#F47B35]/60 [color-scheme:dark]">
                      <option value="">— Not set —</option>
                      {WORK_LOCATIONS.map(l => <option key={l.value} value={l.value}>{l.label}</option>)}
                    </select>
                  </div>
                </div>
                <div>
                  <label className="block text-[10px] font-bold tracking-widests uppercase text-gray-500 mb-1.5">
                    Joining Date <span className="text-gray-600 normal-case font-normal">(used for earned leave eligibility)</span>
                  </label>
                  <input
                    type="date"
                    value={editForm.date_of_joining}
                    onChange={e => setEditForm(p => ({ ...p, date_of_joining: e.target.value }))}
                    className="w-full bg-white/[0.04] border border-white/[0.12] rounded-xl px-3 py-2 text-sm text-white outline-none focus:border-[#F47B35]/60 [color-scheme:dark]"
                  />
                  <p className="text-[10px] text-gray-600 mt-1">Earned leave activates after 6 months from this date.</p>
                </div>
                {error && <p className="text-red-400 text-xs">{error}</p>}
                <div className="flex gap-2 pt-1">
                  <button onClick={saveEdit} disabled={saving}
                    className="flex-1 py-2.5 rounded-xl bg-gradient-to-r from-[#F47B35] to-[#E8561E] text-white font-bold text-sm disabled:opacity-50 transition hover:from-[#FF9A5C] hover:to-[#F47B35]">
                    {saving ? 'Saving…' : 'Save Changes'}
                  </button>
                  <button onClick={() => setEditEmp(null)}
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
