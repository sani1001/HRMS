import { useState, useEffect, useCallback, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { useDelayedLoading } from '../hooks/useDelayedLoading'
import {
  Clock, Users, Cake, Star, MessageSquare, Trophy,
  Send, Award, ArrowUp, Crown, Mail, MapPin, Wifi,
  LogIn, LogOut, CheckCircle2, ImagePlus, X, MessageCircle, ChevronDown, ChevronUp,
} from 'lucide-react'
import { api, clearToken, captureRefreshedToken } from '../utils/api'
import AppLayout from '../components/AppLayout'
import type {
  User as IUser, AttendanceRecord, EmployeeOnLeave,
  EmployeeBirthday, WallPost, WallComment, WallReactionGroup, EmployeeProfile, HierarchyResponse, TeamMember,
  AttendanceComment,
} from '../types'

// ── helpers ─────────────────────────────────────────────────────────────────

function getRoleDescription(role?: string, designation?: string | null): string {
  if (designation) return designation
  switch (role) {
    case 'admin': return 'System Administrator'
    case 'hr': return 'Human Resources'
    case 'product_owner': return 'Admin'
    case 'project_manager': return 'Project Manager'
    case 'director': return 'Director'
    case 'it_manager': return 'IT Manager'
    case 'intern': return 'Intern'
    default: return 'Employee'
  }
}

function Avatar({ name, photo, size = 'md' }: { name: string; photo?: string | null; size?: 'sm' | 'md' | 'lg' | 'xl' }) {
  const s = size === 'sm' ? 'w-9 h-9 text-xs' : size === 'lg' ? 'w-14 h-14 text-lg' : size === 'xl' ? 'w-[66px] h-[66px] text-xl' : 'w-10 h-10 text-sm'
  const initials = name.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2)
  if (photo) return <img src={photo} alt={name} className={`${s} rounded-full object-cover`} />
  return (
    <div className={`${s} rounded-full bg-gradient-to-br from-[#F47B35] to-[#E8561E] flex items-center justify-center font-extrabold text-white`}>
      {initials}
    </div>
  )
}

function formatTime(iso: string | null): string {
  if (!iso) return '—'
  return new Date(iso).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true })
}

function formatDuration(mins: number): string {
  const h = Math.floor(mins / 60)
  const m = mins % 60
  return `${h}h ${m}m`
}

function timeAgo(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime()
  const mins = Math.floor(diff / 60000)
  if (mins < 1) return 'just now'
  if (mins < 60) return `${mins}m ago`
  const hrs = Math.floor(mins / 60)
  if (hrs < 24) return `${hrs}h ago`
  return `${Math.floor(hrs / 24)}d ago`
}

function localToday(): string {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

function greeting(): string {
  const h = new Date().getHours()
  if (h >= 5 && h < 12) return 'morning'
  if (h >= 12 && h < 17) return 'afternoon'
  if (h >= 17 && h < 21) return 'evening'
  return 'night'
}

const POST_TYPE_META = {
  update: { icon: MessageSquare, label: 'Update', color: 'text-[#9fc2ff]', activeBg: 'bg-blue-500/[0.13] border-blue-500/32 text-[#9fc2ff]' },
  achievement: { icon: Trophy, label: 'Achievement', color: 'text-[#ffd9a8]', activeBg: 'bg-[#F47B35]/[0.13] border-[#F47B35]/32 text-[#ffd9a8]' },
  praise: { icon: Star, label: 'Praise', color: 'text-[#f7c0dd]', activeBg: 'bg-pink-500/[0.13] border-pink-500/32 text-[#f7c0dd]' },
}

const POST_KIND_BADGE: Record<string, string> = {
  update: 'text-[#9fc2ff] bg-blue-500/[0.13]',
  achievement: 'text-[#ffd9a8] bg-[#F47B35]/[0.13]',
  praise: 'text-[#f7c0dd] bg-pink-500/[0.13]',
}

// ── Team Hierarchy Node ──────────────────────────────────────────────────────
function HierarchyNode({ member, isLast, navigate }: { member: TeamMember; isLast: boolean; navigate: (p: string) => void }) {
  const isSelf = member.is_self
  return (
    <div className="flex flex-col items-center w-full">
      <div
        onClick={() => isSelf && navigate('/profile')}
        className={`flex items-center gap-3 px-3 py-2.5 rounded-xl w-full border transition ${
          isSelf
            ? 'bg-gradient-to-r from-[#F47B35]/16 to-[#F47B35]/05 border-[#F47B35]/34 cursor-pointer hover:border-[#F47B35]/60'
            : 'bg-white/[0.03] border-white/[0.07] cursor-default'
        }`}
      >
        <Avatar name={`${member.first_name} ${member.last_name}`} photo={member.photo_url} size="sm" />
        <div className="min-w-0 flex-1">
          <p className={`text-[13px] font-bold leading-tight truncate flex items-center gap-1.5 ${isSelf ? 'text-white' : 'text-white'}`}>
            {member.first_name} {member.last_name}
            {isSelf && <span className="text-[9px] text-[#F47B35]/80 font-extrabold tracking-widest">YOU</span>}
          </p>
          {member.designation && (
            <p className="text-[11px] text-gray-500 leading-tight truncate mt-0.5">{member.designation}</p>
          )}
        </div>
      </div>
      {!isLast && (
        <div className="flex flex-col items-center">
          <div className="w-px h-4 bg-gradient-to-b from-white/[0.12] to-transparent" />
        </div>
      )}
    </div>
  )
}

// ── Main component ───────────────────────────────────────────────────────────
export default function DashboardPage() {
  const navigate = useNavigate()

  const [user, setUser] = useState<IUser | null>(null)
  const [profile, setProfile] = useState<EmployeeProfile | null>(null)
  const [attendance, setAttendance] = useState<AttendanceRecord | null>(null)
  const [onLeave, setOnLeave] = useState<EmployeeOnLeave[]>([])
  const [birthdays, setBirthdays] = useState<EmployeeBirthday[]>([])
  const [posts, setPosts] = useState<WallPost[]>([])
  const [hierarchy, setHierarchy] = useState<HierarchyResponse | null>(null)
  const [myStats, setMyStats] = useState<{ present: number; leaves_taken: number } | null>(null)

  const [punchLoading, setPunchLoading] = useState(false)
  const [punchError, setPunchError] = useState('')
  const [autoClosedWarning, setAutoClosedWarning] = useState(false)
  const [elapsed, setElapsed] = useState('')
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null)
  const [locationModal, setLocationModal] = useState<'location' | 'ip' | null>(null)
  const [postContent, setPostContent] = useState('')
  const [postType, setPostType] = useState<'update' | 'achievement' | 'praise'>('update')
  const [postLoading, setPostLoading] = useState(false)
  const [loading, setLoading] = useState(true)

  const [expandedComments, setExpandedComments] = useState<Set<number>>(new Set())
  const [postComments, setPostComments] = useState<Record<number, WallComment[]>>({})
  const [commentTexts, setCommentTexts] = useState<Record<number, string>>({})
  const [commentLoading, setCommentLoading] = useState<Record<number, boolean>>({})

  const [postImageUrls, setPostImageUrls] = useState<string[]>([])
  const [postImageLoading, setPostImageLoading] = useState(false)
  const [postError, setPostError] = useState('')
  const imageInputRef = useRef<HTMLInputElement>(null)

  const [reactionPickerOpen, setReactionPickerOpen] = useState<number | null>(null)
  const [locationName, setLocationName] = useState<string | null>(null)
  const [locationLoading, setLocationLoading] = useState(false)

  const [attCommentOpen, setAttCommentOpen] = useState(false)
  const [attComments, setAttComments] = useState<AttendanceComment[]>([])
  const [attCommentText, setAttCommentText] = useState('')
  const [attCommentLoading, setAttCommentLoading] = useState(false)
  const [attCommentSubmitting, setAttCommentSubmitting] = useState(false)

  useEffect(() => {
    const loc = attendance?.location
    if (!loc) { setLocationName(null); return }
    const parts = loc.split(',')
    if (parts.length !== 2 || isNaN(Number(parts[0])) || isNaN(Number(parts[1]))) return
    const [lat, lon] = parts
    setLocationLoading(true)
    setLocationName(null)
    fetch(
      `https://nominatim.openstreetmap.org/reverse?lat=${lat}&lon=${lon}&format=json`,
      { headers: { 'Accept-Language': 'en' } }
    )
      .then(r => r.json())
      .then(data => {
        const a = data.address ?? {}
        const parts = [
          a.suburb || a.neighbourhood || a.quarter || a.road,
          a.city || a.town || a.village || a.county,
          a.state,
        ].filter(Boolean)
        setLocationName(parts.join(', ') || data.display_name || loc)
      })
      .catch(() => setLocationName(loc))
      .finally(() => setLocationLoading(false))
  }, [attendance?.location])

  const loadAll = useCallback(async () => {
    try {
      const [u, p, att, leave, bday, wallPosts, hier, stats] = await Promise.all([
        api.get<IUser>('/auth/me'),
        api.get<EmployeeProfile>('/profile/me').catch(() => null),
        api.get<AttendanceRecord>('/attendance/today').catch(() => null),
        api.get<EmployeeOnLeave[]>('/dashboard/on-leave-today').catch(() => []),
        api.get<EmployeeBirthday[]>(`/dashboard/birthdays-today?local_date=${localToday()}`).catch(() => []),
        api.get<WallPost[]>('/wall/posts').catch(() => []),
        api.get<HierarchyResponse>('/team/hierarchy').catch(() => null),
        api.get<{ present: number; leaves_taken: number }>('/dashboard/my-stats').catch(() => null),
      ])
      setUser(u); setProfile(p as EmployeeProfile | null)
      setAttendance(att as AttendanceRecord | null)
      setOnLeave(leave as EmployeeOnLeave[])
      setBirthdays(bday as EmployeeBirthday[])
      setPosts(wallPosts as WallPost[])
      setHierarchy(hier as HierarchyResponse | null)
      setMyStats(stats as { present: number; leaves_taken: number } | null)
    } catch {
      clearToken(); navigate('/login')
    } finally { setLoading(false) }
  }, [navigate])

  useEffect(() => {
    if (!sessionStorage.getItem('access_token')) { navigate('/login'); return }
    loadAll()
  }, [loadAll, navigate])

  useEffect(() => {
    if (timerRef.current) clearInterval(timerRef.current)
    if (!attendance?.punch_in || attendance?.punch_out) { setElapsed(''); return }
    const tick = () => {
      const diff = Date.now() - new Date(attendance.punch_in!).getTime()
      const h = Math.floor(diff / 3600000)
      const m = Math.floor((diff % 3600000) / 60000)
      const s = Math.floor((diff % 60000) / 1000)
      setElapsed(`${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`)
    }
    tick()
    timerRef.current = setInterval(tick, 1000)
    return () => { if (timerRef.current) clearInterval(timerRef.current) }
  }, [attendance?.punch_in, attendance?.punch_out])

  async function getClientIP(): Promise<string | null> {
    try {
      const res = await fetch('https://api.ipify.org?format=json')
      const data = await res.json()
      return data.ip ?? null
    } catch { return null }
  }

  async function getLocation(): Promise<string | null> {
    return new Promise(resolve => {
      if (!navigator.geolocation) { resolve(null); return }
      navigator.geolocation.getCurrentPosition(
        pos => resolve(`${pos.coords.latitude.toFixed(5)},${pos.coords.longitude.toFixed(5)}`),
        () => resolve(null),
        { timeout: 8000 },
      )
    })
  }

  async function handlePunchIn() {
    setPunchLoading(true); setPunchError('')
    try {
      const [ip, location] = await Promise.all([getClientIP(), getLocation()])
      if (!location) { setLocationModal('location'); return }
      if (!ip) { setLocationModal('ip'); return }
      const res = await api.post<{ record: AttendanceRecord }>('/attendance/punch-in', { ip_address: ip, location })
      setAttendance(res.record)
      const hist = await api.get<AttendanceRecord[]>('/attendance/history').catch(() => [] as AttendanceRecord[])
      const d = new Date(); d.setDate(d.getDate() - 1)
      const yStr = `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`
      if ((hist as AttendanceRecord[]).some(r => r.date === yStr && r.notes === 'auto_closed')) {
        setAutoClosedWarning(true)
      }
    } catch (e: unknown) { setPunchError(e instanceof Error ? e.message : 'Failed') }
    finally { setPunchLoading(false) }
  }

  async function handlePunchOut() {
    setPunchLoading(true); setPunchError('')
    try {
      await api.post<{ record: AttendanceRecord }>('/attendance/punch-out')
      const today = await api.get<AttendanceRecord>('/attendance/today').catch(() => null)
      setAttendance(today as AttendanceRecord | null)
    } catch (e: unknown) { setPunchError(e instanceof Error ? e.message : 'Failed') }
    finally { setPunchLoading(false) }
  }

  async function toggleAttComments() {
    if (attCommentOpen) { setAttCommentOpen(false); return }
    setAttCommentOpen(true)
    if (!attendance?.id || attComments.length > 0) return
    setAttCommentLoading(true)
    try {
      const list = await api.get<AttendanceComment[]>(`/attendance/${attendance.id}/comments`)
      setAttComments(list)
    } catch { /* silent */ }
    finally { setAttCommentLoading(false) }
  }

  async function handleAttCommentSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!attCommentText.trim() || !attendance?.id) return
    setAttCommentSubmitting(true)
    try {
      const c = await api.post<AttendanceComment>(`/attendance/${attendance.id}/comments`, { comment: attCommentText.trim() })
      setAttComments(prev => [...prev, c])
      setAttCommentText('')
    } catch { /* silent */ }
    finally { setAttCommentSubmitting(false) }
  }

  async function compressImage(file: File, maxSizeMB = 3): Promise<Blob> {
    const isSupportedFormat = file.type === 'image/jpeg' || file.type === 'image/png'
    if (file.size <= maxSizeMB * 1024 * 1024 && isSupportedFormat) return file
    return new Promise((resolve, reject) => {
      const objectUrl = URL.createObjectURL(file)
      const img = new Image()
      img.onerror = () => { URL.revokeObjectURL(objectUrl); reject(new Error('Failed to load image')) }
      img.onload = () => {
        URL.revokeObjectURL(objectUrl)
        const canvas = document.createElement('canvas')
        let { width, height } = img
        const maxDim = 1920
        if (width > maxDim || height > maxDim) {
          const ratio = Math.min(maxDim / width, maxDim / height)
          width = Math.round(width * ratio); height = Math.round(height * ratio)
        }
        canvas.width = width; canvas.height = height
        canvas.getContext('2d')!.drawImage(img, 0, 0, width, height)
        let quality = 0.85
        const tryCompress = () => {
          canvas.toBlob((blob) => {
            if (!blob) { resolve(new Blob()); return }
            if (blob.size > maxSizeMB * 1024 * 1024 && quality > 0.1) {
              quality = Math.max(0.1, quality - 0.15); tryCompress()
            } else { resolve(blob) }
          }, 'image/jpeg', quality)
        }
        tryCompress()
      }
      img.src = objectUrl
    })
  }

  async function handleWallImageSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? [])
    if (!files.length) return
    const toUpload = files.slice(0, 5 - postImageUrls.length)
    if (!toUpload.length) return
    setPostImageLoading(true); setPostError('')
    try {
      const token = sessionStorage.getItem('access_token')
      const uploaded: string[] = []
      for (const file of toUpload) {
        let blob: Blob
        try { blob = await compressImage(file, 3) }
        catch { setPostError('Failed to process one or more images.'); continue }
        const isJpeg = blob.type === 'image/jpeg' || blob.type === 'image/jpg'
        const ext = isJpeg ? 'jpg' : 'png'
        const contentType = isJpeg ? 'image/jpeg' : 'image/png'
        const fd = new FormData()
        fd.append('file', new File([blob], file.name.replace(/\.[^.]+$/, `.${ext}`), { type: contentType }))
        const res = await fetch('/api/v1/upload/wall-image', { method: 'POST', headers: { Authorization: `Bearer ${token}` }, body: fd })
        captureRefreshedToken(res)
        if (!res.ok) { const body = await res.json().catch(() => ({ detail: 'Upload failed' })); setPostError(body.detail ?? 'Failed to upload image.'); continue }
        const { url } = await res.json()
        uploaded.push(url)
      }
      setPostImageUrls(prev => [...prev, ...uploaded])
    } catch { setPostError('Something went wrong during upload.') }
    finally { setPostImageLoading(false); e.target.value = '' }
  }

  async function handlePostSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!postContent.trim() && !postImageUrls.length) return
    setPostLoading(true); setPostError('')
    try {
      const newPost = await api.post<WallPost>('/wall/posts', {
        content: postContent.trim() || ' ',
        post_type: postType,
        image_urls: postImageUrls.length ? postImageUrls : undefined,
      })
      setPosts(prev => [newPost, ...prev])
      setPostContent(''); setPostImageUrls([])
    } catch (err) {
      setPostError(err instanceof Error ? err.message : 'Failed to post.')
    } finally { setPostLoading(false) }
  }

  async function handleReact(postId: number, emoji: string) {
    setReactionPickerOpen(null)
    try {
      const token = sessionStorage.getItem('access_token')
      const res = await fetch(`/api/v1/wall/posts/${postId}/react`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ emoji }),
      })
      captureRefreshedToken(res)
      if (!res.ok) return
      const reactions: WallReactionGroup[] = await res.json()
      setPosts(prev => prev.map(p => p.id === postId ? { ...p, reactions } : p))
    } catch { /* silent */ }
  }

  async function toggleComments(postId: number) {
    if (expandedComments.has(postId)) {
      setExpandedComments(prev => { const s = new Set(prev); s.delete(postId); return s }); return
    }
    setExpandedComments(prev => new Set([...prev, postId]))
    if (!postComments[postId]) {
      setCommentLoading(prev => ({ ...prev, [postId]: true }))
      try {
        const comments = await api.get<WallComment[]>(`/wall/posts/${postId}/comments`)
        setPostComments(prev => ({ ...prev, [postId]: comments }))
      } finally { setCommentLoading(prev => ({ ...prev, [postId]: false })) }
    }
  }

  async function handleCommentSubmit(postId: number) {
    const text = commentTexts[postId]?.trim()
    if (!text) return
    try {
      const comment = await api.post<WallComment>(`/wall/posts/${postId}/comments`, { content: text })
      setPostComments(prev => ({ ...prev, [postId]: [...(prev[postId] ?? []), comment] }))
      setCommentTexts(prev => ({ ...prev, [postId]: '' }))
      setPosts(prev => prev.map(p => p.id === postId ? { ...p, comment_count: p.comment_count + 1 } : p))
    } catch { /* silent */ }
  }

  const showLoading = useDelayedLoading(loading)
  if (showLoading) {
    return (
      <AppLayout title="Dashboard">
        <div className="flex items-center justify-center h-[50vh]">
          <div className="w-8 h-8 border-2 border-[#F47B35]/30 border-t-[#F47B35] rounded-full animate-spin" />
        </div>
      </AppLayout>
    )
  }
  if (loading) return null

  const fullName = user ? `${user.first_name} ${user.last_name}` : ''
  const hasPunchedIn = !!attendance?.punch_in
  const hasPunchedOut = !!attendance?.punch_out
  const attStatus = attendance?.status ?? 'not_marked'

  const statusBadge: Record<string, string> = {
    in_progress: 'text-[#9fc2ff] bg-blue-500/[0.14] border-blue-500/30',
    present: 'text-green-400 bg-green-500/10 border-green-500/30',
    partial: 'text-yellow-400 bg-yellow-500/10 border-yellow-500/30',
    absent: 'text-red-400 bg-red-500/10 border-red-500/30',
    not_marked: 'text-gray-500 bg-white/[0.04] border-white/10',
  }
  const statusLabel: Record<string, string> = {
    in_progress: 'In Progress', present: 'Present', partial: 'Partial Day',
    absent: 'Absent', not_marked: 'Not Marked',
  }

  // HR-marked present with no real punch (no ip_address means it was never
  // an actual self-punch, just the auto-filled standard shift) → full day
  const isHrMarkedPresent = attendance?.hr_status === 'present' && !attendance?.ip_address
  const trackPct = isHrMarkedPresent
    ? 100
    : Math.min(100, ((attendance?.total_minutes ?? 0) / 480) * 100)

  return (
    <AppLayout title="Dashboard">
      <div className="max-w-[1480px] mx-auto px-5 md:px-8 py-7 grid grid-cols-1 lg:grid-cols-[1fr_380px] gap-6 items-start">

        {/* ════════════ LEFT COLUMN ════════════ */}
        <div className="flex flex-col gap-6 min-w-0">

          {/* ── Greeting Hero ── */}
          <section
            className="relative overflow-hidden flex items-center gap-5 p-6 rounded-2xl border border-white/[0.07]"
            style={{ background: 'radial-gradient(420px 200px at 88% 0%, rgba(244,113,30,.22), transparent 70%), linear-gradient(110deg,#161d30,#101524)' }}
          >
            <button onClick={() => navigate('/profile')} className="flex-shrink-0">
              <div className="rounded-full p-0.5" style={{ background: 'linear-gradient(135deg,rgba(244,113,30,.55),rgba(244,113,30,.15))' }}>
                <Avatar name={fullName} photo={profile?.photo_url} size="xl" />
              </div>
            </button>
            <div className="min-w-0">
              <p className="text-[13px] text-gray-400 font-semibold capitalize">Good {greeting()},</p>
              <h1 className="text-[27px] font-extrabold text-white leading-tight mt-0.5 mb-1">
                {fullName} <span className="inline-block" style={{ animation: 'wave 2.4s ease-in-out infinite', transformOrigin: '70% 70%' }}>👋</span>
              </h1>
              <p className="text-[12.5px] font-semibold text-gray-500">
                {getRoleDescription(user?.role, profile?.designation)} · {new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
              </p>
            </div>
            {/* Quick pill — right side, desktop only */}
            <div className="ml-auto hidden md:flex flex-col gap-2 self-start">
              <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-white/[0.05] border border-white/[0.07] text-xs font-bold text-gray-400">
                <Clock size={13} />
                <span>{new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true })}</span>
              </div>
              {attendance?.work_mode && (
                <div className={`flex items-center gap-2 px-3 py-2 rounded-xl border text-xs font-bold ${
                  attendance.work_mode === 'wfo'
                    ? 'bg-purple-500/10 border-purple-500/30 text-purple-300'
                    : 'bg-cyan-500/10 border-cyan-500/30 text-cyan-300'
                }`}>
                  <Wifi size={13} />
                  <span>{attendance.work_mode === 'wfo' ? 'Work From Office' : 'Work From Home'}</span>
                </div>
              )}
            </div>
          </section>

          {/* ── Time & Attendance ── */}
          <section className="rounded-2xl border border-white/[0.07] p-6" style={{ background: 'linear-gradient(180deg,#121829,#0f1422)' }}>
            {/* Header */}
            <div className="flex items-center gap-3 mb-5">
              <div className="w-8 h-8 rounded-xl flex items-center justify-center" style={{ background: 'rgba(244,113,30,.14)' }}>
                <Clock size={16} className="text-[#F47B35]" />
              </div>
              <h2 className="font-extrabold text-[16px]" style={{ letterSpacing: '-.02em' }}>Time &amp; Attendance</h2>
              <div className="ml-auto">
                {attStatus === 'in_progress' ? (
                  <span className="flex items-center gap-1.5 text-[11px] font-extrabold px-3 py-1 rounded-full border" style={{ color: '#9fc2ff', background: 'rgba(91,140,255,.14)', borderColor: 'rgba(91,140,255,.3)' }}>
                    <span className="w-1.5 h-1.5 rounded-full bg-blue-400 animate-pulse" />
                    In Progress
                  </span>
                ) : (
                  <span className={`text-[11px] font-extrabold px-3 py-1 rounded-full border ${statusBadge[attStatus]}`}>
                    {statusLabel[attStatus]}
                  </span>
                )}
              </div>
            </div>

            {/* Stat row */}
            <div className="grid grid-cols-3 gap-3 mb-4">
              {[
                { k: 'PUNCH IN', v: formatTime(attendance?.punch_in ?? null), color: hasPunchedIn ? 'text-green-400' : 'text-gray-600' },
                { k: 'PUNCH OUT', v: formatTime(attendance?.punch_out ?? null), color: hasPunchedOut ? 'text-red-400' : 'text-gray-600' },
                { k: 'WORK HOURS',
                  v: attendance?.effective_hours != null ? `${attendance.effective_hours}h` : hasPunchedIn && !hasPunchedOut && attendance?.total_minutes ? formatDuration(attendance.total_minutes) : '—',
                  color: attendance?.effective_hours == null ? 'text-gray-600' : attendance.effective_hours >= 9 ? 'text-green-400' : attendance.effective_hours >= 4.5 ? 'text-yellow-400' : 'text-[#F47B35]',
                },
              ].map(stat => (
                <div key={stat.k} className="rounded-xl border border-white/[0.07] p-4 text-center" style={{ background: '#0f1422' }}>
                  <p className="text-[10.5px] font-bold tracking-[.16em] text-gray-500">{stat.k}</p>
                  <p className={`text-[23px] font-extrabold mt-1.5 font-mono ${stat.color}`}>{stat.v}</p>
                </div>
              ))}
            </div>

            {/* Track bar */}
            <div className="mb-4">
              <div className="flex justify-between text-[10.5px] font-bold text-gray-500 mb-1.5">
                <span>0h</span><span>4.5h</span><span>9h</span>
              </div>
              <div className="h-2 rounded-full overflow-hidden" style={{ background: 'rgba(255,255,255,.06)' }}>
                <div
                  className="h-full rounded-full transition-all"
                  style={{ width: `${trackPct}%`, background: 'linear-gradient(90deg,#F47B35,#FF8C3F)' }}
                />
              </div>
            </div>

            {/* Live elapsed timer */}
            {hasPunchedIn && !hasPunchedOut && elapsed && (
              <div className="mb-4 flex items-center justify-center gap-3 py-4 rounded-xl font-mono text-[26px] font-medium"
                style={{ background: 'linear-gradient(180deg,rgba(91,140,255,.12),rgba(91,140,255,.05))', border: '1px solid rgba(91,140,255,.22)', color: '#cfe0ff' }}>
                <Clock size={18} style={{ stroke: '#9fc2ff', fill: 'none' }} />
                <span>{elapsed}</span>
                <small className="font-sans text-xs text-gray-400 font-bold tracking-[.04em] mt-1">elapsed</small>
              </div>
            )}

            {/* IP + Location — only shown for self punch-in, not HR-marked */}
            {hasPunchedIn && !isHrMarkedPresent && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-4">
                <div className="flex items-center gap-3 px-4 py-3 rounded-xl border border-white/[0.07]" style={{ background: '#0f1422' }}>
                  <div className="w-9 h-9 rounded-xl flex items-center justify-center bg-white/[0.04] text-gray-400 flex-shrink-0">
                    <Wifi size={14} />
                  </div>
                  <div className="min-w-0">
                    <p className="text-[9.5px] font-bold tracking-[.14em] text-gray-500">PUNCH-IN IP</p>
                    <p className="font-mono text-[13px] font-medium mt-0.5 text-gray-200 truncate">
                      {attendance?.ip_address ?? <span className="text-gray-600">Not captured</span>}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-3 px-4 py-3 rounded-xl border border-white/[0.07]" style={{ background: '#0f1422' }}>
                  <div className="w-9 h-9 rounded-xl flex items-center justify-center bg-white/[0.04] text-gray-400 flex-shrink-0">
                    <MapPin size={14} />
                  </div>
                  <div className="min-w-0">
                    <p className="text-[9.5px] font-bold tracking-[.14em] text-gray-500">PUNCH-IN LOCATION</p>
                    <p className="text-[13px] font-medium mt-0.5 text-gray-200 truncate" title={attendance?.location ?? ''}>
                      {attendance?.location
                        ? locationLoading
                          ? <span className="text-gray-500 animate-pulse">Resolving…</span>
                          : (locationName ?? attendance.location)
                        : <span className="text-gray-600">Permission denied</span>}
                    </p>
                  </div>
                </div>
              </div>
            )}

            {/* Warnings */}
            {autoClosedWarning && (
              <div className="mb-3 flex items-start gap-2 px-3 py-2.5 rounded-xl bg-yellow-500/10 border border-yellow-500/30 text-yellow-300 text-xs">
                <span className="text-base leading-none flex-shrink-0">⚠</span>
                <div className="flex-1">
                  <span className="font-semibold">Previous shift auto-closed.</span> Your unclosed shift from yesterday was automatically ended at 10:30 AM.
                </div>
                <button onClick={() => setAutoClosedWarning(false)} className="text-yellow-400/60 hover:text-yellow-300 flex-shrink-0">✕</button>
              </div>
            )}
            {punchError && (
              punchError.includes('previous shift') ? (
                <div className="mb-3 flex items-start gap-2 px-3 py-2.5 rounded-xl bg-orange-500/10 border border-orange-500/30 text-orange-300 text-xs">
                  <span className="text-base leading-none flex-shrink-0">⚠</span>
                  <div className="flex-1">
                    <span className="font-semibold">Previous shift is still open.</span> Punch out now, or it will be auto-closed at 10:30 AM IST.
                  </div>
                  <button onClick={handlePunchOut} disabled={punchLoading}
                    className="flex-shrink-0 flex items-center gap-1 px-3 py-1 rounded-lg bg-orange-500 hover:bg-orange-400 text-white text-[11px] font-bold transition disabled:opacity-50">
                    {punchLoading ? <span className="w-3 h-3 border border-white/30 border-t-white rounded-full animate-spin" /> : <><LogOut size={11} /> Punch Out Now</>}
                  </button>
                </div>
              ) : (
                <p className="text-red-400 text-xs mb-3">{punchError}</p>
              )
            )}

            {/* Punch buttons */}
            {!hasPunchedIn && (
              <button onClick={handlePunchIn} disabled={punchLoading}
                className="w-full py-4 rounded-xl font-extrabold text-[15px] text-white flex items-center justify-center gap-2.5 transition disabled:opacity-50"
                style={{ background: 'linear-gradient(180deg,#3ecf78,#22a55b)', boxShadow: '0 14px 30px -14px rgba(34,165,91,.85)' }}>
                {punchLoading
                  ? <><span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" /> Getting location…</>
                  : <><LogIn size={18} strokeWidth={2.5} /> Punch In — Start Shift</>}
              </button>
            )}
            {hasPunchedIn && !hasPunchedOut && (
              <button onClick={handlePunchOut} disabled={punchLoading}
                className="w-full py-4 rounded-xl font-extrabold text-[15px] text-white flex items-center justify-center gap-2.5 transition disabled:opacity-50"
                style={{ background: 'linear-gradient(180deg,#f0594f,#dc2f2f)', boxShadow: '0 14px 30px -14px rgba(220,47,47,.85)' }}>
                {punchLoading
                  ? <><span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" /> Please wait…</>
                  : <><LogOut size={18} strokeWidth={2.5} /> Punch Out — End Shift</>}
              </button>
            )}
            {hasPunchedIn && hasPunchedOut && (
              <div className="w-full py-4 rounded-xl flex items-center justify-center gap-2 text-green-400 text-sm font-bold border border-green-500/20 bg-green-500/10">
                <CheckCircle2 size={16} /> Attendance marked for today
              </div>
            )}

            {/* ── Attendance Notes / Comments ── */}
            {attendance?.id && (
              <div className="mt-4">
                <button
                  onClick={toggleAttComments}
                  className="flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold border transition w-full justify-between"
                  style={{ background: 'rgba(255,255,255,0.03)', borderColor: 'rgba(255,255,255,0.07)', color: '#9ca3af' }}
                >
                  <span className="flex items-center gap-2">
                    <MessageCircle size={14} className="text-[#F47B35]" />
                    Attendance Notes
                    {attComments.length > 0 && (
                      <span className="px-1.5 py-0.5 rounded-full bg-[#F47B35]/20 text-[#F47B35] text-[10px] font-bold">{attComments.length}</span>
                    )}
                  </span>
                  {attCommentOpen ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
                </button>

                {attCommentOpen && (
                  <div className="mt-2 rounded-xl border border-white/[0.07] overflow-hidden" style={{ background: '#0c1120' }}>
                    {/* Comment list */}
                    <div className="px-4 pt-4 space-y-3 max-h-48 overflow-y-auto">
                      {attCommentLoading ? (
                        <div className="flex justify-center py-4">
                          <div className="w-4 h-4 border-2 border-[#F47B35]/30 border-t-[#F47B35] rounded-full animate-spin" />
                        </div>
                      ) : attComments.length === 0 ? (
                        <p className="text-xs text-gray-600 text-center py-2">No notes yet. Add one below.</p>
                      ) : (
                        attComments.map(c => (
                          <div key={c.id} className="flex gap-2.5">
                            <div className="w-6 h-6 rounded-full bg-gradient-to-br from-[#F47B35] to-[#E8561E] flex items-center justify-center text-[9px] font-extrabold text-white flex-shrink-0 mt-0.5">
                              {c.author_name.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2)}
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="flex items-baseline gap-1.5">
                                <span className="text-[11px] font-bold text-white">{c.author_name}</span>
                                <span className="text-[10px] text-gray-600">
                                  {new Date(c.created_at).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: true })}
                                </span>
                              </div>
                              <p className="text-xs text-gray-300 mt-0.5 break-words">{c.comment}</p>
                            </div>
                          </div>
                        ))
                      )}
                    </div>

                    {/* Input */}
                    <form onSubmit={handleAttCommentSubmit} className="flex gap-2 p-3 border-t border-white/[0.07] mt-3">
                      <input
                        type="text"
                        value={attCommentText}
                        onChange={e => setAttCommentText(e.target.value)}
                        placeholder="Add a note for HR…"
                        className="flex-1 px-3 py-2 rounded-xl bg-white/[0.05] border border-white/[0.07] text-xs text-white placeholder-gray-600 outline-none focus:border-[#F47B35]/50 transition"
                      />
                      <button
                        type="submit"
                        disabled={!attCommentText.trim() || attCommentSubmitting}
                        className="px-3 py-2 rounded-xl bg-[#F47B35] hover:bg-[#e0692a] text-white disabled:opacity-40 transition flex items-center gap-1.5 text-xs font-bold"
                      >
                        {attCommentSubmitting
                          ? <span className="w-3 h-3 border border-white/30 border-t-white rounded-full animate-spin" />
                          : <Send size={12} />}
                        Send
                      </button>
                    </form>
                  </div>
                )}
              </div>
            )}
          </section>

          {/* ── Company Wall ── */}
          <section className="rounded-2xl border border-white/[0.07] p-6" style={{ background: 'linear-gradient(180deg,#121829,#0f1422)' }}>
            {/* Header */}
            <div className="flex items-center gap-3 mb-5">
              <div className="w-8 h-8 rounded-xl flex items-center justify-center" style={{ background: 'rgba(244,113,30,.14)' }}>
                <MessageSquare size={16} className="text-[#F47B35]" />
              </div>
              <h2 className="font-extrabold text-[16px]">Company Wall</h2>
            </div>

            {/* Post type tabs */}
            <div className="flex gap-2 mb-4">
              {(['update', 'achievement', 'praise'] as const).map(type => {
                const meta = POST_TYPE_META[type]
                const Icon = meta.icon
                const isActive = postType === type
                return (
                  <button key={type} onClick={() => setPostType(type)}
                    className={`flex items-center gap-2 px-4 py-2 rounded-xl text-[13px] font-bold border transition ${
                      isActive ? meta.activeBg : 'text-gray-500 border-white/[0.07] bg-white/[0.02] hover:bg-white/[0.05] hover:text-gray-300'
                    }`}>
                    <Icon size={14} /> {meta.label}
                  </button>
                )
              })}
            </div>

            {/* Composer */}
            <form onSubmit={handlePostSubmit} className="rounded-xl border border-white/[0.07] p-4 mb-6" style={{ background: '#0f1422' }}>
              <div className="flex gap-3 items-start">
                <Avatar name={fullName} photo={profile?.photo_url} size="md" />
                <textarea
                  rows={2}
                  value={postContent}
                  onChange={e => setPostContent(e.target.value)}
                  placeholder={postType === 'praise' ? 'Praise a colleague…' : postType === 'achievement' ? 'Share an achievement…' : 'Share an update with your team…'}
                  className="flex-1 bg-transparent border-none outline-none text-[15px] text-gray-200 placeholder-gray-600 resize-none pt-2 leading-relaxed"
                />
              </div>

              {/* Image previews */}
              {postImageUrls.length > 0 && (
                <div className="flex flex-wrap gap-2.5 mt-3 pl-[52px]">
                  {postImageUrls.map((url, i) => (
                    <div key={url} className="relative w-[104px] h-[104px] rounded-xl overflow-hidden border border-white/[0.12] flex-shrink-0">
                      <img src={url} alt="" className="w-full h-full object-cover" />
                      <button type="button" onClick={() => setPostImageUrls(prev => prev.filter((_, idx) => idx !== i))}
                        className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-black/70 text-white flex items-center justify-center hover:bg-black transition">
                        <X size={11} />
                      </button>
                    </div>
                  ))}
                  {postImageUrls.length < 5 && (
                    <button type="button" onClick={() => imageInputRef.current?.click()}
                      className="w-[104px] h-[104px] rounded-xl border border-dashed border-white/[0.12] flex flex-col items-center justify-center gap-1.5 text-[11px] font-bold text-gray-500 hover:border-[#F47B35] hover:text-[#F47B35] transition">
                      <ImagePlus size={20} /> Add
                    </button>
                  )}
                </div>
              )}

              <div className="flex items-center gap-2.5 mt-3 pl-[52px]">
                <input ref={imageInputRef} type="file" accept="image/*" multiple className="hidden" onChange={handleWallImageSelect} />
                <button type="button" onClick={() => imageInputRef.current?.click()}
                  disabled={postImageLoading || postImageUrls.length >= 5}
                  className="flex items-center gap-2 px-3 py-2 rounded-xl text-[12.5px] font-bold text-gray-400 border border-white/[0.07] bg-white/[0.02] hover:text-white hover:bg-white/[0.05] transition disabled:opacity-40">
                  {postImageLoading ? <><span className="w-3 h-3 border border-gray-400/30 border-t-gray-400 rounded-full animate-spin" /> Compressing…</> : <><ImagePlus size={13} /> Photo</>}
                </button>
                <span className="ml-auto text-xs font-bold text-gray-500">{postImageUrls.length} / 5 photos</span>
                <button type="submit" disabled={postLoading || (!postContent.trim() && !postImageUrls.length)}
                  className="flex items-center gap-2 px-5 py-2 rounded-xl text-[13.5px] font-extrabold text-white transition disabled:opacity-40"
                  style={{ background: 'linear-gradient(150deg,#F47B35,#e85d12)', boxShadow: '0 12px 26px -12px rgba(244,113,30,.8)' }}>
                  <Send size={14} style={{ stroke: '#fff' }} /> Post
                </button>
              </div>
              {postError && <p className="text-red-400 text-xs mt-2 pl-[52px]">{postError}</p>}
            </form>

            {/* Feed */}
            <div className="flex flex-col gap-4">
              {posts.length === 0 ? (
                <p className="text-gray-600 text-sm text-center py-8">No posts yet. Be the first to share something with the team! ✨</p>
              ) : posts.map(post => {
                const meta = POST_TYPE_META[post.post_type] ?? POST_TYPE_META.update
                const Icon = meta.icon
                const imgs = post.image_urls?.length ? post.image_urls : post.image_url ? [post.image_url] : []
                return (
                  <div key={post.id} className="rounded-xl border border-white/[0.07] overflow-hidden" style={{ background: '#0f1422' }}>
                    {/* Post header */}
                    <div className="flex items-center gap-3 px-4 py-3.5">
                      <Avatar name={`${post.author.first_name} ${post.author.last_name}`} photo={post.author.photo_url} size="sm" />
                      <div className="min-w-0 flex-1">
                        <p className="font-bold text-[13.5px] text-white">{post.author.first_name} {post.author.last_name}</p>
                        <p className="text-[11.5px] text-gray-500">{timeAgo(post.created_at)}</p>
                      </div>
                      <span className={`text-[10.5px] font-extrabold tracking-[.05em] px-2.5 py-1 rounded-full flex items-center gap-1.5 ${POST_KIND_BADGE[post.post_type]}`}>
                        <Icon size={11} /> {meta.label.toUpperCase()}
                      </span>
                    </div>

                    {/* Target employee (praise) */}
                    {post.target_employee && (
                      <div className="px-4 pb-1 flex items-center gap-1.5 text-xs text-gray-400">
                        <Award size={11} className="text-gray-500" />
                        <span>{post.target_employee.first_name} {post.target_employee.last_name}</span>
                      </div>
                    )}

                    {/* Content */}
                    {post.content.trim() && (
                      <div className="px-4 pb-3.5 text-[14px] leading-[1.55] text-[#d7dded]">{post.content}</div>
                    )}

                    {/* Images */}
                    {imgs.length > 0 && (
                      imgs.length === 1 ? (
                        <div className="mx-4 mb-3 rounded-xl overflow-hidden border border-white/[0.07]" style={{ background: '#0a0f1b' }}>
                          <img src={imgs[0]} alt="" className="w-full max-h-72 object-contain cursor-zoom-in" style={{ display: 'block' }} />
                        </div>
                      ) : (
                        <div className={`grid gap-0.5 overflow-hidden mx-4 mb-3 rounded-xl ${imgs.length === 2 ? 'grid-cols-2' : 'grid-cols-3'}`} style={{ maxHeight: '320px' }}>
                          {imgs.slice(0, 5).map((url, i) => (
                            <div key={url} className="relative overflow-hidden bg-white/[0.04]" style={{ aspectRatio: '1/1' }}>
                              <img src={url} alt="" className="w-full h-full object-cover cursor-zoom-in" />
                              {i === 4 && imgs.length > 5 && (
                                <div className="absolute inset-0 bg-black/60 grid place-items-center text-2xl font-extrabold text-white">
                                  +{imgs.length - 5}
                                </div>
                              )}
                            </div>
                          ))}
                        </div>
                      )
                    )}

                    {/* Reactions */}
                    <div className="flex items-center gap-2 flex-wrap px-4 py-2.5 border-t border-white/[0.04]">
                      {post.reactions.map(r => (
                        <button key={r.emoji} onClick={() => handleReact(post.id, r.emoji)}
                          className={`flex items-center gap-1 px-2 py-0.5 rounded-full text-xs border transition ${
                            r.reacted_by_me ? 'bg-[#F47B35]/20 border-[#F47B35]/40 text-[#F47B35]' : 'bg-white/[0.04] border-white/10 text-gray-400 hover:border-white/20'
                          }`}>
                          {r.emoji} <span className="font-semibold">{r.count}</span>
                        </button>
                      ))}
                      <div className="relative">
                        <button onClick={() => setReactionPickerOpen(reactionPickerOpen === post.id ? null : post.id)}
                          className="px-2 py-0.5 rounded-full text-xs border border-white/10 bg-white/[0.04] text-gray-500 hover:text-white transition">
                          {reactionPickerOpen === post.id ? '✕' : '＋'}
                        </button>
                        {reactionPickerOpen === post.id && (
                          <div className="absolute bottom-full left-0 mb-1 flex gap-1 bg-[#1a2235] border border-white/10 rounded-xl px-2 py-1.5 shadow-xl z-10">
                            {['👍','❤️','🎉','👏'].map(emoji => (
                              <button key={emoji} onClick={() => handleReact(post.id, emoji)} className="text-lg hover:scale-125 transition-transform">{emoji}</button>
                            ))}
                          </div>
                        )}
                      </div>
                      <button onClick={() => toggleComments(post.id)}
                        className={`ml-auto flex items-center gap-1 text-[12.5px] font-bold transition ${expandedComments.has(post.id) ? 'text-[#F47B35]' : 'text-gray-500 hover:text-gray-300'}`}>
                        <MessageSquare size={13} />
                        {post.comment_count > 0 ? `${post.comment_count} comment${post.comment_count !== 1 ? 's' : ''}` : 'Comment'}
                      </button>
                    </div>

                    {/* Comments */}
                    {expandedComments.has(post.id) && (
                      <div className="px-4 pb-4 pt-1 border-t border-white/[0.04] space-y-2">
                        {commentLoading[post.id] ? (
                          <div className="flex justify-center py-3">
                            <div className="w-4 h-4 border-2 border-[#F47B35]/30 border-t-[#F47B35] rounded-full animate-spin" />
                          </div>
                        ) : (
                          <>
                            {(postComments[post.id] ?? []).length === 0 && (
                              <p className="text-[10px] text-gray-600 text-center py-1">No comments yet. Be the first!</p>
                            )}
                            {(postComments[post.id] ?? []).map(c => (
                              <div key={c.id} className="flex items-start gap-2">
                                <Avatar name={`${c.author.first_name} ${c.author.last_name}`} photo={c.author.photo_url} size="sm" />
                                <div className="flex-1 bg-white/[0.04] rounded-xl px-3 py-2">
                                  <span className="text-xs font-bold text-white">{c.author.first_name} {c.author.last_name}</span>
                                  <span className="text-xs text-gray-300 ml-2">{c.content}</span>
                                  <p className="text-[9px] text-gray-600 mt-0.5">{timeAgo(c.created_at)}</p>
                                </div>
                              </div>
                            ))}
                          </>
                        )}
                        <div className="flex items-center gap-2 pt-1">
                          <input
                            type="text"
                            value={commentTexts[post.id] ?? ''}
                            onChange={e => setCommentTexts(prev => ({ ...prev, [post.id]: e.target.value }))}
                            onKeyDown={e => { if (e.key === 'Enter') handleCommentSubmit(post.id) }}
                            placeholder="Write a comment…"
                            className="flex-1 bg-white/[0.04] border border-white/[0.10] rounded-lg px-3 py-1.5 text-xs text-white placeholder-gray-600 outline-none focus:border-[#F47B35]/50 transition"
                          />
                          <button onClick={() => handleCommentSubmit(post.id)} disabled={!commentTexts[post.id]?.trim()}
                            className="p-1.5 rounded-lg bg-[#F47B35]/20 text-[#F47B35] hover:bg-[#F47B35]/30 transition disabled:opacity-30">
                            <Send size={12} />
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          </section>
        </div>

        {/* ════════════ RIGHT RAIL ════════════ */}
        <div className="flex flex-col gap-6">

          {/* ── Profile Card ── */}
          <section className="rounded-2xl border border-white/[0.07] text-center py-6 px-5" style={{ background: 'linear-gradient(180deg,#121829,#0f1422)' }}>
            <button onClick={() => navigate('/profile')} className="block mx-auto mb-4">
              {profile?.photo_url ? (
                <img
                  src={profile.photo_url}
                  alt={fullName}
                  className="w-[78px] h-[78px] rounded-full object-cover mx-auto"
                  style={{ border: '2px solid rgba(244,113,30,.5)', boxShadow: '0 0 0 5px rgba(244,113,30,.08)' }}
                />
              ) : (
                <div
                  className="w-[78px] h-[78px] rounded-full flex items-center justify-center font-extrabold text-white text-2xl bg-gradient-to-br from-[#F47B35] to-[#E8561E] mx-auto"
                  style={{ border: '2px solid rgba(244,113,30,.5)', boxShadow: '0 0 0 5px rgba(244,113,30,.08)' }}
                >
                  {fullName.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2)}
                </div>
              )}
            </button>
            <h3 className="text-[18px] font-extrabold text-white">{fullName}</h3>
            <p className="text-[13px] font-bold text-[#F47B35] mt-0.5">
              {getRoleDescription(user?.role, profile?.designation)}
            </p>
            {profile?.department && (
              <span className="inline-block mt-2.5 text-[11px] font-extrabold text-[#FF8C3F] px-3 py-1 rounded-full border" style={{ background: 'rgba(244,113,30,.14)', borderColor: 'rgba(244,113,30,.28)' }}>
                {profile.department}
              </span>
            )}
            {user?.email && (
              <div className="flex items-center justify-center gap-2 text-[12.5px] text-gray-400 mt-3.5 font-semibold">
                <Mail size={13} className="text-gray-500 flex-shrink-0" />
                <span className="truncate">{user.email}</span>
              </div>
            )}
            {/* Stats */}
            <div className="grid grid-cols-3 gap-3 mt-5 pt-5 border-t border-white/[0.07]">
              <div>
                <p className="text-[18px] font-extrabold text-white">{myStats?.present ?? '—'}</p>
                <p className="text-[10px] font-bold text-gray-500 mt-0.5 tracking-[.04em]">PRESENT</p>
              </div>
              <div>
                <p className="text-[18px] font-extrabold text-green-400">{myStats != null ? `${myStats.present > 0 ? Math.round((myStats.present / Math.max(1, myStats.present + (myStats.leaves_taken ?? 0))) * 100) : 100}%` : '—'}</p>
                <p className="text-[10px] font-bold text-gray-500 mt-0.5 tracking-[.04em]">ON-TIME</p>
              </div>
              <div>
                <p className="text-[18px] font-extrabold text-[#F47B35]">{myStats?.leaves_taken ?? '—'}</p>
                <p className="text-[10px] font-bold text-gray-500 mt-0.5 tracking-[.04em]">LEAVES</p>
              </div>
            </div>
          </section>

          {/* ── On Leave Today ── */}
          <section className="rounded-2xl border border-white/[0.07] p-5" style={{ background: 'linear-gradient(180deg,#121829,#0f1422)' }}>
            <div className="flex items-center gap-3 mb-4">
              <div className="w-8 h-8 rounded-xl flex items-center justify-center" style={{ background: 'rgba(54,211,153,.13)' }}>
                <Users size={14} className="text-green-400" />
              </div>
              <h2 className="font-extrabold text-[15px]">On Leave Today</h2>
              <span className="ml-auto text-[13px] font-extrabold w-7 h-7 rounded-lg bg-white/[0.05] text-gray-400 flex items-center justify-center">
                {onLeave.length}
              </span>
            </div>
            {onLeave.length === 0 ? (
              <p className="text-[12.5px] font-semibold text-gray-500 text-center py-3.5">Everyone is in today! 🌟</p>
            ) : (
              <div className="space-y-2">
                {onLeave.map(emp => (
                  <div key={emp.id} className="flex items-center gap-3 p-2.5 rounded-xl border border-white/[0.07]" style={{ background: '#0f1422' }}>
                    <Avatar name={`${emp.first_name} ${emp.last_name}`} photo={emp.photo_url} size="sm" />
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-white truncate">{emp.first_name} {emp.last_name}</p>
                      <p className="text-[10px] text-gray-500 mt-0.5">{emp.leave_type} · till {new Date(emp.end_date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}</p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* ── Birthdays Today ── */}
          <section className="rounded-2xl border border-white/[0.07] p-5" style={{ background: 'linear-gradient(180deg,#121829,#0f1422)' }}>
            <div className="flex items-center gap-3 mb-4">
              <div className="w-8 h-8 rounded-xl flex items-center justify-center" style={{ background: 'rgba(236,93,158,.13)' }}>
                <Cake size={14} className="text-pink-400" />
              </div>
              <h2 className="font-extrabold text-[15px]">Birthdays Today</h2>
              <span className="ml-auto text-[13px] font-extrabold w-7 h-7 rounded-lg bg-white/[0.05] text-gray-400 flex items-center justify-center">
                {birthdays.length}
              </span>
            </div>
            {birthdays.length === 0 ? (
              <p className="text-[12.5px] font-semibold text-gray-500 text-center py-3.5">No birthdays today.</p>
            ) : (
              <div className="space-y-2">
                {birthdays.map(emp => (
                  <div key={emp.id} className="flex items-center gap-3 p-2.5 rounded-xl border border-pink-500/20 bg-gradient-to-r from-pink-500/10 to-purple-500/10">
                    <Avatar name={`${emp.first_name} ${emp.last_name}`} photo={emp.photo_url} size="sm" />
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-white truncate">{emp.first_name} {emp.last_name}</p>
                      <p className="text-[10px] text-pink-400 mt-0.5">{emp.designation ?? 'Employee'} 🎂</p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* ── Team Details ── */}
          <section className="rounded-2xl border border-white/[0.07] p-5" style={{ background: 'linear-gradient(180deg,#121829,#0f1422)' }}>
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-xl flex items-center justify-center" style={{ background: 'rgba(244,113,30,.14)' }}>
                  <Crown size={14} className="text-[#F47B35]" />
                </div>
                <h2 className="font-extrabold text-[15px]">Team Details</h2>
              </div>
              {hierarchy && (hierarchy.chain.length > 1 || hierarchy.direct_reports.length > 0) && (
                <button onClick={() => navigate('/hierarchy')} className="text-[10px] text-[#F47B35]/70 hover:text-[#F47B35] transition font-bold">
                  View full tree →
                </button>
              )}
            </div>

            {!hierarchy || (hierarchy.chain.length <= 1 && hierarchy.direct_reports.length === 0) ? (
              <div className="text-center py-4">
                <p className="text-gray-600 text-xs">No hierarchy configured.</p>
                {(user?.role === 'project_manager' || user?.role === 'product_owner') ? (
                  <button onClick={() => navigate('/pm/hierarchy')} className="mt-2 text-[10px] text-[#F47B35]/70 hover:text-[#F47B35] transition font-semibold">
                    Set up team hierarchy →
                  </button>
                ) : (
                  <p className="text-[10px] text-gray-700 mt-1">Contact your Project Manager to set up your reporting structure.</p>
                )}
              </div>
            ) : (
              <div>
                {hierarchy.chain.length > 0 && (
                  <div>
                    <p className="text-[10px] font-bold tracking-[.16em] text-gray-600 uppercase mb-2.5">Reporting Chain</p>
                    <div className="flex flex-col items-center">
                      {hierarchy.chain.map((member, idx) => (
                        <HierarchyNode key={member.id} member={member} isLast={idx === hierarchy.chain.length - 1} navigate={navigate} />
                      ))}
                    </div>
                  </div>
                )}

                {hierarchy.direct_reports.length > 0 && (
                  <div className="mt-3 pt-3 border-t border-white/[0.06]">
                    <p className="text-[10px] font-bold tracking-[.16em] text-gray-600 uppercase mb-2 flex items-center gap-1">
                      <Users size={9} /> Direct Reports ({hierarchy.direct_reports.length})
                    </p>
                    <div className="space-y-1.5">
                      {hierarchy.direct_reports.map(member => (
                        <div key={member.id} className="flex items-center gap-2.5 p-2 rounded-xl border border-white/[0.07]" style={{ background: '#0f1422' }}>
                          <Avatar name={`${member.first_name} ${member.last_name}`} photo={member.photo_url} size="sm" />
                          <div className="min-w-0">
                            <p className="text-[12px] font-bold text-white truncate">{member.first_name} {member.last_name}</p>
                            {member.designation && <p className="text-[10px] text-gray-500 truncate">{member.designation}</p>}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <button onClick={() => navigate('/hierarchy')}
                  className="w-full mt-4 py-2.5 rounded-xl border border-white/[0.07] text-gray-500 hover:text-[#F47B35] hover:border-[#F47B35]/30 text-[12.5px] font-bold transition flex items-center justify-center gap-2">
                  <ArrowUp size={12} className="rotate-90" />
                  View full org chart
                </button>
              </div>
            )}
          </section>

        </div>
      </div>

      {/* ── Wave animation ── */}
      <style>{`
        @keyframes wave {
          0%, 60%, 100% { transform: rotate(0deg); }
          10%, 30% { transform: rotate(16deg); }
          20% { transform: rotate(-8deg); }
        }
      `}</style>

      {/* ── Location modal ── */}
      {locationModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 px-4">
          <div className="bg-[#111827] border border-white/10 rounded-2xl p-6 max-w-sm w-full space-y-5 shadow-2xl">
            <div className="flex justify-center">
              <div className="w-16 h-16 rounded-full bg-red-500/10 border border-red-500/30 flex items-center justify-center">
                <MapPin size={28} className="text-red-400" />
              </div>
            </div>
            <div className="text-center space-y-2">
              <h3 className="text-lg font-bold text-white">
                {locationModal === 'location' ? 'Location Access Required' : 'Network Error'}
              </h3>
              <p className="text-sm text-gray-400">
                {locationModal === 'location'
                  ? 'Punch-in requires your GPS location to record attendance. Your location access is currently blocked or denied.'
                  : 'Could not detect your IP address. Please check your internet connection and try again.'}
              </p>
            </div>
            {locationModal === 'location' && (
              <div className="rounded-xl bg-white/[0.04] border border-white/10 p-4 space-y-2">
                <p className="text-xs font-bold text-gray-300 uppercase tracking-wider">How to enable location:</p>
                <div className="space-y-1.5 text-xs text-gray-400">
                  <div className="flex items-start gap-2"><span className="text-[#F47B35] font-bold flex-shrink-0">Chrome:</span><span>Click lock icon 🔒 in address bar → Site settings → Location → Allow</span></div>
                  <div className="flex items-start gap-2"><span className="text-[#F47B35] font-bold flex-shrink-0">Firefox:</span><span>Click shield icon → Permissions → Access Your Location → Allow</span></div>
                  <div className="flex items-start gap-2"><span className="text-[#F47B35] font-bold flex-shrink-0">Safari:</span><span>Settings → Safari → Location → Allow</span></div>
                </div>
              </div>
            )}
            <div className="flex gap-3">
              <button onClick={() => setLocationModal(null)}
                className="flex-1 py-2.5 rounded-xl border border-white/10 text-gray-400 hover:text-white text-sm transition">
                Cancel
              </button>
              <button onClick={() => { setLocationModal(null); handlePunchIn() }}
                className="flex-1 py-2.5 rounded-xl text-white font-bold text-sm transition"
                style={{ background: 'linear-gradient(150deg,#F47B35,#e85d12)' }}>
                Try Again
              </button>
            </div>
          </div>
        </div>
      )}
    </AppLayout>
  )
}
