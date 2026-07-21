import { useState } from 'react'
import { useNavigate, useLocation } from 'react-router-dom'
import { Eye, EyeOff, LogIn } from 'lucide-react'
import ArtelusLogo from '../components/ArtelusLogo'
import { useAuth } from '../context/AuthContext'

export default function LoginPage() {
  const navigate = useNavigate()
  const location = useLocation()
  const { refreshUser } = useAuth()
  const redirectTo = (location.state as { from?: string })?.from || null
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [errors, setErrors] = useState<{ username?: string; password?: string; api?: string }>({})
  const [loading, setLoading] = useState(false)

  function validate() {
    const errs: typeof errors = {}
    if (!username.trim()) errs.username = 'Username is required'
    if (!password) errs.password = 'Password is required'
    return errs
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    const errs = validate()
    if (Object.keys(errs).length) { setErrors(errs); return }
    setLoading(true)
    setErrors({})
    try {
      const res = await fetch('/api/v1/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password }),
      })
      const text = await res.text()
      let data: { detail?: unknown; access_token?: string } = {}
      try { data = JSON.parse(text) } catch { /* non-JSON response */ }
      if (!res.ok) {
        const detail = data.detail
        const msg = Array.isArray(detail)
          ? detail.map((d: { msg: string }) => d.msg.replace(/^Value error, /, '')).join(', ')
          : typeof detail === 'string' ? detail
          : 'Server error. Make sure all Docker services are running.'
        throw new Error(msg)
      }
      sessionStorage.setItem('access_token', data.access_token ?? '')
      await refreshUser()
      navigate(redirectTo ?? '/dashboard', { replace: true })
    } catch (err: unknown) {
      if (err instanceof TypeError) {
        setErrors({ api: 'Cannot connect to server. Make sure the backend is running.' })
        return
      }
      setErrors({ api: err instanceof Error ? err.message : 'Something went wrong' })
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen flex flex-col items-center justify-center px-4 relative overflow-hidden bg-gradient-to-br from-[#FF9A5C] via-[#F47B35] to-[#E8561E]">

      {/* Decorative background shapes */}
      <div className="absolute -top-24 -right-24 w-96 h-96 bg-white/10 rounded-full blur-sm pointer-events-none" />
      <div className="absolute -bottom-32 -left-32 w-[30rem] h-[30rem] bg-black/10 rounded-full pointer-events-none" />
      <div className="absolute top-1/2 right-8 w-24 h-24 bg-white/10 rounded-full -translate-y-1/2 pointer-events-none" />
      <div className="absolute top-16 left-16 w-12 h-12 bg-white/15 rounded-full pointer-events-none" />
      <div className="absolute bottom-20 right-20 w-16 h-16 bg-white/10 rounded-full pointer-events-none" />

      {/* Logo pill */}
      <div className="relative z-10 bg-white rounded-2xl px-10 py-5 shadow-2xl mb-7">
        <ArtelusLogo size="md" />
      </div>

      {/* Tagline */}
      <p className="relative z-10 text-white/70 text-xs tracking-[0.2em] uppercase font-medium mb-7">
        Human Resource Management Portal
      </p>

      {/* Dark card */}
      <div className="relative z-10 w-full max-w-md rounded-2xl overflow-hidden
        bg-[#111827] border border-white/5
        shadow-[0_0_60px_rgba(0,0,0,0.4),0_0_30px_rgba(232,86,30,0.15)]">

        {/* Top accent gradient bar */}
        <div className="h-[3px] w-full bg-gradient-to-r from-[#FF9A5C] via-[#E8561E] to-[#FF9A5C]" />

        <div className="px-8 py-8">
          <h1 className="text-[1.6rem] font-bold text-white mb-1 tracking-tight">Welcome back</h1>
          <p className="text-gray-500 text-sm mb-8">Sign in to your Artelus account</p>

          {errors.api && (
            <div className="mb-5 px-4 py-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-400 text-sm">
              {errors.api}
            </div>
          )}

          <form onSubmit={handleSubmit} noValidate>

            {/* Username */}
            <div className="mb-5">
              <label className="block text-[11px] font-bold tracking-[0.18em] uppercase text-gray-400 mb-2">
                Employee ID or Email
              </label>
              <input
                type="text"
                placeholder="e.g. ART001 or you@example.com"
                value={username}
                onChange={e => { setUsername(e.target.value); setErrors(p => ({ ...p, username: undefined })) }}
                className={`w-full bg-[#1e293b] border rounded-xl px-4 py-3 text-sm text-white placeholder-gray-600 outline-none transition
                  focus:ring-1
                  ${errors.username
                    ? 'border-red-500/60 focus:border-red-500 focus:ring-red-500/20'
                    : 'border-[#2d3f55] focus:border-[#F47B35] focus:ring-[#F47B35]/20'}`}
              />
              {errors.username && <p className="text-red-400 text-xs mt-1.5">{errors.username}</p>}
            </div>

            {/* Password */}
            <div className="mb-8">
              <div className="flex items-center justify-between mb-2">
                <label className="block text-[11px] font-bold tracking-[0.18em] uppercase text-gray-400">
                  Password
                </label>
                <button type="button" onClick={() => navigate('/forgot-password')} className="text-[#F47B35] text-xs font-semibold hover:text-[#FF9A5C] transition">
                  Forgot password?
                </button>
              </div>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  placeholder="Enter your password"
                  value={password}
                  onChange={e => { setPassword(e.target.value); setErrors(p => ({ ...p, password: undefined })) }}
                  className={`w-full bg-[#1e293b] border rounded-xl px-4 py-3 pr-11 text-sm text-white placeholder-gray-600 outline-none transition
                    focus:ring-1
                    ${errors.password
                      ? 'border-red-500/60 focus:border-red-500 focus:ring-red-500/20'
                      : 'border-[#2d3f55] focus:border-[#F47B35] focus:ring-[#F47B35]/20'}`}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(v => !v)}
                  tabIndex={-1}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-500 hover:text-gray-300 transition"
                >
                  {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                </button>
              </div>
              {errors.password && <p className="text-red-400 text-xs mt-1.5">{errors.password}</p>}
            </div>

            {/* Sign In button */}
            <button
              type="submit"
              disabled={loading}
              className="w-full flex items-center justify-center gap-2
                bg-gradient-to-r from-[#F47B35] to-[#E8561E]
                hover:from-[#FF9A5C] hover:to-[#F47B35]
                active:scale-[0.98] text-white font-bold py-3 rounded-xl text-sm
                transition-all duration-200
                shadow-[0_4px_20px_rgba(232,86,30,0.45)]
                disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {loading
                ? <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                : <LogIn size={16} />}
              {loading ? 'Signing in…' : 'Sign In'}
            </button>
          </form>

          {/* Divider */}
          <div className="flex items-center gap-3 my-6">
            <div className="flex-1 h-px bg-white/[0.07]" />
            <span className="text-gray-600 text-xs">or</span>
            <div className="flex-1 h-px bg-white/[0.07]" />
          </div>

          {/* Register link */}
          <p className="text-center text-gray-500 text-sm">
            Don&apos;t have an account?{' '}
            <button
              type="button"
              onClick={() => navigate('/register')}
              className="text-[#F47B35] font-bold hover:text-[#FF9A5C] hover:underline transition"
            >
              Register here
            </button>
          </p>
        </div>
      </div>

      {/* Footer */}
      <p className="relative z-10 text-white/40 text-xs mt-7 text-center">
        ArtelusHRM Portal &copy; 2005–2026 Artelus. All rights reserved.
      </p>
    </div>
  )
}
