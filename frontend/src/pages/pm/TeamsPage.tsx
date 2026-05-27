import { useState, useEffect } from 'react'
import { Plus, Users, X, Edit2, Trash2, UserMinus, UserPlus, ChevronDown, ChevronUp } from 'lucide-react'
import AppLayout from '../../components/AppLayout'
import { api } from '../../utils/api'

interface Member { id: number; name: string; role: string }
interface Team {
  id: number
  name: string
  description: string | null
  team_lead_id: number | null
  team_lead_name: string | null
  members: Member[]
  member_count: number
}
interface Employee { id: number; name: string; role: string }

const EMPTY_FORM = { name: '', description: '', team_lead_id: '' }

export default function TeamsPage() {
  const [teams, setTeams] = useState<Team[]>([])
  const [employees, setEmployees] = useState<Employee[]>([])
  const [showModal, setShowModal] = useState(false)
  const [editTeam, setEditTeam] = useState<Team | null>(null)
  const [form, setForm] = useState(EMPTY_FORM)
  const [expanded, setExpanded] = useState<number | null>(null)
  const [addMemberTeam, setAddMemberTeam] = useState<number | null>(null)
  const [selectedUser, setSelectedUser] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')

  const load = () => {
    api.get<Team[]>('/pm/teams').then(setTeams).catch(() => {})
    api.get<Employee[]>('/pm/employees').then(setEmployees).catch(() => {})
  }
  useEffect(() => { load() }, [])

  const openCreate = () => { setEditTeam(null); setForm(EMPTY_FORM); setError(''); setShowModal(true) }
  const openEdit = (t: Team) => {
    setEditTeam(t)
    setForm({ name: t.name, description: t.description ?? '', team_lead_id: t.team_lead_id ? String(t.team_lead_id) : '' })
    setError('')
    setShowModal(true)
  }

  const handleSubmit = async () => {
    if (!form.name.trim()) { setError('Team name is required'); return }
    setSubmitting(true)
    try {
      const payload = { name: form.name.trim(), description: form.description || null, team_lead_id: form.team_lead_id ? Number(form.team_lead_id) : null }
      if (editTeam) {
        await api.patch(`/pm/teams/${editTeam.id}`, payload)
      } else {
        await api.post('/pm/teams', payload)
      }
      setShowModal(false)
      load()
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Failed to save')
    } finally {
      setSubmitting(false)
    }
  }

  const handleDelete = async (id: number) => {
    if (!confirm('Delete this team?')) return
    await api.delete(`/pm/teams/${id}`).catch(() => {})
    load()
  }

  const handleAddMember = async (teamId: number) => {
    if (!selectedUser) return
    await api.post(`/pm/teams/${teamId}/members/${selectedUser}`, {}).catch(() => {})
    setSelectedUser('')
    setAddMemberTeam(null)
    load()
  }

  const handleRemoveMember = async (teamId: number, userId: number) => {
    await api.delete(`/pm/teams/${teamId}/members/${userId}`).catch(() => {})
    load()
  }

  return (
    <AppLayout title="Teams">
      <div className="max-w-5xl mx-auto px-4 md:px-8 py-6">

        <div className="flex items-center justify-between mb-5">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#F47B35]/10 border border-[#F47B35]/20 flex items-center justify-center">
              <Users size={18} className="text-[#F47B35]" />
            </div>
            <div>
              <p className="text-white font-bold">{teams.length} Teams</p>
              <p className="text-[10px] text-gray-500">{teams.reduce((s, t) => s + t.member_count, 0)} total members</p>
            </div>
          </div>
          <button onClick={openCreate}
            className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#F47B35] to-[#E8561E] text-white font-bold text-sm hover:from-[#FF9A5C] hover:to-[#F47B35] transition">
            <Plus size={16} /> New Team
          </button>
        </div>

        <div className="space-y-3">
          {teams.length === 0 && (
            <div className="text-center py-16 text-gray-600">
              <Users size={40} className="mx-auto mb-3 opacity-30" />
              <p className="text-sm">No teams created yet</p>
            </div>
          )}
          {teams.map(team => (
            <div key={team.id} className="rounded-2xl bg-[#111827] border border-white/[0.07] overflow-hidden">
              <div className="flex items-center gap-3 p-4 cursor-pointer" onClick={() => setExpanded(expanded === team.id ? null : team.id)}>
                <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#F47B35]/20 to-[#E8561E]/10 border border-[#F47B35]/20 flex items-center justify-center flex-shrink-0">
                  <span className="text-[#F47B35] font-bold text-xs">{team.name.slice(0, 2).toUpperCase()}</span>
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-bold text-white">{team.name}</p>
                  <p className="text-[10px] text-gray-500">
                    {team.team_lead_name ? `Lead: ${team.team_lead_name} · ` : ''}{team.member_count} members
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button onClick={e => { e.stopPropagation(); openEdit(team) }}
                    className="p-1.5 rounded-lg hover:bg-white/[0.07] text-gray-500 hover:text-white transition">
                    <Edit2 size={13} />
                  </button>
                  <button onClick={e => { e.stopPropagation(); handleDelete(team.id) }}
                    className="p-1.5 rounded-lg hover:bg-red-500/10 text-gray-500 hover:text-red-400 transition">
                    <Trash2 size={13} />
                  </button>
                  {expanded === team.id ? <ChevronUp size={14} className="text-gray-500" /> : <ChevronDown size={14} className="text-gray-500" />}
                </div>
              </div>

              {expanded === team.id && (
                <div className="border-t border-white/[0.07] p-4 space-y-3">
                  {team.description && (
                    <p className="text-xs text-gray-500 italic">{team.description}</p>
                  )}

                  <div className="space-y-2">
                    {team.members.length === 0 ? (
                      <p className="text-xs text-gray-600 text-center py-2">No members yet</p>
                    ) : (
                      team.members.map(m => (
                        <div key={m.id} className="flex items-center gap-2 px-3 py-2 rounded-xl bg-white/[0.03] border border-white/[0.06]">
                          <div className="w-6 h-6 rounded-full bg-gradient-to-br from-[#F47B35] to-[#E8561E] flex items-center justify-center text-[9px] font-bold text-white flex-shrink-0">
                            {m.name.split(' ').map((n: string) => n[0]).join('').slice(0, 2).toUpperCase()}
                          </div>
                          <p className="flex-1 text-xs text-white">{m.name}</p>
                          <span className="text-[10px] text-gray-500 capitalize">{m.role.replace('_', ' ')}</span>
                          <button onClick={() => handleRemoveMember(team.id, m.id)}
                            className="p-1 rounded-lg hover:bg-red-500/10 text-gray-600 hover:text-red-400 transition">
                            <UserMinus size={12} />
                          </button>
                        </div>
                      ))
                    )}
                  </div>

                  {addMemberTeam === team.id ? (
                    <div className="flex gap-2">
                      <select value={selectedUser} onChange={e => setSelectedUser(e.target.value)}
                        className="flex-1 bg-white/[0.04] border border-white/[0.12] rounded-xl px-3 py-2 text-sm text-white outline-none [color-scheme:dark]">
                        <option value="">Select employee…</option>
                        {employees.filter(e => !team.members.find(m => m.id === e.id)).map(e => (
                          <option key={e.id} value={e.id}>{e.name}</option>
                        ))}
                      </select>
                      <button onClick={() => handleAddMember(team.id)}
                        className="px-3 py-2 rounded-xl bg-[#F47B35]/20 text-[#F47B35] text-sm font-bold hover:bg-[#F47B35]/30 transition">
                        Add
                      </button>
                      <button onClick={() => setAddMemberTeam(null)}
                        className="px-3 py-2 rounded-xl border border-white/10 text-gray-400 text-sm hover:text-white transition">
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button onClick={() => setAddMemberTeam(team.id)}
                      className="flex items-center gap-1.5 text-xs text-[#F47B35] hover:text-[#FF9A5C] transition font-semibold">
                      <UserPlus size={13} /> Add Member
                    </button>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>

        {showModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
            <div className="w-full max-w-md rounded-2xl bg-[#111827] border border-[#F47B35]/30 shadow-2xl">
              <div className="flex items-center justify-between px-6 py-4 border-b border-white/[0.07]">
                <h3 className="font-bold text-white">{editTeam ? 'Edit Team' : 'New Team'}</h3>
                <button onClick={() => setShowModal(false)} className="text-gray-500 hover:text-white transition"><X size={18} /></button>
              </div>
              <div className="p-6 space-y-4">
                <div>
                  <label className="block text-[10px] font-bold tracking-widests uppercase text-gray-500 mb-1.5">Team Name *</label>
                  <input value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
                    placeholder="e.g. Frontend Team"
                    className="w-full bg-white/[0.04] border border-white/[0.12] rounded-xl px-4 py-2.5 text-sm text-white placeholder-gray-700 outline-none focus:border-[#F47B35]/60 transition" />
                </div>
                <div>
                  <label className="block text-[10px] font-bold tracking-widests uppercase text-gray-500 mb-1.5">Team Lead</label>
                  <select value={form.team_lead_id} onChange={e => setForm(f => ({ ...f, team_lead_id: e.target.value }))}
                    className="w-full bg-white/[0.04] border border-white/[0.12] rounded-xl px-4 py-2.5 text-sm text-white outline-none focus:border-[#F47B35]/60 transition [color-scheme:dark]">
                    <option value="">No lead assigned</option>
                    {employees.map(e => <option key={e.id} value={e.id}>{e.name}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] font-bold tracking-widests uppercase text-gray-500 mb-1.5">Description</label>
                  <textarea rows={2} value={form.description} onChange={e => setForm(f => ({ ...f, description: e.target.value }))}
                    placeholder="Team purpose or focus area…"
                    className="w-full bg-white/[0.04] border border-white/[0.12] rounded-xl px-4 py-2.5 text-sm text-white placeholder-gray-700 outline-none focus:border-[#F47B35]/60 transition resize-none" />
                </div>
                {error && <p className="text-red-400 text-xs">{error}</p>}
                <div className="flex gap-2">
                  <button onClick={handleSubmit} disabled={submitting}
                    className="flex-1 px-6 py-2.5 rounded-xl bg-gradient-to-r from-[#F47B35] to-[#E8561E] text-white font-bold text-sm transition disabled:opacity-50 hover:from-[#FF9A5C] hover:to-[#F47B35]">
                    {submitting ? 'Saving…' : editTeam ? 'Save Changes' : 'Create Team'}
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
