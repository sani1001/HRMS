import { useState, useEffect, useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import { Plus, Trash2, Copy, Check, Code2, KeyRound, RefreshCw, UserPlus, LogOut } from 'lucide-react'
import { api } from '../utils/api'
import { useAuth } from '../context/AuthContext'

interface RegToken {
  id: number
  token: string
  role: string
  label: string | null
  is_used: boolean
  created_at: string | null
}

const ROLE_OPTIONS = [
  { value: 'hr', label: 'HR' },
  { value: 'product_owner', label: 'Product Owner' },
  { value: 'project_manager', label: 'Project Manager' },
]

const ROLE_BADGE: Record<string, string> = {
  hr: 'bg-blue-500/20 text-blue-300 border-blue-500/30',
  product_owner: 'bg-purple-500/20 text-purple-300 border-purple-500/30',
  project_manager: 'bg-green-500/20 text-green-300 border-green-500/30',
}

export default function DeveloperPage() {
  const navigate = useNavigate()
  const { isAdmin, user, logout } = useAuth()

  function handleLogout() {
    logout()
    navigate('/login')
  }

  const [tokens, setTokens] = useState<RegToken[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [creating, setCreating] = useState(false)
  const [newRole, setNewRole] = useState('hr')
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
    if (!isAdmin) { navigate('/login', { replace: true }); return }
    fetchTokens()
  }, [isAdmin, navigate, fetchTokens])

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault()
    setCreating(true)
    try {
      const token = await api.post<RegToken>('/admin/dev/tokens', {
        role: newRole,
        label: newLabel.trim() || null,
      })
      setTokens(prev => [token, ...prev])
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

  return (
    <div className="min-h-screen bg-[#0f172a] text-white">
      {/* Header */}
      <div className="border-b border-white/5 bg-[#111827]">
        <div className="max-w-4xl mx-auto px-6 py-4 flex items-center justify-between gap-4">
          {/* Left: logo + title */}
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 bg-gradient-to-br from-[#F47B35] to-[#E8561E] rounded-lg flex items-center justify-center flex-shrink-0">
              <Code2 size={16} />
            </div>
            <div>
              <h1 className="text-base font-bold text-white">Developer Panel</h1>
              <p className="text-xs text-gray-500">Admin-only · Registration token management</p>
            </div>
          </div>

          {/* Right: user info + actions */}
          <div className="flex items-center gap-2">
            {/* User pill */}
            {user && (
              <div className="hidden sm:flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white/5 border border-white/5">
                <div className="w-6 h-6 rounded-full bg-gradient-to-br from-[#F47B35] to-[#E8561E] flex items-center justify-center text-[10px] font-bold text-white flex-shrink-0">
                  {`${user.first_name[0]}${user.last_name[0]}`.toUpperCase()}
                </div>
                <div className="leading-tight">
                  <p className="text-xs font-semibold text-white">{user.first_name} {user.last_name}</p>
                  <p className="text-[10px] text-gray-500">{user.email}</p>
                </div>
              </div>
            )}

            <button
              onClick={fetchTokens}
              className="p-2 rounded-lg text-gray-500 hover:text-[#F47B35] hover:bg-white/5 transition"
              title="Refresh tokens"
            >
              <RefreshCw size={16} />
            </button>

            <button
              onClick={() => navigate('/register')}
              className="flex items-center gap-2 px-4 py-2 rounded-xl bg-white/5 border border-white/10 text-sm font-semibold text-white hover:bg-white/10 transition"
              title="Add Employee"
            >
              <UserPlus size={15} />
              <span className="hidden sm:inline">Add Employee</span>
            </button>

            <button
              onClick={handleLogout}
              className="flex items-center gap-2 px-4 py-2 rounded-xl border border-red-500/20 text-red-400 hover:bg-red-500/10 text-sm font-semibold transition"
              title="Logout"
            >
              <LogOut size={15} />
              <span className="hidden sm:inline">Logout</span>
            </button>
          </div>
        </div>
      </div>

      <div className="max-w-4xl mx-auto px-6 py-8 space-y-8">

        {error && (
          <div className="px-4 py-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-400 text-sm flex justify-between">
            <span>{error}</span>
            <button onClick={() => setError(null)} className="text-red-400 hover:text-red-300">✕</button>
          </div>
        )}

        {/* Create token card */}
        <div className="bg-[#111827] border border-white/5 rounded-2xl overflow-hidden">
          <div className="px-6 py-4 border-b border-white/5 flex items-center gap-2">
            <KeyRound size={15} className="text-[#F47B35]" />
            <h2 className="text-sm font-bold text-white">Generate Registration Token</h2>
          </div>
          <div className="px-6 py-5">
            <p className="text-xs text-gray-500 mb-4">
              Tokens grant a one-time right to register with the selected role. Each token can only be used once.
            </p>
            <form onSubmit={handleCreate} className="flex flex-col sm:flex-row gap-3">
              <div className="flex-1">
                <label className="block text-xs font-semibold text-gray-400 uppercase tracking-wider mb-1.5">Role</label>
                <select
                  value={newRole}
                  onChange={e => setNewRole(e.target.value)}
                  className="w-full bg-[#1e293b] border border-[#2d3f55] rounded-xl px-4 py-2.5 text-sm text-white outline-none focus:border-[#F47B35] transition"
                >
                  {ROLE_OPTIONS.map(r => (
                    <option key={r.value} value={r.value} className="bg-[#1e293b]">{r.label}</option>
                  ))}
                </select>
              </div>
              <div className="flex-[2]">
                <label className="block text-xs font-semibold text-gray-400 uppercase tracking-wider mb-1.5">Label <span className="text-gray-600">(optional)</span></label>
                <input
                  type="text"
                  placeholder="e.g. For John Doe – HR Mumbai"
                  value={newLabel}
                  onChange={e => setNewLabel(e.target.value)}
                  className="w-full bg-[#1e293b] border border-[#2d3f55] rounded-xl px-4 py-2.5 text-sm text-white placeholder-gray-600 outline-none focus:border-[#F47B35] transition"
                />
              </div>
              <div className="flex items-end">
                <button
                  type="submit"
                  disabled={creating}
                  className="flex items-center gap-2 bg-gradient-to-r from-[#F47B35] to-[#E8561E] hover:from-[#FF9A5C] hover:to-[#F47B35] text-white font-bold px-5 py-2.5 rounded-xl text-sm transition disabled:opacity-60 whitespace-nowrap"
                >
                  <Plus size={15} />
                  {creating ? 'Generating…' : 'Generate'}
                </button>
              </div>
            </form>
          </div>
        </div>

        {/* Token list */}
        <div className="bg-[#111827] border border-white/5 rounded-2xl overflow-hidden">
          <div className="px-6 py-4 border-b border-white/5 flex items-center justify-between">
            <h2 className="text-sm font-bold text-white">
              All Tokens
              <span className="ml-2 text-xs text-gray-500 font-normal">({tokens.length} total)</span>
            </h2>
            <div className="flex gap-3 text-xs text-gray-500">
              <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-green-500/60 inline-block" /> Available</span>
              <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-gray-600 inline-block" /> Used</span>
            </div>
          </div>

          {loading ? (
            <div className="px-6 py-12 flex justify-center">
              <div className="w-6 h-6 border-2 border-[#F47B35]/30 border-t-[#F47B35] rounded-full animate-spin" />
            </div>
          ) : tokens.length === 0 ? (
            <div className="px-6 py-12 text-center text-gray-600 text-sm">
              No tokens generated yet. Create one above to allow privileged registrations.
            </div>
          ) : (
            <div className="divide-y divide-white/5">
              {tokens.map(t => (
                <div key={t.id} className={`px-6 py-4 flex flex-col sm:flex-row sm:items-center gap-3 ${t.is_used ? 'opacity-50' : ''}`}>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-1">
                      <span className={`text-xs font-semibold px-2 py-0.5 rounded-md border ${ROLE_BADGE[t.role] ?? 'bg-gray-500/20 text-gray-300 border-gray-500/30'}`}>
                        {ROLE_OPTIONS.find(r => r.value === t.role)?.label ?? t.role}
                      </span>
                      {t.is_used && (
                        <span className="text-xs bg-gray-500/20 text-gray-400 border border-gray-500/30 px-2 py-0.5 rounded-md">Used</span>
                      )}
                      {t.label && <span className="text-xs text-gray-500 truncate">{t.label}</span>}
                    </div>
                    <div className="font-mono text-xs text-gray-400 truncate bg-white/[0.04] px-3 py-1.5 rounded-lg border border-white/10">
                      {t.token}
                    </div>
                    <p className="text-[10px] text-gray-600 mt-1">Created: {formatDate(t.created_at)}</p>
                  </div>
                  <div className="flex gap-2 shrink-0">
                    {!t.is_used && (
                      <button
                        onClick={() => copyToken(t)}
                        title="Copy token"
                        className="flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#2d3f55] text-gray-400 hover:text-white hover:border-[#F47B35] text-xs transition"
                      >
                        {copiedId === t.id ? <Check size={13} className="text-green-400" /> : <Copy size={13} />}
                        {copiedId === t.id ? 'Copied' : 'Copy'}
                      </button>
                    )}
                    {!t.is_used && (
                      <button
                        onClick={() => handleDelete(t.id)}
                        disabled={deletingId === t.id}
                        title="Delete token"
                        className="flex items-center gap-1.5 px-3 py-2 rounded-lg border border-red-500/20 text-red-400 hover:bg-red-500/10 text-xs transition disabled:opacity-50"
                      >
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

        {/* Info card */}
        <div className="bg-amber-500/5 border border-amber-500/15 rounded-2xl px-6 py-5">
          <h3 className="text-xs font-bold text-amber-400 uppercase tracking-wider mb-2">How it works</h3>
          <ul className="text-xs text-gray-500 space-y-1 list-disc list-inside">
            <li>Generate a token and share it with the person who needs to register as HR, Product Owner, or Admin.</li>
            <li>They paste it in the "Access Token" field on the registration page after selecting their designation.</li>
            <li>Each token is single-use — once consumed it is marked as "Used" and cannot be reused.</li>
            <li>Unused tokens can be deleted at any time. Used tokens are kept for audit purposes.</li>
          </ul>
        </div>
      </div>
    </div>
  )
}
