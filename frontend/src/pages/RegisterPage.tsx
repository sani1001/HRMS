import { useState, useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import { Eye, EyeOff, Mail, User, Lock, RefreshCw, X, ArrowLeft } from 'lucide-react'
import ArtelusLogo from '../components/ArtelusLogo'

interface FormValues {
  email: string
  firstName: string
  lastName: string
  password: string
  confirmPassword: string
  captchaInput: string
}

interface FormErrors {
  email?: string
  firstName?: string
  lastName?: string
  password?: string
  confirmPassword?: string
  captchaInput?: string
}

function generateCaptcha() {
  const a = Math.floor(Math.random() * 12) + 1
  const b = Math.floor(Math.random() * 12) + 1
  return { a, b, answer: a + b }
}

const INITIAL_VALUES: FormValues = {
  email: '',
  firstName: '',
  lastName: '',
  password: '',
  confirmPassword: '',
  captchaInput: '',
}

export default function RegisterPage() {
  const navigate = useNavigate()
  const [values, setValues] = useState<FormValues>(INITIAL_VALUES)
  const [errors, setErrors] = useState<FormErrors>({})
  const [showPassword, setShowPassword] = useState(false)
  const [showConfirm, setShowConfirm] = useState(false)
  const [captcha, setCaptcha] = useState(generateCaptcha)
  const [loading, setLoading] = useState(false)
  const [success, setSuccess] = useState(false)

  const refreshCaptcha = useCallback(() => {
    setCaptcha(generateCaptcha())
    setValues(v => ({ ...v, captchaInput: '' }))
    setErrors(prev => ({ ...prev, captchaInput: undefined }))
  }, [])

  function set(field: keyof FormValues) {
    return (e: React.ChangeEvent<HTMLInputElement>) => {
      setValues(v => ({ ...v, [field]: e.target.value }))
      setErrors(prev => ({ ...prev, [field]: undefined }))
    }
  }

  function validate(): FormErrors {
    const errs: FormErrors = {}
    const emailRx = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

    if (!values.email.trim()) errs.email = 'Email is required'
    else if (!emailRx.test(values.email)) errs.email = 'Enter a valid email address'

    if (!values.firstName.trim()) errs.firstName = 'First name is required'
    if (!values.lastName.trim()) errs.lastName = 'Last name is required'

    if (!values.password) {
      errs.password = 'Password is required'
    } else if (values.password.length < 8) {
      errs.password = 'Password must be at least 8 characters'
    } else if (!/[A-Z]/.test(values.password)) {
      errs.password = 'Password must contain at least one uppercase letter'
    } else if (!/[0-9]/.test(values.password)) {
      errs.password = 'Password must contain at least one number'
    }

    if (!values.confirmPassword) {
      errs.confirmPassword = 'Please confirm your password'
    } else if (values.confirmPassword !== values.password) {
      errs.confirmPassword = 'Passwords do not match'
    }

    if (!values.captchaInput.trim()) {
      errs.captchaInput = 'Please solve the captcha'
    } else if (parseInt(values.captchaInput, 10) !== captcha.answer) {
      errs.captchaInput = 'Incorrect answer – try again'
      refreshCaptcha()
    }

    return errs
  }

  function handleReset() {
    setValues(INITIAL_VALUES)
    setErrors({})
    refreshCaptcha()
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
      setSuccess(true)
    }, 900)
  }

  if (success) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="bg-white rounded-2xl shadow-lg p-10 text-center max-w-sm w-full mx-4">
          <div className="w-16 h-16 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-4">
            <svg className="w-8 h-8 text-green-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
            </svg>
          </div>
          <h2 className="text-xl font-bold text-gray-800 mb-2">Account Created!</h2>
          <p className="text-gray-500 text-sm mb-6">Your account has been registered successfully.</p>
          <button
            onClick={() => navigate('/login')}
            className="w-full bg-artelus-orange hover:bg-artelus-orange-dark text-white font-semibold py-3 rounded-full text-sm transition"
          >
            Go to Login
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col">
      {/* ── Top bar with Cancel ── */}
      <div className="w-full bg-white border-b border-gray-200 px-6 py-3 flex items-center justify-between shadow-sm">
        <ArtelusLogo size="sm" />
        <button
          type="button"
          onClick={() => navigate('/login')}
          className="flex items-center gap-1.5 text-sm font-medium text-gray-500 hover:text-red-500 transition"
        >
          <X size={16} />
          Cancel
        </button>
      </div>

      {/* ── Main content ── */}
      <div className="flex-1 flex items-start justify-center py-8 px-4">
        <div className="bg-white rounded-2xl shadow-lg w-full max-w-lg p-8">
          {/* Heading */}
          <div className="text-center mb-7">
            <h1 className="text-2xl font-bold text-gray-800">Create an Account</h1>
            <p className="text-sm text-gray-500 mt-1">ArtelusHRM Portal – Employee Registration</p>
          </div>

          <form onSubmit={handleSubmit} noValidate>
            {/* Email */}
            <div className="mb-4">
              <label className="flex items-center gap-1.5 text-sm font-medium text-gray-600 mb-1.5">
                <Mail size={14} />
                Email Address <span className="text-red-500">*</span>
              </label>
              <input
                type="email"
                placeholder="you@example.com"
                value={values.email}
                onChange={set('email')}
                className={inputCls(!!errors.email)}
              />
              {errors.email && <FieldError msg={errors.email} />}
            </div>

            {/* First + Last name */}
            <div className="mb-4 grid grid-cols-2 gap-3">
              <div>
                <label className="flex items-center gap-1.5 text-sm font-medium text-gray-600 mb-1.5">
                  <User size={14} />
                  First Name <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  placeholder="First name"
                  value={values.firstName}
                  onChange={set('firstName')}
                  className={inputCls(!!errors.firstName)}
                />
                {errors.firstName && <FieldError msg={errors.firstName} />}
              </div>
              <div>
                <label className="text-sm font-medium text-gray-600 mb-1.5 block">
                  Last Name <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  placeholder="Last name"
                  value={values.lastName}
                  onChange={set('lastName')}
                  className={inputCls(!!errors.lastName)}
                />
                {errors.lastName && <FieldError msg={errors.lastName} />}
              </div>
            </div>

            {/* Password */}
            <div className="mb-4">
              <label className="flex items-center gap-1.5 text-sm font-medium text-gray-600 mb-1.5">
                <Lock size={14} />
                Password <span className="text-red-500">*</span>
              </label>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  placeholder="Min 8 chars, 1 uppercase, 1 number"
                  value={values.password}
                  onChange={set('password')}
                  className={inputCls(!!errors.password) + ' pr-11'}
                />
                <ToggleEye show={showPassword} onToggle={() => setShowPassword(v => !v)} />
              </div>
              {errors.password && <FieldError msg={errors.password} />}
            </div>

            {/* Confirm Password */}
            <div className="mb-5">
              <label className="flex items-center gap-1.5 text-sm font-medium text-gray-600 mb-1.5">
                <Lock size={14} />
                Confirm Password <span className="text-red-500">*</span>
              </label>
              <div className="relative">
                <input
                  type={showConfirm ? 'text' : 'password'}
                  placeholder="Re-enter your password"
                  value={values.confirmPassword}
                  onChange={set('confirmPassword')}
                  className={inputCls(!!errors.confirmPassword) + ' pr-11'}
                />
                <ToggleEye show={showConfirm} onToggle={() => setShowConfirm(v => !v)} />
              </div>
              {errors.confirmPassword && <FieldError msg={errors.confirmPassword} />}
            </div>

            {/* Captcha */}
            <div className="mb-6 bg-gray-50 border border-gray-200 rounded-xl p-4">
              <p className="text-sm font-medium text-gray-600 mb-3">
                Security Verification <span className="text-red-500">*</span>
              </p>
              <div className="flex items-center gap-3">
                <div className="bg-artelus-blue text-white font-mono font-bold text-lg px-5 py-2.5 rounded-lg tracking-widest select-none">
                  {captcha.a} + {captcha.b} = ?
                </div>
                <button
                  type="button"
                  onClick={refreshCaptcha}
                  title="Refresh captcha"
                  className="p-2 text-gray-400 hover:text-artelus-orange transition"
                >
                  <RefreshCw size={18} />
                </button>
                <input
                  type="number"
                  placeholder="Answer"
                  value={values.captchaInput}
                  onChange={set('captchaInput')}
                  className={`w-28 border rounded-lg px-3 py-2.5 text-sm outline-none transition focus:ring-2 focus:ring-artelus-blue
                    ${errors.captchaInput ? 'border-red-400' : 'border-gray-300 focus:border-artelus-blue'}`}
                />
              </div>
              {errors.captchaInput && <FieldError msg={errors.captchaInput} />}
            </div>

            {/* Action buttons */}
            <div className="flex gap-3">
              <button
                type="submit"
                disabled={loading}
                className="flex-1 bg-artelus-orange hover:bg-artelus-orange-dark text-white font-semibold py-3 rounded-full text-sm transition disabled:opacity-60"
              >
                {loading ? 'Registering…' : 'Register'}
              </button>
              <button
                type="button"
                onClick={handleReset}
                className="flex-1 border-2 border-gray-300 hover:border-artelus-orange text-gray-600 hover:text-artelus-orange font-semibold py-3 rounded-full text-sm transition"
              >
                Reset
              </button>
            </div>

            {/* Back to login */}
            <div className="mt-5 text-center">
              <button
                type="button"
                onClick={() => navigate('/login')}
                className="inline-flex items-center gap-1.5 text-sm text-gray-500 hover:text-artelus-orange transition font-medium"
              >
                <ArrowLeft size={14} />
                Already have an account? Sign in
              </button>
            </div>
          </form>
        </div>
      </div>

      {/* Footer */}
      <p className="text-center text-xs text-gray-400 py-4">
        ArtelusHRM Portal &copy; 2005 – 2026{' '}
        <span className="font-medium text-gray-500">Artelus</span>. All rights reserved.
      </p>
    </div>
  )
}

/* ── Shared sub-components ── */

function inputCls(hasError: boolean) {
  return `w-full border rounded-lg px-4 py-3 text-sm outline-none transition focus:ring-2 focus:ring-artelus-blue placeholder-gray-400 ${
    hasError ? 'border-red-400 focus:ring-red-300' : 'border-gray-300 focus:border-artelus-blue'
  }`
}

function FieldError({ msg }: { msg: string }) {
  return <p className="text-red-500 text-xs mt-1">{msg}</p>
}

function ToggleEye({ show, onToggle }: { show: boolean; onToggle: () => void }) {
  return (
    <button
      type="button"
      onClick={onToggle}
      tabIndex={-1}
      className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
    >
      {show ? <EyeOff size={18} /> : <Eye size={18} />}
    </button>
  )
}
