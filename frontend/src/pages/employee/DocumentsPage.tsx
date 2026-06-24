import { useState, useEffect, useRef } from 'react'
import AppLayout from '../../components/AppLayout'
import { api } from '../../utils/api'
import { EmployeeDocument, EMPLOYEE_DOC_TYPES } from '../../types'
import { Upload, Trash2, Download, FileText, AlertCircle, X, CheckCircle2 } from 'lucide-react'

const DOC_TYPE_KEYS = Object.keys(EMPLOYEE_DOC_TYPES)

function getDocTypeLabel(docType: string, docLabel: string | null) {
  if (docType === 'other' && docLabel) return docLabel
  return EMPLOYEE_DOC_TYPES[docType] ?? docType
}

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
}

export default function DocumentsPage() {
  const [docs, setDocs] = useState<EmployeeDocument[]>([])
  const [loading, setLoading] = useState(true)

  const [docType, setDocType] = useState('aadhaar_card')
  const [docLabel, setDocLabel] = useState('')
  const [file, setFile] = useState<File | null>(null)
  const [uploading, setUploading] = useState(false)
  const [uploadError, setUploadError] = useState('')
  const [uploadSuccess, setUploadSuccess] = useState(false)

  const [deletingId, setDeletingId] = useState<number | null>(null)

  const fileRef = useRef<HTMLInputElement>(null)

  const load = () => {
    setLoading(true)
    api.get<EmployeeDocument[]>('/documents/')
      .then(setDocs)
      .catch(() => {})
      .finally(() => setLoading(false))
  }

  useEffect(() => { load() }, [])

  const handleUpload = async () => {
    if (!file) return
    setUploading(true)
    setUploadError('')
    setUploadSuccess(false)
    try {
      const token = sessionStorage.getItem('access_token')
      const fd = new FormData()
      fd.append('doc_type', docType)
      if (docType === 'other' && docLabel.trim()) fd.append('doc_label', docLabel.trim())
      fd.append('file', file)
      const res = await fetch('/api/v1/documents/upload', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: fd,
      })
      if (!res.ok) {
        const json = await res.json().catch(() => ({}))
        throw new Error(json.detail ?? 'Upload failed')
      }
      setFile(null)
      setDocLabel('')
      if (fileRef.current) fileRef.current.value = ''
      setUploadSuccess(true)
      setTimeout(() => setUploadSuccess(false), 3000)
      load()
    } catch (e: unknown) {
      setUploadError(e instanceof Error ? e.message : 'Upload failed')
    } finally {
      setUploading(false)
    }
  }

  const handleDelete = async (id: number) => {
    if (!confirm('Delete this document?')) return
    setDeletingId(id)
    try {
      await api.delete(`/documents/${id}`)
      load()
    } catch {}
    setDeletingId(null)
  }

  const docsByType: Record<string, EmployeeDocument[]> = {}
  for (const doc of docs) {
    if (!docsByType[doc.doc_type]) docsByType[doc.doc_type] = []
    docsByType[doc.doc_type].push(doc)
  }

  // Only "other" allows multiple uploads — every other type is capped at one;
  // the employee must delete the existing one before uploading a replacement.
  const alreadyUploadedForType = docType !== 'other' && (docsByType[docType]?.length ?? 0) > 0

  return (
    <AppLayout title="My Documents">
      <div className="max-w-4xl mx-auto px-4 md:px-8 py-6 space-y-6">

        {/* Upload card */}
        <div className="rounded-2xl bg-[#111827] border border-white/[0.07] p-6">
          <h2 className="text-sm font-bold text-white mb-4">Upload Document</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-[10px] font-bold tracking-widest uppercase text-gray-500 mb-1.5">
                Document Type
              </label>
              <select
                value={docType}
                onChange={e => { setDocType(e.target.value); setDocLabel('') }}
                className="w-full bg-white/[0.04] border border-white/[0.12] rounded-xl px-3 py-2.5 text-sm text-white outline-none focus:border-[#F47B35]/60 [color-scheme:dark]"
              >
                {DOC_TYPE_KEYS.map(k => (
                  <option key={k} value={k}>{EMPLOYEE_DOC_TYPES[k]}</option>
                ))}
              </select>
            </div>

            {docType === 'other' && (
              <div>
                <label className="block text-[10px] font-bold tracking-widests uppercase text-gray-500 mb-1.5">
                  Document Label
                </label>
                <input
                  value={docLabel}
                  onChange={e => setDocLabel(e.target.value)}
                  placeholder="e.g. Appointment Letter"
                  className="w-full bg-white/[0.04] border border-white/[0.12] rounded-xl px-3 py-2.5 text-sm text-white outline-none focus:border-[#F47B35]/60 placeholder-gray-600"
                />
              </div>
            )}
          </div>

          {alreadyUploadedForType && (
            <div className="mt-4 flex items-center gap-2 text-amber-400 text-xs px-3 py-2.5 rounded-xl bg-amber-500/10 border border-amber-500/20">
              <AlertCircle size={13} className="flex-shrink-0" />
              You've already uploaded a {EMPLOYEE_DOC_TYPES[docType]}. Delete it below before uploading a new one.
            </div>
          )}

          <div className="mt-4">
            <label className="block text-[10px] font-bold tracking-widests uppercase text-gray-500 mb-1.5">
              File <span className="normal-case font-normal text-gray-600">(PDF, JPEG or PNG · max 10 MB)</span>
            </label>
            <label className={`flex items-center gap-3 w-full bg-white/[0.04] border border-dashed rounded-xl px-4 py-4 transition group ${
              alreadyUploadedForType
                ? 'border-white/[0.07] opacity-40 cursor-not-allowed'
                : 'border-white/[0.15] hover:border-[#F47B35]/50 cursor-pointer'
            }`}>
              <Upload size={18} className="text-gray-500 group-hover:text-[#F47B35] transition flex-shrink-0" />
              <span className="text-sm text-gray-500 group-hover:text-gray-300 transition truncate">
                {file ? file.name : 'Click to select file…'}
              </span>
              <input
                ref={fileRef}
                type="file"
                accept=".pdf,.jpg,.jpeg,.png"
                disabled={alreadyUploadedForType}
                className="hidden"
                onChange={e => {
                  setFile(e.target.files?.[0] ?? null)
                  setUploadError('')
                }}
              />
            </label>
            {file && (
              <div className="flex items-center justify-between mt-2">
                <p className="text-[10px] text-gray-600">{(file.size / 1024).toFixed(0)} KB</p>
                <button onClick={() => { setFile(null); if (fileRef.current) fileRef.current.value = '' }}
                  className="text-gray-500 hover:text-red-400 transition">
                  <X size={13} />
                </button>
              </div>
            )}
          </div>

          {uploadError && (
            <div className="mt-3 flex items-center gap-2 text-red-400 text-xs">
              <AlertCircle size={13} /> {uploadError}
            </div>
          )}
          {uploadSuccess && (
            <div className="mt-3 flex items-center gap-2 text-green-400 text-xs">
              <CheckCircle2 size={13} /> Document uploaded successfully.
            </div>
          )}

          <button
            onClick={handleUpload}
            disabled={!file || uploading || alreadyUploadedForType || (docType === 'other' && !docLabel.trim())}
            className="mt-4 w-full md:w-auto px-6 py-2.5 rounded-xl bg-gradient-to-r from-[#F47B35] to-[#E8561E] text-white font-bold text-sm disabled:opacity-40 transition hover:from-[#FF9A5C] hover:to-[#F47B35]"
          >
            {uploading ? 'Uploading…' : 'Upload Document'}
          </button>
        </div>

        {/* Documents list */}
        <div className="rounded-2xl bg-[#111827] border border-white/[0.07] overflow-hidden">
          <div className="px-6 py-4 border-b border-white/[0.07]">
            <h2 className="text-sm font-bold text-white">Uploaded Documents</h2>
          </div>

          {loading ? (
            <div className="flex items-center justify-center py-12">
              <div className="w-5 h-5 border-2 border-[#F47B35]/30 border-t-[#F47B35] rounded-full animate-spin" />
            </div>
          ) : docs.length === 0 ? (
            <div className="text-center py-12 text-gray-600 text-sm">
              No documents uploaded yet.
            </div>
          ) : (
            <div className="divide-y divide-white/[0.04]">
              {docs.map(doc => (
                <div key={doc.id} className="flex items-center gap-4 px-6 py-4 hover:bg-white/[0.02] transition">
                  <div className="w-9 h-9 rounded-xl bg-[#F47B35]/10 flex items-center justify-center flex-shrink-0">
                    <FileText size={16} className="text-[#F47B35]" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-semibold text-white truncate">
                      {getDocTypeLabel(doc.doc_type, doc.doc_label)}
                    </p>
                    <p className="text-[10px] text-gray-500 truncate mt-0.5">
                      {doc.original_filename ?? 'document'} · Uploaded {formatDate(doc.uploaded_at)}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 flex-shrink-0">
                    <a
                      href={doc.file_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      download
                      className="p-1.5 rounded-lg hover:bg-white/[0.07] text-gray-400 hover:text-white transition"
                      title="View / Download"
                    >
                      <Download size={14} />
                    </a>
                    <button
                      onClick={() => handleDelete(doc.id)}
                      disabled={deletingId === doc.id}
                      className="p-1.5 rounded-lg hover:bg-red-500/10 text-gray-500 hover:text-red-400 transition disabled:opacity-40"
                      title="Delete"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

      </div>
    </AppLayout>
  )
}
