import { useState, useEffect, useRef } from 'react'
import AppLayout from '../../components/AppLayout'
import { api } from '../../utils/api'
import { Eye, EyeOff, ChevronDown, FileText, Upload, ExternalLink, CheckCircle2 } from 'lucide-react'
import { useDelayedLoading } from '../../hooks/useDelayedLoading'

interface SlipRow {
  id: number
  user_id: number
  employee_name: string
  month: number
  year: number
  gross: number
  net: number
  is_published: boolean
  pdf_url: string | null
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

export default function HRSalaryPage() {
  const [slips, setSlips] = useState<SlipRow[]>([])
  const [loading, setLoading] = useState(true)
  const [year, setYear] = useState(new Date().getFullYear())
  const [month, setMonth] = useState(0)
  const [toggling, setToggling] = useState<number | null>(null)
  const [uploading, setUploading] = useState<number | null>(null)
  const fileInputRefs = useRef<Record<number, HTMLInputElement | null>>({})

  const load = () => {
    setLoading(true)
    const p = new URLSearchParams()
    p.set('year', String(year))
    if (month) p.set('month', String(month))
    api.get<SlipRow[]>(`/hr/salary/slips?${p}`)
      .then(setSlips)
      .catch(() => {})
      .finally(() => setLoading(false))
  }

  useEffect(() => { load() }, [year, month])

  const togglePublish = async (id: number) => {
    setToggling(id)
    try {
      const res = await api.patch<{ is_published: boolean }>(`/hr/salary/slips/${id}/publish`)
      setSlips(prev => prev.map(s => s.id === id ? { ...s, is_published: res.is_published } : s))
    } catch {}
    setToggling(null)
  }

  const handlePdfUpload = async (slipId: number, file: File) => {
    if (file.type !== 'application/pdf') {
      alert('Only PDF files are allowed')
      return
    }
    setUploading(slipId)
    try {
      const fd = new FormData()
      fd.append('file', file)
      const token = sessionStorage.getItem('access_token')
      const res = await fetch(`/api/v1/hr/salary/slips/${slipId}/upload-pdf`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: fd,
      })
      if (!res.ok) { const err = await res.json(); throw new Error(err.detail || 'Upload failed') }
      const { pdf_url } = await res.json()
      setSlips(prev => prev.map(s => s.id === slipId ? { ...s, pdf_url } : s))
    } catch (e: unknown) {
      alert(e instanceof Error ? e.message : 'Upload failed')
    } finally {
      setUploading(null)
    }
  }

  const fmt = (n: number) => `₹${n.toLocaleString('en-IN')}`
  const years = Array.from({ length: 4 }, (_, i) => new Date().getFullYear() - i)

  const showLoading = useDelayedLoading(loading)
  return (
    <AppLayout title="Salary Slip Release">
      <div className="max-w-6xl mx-auto px-4 md:px-8 py-6">

        <div className="flex flex-wrap gap-3 mb-5">
          <div className="relative">
            <select value={year} onChange={e => setYear(+e.target.value)}
              className="pl-3 pr-8 py-2.5 rounded-xl bg-[#111827] border border-white/[0.07] text-sm text-white outline-none focus:border-[#F47B35]/60 appearance-none [color-scheme:dark]">
              {years.map(y => <option key={y} value={y}>{y}</option>)}
            </select>
            <ChevronDown size={13} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-500 pointer-events-none" />
          </div>
          <div className="relative">
            <select value={month} onChange={e => setMonth(+e.target.value)}
              className="pl-3 pr-8 py-2.5 rounded-xl bg-[#111827] border border-white/[0.07] text-sm text-white outline-none focus:border-[#F47B35]/60 appearance-none [color-scheme:dark]">
              <option value={0}>All Months</option>
              {MONTHS.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
            </select>
            <ChevronDown size={13} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-500 pointer-events-none" />
          </div>
          <div className="flex items-center gap-3 ml-auto text-xs text-gray-500">
            <span className="flex items-center gap-1.5"><Eye size={12} className="text-green-400" /> Published: {slips.filter(s => s.is_published).length}</span>
            <span className="flex items-center gap-1.5"><EyeOff size={12} className="text-gray-500" /> Draft: {slips.filter(s => !s.is_published).length}</span>
          </div>
        </div>

        <div className="rounded-2xl bg-[#111827] border border-white/[0.07] overflow-hidden">
          {showLoading ? (
            <div className="flex items-center justify-center py-16">
              <div className="w-6 h-6 border-2 border-[#F47B35]/30 border-t-[#F47B35] rounded-full animate-spin" />
            </div>
          ) : slips.length === 0 ? (
            <div className="text-center py-16 text-gray-600 text-sm">No salary slips found</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-white/[0.07]">
                    {['Employee', 'Period', 'Gross', 'Net Pay', 'Status', 'Slip PDF', 'Action'].map(h => (
                      <th key={h} className="text-left px-4 py-3 text-[10px] font-bold tracking-widest uppercase text-gray-500">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {slips.map(s => (
                    <tr key={s.id} className="border-b border-white/[0.04] hover:bg-white/[0.02] transition">
                      <td className="px-4 py-3 font-semibold text-white">{s.employee_name}</td>
                      <td className="px-4 py-3 text-gray-400">{MONTHS[s.month - 1]} {s.year}</td>
                      <td className="px-4 py-3 text-gray-400">{fmt(s.gross)}</td>
                      <td className="px-4 py-3 font-bold text-white">{fmt(s.net)}</td>
                      <td className="px-4 py-3">
                        <span className={`text-[10px] font-bold px-2.5 py-1 rounded-full border ${
                          s.is_published
                            ? 'text-green-400 bg-green-500/10 border-green-500/20'
                            : 'text-gray-400 bg-white/5 border-white/10'
                        }`}>
                          {s.is_published ? 'Published' : 'Draft'}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <input
                          type="file"
                          accept="application/pdf"
                          className="hidden"
                          ref={el => { fileInputRefs.current[s.id] = el }}
                          onChange={e => {
                            const f = e.target.files?.[0]
                            if (f) handlePdfUpload(s.id, f)
                            e.target.value = ''
                          }}
                        />
                        {uploading === s.id ? (
                          <span className="flex items-center gap-1.5 text-[10px] text-[#F47B35]">
                            <div className="w-3 h-3 border border-[#F47B35]/30 border-t-[#F47B35] rounded-full animate-spin" />
                            Uploading…
                          </span>
                        ) : s.pdf_url ? (
                          <div className="flex items-center gap-1.5">
                            <a href={s.pdf_url} target="_blank" rel="noopener noreferrer"
                              className="flex items-center gap-1 text-[10px] text-green-400 hover:text-green-300 transition">
                              <CheckCircle2 size={12} />
                              <ExternalLink size={10} />
                              View
                            </a>
                            <button
                              onClick={() => fileInputRefs.current[s.id]?.click()}
                              className="text-[10px] text-gray-500 hover:text-white transition ml-1"
                              title="Replace PDF">
                              <Upload size={11} />
                            </button>
                          </div>
                        ) : (
                          <button
                            onClick={() => fileInputRefs.current[s.id]?.click()}
                            className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-blue-500/10 border border-blue-500/20 text-blue-400 hover:bg-blue-500/20 text-[10px] font-bold transition">
                            <FileText size={11} />
                            Upload PDF
                          </button>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <button
                          disabled={toggling === s.id}
                          onClick={() => togglePublish(s.id)}
                          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition disabled:opacity-50 border ${
                            s.is_published
                              ? 'bg-red-500/10 border-red-500/20 text-red-400 hover:bg-red-500/20'
                              : 'bg-green-500/10 border-green-500/20 text-green-400 hover:bg-green-500/20'
                          }`}>
                          {s.is_published ? <><EyeOff size={11} /> Unpublish</> : <><Eye size={11} /> Publish</>}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </AppLayout>
  )
}
