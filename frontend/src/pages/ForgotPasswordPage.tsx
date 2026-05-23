import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Mail, ArrowLeft } from 'lucide-react'
import ArtelusLogo from '../components/ArtelusLogo'

export default function ForgotPasswordPage() {
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [sent, setSent] = useState(false)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!email.trim()) { setError('Email is required'); return }
    if (!/\S+@\S+\.\S+/.test(email)) { setError('Enter a valid email address'); return }

    setLoading(true)
    setError('')
    try {
      const res = await fetch('/api/v1/auth/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email }),
      })
      if (!res.ok) {
        const data = await res.json().catch(() => ({}))
        throw new Error(data.detail || 'Something went wrong')
      }
      setSent(true)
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

          {sent ? (
            <div className="text-center py-4">
              <div className="w-16 h-16 rounded-full bg-green-500/10 border border-green-500/30 flex items-center justify-center mx-auto mb-5">
                <Mail size={28} className="text-green-400" />
              </div>
              <h2 className="text-xl font-bold text-white mb-3">Check your inbox</h2>
              <p className="text-gray-400 text-sm mb-6">
                If <span className="text-white font-semibold">{email}</span> is registered,
                you'll receive a password reset link shortly. Check your spam folder too.
              </p>
              <p className="text-gray-500 text-xs mb-6">The link expires in 1 hour.</p>
              <button
                onClick={() => navigate('/login')}
                className="w-full flex items-center justify-center gap-2 bg-gradient-to-r from-[#F47B35] to-[#E8561E] hover:from-[#FF9A5C] hover:to-[#F47B35] text-white font-bold py-3 rounded-xl text-sm transition-all"
              >
                <ArrowLeft size={15} /> Back to Sign In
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

              <h1 className="text-[1.6rem] font-bold text-white mb-1 tracking-tight">Forgot password?</h1>
              <p className="text-gray-500 text-sm mb-8">
                Enter your registered email and we'll send you a reset link.
              </p>

              {error && (
                <div className="mb-5 px-4 py-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-400 text-sm">
                  {error}
                </div>
              )}

              <form onSubmit={handleSubmit} noValidate>
                <div className="mb-7">
                  <label className="block text-[11px] font-bold tracking-[0.18em] uppercase text-gray-400 mb-2">
                    Email Address
                  </label>
                  <div className="relative">
                    <Mail size={15} className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-500" />
                    <input
                      type="email"
                      placeholder="your@email.com"
                      value={email}
                      onChange={e => { setEmail(e.target.value); setError('') }}
                      className={`w-full bg-[#1e293b] border rounded-xl pl-10 pr-4 py-3 text-sm text-white placeholder-gray-600 outline-none transition focus:ring-1 ${
                        error
                          ? 'border-red-500/60 focus:border-red-500 focus:ring-red-500/20'
                          : 'border-[#2d3f55] focus:border-[#F47B35] focus:ring-[#F47B35]/20'
                      }`}
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full flex items-center justify-center gap-2 bg-gradient-to-r from-[#F47B35] to-[#E8561E] hover:from-[#FF9A5C] hover:to-[#F47B35] active:scale-[0.98] text-white font-bold py-3 rounded-xl text-sm transition-all duration-200 shadow-[0_4px_20px_rgba(232,86,30,0.45)] disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {loading
                    ? <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                    : <Mail size={15} />}
                  {loading ? 'Sending…' : 'Send Reset Link'}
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
