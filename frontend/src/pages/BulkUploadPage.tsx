import { useState, useRef } from 'react'
import AppLayout from '../components/AppLayout'
import { Upload, Mail, CheckCircle, XCircle, AlertCircle, FileSpreadsheet, RefreshCw } from 'lucide-react'
import { api } from '../utils/api'

type Step = 'otp' | 'upload' | 'results'

interface UploadResult {
  row: number
  email: string
  status: 'created' | 'skipped' | 'error'
  message: string
}

interface UploadSummary {
  created: number
  skipped: number
  errors: number
  total: number
}

export default function BulkUploadPage() {
  const [step, setStep] = useState<Step>('otp')
  const [otpSent, setOtpSent] = useState(false)
  const [sendingOtp, setSendingOtp] = useState(false)
  const [otp, setOtp] = useState('')
  const [file, setFile] = useState<File | null>(null)
  const [uploading, setUploading] = useState(false)
  const [summary, setSummary] = useState<UploadSummary | null>(null)
  const [results, setResults] = useState<UploadResult[]>([])
  const [error, setError] = useState('')
  const fileRef = useRef<HTMLInputElement>(null)

  const sendOtp = async () => {
    setSendingOtp(true)
    setError('')
    try {
      await api.post('/bulk-upload/send-otp', {})
      setOtpSent(true)
    } catch (e: unknown) {
      const err = e as { detail?: string }
      setError(err?.detail ?? 'Failed to send OTP. Please try again.')
    } finally {
      setSendingOtp(false)
    }
  }

  const proceedToUpload = () => {
    if (!otp.trim()) { setError('Please enter the OTP.'); return }
    setError('')
    setStep('upload')
  }

  const handleUpload = async () => {
    if (!file) { setError('Please select an Excel file.'); return }
    if (!otp.trim()) { setError('OTP is missing. Please go back and request again.'); return }
    setUploading(true)
    setError('')
    try {
      const formData = new FormData()
      formData.append('otp', otp.trim())
      formData.append('file', file)
      const res = await api.postForm<{ summary: UploadSummary; results: UploadResult[] }>(
        '/bulk-upload/employees',
        formData,
      )
      setSummary(res.summary)
      setResults(res.results)
      setStep('results')
    } catch (e: unknown) {
      const err = e as { detail?: string }
      setError(err?.detail ?? 'Upload failed. Please check your file and OTP.')
    } finally {
      setUploading(false)
    }
  }

  const reset = () => {
    setStep('otp')
    setOtpSent(false)
    setOtp('')
    setFile(null)
    setSummary(null)
    setResults([])
    setError('')
  }

  const statusIcon = (status: UploadResult['status']) => {
    if (status === 'created') return <CheckCircle size={14} className="text-green-400 flex-shrink-0" />
    if (status === 'skipped') return <AlertCircle size={14} className="text-yellow-400 flex-shrink-0" />
    return <XCircle size={14} className="text-red-400 flex-shrink-0" />
  }

  const statusColor = (status: UploadResult['status']) => {
    if (status === 'created') return 'text-green-400'
    if (status === 'skipped') return 'text-yellow-400'
    return 'text-red-400'
  }

  return (
    <AppLayout title="Bulk Employee Upload">
      <div className="max-w-3xl mx-auto px-4 md:px-8 py-8">

        {/* Step indicator */}
        <div className="flex items-center gap-2 mb-8">
          {(['otp', 'upload', 'results'] as Step[]).map((s, i) => {
            const labels = ['Verify OTP', 'Upload File', 'Results']
            const done = step === 'results' || (step === 'upload' && s === 'otp')
            const active = step === s
            return (
              <div key={s} className="flex items-center gap-2">
                {i > 0 && <div className={`h-px w-10 ${done || active ? 'bg-[#F47B35]/50' : 'bg-white/[0.07]'}`} />}
                <div className="flex items-center gap-1.5">
                  <div className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold transition-colors ${
                    done ? 'bg-green-500 text-white' : active ? 'bg-[#F47B35] text-white' : 'bg-white/[0.07] text-gray-500'
                  }`}>
                    {done ? '✓' : i + 1}
                  </div>
                  <span className={`text-xs font-semibold ${active ? 'text-white' : 'text-gray-500'}`}>{labels[i]}</span>
                </div>
              </div>
            )
          })}
        </div>

        {/* Error banner */}
        {error && (
          <div className="mb-5 flex items-start gap-2.5 px-4 py-3 rounded-xl bg-red-500/10 border border-red-500/20 text-red-400 text-sm">
            <XCircle size={16} className="flex-shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {/* Step 1: OTP */}
        {step === 'otp' && (
          <div className="rounded-2xl bg-[#111827] border border-white/[0.07] p-6 space-y-5">
            <div>
              <h2 className="text-lg font-bold text-white mb-1">Step 1 — Verify Your Identity</h2>
              <p className="text-sm text-gray-400">An OTP will be sent to your registered email. Enter it below to proceed.</p>
            </div>

            <button
              onClick={sendOtp}
              disabled={sendingOtp || otpSent}
              className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#F47B35]/10 border border-[#F47B35]/30 text-[#F47B35] text-sm font-semibold hover:bg-[#F47B35]/20 transition disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <Mail size={15} />
              {sendingOtp ? 'Sending…' : otpSent ? 'OTP Sent — Resend?' : 'Send OTP to My Email'}
            </button>

            {otpSent && (
              <div>
                <label className="block text-[10px] font-bold tracking-widest uppercase text-gray-500 mb-1.5">
                  Enter OTP
                </label>
                <input
                  type="text"
                  maxLength={6}
                  value={otp}
                  onChange={e => setOtp(e.target.value.replace(/\D/g, ''))}
                  placeholder="6-digit code"
                  className="w-40 px-4 py-2.5 rounded-xl bg-white/[0.04] border border-white/[0.12] text-white text-sm tracking-widest outline-none focus:border-[#F47B35]/60 placeholder-gray-700"
                />
              </div>
            )}

            {otpSent && (
              <button
                onClick={proceedToUpload}
                className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-[#F47B35] to-[#E8561E] text-white font-bold text-sm hover:from-[#FF9A5C] hover:to-[#F47B35] transition"
              >
                Continue →
              </button>
            )}
          </div>
        )}

        {/* Step 2: Upload */}
        {step === 'upload' && (
          <div className="rounded-2xl bg-[#111827] border border-white/[0.07] p-6 space-y-5">
            <div>
              <h2 className="text-lg font-bold text-white mb-1">Step 2 — Upload Employee Excel</h2>
              <p className="text-sm text-gray-400">Upload your filled-in Excel file. All employees will be created as <span className="text-white font-semibold">Employee</span> role.</p>
            </div>

            {/* Required columns hint */}
            <div className="rounded-xl bg-white/[0.03] border border-white/[0.06] px-4 py-3">
              <p className="text-[10px] font-bold tracking-widest uppercase text-gray-500 mb-2">Required columns</p>
              <div className="flex flex-wrap gap-1.5">
                {['first_name','last_name','email','password','phone','department','designation','date_of_joining'].map(c => (
                  <span key={c} className="px-2 py-0.5 rounded-md bg-[#F47B35]/10 text-[#F47B35] text-xs font-mono">{c}</span>
                ))}
              </div>
              <p className="text-[10px] font-bold tracking-widest uppercase text-gray-500 mt-3 mb-2">Optional columns</p>
              <div className="flex flex-wrap gap-1.5">
                {['date_of_birth','emergency_contact_name','emergency_contact_phone','personal_address_line1','personal_address_line2','personal_city','personal_state','personal_pincode','personal_country'].map(c => (
                  <span key={c} className="px-2 py-0.5 rounded-md bg-white/[0.05] text-gray-400 text-xs font-mono">{c}</span>
                ))}
              </div>
            </div>

            {/* File picker */}
            <div>
              <input
                ref={fileRef}
                type="file"
                accept=".xlsx"
                className="hidden"
                onChange={e => setFile(e.target.files?.[0] ?? null)}
              />
              <button
                onClick={() => fileRef.current?.click()}
                className="flex items-center gap-2.5 px-4 py-3 rounded-xl border-2 border-dashed border-white/[0.1] hover:border-[#F47B35]/40 text-gray-400 hover:text-white text-sm transition w-full justify-center"
              >
                <FileSpreadsheet size={18} />
                {file ? file.name : 'Click to select .xlsx file'}
              </button>
            </div>

            <div className="flex gap-3 pt-1">
              <button
                onClick={handleUpload}
                disabled={uploading || !file}
                className="flex items-center gap-2 px-6 py-2.5 rounded-xl bg-gradient-to-r from-[#F47B35] to-[#E8561E] text-white font-bold text-sm hover:from-[#FF9A5C] hover:to-[#F47B35] transition disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <Upload size={15} />
                {uploading ? 'Uploading…' : 'Upload & Create Employees'}
              </button>
              <button onClick={reset} className="px-4 py-2.5 rounded-xl border border-white/10 text-gray-400 text-sm hover:text-white transition">
                Back
              </button>
            </div>
          </div>
        )}

        {/* Step 3: Results */}
        {step === 'results' && summary && (
          <div className="space-y-5">
            {/* Summary cards */}
            <div className="grid grid-cols-3 gap-3">
              {[
                { label: 'Created', value: summary.created, color: 'text-green-400', bg: 'bg-green-500/10 border-green-500/20' },
                { label: 'Skipped', value: summary.skipped, color: 'text-yellow-400', bg: 'bg-yellow-500/10 border-yellow-500/20' },
                { label: 'Errors', value: summary.errors, color: 'text-red-400', bg: 'bg-red-500/10 border-red-500/20' },
              ].map(s => (
                <div key={s.label} className={`rounded-xl border px-4 py-3 ${s.bg}`}>
                  <p className={`text-2xl font-bold ${s.color}`}>{s.value}</p>
                  <p className="text-xs text-gray-400 mt-0.5">{s.label}</p>
                </div>
              ))}
            </div>

            {/* Results table */}
            <div className="rounded-2xl bg-[#111827] border border-white/[0.07] overflow-hidden">
              <div className="px-5 py-3 border-b border-white/[0.07] flex items-center justify-between">
                <p className="text-sm font-semibold text-white">{summary.total} rows processed</p>
                <button onClick={reset} className="flex items-center gap-1.5 text-xs text-[#F47B35] hover:text-[#FF9A5C] transition font-semibold">
                  <RefreshCw size={12} /> New Upload
                </button>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-white/[0.07]">
                      {['Row', 'Email', 'Status', 'Message'].map(h => (
                        <th key={h} className="text-left px-4 py-2.5 text-[10px] font-bold tracking-widest uppercase text-gray-500">{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {results.map((r, i) => (
                      <tr key={i} className="border-b border-white/[0.04] hover:bg-white/[0.02] transition">
                        <td className="px-4 py-2.5 text-gray-500 text-xs">{r.row}</td>
                        <td className="px-4 py-2.5 text-gray-300 font-mono text-xs">{r.email}</td>
                        <td className="px-4 py-2.5">
                          <span className={`flex items-center gap-1 text-xs font-semibold ${statusColor(r.status)}`}>
                            {statusIcon(r.status)}
                            {r.status}
                          </span>
                        </td>
                        <td className="px-4 py-2.5 text-gray-400 text-xs">{r.message}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}
      </div>
    </AppLayout>
  )
}
