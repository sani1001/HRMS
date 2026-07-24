import { useState, useEffect, useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import { Plus, Trash2, Copy, Check, KeyRound, RefreshCw } from 'lucide-react'
import { api } from '../utils/api'
import { useAuth } from '../context/AuthContext'
import AppLayout from '../components/AppLayout'
import { useDelayedLoading } from '../hooks/useDelayedLoading'

interface RegToken {
  id: number
  token: string
  role: string
  email: string
  label: string | null
  is_used: boolean
  created_at: string | null
}

const ROLE_OPTIONS = [
  { value: 'employee', label: 'Employee' },
  { value: 'intern', label: 'Intern' },
  { value: 'contractor', label: 'Contractor' },
  { value: 'hr', label: 'HR' },
  { value: 'product_owner', label: 'Admin' },
  { value: 'project_manager', label: 'Project Manager' },
  { value: 'it_manager', label: 'IT Manager' },
]

const ROLE_BADGE: Record<string, string> = {
  employee: 'bg-gray-500/20 text-gray-300 border-gray-500/30',
  intern: 'bg-cyan-500/20 text-cyan-300 border-cyan-500/30',
  contractor: 'bg-yellow-500/20 text-yellow-300 border-yellow-500/30',
  hr: 'bg-blue-500/20 text-blue-300 border-blue-500/30',
  product_owner: 'bg-purple-500/20 text-purple-300 border-purple-500/30',
  project_manager: 'bg-green-500/20 text-green-300 border-green-500/30',
  it_manager: 'bg-orange-500/20 text-orange-300 border-orange-500/30',
}

export default function AdminPage() {
  const navigate = useNavigate()
  const { canAccessDeveloper } = useAuth()

  const [tokens, setTokens] = useState<RegToken[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [creating, setCreating] = useState(false)
  const [newRole, setNewRole] = useState('hr')
  const [newEmail, setNewEmail] = useState('')
  const [newLabel, setNewLabel] = useState('')
  const [copiedId, setCopiedId] = useState<number | null>(null)
  const [deletingId, setDeletingId] = useState<number | null>(null)

  const fetchTokens = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const data = await api.get<RegToken[]>('/admin/dev/tokens')
      setTokens(data)
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Failed to load tokens')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    if (!canAccessDeveloper) { navigate('/login', { replace: true }); return }
    fetchTokens()
  }, [canAccessDeveloper, navigate, fetchTokens])

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault()
    if (!newEmail.trim()) {
      setError('An email address is required to generate a token')
      return
    }
    setCreating(true)
    try {
      const token = await api.post<RegToken>('/admin/dev/tokens', {
        role: newRole,
        email: newEmail.trim(),
        label: newLabel.trim() || null,
      })
      setTokens(prev => [token, ...prev])
      setNewEmail('')
      setNewLabel('')
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Failed to create token')
    } finally {
      setCreating(false)
    }
  }

  async function handleDelete(id: number) {
    setDeletingId(id)
    try {
      await api.delete(`/admin/dev/tokens/${id}`)
      setTokens(prev => prev.filter(t => t.id !== id))
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Failed to delete token')
    } finally {
      setDeletingId(null)
    }
  }

  async function copyToken(token: RegToken) {
    await navigator.clipboard.writeText(token.token)
    setCopiedId(token.id)
    setTimeout(() => setCopiedId(null), 2000)
  }

  function formatDate(iso: string | null) {
    if (!iso) return '—'
    return new Date(iso).toLocaleString()
  }

  const showLoading = useDelayedLoading(loading)
  return (
    <AppLayout title="Access Tokens">
      <div className="max-w-4xl mx-auto px-4 md:px-8 py-6 space-y-6">

        {error && (
          <div className="px-4 py-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-400 text-sm flex justify-between">
            <span>{error}</span>
            <button onClick={() => setError(null)} className="text-red-400 hover:text-red-300">✕</button>
          </div>
        )}

        {/* Generate token */}
        <div className="rounded-2xl bg-[#111827] border border-white/[0.07] overflow-hidden">
          <div className="px-6 py-4 border-b border-white/[0.07] flex items-center justify-between">
            <div className="flex items-center gap-2">
              <KeyRound size={15} className="text-[#F47B35]" />
              <h2 className="text-sm font-bold text-white">Generate Registration Token</h2>
            </div>
            <button onClick={fetchTokens} className="p-1.5 rounded-lg text-gray-500 hover:text-[#F47B35] hover:bg-white/[0.07] transition" title="Refresh">
              <RefreshCw size={14} />
            </button>
          </div>
          <div className="px-6 py-5">
            <p className="text-xs text-gray-500 mb-4">
              Tokens grant a one-time right to register with the selected role. Each token is bound to one email address and can only be used once.
            </p>
            <form onSubmit={handleCreate} className="flex flex-col sm:flex-row gap-3 flex-wrap">
              <div className="flex-1 min-w-[140px]">
                <label className="block text-[10px] font-bold text-gray-500 uppercase tracking-widest mb-1.5">Role</label>
                <select value={newRole} onChange={e => setNewRole(e.target.value)}
                  className="w-full bg-white/[0.04] border border-white/[0.12] rounded-xl px-4 py-2.5 text-sm text-white outline-none focus:border-[#F47B35]/60 transition [color-scheme:dark]">
                  {ROLE_OPTIONS.map(r => <option key={r.value} value={r.value}>{r.label}</option>)}
                </select>
              </div>
              <div className="flex-[2] min-w-[200px]">
                <label className="block text-[10px] font-bold text-gray-500 uppercase tracking-widest mb-1.5">Email <span className="text-red-500">*</span></label>
                <input type="email" required placeholder="employee@example.com" value={newEmail}
                  onChange={e => setNewEmail(e.target.value)}
                  className="w-full bg-white/[0.04] border border-white/[0.12] rounded-xl px-4 py-2.5 text-sm text-white placeholder-gray-700 outline-none focus:border-[#F47B35]/60 transition" />
              </div>
              <div className="flex-[2] min-w-[200px]">
                <label className="block text-[10px] font-bold text-gray-500 uppercase tracking-widest mb-1.5">Label <span className="text-gray-600">(optional)</span></label>
                <input type="text" placeholder="e.g. For John Doe – HR Mumbai" value={newLabel}
                  onChange={e => setNewLabel(e.target.value)}
                  className="w-full bg-white/[0.04] border border-white/[0.12] rounded-xl px-4 py-2.5 text-sm text-white placeholder-gray-700 outline-none focus:border-[#F47B35]/60 transition" />
              </div>
              <div className="flex items-end">
                <button type="submit" disabled={creating}
                  className="flex items-center gap-2 bg-gradient-to-r from-[#F47B35] to-[#E8561E] hover:from-[#FF9A5C] hover:to-[#F47B35] text-white font-bold px-5 py-2.5 rounded-xl text-sm transition disabled:opacity-60 whitespace-nowrap">
                  <Plus size={15} />
                  {creating ? 'Generating…' : 'Generate'}
                </button>
              </div>
            </form>
          </div>
        </div>

        {/* Token list */}
        <div className="rounded-2xl bg-[#111827] border border-white/[0.07] overflow-hidden">
          <div className="px-6 py-4 border-b border-white/[0.07] flex items-center justify-between">
            <h2 className="text-sm font-bold text-white">
              All Tokens
              <span className="ml-2 text-xs text-gray-500 font-normal">({tokens.length} total)</span>
            </h2>
            <div className="flex gap-3 text-xs text-gray-500">
              <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-green-500/60 inline-block" /> Available</span>
              <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-gray-600 inline-block" /> Used</span>
            </div>
          </div>

          {showLoading ? (
            <div className="px-6 py-12 flex justify-center">
              <div className="w-6 h-6 border-2 border-[#F47B35]/30 border-t-[#F47B35] rounded-full animate-spin" />
            </div>
          ) : tokens.length === 0 ? (
            <div className="px-6 py-12 text-center text-gray-600 text-sm">
              No tokens generated yet. Create one above to allow privileged registrations.
            </div>
          ) : (
            <div className="divide-y divide-white/[0.04]">
              {tokens.map(t => (
                <div key={t.id} className={`px-6 py-4 flex flex-col sm:flex-row sm:items-center gap-3 ${t.is_used ? 'opacity-50' : ''}`}>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-1">
                      <span className={`text-xs font-semibold px-2 py-0.5 rounded-md border ${ROLE_BADGE[t.role] ?? 'bg-gray-500/20 text-gray-300 border-gray-500/30'}`}>
                        {ROLE_OPTIONS.find(r => r.value === t.role)?.label ?? t.role}
                      </span>
                      {t.is_used && <span className="text-xs bg-gray-500/20 text-gray-400 border border-gray-500/30 px-2 py-0.5 rounded-md">Used</span>}
                      {t.label && <span className="text-xs text-gray-500 truncate">{t.label}</span>}
                    </div>
                    <div className="font-mono text-xs text-gray-400 truncate bg-white/[0.04] px-3 py-1.5 rounded-lg border border-white/[0.08]">
                      {t.token}
                    </div>
                    <p className="text-[10px] text-gray-600 mt-1">{t.email} · Created: {formatDate(t.created_at)}</p>
                  </div>
                  <div className="flex gap-2 shrink-0">
                    {!t.is_used && (
                      <button onClick={() => copyToken(t)} title="Copy token"
                        className="flex items-center gap-1.5 px-3 py-2 rounded-lg border border-white/[0.12] text-gray-400 hover:text-white hover:border-[#F47B35]/60 text-xs transition">
                        {copiedId === t.id ? <Check size={13} className="text-green-400" /> : <Copy size={13} />}
                        {copiedId === t.id ? 'Copied' : 'Copy'}
                      </button>
                    )}
                    {!t.is_used && (
                      <button onClick={() => handleDelete(t.id)} disabled={deletingId === t.id} title="Delete token"
                        className="flex items-center gap-1.5 px-3 py-2 rounded-lg border border-red-500/20 text-red-400 hover:bg-red-500/10 text-xs transition disabled:opacity-50">
                        <Trash2 size={13} />
                        {deletingId === t.id ? 'Deleting…' : 'Delete'}
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-2xl bg-amber-500/5 border border-amber-500/15 px-6 py-5">
          <h3 className="text-xs font-bold text-amber-400 uppercase tracking-wider mb-2">How it works</h3>
          <ul className="text-xs text-gray-500 space-y-1 list-disc list-inside">
            <li>Every registration — Employee, Intern, HR, Admin, Project Manager, or IT Manager — now requires a token. No one can self-register without one.</li>
            <li>A token is bound to one email address. It only works if the person registers using that exact email.</li>
            <li>Generate a token for the person's email and share it with them, along with the role they should register as.</li>
            <li>They paste it in the "Access Token" field on the registration page after selecting their designation.</li>
            <li>Each token is single-use — once consumed it is marked as "Used" and cannot be reused.</li>
            <li>Unused tokens can be deleted at any time. Used tokens are kept for audit purposes.</li>
          </ul>
        </div>

      </div>
    </AppLayout>
  )
}
