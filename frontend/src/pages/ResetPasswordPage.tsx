import { useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { Eye, EyeOff, Lock, CheckCircle, ArrowLeft } from 'lucide-react'
import ArtelusLogo from '../components/ArtelusLogo'

function StrengthBar({ password }: { password: string }) {
  const checks = [
    password.length >= 8,
    /[A-Z]/.test(password),
    /[0-9]/.test(password),
    /[^A-Za-z0-9]/.test(password),
  ]
  const score = checks.filter(Boolean).length
  const colors = ['', 'bg-red-500', 'bg-yellow-500', 'bg-blue-400', 'bg-green-500']
  const labels = ['', 'Weak', 'Fair', 'Good', 'Strong']
  if (!password) return null
  return (
    <div className="mt-2">
      <div className="flex gap-1">
        {[1, 2, 3, 4].map(i => (
          <div key={i} className={`h-1 flex-1 rounded-full ${i <= score ? colors[score] : 'bg-white/[0.1]'}`} />
        ))}
      </div>
      <p className={`text-[10px] mt-1 font-medium ${score <= 1 ? 'text-red-400' : score === 2 ? 'text-yellow-400' : score === 3 ? 'text-blue-400' : 'text-green-400'}`}>
        {labels[score]}
      </p>
    </div>
  )
}

export default function ResetPasswordPage() {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const token = searchParams.get('token') ?? ''

  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [showPw, setShowPw] = useState(false)
  const [showCf, setShowCf] = useState(false)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [done, setDone] = useState(false)

  if (!token) {
    return (
      <div className="min-h-screen bg-[#0f172a] flex items-center justify-center px-4">
        <div className="text-center max-w-sm">
          <p className="text-red-400 text-sm mb-4">Invalid or missing reset token.</p>
          <button onClick={() => navigate('/forgot-password')}
            className="text-[#F47B35] text-sm font-semibold hover:underline">
            Request a new reset link
          </button>
        </div>
      </div>
    )
  }

  function validate() {
    if (!password) return 'New password is required'
    if (password.length < 8) return 'Password must be at least 8 characters'
    if (!/[A-Z]/.test(password)) return 'Password must contain at least one uppercase letter'
    if (!/[0-9]/.test(password)) return 'Password must contain at least one number'
    if (password !== confirm) return 'Passwords do not match'
    return ''
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    const err = validate()
    if (err) { setError(err); return }

    setLoading(true)
    setError('')
    try {
      const res = await fetch('/api/v1/auth/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, new_password: password }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.detail || 'Something went wrong')
      setDone(true)
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Something went wrong')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen flex flex-col items-center justify-center px-4 relative overflow-hidden bg-gradient-to-br from-[#FF9A5C] via-[#F47B35] to-[#E8561E]">

      <div className="absolute -top-24 -right-24 w-96 h-96 bg-white/10 rounded-full blur-sm pointer-events-none" />
      <div className="absolute -bottom-32 -left-32 w-[30rem] h-[30rem] bg-black/10 rounded-full pointer-events-none" />

      <div className="relative z-10 bg-white rounded-2xl px-10 py-5 shadow-2xl mb-7">
        <ArtelusLogo size="md" />
      </div>

      <div className="relative z-10 w-full max-w-md rounded-2xl overflow-hidden
        bg-[#111827] border border-white/5
        shadow-[0_0_60px_rgba(0,0,0,0.4),0_0_30px_rgba(232,86,30,0.15)]">

        <div className="h-[3px] w-full bg-gradient-to-r from-[#FF9A5C] via-[#E8561E] to-[#FF9A5C]" />

        <div className="px-8 py-8">

          {done ? (
            <div className="text-center py-4">
              <div className="w-16 h-16 rounded-full bg-green-500/10 border border-green-500/30 flex items-center justify-center mx-auto mb-5">
                <CheckCircle size={28} className="text-green-400" />
              </div>
              <h2 className="text-xl font-bold text-white mb-3">Password updated!</h2>
              <p className="text-gray-400 text-sm mb-8">
                Your password has been reset successfully. You can now sign in with your new password.
              </p>
              <button
                onClick={() => navigate('/login')}
                className="w-full flex items-center justify-center gap-2 bg-gradient-to-r from-[#F47B35] to-[#E8561E] hover:from-[#FF9A5C] hover:to-[#F47B35] text-white font-bold py-3 rounded-xl text-sm transition-all"
              >
                Sign In Now
              </button>
            </div>
          ) : (
            <>
              <button
                type="button"
                onClick={() => navigate('/login')}
                className="flex items-center gap-1.5 text-gray-500 hover:text-gray-300 text-xs font-medium mb-6 transition"
              >
                <ArrowLeft size={13} /> Back to Sign In
              </button>

              <h1 className="text-[1.6rem] font-bold text-white mb-1 tracking-tight">Set new password</h1>
              <p className="text-gray-500 text-sm mb-8">
                Choose a strong password for your account.
              </p>

              {error && (
                <div className="mb-5 px-4 py-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-400 text-sm">
                  {error}
                </div>
              )}

              <form onSubmit={handleSubmit} noValidate>
                {/* New password */}
                <div className="mb-5">
                  <label className="block text-[11px] font-bold tracking-[0.18em] uppercase text-gray-400 mb-2">
                    New Password
                  </label>
                  <div className="relative">
                    <Lock size={15} className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-500" />
                    <input
                      type={showPw ? 'text' : 'password'}
                      placeholder="Min 8 chars, 1 uppercase, 1 number"
                      value={password}
                      onChange={e => { setPassword(e.target.value); setError('') }}
                      className="w-full bg-[#1e293b] border border-[#2d3f55] rounded-xl pl-10 pr-11 py-3 text-sm text-white placeholder-gray-600 outline-none transition focus:border-[#F47B35] focus:ring-1 focus:ring-[#F47B35]/20"
                    />
                    <button type="button" onClick={() => setShowPw(v => !v)} tabIndex={-1}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-500 hover:text-gray-300 transition">
                      {showPw ? <EyeOff size={17} /> : <Eye size={17} />}
                    </button>
                  </div>
                  <StrengthBar password={password} />
                </div>

                {/* Confirm password */}
                <div className="mb-8">
                  <label className="block text-[11px] font-bold tracking-[0.18em] uppercase text-gray-400 mb-2">
                    Confirm Password
                  </label>
                  <div className="relative">
                    <Lock size={15} className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-500" />
                    <input
                      type={showCf ? 'text' : 'password'}
                      placeholder="Re-enter your password"
                      value={confirm}
                      onChange={e => { setConfirm(e.target.value); setError('') }}
                      className={`w-full bg-[#1e293b] border rounded-xl pl-10 pr-11 py-3 text-sm text-white placeholder-gray-600 outline-none transition focus:ring-1 ${
                        confirm && confirm !== password
                          ? 'border-red-500/60 focus:border-red-500 focus:ring-red-500/20'
                          : confirm && confirm === password
                          ? 'border-green-500/60 focus:border-green-500 focus:ring-green-500/20'
                          : 'border-[#2d3f55] focus:border-[#F47B35] focus:ring-[#F47B35]/20'
                      }`}
                    />
                    <button type="button" onClick={() => setShowCf(v => !v)} tabIndex={-1}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-500 hover:text-gray-300 transition">
                      {showCf ? <EyeOff size={17} /> : <Eye size={17} />}
                    </button>
                  </div>
                  {confirm && confirm === password && (
                    <p className="text-green-400 text-[10px] mt-1.5 flex items-center gap-1">
                      <CheckCircle size={11} /> Passwords match
                    </p>
                  )}
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full flex items-center justify-center gap-2 bg-gradient-to-r from-[#F47B35] to-[#E8561E] hover:from-[#FF9A5C] hover:to-[#F47B35] active:scale-[0.98] text-white font-bold py-3 rounded-xl text-sm transition-all duration-200 shadow-[0_4px_20px_rgba(232,86,30,0.45)] disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {loading
                    ? <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                    : <Lock size={15} />}
                  {loading ? 'Resetting…' : 'Reset Password'}
                </button>
              </form>
            </>
          )}
        </div>
      </div>

      <p className="relative z-10 text-white/40 text-xs mt-7 text-center">
        ArtelusHRM Portal &copy; 2005–2026 Artelus. All rights reserved.
      </p>
    </div>
  )
}
