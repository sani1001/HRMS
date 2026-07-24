import { useState, useCallback, useRef, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Eye, EyeOff, Mail, User, Lock, RefreshCw, ChevronDown,
  KeyRound, Briefcase, CheckCircle, Send, ShieldCheck,
} from 'lucide-react'
import ArtelusLogo from '../components/ArtelusLogo'

type Designation = 'employee' | 'intern' | 'contractor' | 'hr' | 'product_owner' | 'project_manager' | 'it_manager'

const DESIGNATIONS: { value: Designation; label: string; requiresToken: boolean }[] = [
  { value: 'employee', label: 'Employee', requiresToken: true },
  { value: 'intern', label: 'Intern', requiresToken: true },
  { value: 'contractor', label: 'Contractor', requiresToken: true },
  { value: 'hr', label: 'HR', requiresToken: true },
  { value: 'product_owner', label: 'Admin', requiresToken: true },
  { value: 'project_manager', label: 'Project Manager', requiresToken: true },
  { value: 'it_manager', label: 'IT Manager', requiresToken: true },
]

interface FormValues {
  email: string
  firstName: string
  lastName: string
  password: string
  confirmPassword: string
  captchaInput: string
  designation: Designation
  accessToken: string
}

interface FormErrors {
  email?: string
  otp?: string
  firstName?: string
  lastName?: string
  password?: string
  confirmPassword?: string
  captchaInput?: string
  designation?: string
  accessToken?: string
  api?: string
}

const CAPTCHA_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'

function generateCaptchaText(): string {
  let text = ''
  for (let i = 0; i < 5; i++) text += CAPTCHA_CHARS[Math.floor(Math.random() * CAPTCHA_CHARS.length)]
  return text
}

function drawCaptcha(canvas: HTMLCanvasElement, text: string) {
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  const W = canvas.width, H = canvas.height
  const bg = ctx.createLinearGradient(0, 0, W, H)
  bg.addColorStop(0, '#1a2535')
  bg.addColorStop(1, '#1e293b')
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, W, H)
  for (let i = 0; i < 120; i++) {
    ctx.fillStyle = `rgba(255,255,255,${0.04 + Math.random() * 0.08})`
    ctx.fillRect(Math.random() * W, Math.random() * H, 1, 1)
  }
  for (let i = 0; i < 5; i++) {
    ctx.beginPath()
    ctx.strokeStyle = `rgba(244,123,53,${0.12 + Math.random() * 0.18})`
    ctx.lineWidth = 1 + Math.random()
    ctx.moveTo(Math.random() * W, Math.random() * H)
    ctx.bezierCurveTo(Math.random() * W, Math.random() * H, Math.random() * W, Math.random() * H, Math.random() * W, Math.random() * H)
    ctx.stroke()
  }
  const colors = ['#F47B35', '#FF9A5C', '#FFB347', '#FF8C69', '#FFA500']
  const charW = (W - 20) / text.length
  text.split('').forEach((char, i) => {
    ctx.save()
    ctx.translate(10 + charW * i + charW / 2, H / 2 + (Math.random() - 0.5) * 8)
    ctx.rotate((Math.random() - 0.5) * 0.5)
    ctx.fillStyle = colors[i % colors.length]
    ctx.font = `bold ${22 + Math.floor(Math.random() * 7)}px 'Courier New', monospace`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(char, 0, 0)
    ctx.restore()
  })
}

function CaptchaCanvas({ text }: { text: string }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => { if (ref.current) drawCaptcha(ref.current, text) }, [text])
  return <canvas ref={ref} width={200} height={60} className="rounded-lg border border-[#2d3f55] select-none flex-shrink-0" />
}

const INITIAL_VALUES: FormValues = {
  email: '', firstName: '', lastName: '',
  password: '', confirmPassword: '', captchaInput: '',
  designation: 'employee', accessToken: '',
}

const OTP_EXPIRY_SECONDS = 600 // 10 min

export default function RegisterPage() {
  const navigate = useNavigate()
  const [values, setValues] = useState<FormValues>(INITIAL_VALUES)
  const [errors, setErrors] = useState<FormErrors>({})
  const [showPassword, setShowPassword] = useState(false)
  const [showConfirm, setShowConfirm] = useState(false)
  const [showToken, setShowToken] = useState(false)
  const [captchaText, setCaptchaText] = useState(generateCaptchaText)
  const [loading, setLoading] = useState(false)
  const [success, setSuccess] = useState(false)

  // OTP state
  const [otpSent, setOtpSent] = useState(false)
  const [otpValue, setOtpValue] = useState('')
  const [otpVerified, setOtpVerified] = useState(false)
  const [verificationToken, setVerificationToken] = useState('')
  const [otpLoading, setOtpLoading] = useState(false)
  const [otpVerifyLoading, setOtpVerifyLoading] = useState(false)
  const [countdown, setCountdown] = useState(0)
  const countdownRef = useRef<ReturnType<typeof setInterval> | null>(null)

  const startCountdown = () => {
    setCountdown(OTP_EXPIRY_SECONDS)
    if (countdownRef.current) clearInterval(countdownRef.current)
    countdownRef.current = setInterval(() => {
      setCountdown(c => {
        if (c <= 1) { clearInterval(countdownRef.current!); return 0 }
        return c - 1
      })
    }, 1000)
  }

  useEffect(() => () => { if (countdownRef.current) clearInterval(countdownRef.current) }, [])

  const refreshCaptcha = useCallback(() => {
    setCaptchaText(generateCaptchaText())
    setValues(v => ({ ...v, captchaInput: '' }))
    setErrors(prev => ({ ...prev, captchaInput: undefined }))
  }, [])

  function set(field: keyof FormValues) {
    return (e: React.ChangeEvent<HTMLInputElement>) => {
      setValues(v => ({ ...v, [field]: e.target.value }))
      setErrors(prev => ({ ...prev, [field]: undefined }))
    }
  }

  function setDesignation(val: Designation) {
    setValues(v => ({ ...v, designation: val, accessToken: '' }))
    setErrors(prev => ({ ...prev, designation: undefined, accessToken: undefined }))
  }

  const selectedDesig = DESIGNATIONS.find(d => d.value === values.designation)!

  // Send OTP
  async function handleSendOTP() {
    const emailRx = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
    if (!values.email.trim() || !emailRx.test(values.email)) {
      setErrors(prev => ({ ...prev, email: 'Enter a valid email address first' }))
      return
    }
    setOtpLoading(true)
    setErrors(prev => ({ ...prev, email: undefined, otp: undefined }))
    try {
      const res = await fetch('/api/v1/auth/send-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: values.email.trim().toLowerCase() }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.detail || 'Failed to send OTP')
      setOtpSent(true)
      setOtpValue('')
      setOtpVerified(false)
      startCountdown()
    } catch (e: unknown) {
      setErrors(prev => ({ ...prev, email: e instanceof Error ? e.message : 'Failed to send OTP' }))
    } finally { setOtpLoading(false) }
  }

  // Verify OTP
  async function handleVerifyOTP() {
    if (otpValue.trim().length !== 6) {
      setErrors(prev => ({ ...prev, otp: 'Enter the 6-digit OTP from your email' }))
      return
    }
    setOtpVerifyLoading(true)
    setErrors(prev => ({ ...prev, otp: undefined }))
    try {
      const res = await fetch('/api/v1/auth/verify-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: values.email.trim().toLowerCase(), otp: otpValue.trim() }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.detail || 'Invalid OTP')
      setVerificationToken(data.verification_token)
      setOtpVerified(true)
      if (countdownRef.current) clearInterval(countdownRef.current)
      setCountdown(0)
    } catch (e: unknown) {
      setErrors(prev => ({ ...prev, otp: e instanceof Error ? e.message : 'Invalid OTP' }))
    } finally { setOtpVerifyLoading(false) }
  }

  function validate(): FormErrors {
    const errs: FormErrors = {}
    const emailRx = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
    if (!values.email.trim()) errs.email = 'Email is required'
    else if (!emailRx.test(values.email)) errs.email = 'Enter a valid email address'
    else if (!otpVerified) errs.email = 'Please verify your email with the OTP before registering'
    if (!values.firstName.trim()) errs.firstName = 'First name is required'
    if (!values.lastName.trim()) errs.lastName = 'Last name is required'
    if (!values.password) errs.password = 'Password is required'
    else if (values.password.length < 8) errs.password = 'At least 8 characters'
    else if (!/[A-Z]/.test(values.password)) errs.password = 'Must contain an uppercase letter'
    else if (!/[0-9]/.test(values.password)) errs.password = 'Must contain a number'
    if (!values.confirmPassword) errs.confirmPassword = 'Please confirm your password'
    else if (values.confirmPassword !== values.password) errs.confirmPassword = 'Passwords do not match'
    if (selectedDesig.requiresToken && !values.accessToken.trim())
      errs.accessToken = `Access token is required for ${selectedDesig.label} registration`
    if (!values.captchaInput.trim()) errs.captchaInput = 'Please enter the security code'
    else if (values.captchaInput.trim().toUpperCase() !== captchaText) {
      errs.captchaInput = 'Incorrect code – try again'
      refreshCaptcha()
    }
    return errs
  }

  function handleReset() {
    setValues(INITIAL_VALUES); setErrors({}); refreshCaptcha()
    setOtpSent(false); setOtpValue(''); setOtpVerified(false)
    setVerificationToken(''); setCountdown(0)
    if (countdownRef.current) clearInterval(countdownRef.current)
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    const errs = validate()
    if (Object.keys(errs).length) { setErrors(errs); return }
    setLoading(true); setErrors({})
    try {
      const body: Record<string, string> = {
        email: values.email.trim().toLowerCase(),
        first_name: values.firstName,
        last_name: values.lastName,
        password: values.password,
        role: values.designation,
        otp_verification_token: verificationToken,
      }
      if (selectedDesig.requiresToken && values.accessToken.trim())
        body.access_token = values.accessToken.trim()
      const res = await fetch('/api/v1/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      const text = await res.text()
      let data: { detail?: unknown } = {}
      try { data = JSON.parse(text) } catch { /* non-JSON */ }
      if (!res.ok) {
        const detail = data.detail
        const msg = Array.isArray(detail)
          ? detail.map((d: { msg: string }) => d.msg.replace(/^Value error, /, '')).join(', ')
          : typeof detail === 'string' ? detail
          : 'Server error. Make sure all Docker services are running.'
        throw new Error(msg)
      }
      setSuccess(true)
    } catch (err: unknown) {
      if (err instanceof TypeError)
        return setErrors({ api: 'Cannot connect to server. Make sure the backend is running.' })
      setErrors({ api: err instanceof Error ? err.message : 'Something went wrong' })
    } finally { setLoading(false) }
  }

  const fmtCountdown = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`

  if (success) {
    return (
      <div className="min-h-screen flex items-center justify-center px-4 bg-gradient-to-br from-[#FF9A5C] via-[#F47B35] to-[#E8561E]">
        <div className="bg-[#111827] border border-white/5 rounded-2xl shadow-2xl p-10 text-center max-w-sm w-full">
          <div className="w-16 h-16 bg-green-500/20 rounded-full flex items-center justify-center mx-auto mb-4">
            <CheckCircle size={32} className="text-green-400" />
          </div>
          <h2 className="text-xl font-bold text-white mb-2">Account Created!</h2>
          <p className="text-gray-400 text-sm mb-6">
            The {selectedDesig.label} account has been registered successfully.
          </p>
          <div className="flex flex-col gap-2">
            <button onClick={() => { setSuccess(false); handleReset() }}
              className="w-full bg-gradient-to-r from-[#F47B35] to-[#E8561E] hover:from-[#FF9A5C] hover:to-[#F47B35] text-white font-bold py-3 rounded-xl text-sm transition shadow-lg shadow-orange-900/40">
              Register Another Employee
            </button>
            <button onClick={() => navigate(sessionStorage.getItem('access_token') ? '/dashboard' : '/login')}
              className="w-full border border-white/10 text-gray-400 hover:text-white hover:border-white/20 font-bold py-3 rounded-xl text-sm transition">
              {sessionStorage.getItem('access_token') ? 'Back to Dashboard' : 'Go to Login'}
            </button>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen flex flex-col items-center justify-center px-4 py-8 relative overflow-hidden bg-gradient-to-br from-[#FF9A5C] via-[#F47B35] to-[#E8561E]">
      <div className="absolute -top-24 -right-24 w-96 h-96 bg-white/10 rounded-full blur-sm pointer-events-none" />
      <div className="absolute -bottom-32 -left-32 w-[30rem] h-[30rem] bg-black/10 rounded-full pointer-events-none" />
      <div className="absolute top-16 left-16 w-12 h-12 bg-white/15 rounded-full pointer-events-none" />
      <div className="absolute bottom-20 right-20 w-16 h-16 bg-white/10 rounded-full pointer-events-none" />

      <div className="relative z-10 bg-white rounded-2xl px-10 py-5 shadow-2xl mb-7">
        <ArtelusLogo size="md" />
      </div>

      <div className="relative z-10 w-full max-w-lg rounded-2xl overflow-hidden bg-[#111827] border border-white/5 shadow-[0_0_60px_rgba(0,0,0,0.4),0_0_30px_rgba(232,86,30,0.15)]">
        <div className="h-[3px] w-full bg-gradient-to-r from-[#FF9A5C] via-[#E8561E] to-[#FF9A5C]" />

        <div className="px-8 py-7">
          {errors.api && (
            <div className="mb-5 px-4 py-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-400 text-sm">{errors.api}</div>
          )}

          <form onSubmit={handleSubmit} noValidate autoComplete="off">

            {/* ── EMAIL + OTP ── */}
            <div className="mb-4">
              <label className="flex items-center gap-1.5 text-xs font-bold tracking-wider uppercase text-gray-400 mb-2">
                <Mail size={12} /> Email Address <span className="text-red-500">*</span>
              </label>

              {/* Email input row */}
              <div className="flex gap-2">
                <div className="flex-1 relative">
                  <input
                    type="email"
                    autoComplete="off"
                    placeholder="you@example.com"
                    value={values.email}
                    onChange={e => {
                      set('email')(e)
                      if (otpVerified || otpSent) {
                        setOtpSent(false); setOtpVerified(false)
                        setOtpValue(''); setVerificationToken('')
                        if (countdownRef.current) clearInterval(countdownRef.current)
                        setCountdown(0)
                      }
                    }}
                    disabled={otpVerified}
                    className={inputCls(!!errors.email) + (otpVerified ? ' opacity-60 cursor-not-allowed' : '')}
                  />
                  {otpVerified && (
                    <CheckCircle size={16} className="absolute right-3 top-1/2 -translate-y-1/2 text-green-400" />
                  )}
                </div>
                {!otpVerified && (
                  <button
                    type="button"
                    onClick={handleSendOTP}
                    disabled={otpLoading || !values.email.trim()}
                    className="flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#F47B35]/15 border border-[#F47B35]/30 text-[#F47B35] text-xs font-bold hover:bg-[#F47B35]/25 transition disabled:opacity-40 whitespace-nowrap flex-shrink-0"
                  >
                    {otpLoading
                      ? <div className="w-3.5 h-3.5 border-2 border-[#F47B35]/30 border-t-[#F47B35] rounded-full animate-spin" />
                      : <Send size={13} />
                    }
                    {otpSent ? 'Resend' : 'Send OTP'}
                  </button>
                )}
              </div>

              {errors.email && <FieldError msg={errors.email} />}

              {/* OTP verified badge */}
              {otpVerified && (
                <div className="mt-2 flex items-center gap-1.5 text-green-400 text-xs font-semibold">
                  <ShieldCheck size={14} />
                  Email verified successfully
                </div>
              )}

              {/* OTP input section */}
              {otpSent && !otpVerified && (
                <div className="mt-3 p-4 rounded-xl bg-blue-500/5 border border-blue-500/20">
                  <div className="flex items-center justify-between mb-2">
                    <p className="text-[11px] font-bold text-blue-400 flex items-center gap-1.5">
                      <ShieldCheck size={13} /> Enter OTP sent to your email
                    </p>
                    {countdown > 0 && (
                      <span className="text-[10px] text-gray-500 font-mono">
                        Expires in {fmtCountdown(countdown)}
                      </span>
                    )}
                    {countdown === 0 && (
                      <span className="text-[10px] text-red-400 font-semibold">Expired</span>
                    )}
                  </div>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      inputMode="numeric"
                      maxLength={6}
                      autoComplete="off"
                      placeholder="6-digit OTP"
                      value={otpValue}
                      autoFocus
                      onChange={e => {
                        const val = e.target.value.replace(/\D/g, '')
                        setOtpValue(val)
                        setErrors(prev => ({ ...prev, otp: undefined }))
                        if (val.length === 6 && countdown > 0) {
                          // auto-verify on 6th digit
                          setTimeout(() => {
                            setOtpVerifyLoading(true)
                            fetch('/api/v1/auth/verify-otp', {
                              method: 'POST',
                              headers: { 'Content-Type': 'application/json' },
                              body: JSON.stringify({ email: values.email.trim().toLowerCase(), otp: val }),
                            })
                              .then(r => r.json().then(d => ({ ok: r.ok, d })))
                              .then(({ ok, d }) => {
                                if (!ok) { setErrors(prev => ({ ...prev, otp: d.detail || 'Invalid OTP' })); return }
                                setVerificationToken(d.verification_token)
                                setOtpVerified(true)
                                if (countdownRef.current) clearInterval(countdownRef.current)
                                setCountdown(0)
                              })
                              .catch(() => setErrors(prev => ({ ...prev, otp: 'Verification failed. Try again.' })))
                              .finally(() => setOtpVerifyLoading(false))
                          }, 0)
                        }
                      }}
                      className="flex-1 bg-[#111827] border border-[#2d3f55] rounded-xl px-4 py-2.5 text-sm text-white font-mono tracking-[0.3em] outline-none focus:border-[#F47B35] focus:ring-1 focus:ring-[#F47B35]/20 transition"
                    />
                    <button
                      type="button"
                      onClick={handleVerifyOTP}
                      disabled={otpVerifyLoading || otpValue.length !== 6 || countdown === 0}
                      className="flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-green-500/15 border border-green-500/25 text-green-400 text-xs font-bold hover:bg-green-500/25 transition disabled:opacity-40"
                    >
                      {otpVerifyLoading
                        ? <div className="w-3.5 h-3.5 border-2 border-green-400/30 border-t-green-400 rounded-full animate-spin" />
                        : <CheckCircle size={13} />
                      }
                      Verify
                    </button>
                  </div>
                  {errors.otp && <FieldError msg={errors.otp} />}
                </div>
              )}
            </div>

            {/* First + Last name */}
            <div className="mb-4 grid grid-cols-2 gap-3">
              <div>
                <label className="flex items-center gap-1.5 text-xs font-bold tracking-wider uppercase text-gray-400 mb-2">
                  <User size={12} /> First Name <span className="text-red-500">*</span>
                </label>
                <input type="text" autoComplete="off" placeholder="First name" value={values.firstName} onChange={set('firstName')} className={inputCls(!!errors.firstName)} />
                {errors.firstName && <FieldError msg={errors.firstName} />}
              </div>
              <div>
                <label className="block text-xs font-bold tracking-wider uppercase text-gray-400 mb-2">
                  Last Name <span className="text-red-500">*</span>
                </label>
                <input type="text" autoComplete="off" placeholder="Last name" value={values.lastName} onChange={set('lastName')} className={inputCls(!!errors.lastName)} />
                {errors.lastName && <FieldError msg={errors.lastName} />}
              </div>
            </div>

            {/* Designation */}
            <div className="mb-4">
              <label className="flex items-center gap-1.5 text-xs font-bold tracking-wider uppercase text-gray-400 mb-2">
                <Briefcase size={12} /> Designation <span className="text-red-500">*</span>
              </label>
              <div className="relative">
                <select
                  value={values.designation}
                  onChange={e => setDesignation(e.target.value as Designation)}
                  className={`w-full appearance-none bg-[#1e293b] border rounded-xl px-4 py-3 text-sm text-white outline-none transition focus:ring-1 pr-10 ${errors.designation ? 'border-red-500/60 focus:border-red-500 focus:ring-red-500/20' : 'border-[#2d3f55] focus:border-[#F47B35] focus:ring-[#F47B35]/20'}`}
                >
                  {DESIGNATIONS.map(d => (
                    <option key={d.value} value={d.value} className="bg-[#1e293b]">
                      {d.label}{d.requiresToken ? ' (requires access token)' : ''}
                    </option>
                  ))}
                </select>
                <ChevronDown size={15} className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-500 pointer-events-none" />
              </div>
              {errors.designation && <FieldError msg={errors.designation} />}
            </div>

            {/* Access Token */}
            {selectedDesig.requiresToken && (
              <div className="mb-4 bg-amber-500/5 border border-amber-500/20 rounded-xl p-4">
                <label className="flex items-center gap-1.5 text-xs font-bold tracking-wider uppercase text-amber-400 mb-2">
                  <KeyRound size={12} /> Access Token <span className="text-red-500">*</span>
                </label>
                <p className="text-xs text-gray-500 mb-3">
                  {selectedDesig.label} registration requires an access token created by the administrator.
                </p>
                <div className="relative">
                  <input
                    type={showToken ? 'text' : 'password'}
                    autoComplete="off"
                    placeholder="Paste your access token here"
                    value={values.accessToken}
                    onChange={set('accessToken')}
                    className={`w-full bg-[#111827] border rounded-xl px-4 py-3 text-sm text-white placeholder-gray-600 outline-none transition focus:ring-1 pr-11 ${errors.accessToken ? 'border-red-500/60 focus:border-red-500 focus:ring-red-500/20' : 'border-[#2d3f55] focus:border-[#F47B35] focus:ring-[#F47B35]/20'}`}
                  />
                  <ToggleEye show={showToken} onToggle={() => setShowToken(v => !v)} />
                </div>
                {errors.accessToken && <FieldError msg={errors.accessToken} />}
              </div>
            )}

            {/* Password */}
            <div className="mb-4">
              <label className="flex items-center gap-1.5 text-xs font-bold tracking-wider uppercase text-gray-400 mb-2">
                <Lock size={12} /> Password <span className="text-red-500">*</span>
              </label>
              <div className="relative">
                <input type={showPassword ? 'text' : 'password'} autoComplete="new-password" placeholder="Min 8 chars, 1 uppercase, 1 number"
                  value={values.password} onChange={set('password')} className={inputCls(!!errors.password) + ' pr-11'} />
                <ToggleEye show={showPassword} onToggle={() => setShowPassword(v => !v)} />
              </div>
              {errors.password && <FieldError msg={errors.password} />}
            </div>

            {/* Confirm Password */}
            <div className="mb-5">
              <label className="flex items-center gap-1.5 text-xs font-bold tracking-wider uppercase text-gray-400 mb-2">
                <Lock size={12} /> Confirm Password <span className="text-red-500">*</span>
              </label>
              <div className="relative">
                <input type={showConfirm ? 'text' : 'password'} autoComplete="new-password" placeholder="Re-enter your password"
                  value={values.confirmPassword} onChange={set('confirmPassword')} className={inputCls(!!errors.confirmPassword) + ' pr-11'} />
                <ToggleEye show={showConfirm} onToggle={() => setShowConfirm(v => !v)} />
              </div>
              {errors.confirmPassword && <FieldError msg={errors.confirmPassword} />}
            </div>

            {/* Captcha */}
            <div className="mb-6 bg-[#1e293b] border border-[#2d3f55] rounded-xl p-4">
              <p className="text-xs font-bold tracking-wider uppercase text-gray-400 mb-3">
                Security Verification <span className="text-red-500">*</span>
              </p>
              <p className="text-[10px] text-gray-500 mb-3">Type the 5 characters shown in the image below</p>
              <div className="flex items-center gap-3 flex-wrap">
                <CaptchaCanvas text={captchaText} />
                <button type="button" onClick={refreshCaptcha} title="New code"
                  className="p-2 text-gray-500 hover:text-[#F47B35] transition flex-shrink-0">
                  <RefreshCw size={17} />
                </button>
                <input
                  type="text" placeholder="ENTER CODE" value={values.captchaInput}
                  onChange={set('captchaInput')} maxLength={5} autoComplete="off"
                  className={`w-32 bg-[#111827] border rounded-lg px-3 py-2.5 text-sm text-white font-mono tracking-widest outline-none transition focus:ring-1 uppercase ${errors.captchaInput ? 'border-red-500/60 focus:ring-red-500/20' : 'border-[#2d3f55] focus:border-[#F47B35] focus:ring-[#F47B35]/20'}`}
                />
              </div>
              {errors.captchaInput && <FieldError msg={errors.captchaInput} />}
            </div>

            {/* Submit */}
            <div className="flex gap-3">
              <button type="submit" disabled={loading || !otpVerified}
                className="flex-1 bg-gradient-to-r from-[#F47B35] to-[#E8561E] hover:from-[#FF9A5C] hover:to-[#F47B35] text-white font-bold py-3 rounded-xl text-sm transition-all shadow-[0_4px_20px_rgba(232,86,30,0.4)] disabled:opacity-50 active:scale-[0.98]">
                {loading ? 'Registering…' : 'Register'}
              </button>
              <button type="button" onClick={handleReset}
                className="flex-1 border border-[#2d3f55] hover:border-[#F47B35] text-gray-400 hover:text-[#F47B35] font-bold py-3 rounded-xl text-sm transition">
                Reset
              </button>
            </div>

            {!otpVerified && (
              <p className="text-center text-[10px] text-gray-600 mt-2">
                Verify your email with OTP to enable registration
              </p>
            )}

            <div className="mt-5 text-center">
              <button type="button" onClick={() => navigate('/login')}
                className="inline-flex items-center gap-1.5 text-sm text-gray-500 hover:text-[#F47B35] transition font-medium">
                ← Already have an account? Sign in
              </button>
            </div>
          </form>
        </div>
      </div>

      <p className="relative z-10 text-white/40 text-xs mt-7 text-center">
        ArtelusHRM Portal &copy; 2005–2026 Artelus. All rights reserved.
      </p>
    </div>
  )
}

function inputCls(hasError: boolean) {
  return `w-full bg-[#1e293b] border rounded-xl px-4 py-3 text-sm text-white placeholder-gray-600 outline-none transition focus:ring-1 ${hasError ? 'border-red-500/60 focus:border-red-500 focus:ring-red-500/20' : 'border-[#2d3f55] focus:border-[#F47B35] focus:ring-[#F47B35]/20'}`
}

function FieldError({ msg }: { msg: string }) {
  return <p className="text-red-400 text-xs mt-1">{msg}</p>
}

function ToggleEye({ show, onToggle }: { show: boolean; onToggle: () => void }) {
  return (
    <button type="button" onClick={onToggle} tabIndex={-1}
      className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-500 hover:text-gray-300 transition">
      {show ? <EyeOff size={17} /> : <Eye size={17} />}
    </button>
  )
}
