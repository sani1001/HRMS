import { useState, useRef, useCallback } from 'react'
import AppLayout from '../../components/AppLayout'
import {
  Upload, FileText, X, AlertCircle, CheckCircle, XCircle,
  RefreshCw, Eye, ChevronRight, Fingerprint,
} from 'lucide-react'

type Step = 'select' | 'preview' | 'result'

interface ParsedRow {
  [key: string]: string
}

interface UploadResult {
  inserted: number
  skipped: number
  errors: number
  total: number
  error_details: { row: number; reason: string }[]
}

const MAX_PREVIEW_ROWS = 50

function parseCSV(text: string): { headers: string[]; rows: ParsedRow[] } {
  const lines = text.split(/\r?\n/).filter(l => l.trim())
  if (lines.length === 0) return { headers: [], rows: [] }
  const headers = lines[0].split(',').map(h => h.trim().replace(/^"|"$/g, ''))
  const rows = lines.slice(1).map(line => {
    const cells = line.split(',').map(c => c.trim().replace(/^"|"$/g, ''))
    const obj: ParsedRow = {}
    headers.forEach((h, i) => { obj[h] = cells[i] ?? '' })
    return obj
  })
  return { headers, rows }
}

function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

export default function PunchDataUploadPage() {
  const [step, setStep] = useState<Step>('select')
  const [file, setFile] = useState<File | null>(null)
  const [dragging, setDragging] = useState(false)
  const [headers, setHeaders] = useState<string[]>([])
  const [rows, setRows] = useState<ParsedRow[]>([])
  const [totalRows, setTotalRows] = useState(0)
  const [parseError, setParseError] = useState('')
  const [uploading, setUploading] = useState(false)
  const [uploadError, setUploadError] = useState('')
  const [result, setResult] = useState<UploadResult | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)

  const processFile = async (f: File) => {
    setParseError('')
    setFile(f)

    const ext = f.name.split('.').pop()?.toLowerCase()
    if (!['csv', 'txt'].includes(ext ?? '')) {
      setParseError('Please select a CSV or TXT file exported from the punch machine.')
      return
    }

    const text = await f.text()
    const { headers: h, rows: r } = parseCSV(text)

    if (h.length === 0 || r.length === 0) {
      setParseError('The file appears to be empty or could not be parsed. Please check the file.')
      return
    }

    setHeaders(h)
    setTotalRows(r.length)
    setRows(r.slice(0, MAX_PREVIEW_ROWS))
    setStep('preview')
  }

  const handleFileInput = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0]
    if (f) processFile(f)
    e.target.value = ''
  }

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault()
    setDragging(false)
    const f = e.dataTransfer.files[0]
    if (f) processFile(f)
  }, [])

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault()
    setDragging(true)
  }

  const handleDragLeave = () => setDragging(false)

  const handleUpload = async () => {
    if (!file) return
    setUploading(true)
    setUploadError('')
    try {
      const formData = new FormData()
      formData.append('file', file)
      // Endpoint will be wired once backend is ready
      const res = await fetch('/api/v1/admin/punch-upload', {
        method: 'POST',
        headers: { Authorization: `Bearer ${sessionStorage.getItem('access_token') ?? ''}` },
        body: formData,
      })
      if (!res.ok) {
        const data = await res.json().catch(() => ({}))
        throw new Error(data?.detail ?? `Server error (${res.status})`)
      }
      const data: UploadResult = await res.json()
      setResult(data)
      setStep('result')
    } catch (e: unknown) {
      setUploadError(e instanceof Error ? e.message : 'Upload failed. Please try again.')
    } finally {
      setUploading(false)
    }
  }

  const reset = () => {
    setStep('select')
    setFile(null)
    setHeaders([])
    setRows([])
    setTotalRows(0)
    setParseError('')
    setUploadError('')
    setResult(null)
  }

  const steps: { id: Step; label: string }[] = [
    { id: 'select', label: 'Select File' },
    { id: 'preview', label: 'Preview Data' },
    { id: 'result', label: 'Result' },
  ]
  const stepIndex = steps.findIndex(s => s.id === step)

  return (
    <AppLayout title="Punch Data Upload">
      <div className="max-w-5xl mx-auto px-4 md:px-8 py-8">

        {/* Page header */}
        <div className="mb-8">
          <div className="flex items-center gap-3 mb-1">
            <div className="w-8 h-8 rounded-xl bg-[#F47B35]/10 border border-[#F47B35]/20 flex items-center justify-center">
              <Fingerprint size={16} className="text-[#F47B35]" />
            </div>
            <h1 className="text-xl font-bold text-white">Punch Data Upload</h1>
          </div>
          <p className="text-sm text-gray-500 ml-11">
            Import attendance records exported from the biometric / card punch machine via USB.
          </p>
        </div>

        {/* Step indicator */}
        <div className="flex items-center gap-1 mb-8">
          {steps.map((s, i) => {
            const done = i < stepIndex
            const active = i === stepIndex
            return (
              <div key={s.id} className="flex items-center gap-1">
                {i > 0 && (
                  <ChevronRight size={14} className={`${done || active ? 'text-[#F47B35]/60' : 'text-white/[0.1]'}`} />
                )}
                <div className="flex items-center gap-1.5">
                  <div className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold transition-colors ${
                    done ? 'bg-green-500 text-white' : active ? 'bg-[#F47B35] text-white' : 'bg-white/[0.07] text-gray-500'
                  }`}>
                    {done ? '✓' : i + 1}
                  </div>
                  <span className={`text-xs font-semibold ${active ? 'text-white' : done ? 'text-gray-400' : 'text-gray-600'}`}>
                    {s.label}
                  </span>
                </div>
              </div>
            )
          })}
        </div>

        {/* ── Step 1: Select file ── */}
        {step === 'select' && (
          <div className="space-y-5">
            {/* Info box */}
            <div className="rounded-xl bg-blue-500/5 border border-blue-500/20 px-4 py-3 flex gap-3">
              <AlertCircle size={15} className="text-blue-400 flex-shrink-0 mt-0.5" />
              <div className="text-xs text-blue-300/80 space-y-1">
                <p className="font-semibold text-blue-300">How to import punch data</p>
                <ol className="list-decimal list-inside space-y-0.5 text-blue-300/70">
                  <li>Export attendance data from the punch machine to a USB drive (usually as a CSV or TXT file).</li>
                  <li>Insert the USB drive into your computer.</li>
                  <li>Select or drag the exported file below.</li>
                  <li>Review the preview and click Upload to sync it with the system.</li>
                </ol>
              </div>
            </div>

            {/* Drop zone */}
            <input
              ref={fileRef}
              type="file"
              accept=".csv,.txt"
              className="hidden"
              onChange={handleFileInput}
            />
            <div
              onClick={() => fileRef.current?.click()}
              onDrop={handleDrop}
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
              className={`cursor-pointer rounded-2xl border-2 border-dashed transition-all flex flex-col items-center justify-center py-14 gap-4 select-none ${
                dragging
                  ? 'border-[#F47B35] bg-[#F47B35]/5'
                  : 'border-white/[0.1] hover:border-[#F47B35]/40 hover:bg-white/[0.01]'
              }`}
            >
              <div className={`w-14 h-14 rounded-2xl flex items-center justify-center transition-colors ${
                dragging ? 'bg-[#F47B35]/20' : 'bg-white/[0.04]'
              }`}>
                <Upload size={24} className={dragging ? 'text-[#F47B35]' : 'text-gray-500'} />
              </div>
              <div className="text-center">
                <p className="text-sm font-semibold text-white">
                  {dragging ? 'Drop the file here' : 'Click to browse or drag & drop'}
                </p>
                <p className="text-xs text-gray-500 mt-1">Accepted formats: .csv, .txt</p>
              </div>
            </div>

            {/* Parse error */}
            {parseError && (
              <div className="flex items-start gap-2.5 px-4 py-3 rounded-xl bg-red-500/10 border border-red-500/20 text-red-400 text-sm">
                <XCircle size={15} className="flex-shrink-0 mt-0.5" />
                <span>{parseError}</span>
              </div>
            )}
          </div>
        )}

        {/* ── Step 2: Preview ── */}
        {step === 'preview' && file && (
          <div className="space-y-5">
            {/* File summary bar */}
            <div className="flex items-center gap-4 px-4 py-3 rounded-xl bg-[#111827] border border-white/[0.07]">
              <div className="w-9 h-9 rounded-xl bg-[#F47B35]/10 border border-[#F47B35]/20 flex items-center justify-center flex-shrink-0">
                <FileText size={16} className="text-[#F47B35]" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-semibold text-white truncate">{file.name}</p>
                <p className="text-[11px] text-gray-500">
                  {formatBytes(file.size)} · {totalRows.toLocaleString()} records detected · {headers.length} columns
                </p>
              </div>
              <button
                onClick={reset}
                className="flex items-center gap-1.5 text-xs text-gray-500 hover:text-red-400 transition font-semibold flex-shrink-0"
              >
                <X size={13} /> Remove
              </button>
            </div>

            {/* Columns detected */}
            <div className="rounded-xl bg-white/[0.03] border border-white/[0.06] px-4 py-3">
              <p className="text-[10px] font-bold tracking-widest uppercase text-gray-500 mb-2">
                Columns detected ({headers.length})
              </p>
              <div className="flex flex-wrap gap-1.5">
                {headers.map(h => (
                  <span key={h} className="px-2.5 py-0.5 rounded-md bg-[#F47B35]/10 text-[#F47B35] text-xs font-mono">
                    {h}
                  </span>
                ))}
              </div>
            </div>

            {/* Preview table */}
            <div className="rounded-2xl bg-[#111827] border border-white/[0.07] overflow-hidden">
              <div className="px-5 py-3 border-b border-white/[0.07] flex items-center gap-2">
                <Eye size={13} className="text-gray-500" />
                <p className="text-sm font-semibold text-white">
                  Preview
                  {totalRows > MAX_PREVIEW_ROWS && (
                    <span className="text-gray-500 font-normal ml-1.5 text-xs">
                      (showing first {MAX_PREVIEW_ROWS} of {totalRows.toLocaleString()} rows)
                    </span>
                  )}
                </p>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-white/[0.07]">
                      <th className="text-left px-3 py-2.5 text-[10px] font-bold tracking-widest uppercase text-gray-600 w-12">#</th>
                      {headers.map(h => (
                        <th key={h} className="text-left px-3 py-2.5 text-[10px] font-bold tracking-widests uppercase text-gray-500 whitespace-nowrap">
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((row, i) => (
                      <tr key={i} className="border-b border-white/[0.04] hover:bg-white/[0.02] transition">
                        <td className="px-3 py-2 text-gray-600">{i + 1}</td>
                        {headers.map(h => (
                          <td key={h} className="px-3 py-2 text-gray-300 font-mono whitespace-nowrap">{row[h] ?? '—'}</td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Upload error */}
            {uploadError && (
              <div className="flex items-start gap-2.5 px-4 py-3 rounded-xl bg-red-500/10 border border-red-500/20 text-red-400 text-sm">
                <XCircle size={15} className="flex-shrink-0 mt-0.5" />
                <span>{uploadError}</span>
              </div>
            )}

            {/* Actions */}
            <div className="flex gap-3 pt-1">
              <button
                onClick={handleUpload}
                disabled={uploading}
                className="flex items-center gap-2 px-6 py-2.5 rounded-xl bg-gradient-to-r from-[#F47B35] to-[#E8561E] text-white font-bold text-sm hover:from-[#FF9A5C] hover:to-[#F47B35] transition disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <Upload size={15} />
                {uploading
                  ? 'Uploading…'
                  : `Upload ${totalRows.toLocaleString()} Record${totalRows !== 1 ? 's' : ''}`}
              </button>
              <button
                onClick={reset}
                className="px-4 py-2.5 rounded-xl border border-white/10 text-gray-400 text-sm hover:text-white transition"
              >
                Back
              </button>
            </div>
          </div>
        )}

        {/* ── Step 3: Result ── */}
        {step === 'result' && result && (
          <div className="space-y-5">
            {/* Summary cards */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              {[
                { label: 'Total Records', value: result.total, color: 'text-white', bg: 'bg-white/[0.04] border-white/[0.1]' },
                { label: 'Inserted', value: result.inserted, color: 'text-green-400', bg: 'bg-green-500/10 border-green-500/20' },
                { label: 'Skipped', value: result.skipped, color: 'text-yellow-400', bg: 'bg-yellow-500/10 border-yellow-500/20' },
                { label: 'Errors', value: result.errors, color: 'text-red-400', bg: 'bg-red-500/10 border-red-500/20' },
              ].map(s => (
                <div key={s.label} className={`rounded-xl border px-4 py-3 ${s.bg}`}>
                  <p className={`text-2xl font-bold ${s.color}`}>{s.value.toLocaleString()}</p>
                  <p className="text-xs text-gray-400 mt-0.5">{s.label}</p>
                </div>
              ))}
            </div>

            {/* Success banner */}
            {result.errors === 0 && (
              <div className="flex items-center gap-2.5 px-4 py-3 rounded-xl bg-green-500/10 border border-green-500/20 text-green-400 text-sm font-semibold">
                <CheckCircle size={15} />
                All records processed successfully. Attendance data is now updated.
              </div>
            )}

            {/* Error details */}
            {result.error_details.length > 0 && (
              <div className="rounded-2xl bg-[#111827] border border-white/[0.07] overflow-hidden">
                <div className="px-5 py-3 border-b border-white/[0.07]">
                  <p className="text-sm font-semibold text-white">
                    {result.error_details.length} Error{result.error_details.length !== 1 ? 's' : ''}
                  </p>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="border-b border-white/[0.07]">
                        {['Row', 'Reason'].map(h => (
                          <th key={h} className="text-left px-4 py-2.5 text-[10px] font-bold tracking-widests uppercase text-gray-500">{h}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {result.error_details.map((e, i) => (
                        <tr key={i} className="border-b border-white/[0.04]">
                          <td className="px-4 py-2.5 text-gray-500">{e.row}</td>
                          <td className="px-4 py-2.5 text-red-400">{e.reason}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            <button
              onClick={reset}
              className="flex items-center gap-2 px-5 py-2.5 rounded-xl border border-white/10 text-gray-400 text-sm hover:text-white transition font-semibold"
            >
              <RefreshCw size={13} /> Upload Another File
            </button>
          </div>
        )}
      </div>
    </AppLayout>
  )
}
