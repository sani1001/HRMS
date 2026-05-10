import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Eye, EyeOff, User, Lock } from 'lucide-react'
import ArtelusLogo from '../components/ArtelusLogo'

export default function LoginPage() {
  const navigate = useNavigate()
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [errors, setErrors] = useState<{ username?: string; password?: string }>({})
  const [loading, setLoading] = useState(false)

  function validate() {
    const errs: typeof errors = {}
    if (!username.trim()) errs.username = 'Username is required'
    if (!password) errs.password = 'Password is required'
    return errs
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    const errs = validate()
    if (Object.keys(errs).length) {
      setErrors(errs)
      return
    }
    setLoading(true)
    // Placeholder – wire to backend later
    setTimeout(() => {
      setLoading(false)
      alert('Login functionality will be connected to the backend.')
    }, 800)
  }

  return (
    <div className="min-h-screen flex bg-artelus-orange">
      {/* ── Left white panel ── */}
      <div className="flex-1 bg-white flex flex-col items-center justify-between py-10 px-8 login-panel-curve">
        {/* Logo card */}
        <div className="w-full max-w-sm">
          <div className="bg-white border border-gray-100 shadow-sm rounded-xl flex items-center justify-center py-6 mb-10">
            <ArtelusLogo size="md" />
          </div>

          {/* Form */}
          <form onSubmit={handleSubmit} noValidate>
            <h1 className="text-3xl font-bold text-gray-700 text-center mb-8">Login</h1>

            {/* Username */}
            <div className="mb-5">
              <label className="flex items-center gap-1.5 text-sm font-medium text-gray-500 mb-1.5">
                <User size={14} />
                Username
              </label>
              <input
                type="text"
                placeholder="Username"
                value={username}
                onChange={e => {
                  setUsername(e.target.value)
                  setErrors(prev => ({ ...prev, username: undefined }))
                }}
                className={`w-full border rounded-lg px-4 py-3 text-sm outline-none transition focus:ring-2 focus:ring-artelus-blue placeholder-gray-400
                  ${errors.username ? 'border-red-400 focus:ring-red-300' : 'border-gray-300 focus:border-artelus-blue'}`}
              />
              {errors.username && <p className="text-red-500 text-xs mt-1">{errors.username}</p>}
            </div>

            {/* Password */}
            <div className="mb-7">
              <label className="flex items-center gap-1.5 text-sm font-medium text-gray-500 mb-1.5">
                <Lock size={14} />
                Password
              </label>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  placeholder="Password"
                  value={password}
                  onChange={e => {
                    setPassword(e.target.value)
                    setErrors(prev => ({ ...prev, password: undefined }))
                  }}
                  className={`w-full border rounded-lg px-4 py-3 pr-11 text-sm outline-none transition focus:ring-2 focus:ring-artelus-blue placeholder-gray-400
                    ${errors.password ? 'border-red-400 focus:ring-red-300' : 'border-gray-300 focus:border-artelus-blue'}`}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(v => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
                  tabIndex={-1}
                >
                  {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
              {errors.password && <p className="text-red-500 text-xs mt-1">{errors.password}</p>}
            </div>

            {/* Login button */}
            <button
              type="submit"
              disabled={loading}
              className="w-full bg-artelus-orange hover:bg-artelus-orange-dark text-white font-semibold py-3 rounded-full text-sm transition disabled:opacity-60"
            >
              {loading ? 'Logging in…' : 'Login'}
            </button>

            {/* Forgot password */}
            <p className="text-center mt-5">
              <button type="button" className="text-artelus-orange text-sm hover:underline">
                Forgot your password?
              </button>
            </p>

            {/* Register link */}
            <p className="text-center mt-3 text-sm text-gray-500">
              Don't have an account?{' '}
              <button
                type="button"
                onClick={() => navigate('/register')}
                className="text-artelus-orange font-semibold hover:underline"
              >
                Register here
              </button>
            </p>
          </form>
        </div>

        {/* Footer */}
        <p className="text-xs text-gray-400 text-center">
          ArtelusHRM Portal &copy; 2005 – 2026{' '}
          <span className="font-medium text-gray-500">Artelus</span>. All rights reserved.
        </p>
      </div>

      {/* ── Right orange panel ── */}
      <div className="hidden md:flex w-2/5 items-center justify-center">
        <div className="flex flex-col items-center gap-4">
          {/* Decorative badge */}
          <div className="w-48 h-48 rounded-full bg-white bg-opacity-20 border-4 border-white border-opacity-30 flex items-center justify-center shadow-2xl">
            <div className="w-36 h-36 rounded-full bg-white flex items-center justify-center">
              <ArtelusLogo size="sm" />
            </div>
          </div>
          <p className="text-white text-opacity-90 font-semibold text-lg tracking-wide mt-4">
            HR for All
          </p>
          <p className="text-white text-opacity-70 text-sm text-center max-w-xs leading-relaxed">
            Empowering organisations with intelligent, AI-driven human resource management.
          </p>
        </div>
      </div>
    </div>
  )
}
