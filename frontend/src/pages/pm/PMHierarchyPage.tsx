import { useState, useEffect } from 'react'
import AppLayout from '../../components/AppLayout'
import { api } from '../../utils/api'
import { Save, Check, GitBranch, ChevronDown } from 'lucide-react'
import { useDelayedLoading } from '../../hooks/useDelayedLoading'

interface EmpRow {
  id: number
  name: string
  role: string
  designation: string | null
  department: string | null
  photo_url: string | null
  manager_id: number | null
}

function initials(name: string) {
  return name.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2)
}

function roleLabel(role: string) {
  return role.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase())
}

export default function PMHierarchyPage() {
  const [employees, setEmployees] = useState<EmpRow[]>([])
  const [localManagers, setLocalManagers] = useState<Record<number, number | null>>({})
  const [saving, setSaving] = useState<number | null>(null)
  const [saved, setSaved] = useState<Set<number>>(new Set())
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    api.get<EmpRow[]>('/pm/hierarchy/employees')
      .then(data => {
        setEmployees(data)
        const init: Record<number, number | null> = {}
        data.forEach(e => { init[e.id] = e.manager_id })
        setLocalManagers(init)
      })
      .catch(() => setError('Failed to load employees'))
      .finally(() => setLoading(false))
  }, [])

  const showLoading = useDelayedLoading(loading)

  const handleSave = async (empId: number) => {
    setSaving(empId); setError('')
    try {
      await api.put(`/pm/employees/${empId}/set-manager`, { manager_id: localManagers[empId] ?? null })
      setEmployees(prev => prev.map(e => e.id === empId ? { ...e, manager_id: localManagers[empId] ?? null } : e))
      setSaved(prev => new Set([...prev, empId]))
      setTimeout(() => setSaved(prev => { const s = new Set(prev); s.delete(empId); return s }), 2500)
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Failed to save')
    } finally { setSaving(null) }
  }

  const hasChanged = (empId: number) => localManagers[empId] !== employees.find(e => e.id === empId)?.manager_id

  if (loading) {
    return (
      <AppLayout title="Team Hierarchy">
        <div className="flex items-center justify-center h-64">
          {showLoading && <div className="w-8 h-8 border-2 border-[#F47B35]/30 border-t-[#F47B35] rounded-full animate-spin" />}
        </div>
      </AppLayout>
    )
  }

  return (
    <AppLayout title="Team Hierarchy">
      <div className="max-w-4xl mx-auto px-4 md:px-8 py-6">

        <div className="flex items-start gap-3 mb-6">
          <div className="w-10 h-10 rounded-xl bg-[#F47B35]/15 border border-[#F47B35]/30 flex items-center justify-center flex-shrink-0">
            <GitBranch size={18} className="text-[#F47B35]" />
          </div>
          <div>
            <h2 className="text-base font-bold text-white">Manage Reporting Hierarchy</h2>
            <p className="text-xs text-gray-500 mt-0.5">Set the direct reporting manager for each team member. This controls leave approval routing and the org chart each employee sees.</p>
          </div>
        </div>

        {error && (
          <div className="mb-4 px-4 py-3 rounded-xl bg-red-500/10 border border-red-500/20 text-red-400 text-sm">{error}</div>
        )}

        <div className="rounded-2xl bg-[#111827] border border-white/[0.07] overflow-hidden">
          <div className="grid grid-cols-[1fr_1fr_auto] gap-0 text-[10px] font-bold text-gray-600 uppercase tracking-widest px-5 py-3 border-b border-white/[0.07]">
            <span>Employee</span>
            <span>Reports To</span>
            <span className="w-20 text-right">Action</span>
          </div>

          <div className="divide-y divide-white/[0.04]">
            {employees.map(emp => {
              const isSaving = saving === emp.id
              const isSaved = saved.has(emp.id)
              const changed = hasChanged(emp.id)
              const currentManagerName = employees.find(e => e.id === localManagers[emp.id])?.name

              return (
                <div key={emp.id} className="grid grid-cols-[1fr_1fr_auto] items-center gap-4 px-5 py-3.5 hover:bg-white/[0.02] transition">
                  {/* Employee */}
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-[#F47B35] to-[#E8561E] flex items-center justify-center text-xs font-bold text-white flex-shrink-0">
                      {emp.photo_url
                        ? <img src={emp.photo_url} alt={emp.name} className="w-8 h-8 rounded-lg object-cover" />
                        : initials(emp.name)
                      }
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-white truncate">{emp.name}</p>
                      <p className="text-[10px] text-gray-500 truncate">
                        {emp.designation || roleLabel(emp.role)}
                        {emp.department ? ` · ${emp.department}` : ''}
                      </p>
                    </div>
                  </div>

                  {/* Manager dropdown */}
                  <div className="relative">
                    <select
                      value={localManagers[emp.id] ?? ''}
                      onChange={e => {
                        const val = e.target.value
                        setLocalManagers(prev => ({ ...prev, [emp.id]: val ? Number(val) : null }))
                      }}
                      className="w-full appearance-none bg-white/[0.04] border border-white/[0.10] rounded-xl pl-3 pr-8 py-2 text-sm text-white outline-none focus:border-[#F47B35]/50 transition [color-scheme:dark] cursor-pointer"
                    >
                      <option value="">— No manager —</option>
                      {employees
                        .filter(e => e.id !== emp.id)
                        .map(e => (
                          <option key={e.id} value={e.id}>
                            {e.name}{e.designation ? ` (${e.designation})` : ''}
                          </option>
                        ))}
                    </select>
                    <ChevronDown size={13} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-500 pointer-events-none" />
                    {currentManagerName && !changed && (
                      <p className="text-[9px] text-gray-600 mt-0.5 px-1 truncate">{currentManagerName}</p>
                    )}
                  </div>

                  {/* Save button */}
                  <div className="w-20 flex justify-end">
                    {isSaved ? (
                      <span className="flex items-center gap-1 text-green-400 text-xs font-semibold">
                        <Check size={13} /> Saved
                      </span>
                    ) : (
                      <button
                        onClick={() => handleSave(emp.id)}
                        disabled={isSaving || !changed}
                        className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#F47B35]/15 border border-[#F47B35]/25 text-[#F47B35] text-xs font-bold hover:bg-[#F47B35]/25 transition disabled:opacity-30 disabled:cursor-not-allowed"
                      >
                        {isSaving ? <div className="w-3 h-3 border border-[#F47B35]/40 border-t-[#F47B35] rounded-full animate-spin" /> : <Save size={12} />}
                        Save
                      </button>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        </div>

        <p className="text-[10px] text-gray-600 mt-3 text-center">
          Changes take effect immediately. Employees will see updated hierarchy on their dashboard.
        </p>
      </div>
    </AppLayout>
  )
}
