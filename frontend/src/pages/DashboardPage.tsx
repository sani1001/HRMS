import { useState, useEffect, useCallback, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { useDelayedLoading } from '../hooks/useDelayedLoading'
import {
  Clock, Users, Cake, Star, MessageSquare, Trophy,
  Send, Award, ArrowUp, Crown, Mail, MapPin, Wifi,
  LogIn, LogOut, CheckCircle2, ImagePlus, X,
} from 'lucide-react'
import { api, clearToken } from '../utils/api'
import AppLayout from '../components/AppLayout'
import type {
  User as IUser, AttendanceRecord, EmployeeOnLeave,
  EmployeeBirthday, WallPost, WallComment, WallReactionGroup, EmployeeProfile, HierarchyResponse, TeamMember,
} from '../types'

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
  const s = size === 'sm' ? 'w-8 h-8 text-xs' : size === 'lg' ? 'w-14 h-14 text-lg' : size === 'xl' ? 'w-16 h-16 text-xl' : 'w-10 h-10 text-sm'
  const initials = name.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2)
  if (photo) return <img src={photo} alt={name} className={`${s} rounded-full object-cover ring-2 ring-white/10`} />
  return (
    <div className={`${s} rounded-full bg-gradient-to-br from-[#F47B35] to-[#E8561E] flex items-center justify-center font-bold text-white ring-2 ring-white/10`}>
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
  update: { icon: MessageSquare, label: 'Update', color: 'text-blue-400', bg: 'bg-blue-500/10 border-blue-500/20' },
  achievement: { icon: Trophy, label: 'Achievement', color: 'text-yellow-400', bg: 'bg-yellow-500/10 border-yellow-500/20' },
  praise: { icon: Star, label: 'Praise', color: 'text-purple-400', bg: 'bg-purple-500/10 border-purple-500/20' },
}

// ── Team Hierarchy Visualization ──────────────────────────────────────
function HierarchyNode({ member, isLast, navigate }: { member: TeamMember; isLast: boolean; navigate: (p: string) => void }) {
  const isSelf = member.is_self
  return (
    <div className="flex flex-col items-center">
      <div
        onClick={() => isSelf && navigate('/profile')}
        className={`flex items-center gap-2 px-2.5 py-2 rounded-lg transition cursor-default w-full max-w-[200px] ${
          isSelf
            ? 'bg-gradient-to-r from-[#F47B35]/20 to-[#E8561E]/10 border border-[#F47B35]/40 cursor-pointer hover:border-[#F47B35]/70'
            : 'bg-white/[0.04] border border-white/10'
        }`}
      >
        <Avatar name={`${member.first_name} ${member.last_name}`} photo={member.photo_url} size="sm" />
        <div className="min-w-0">
          <p className={`text-[11px] font-bold leading-tight truncate ${isSelf ? 'text-[#F47B35]' : 'text-white'}`}>
            {member.first_name} {member.last_name}
            {isSelf && <span className="ml-1 text-[8px] text-[#F47B35]/70 font-semibold">YOU</span>}
          </p>
          {member.designation && (
            <p className="text-[9px] text-gray-500 leading-tight truncate">{member.designation}</p>
          )}
        </div>
      </div>
      {!isLast && (
        <div className="flex flex-col items-center my-0.5">
          <div className="w-px h-2 bg-white/10" />
          <ArrowUp size={8} className="text-white/20 -rotate-180" />
        </div>
      )}
    </div>
  )
}

export default function DashboardPage() {
  const navigate = useNavigate()

  const [user, setUser] = useState<IUser | null>(null)
  const [profile, setProfile] = useState<EmployeeProfile | null>(null)
  const [attendance, setAttendance] = useState<AttendanceRecord | null>(null)
  const [onLeave, setOnLeave] = useState<EmployeeOnLeave[]>([])
  const [birthdays, setBirthdays] = useState<EmployeeBirthday[]>([])
  const [posts, setPosts] = useState<WallPost[]>([])
  const [hierarchy, setHierarchy] = useState<HierarchyResponse | null>(null)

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

  // Comments state
  const [expandedComments, setExpandedComments] = useState<Set<number>>(new Set())
  const [postComments, setPostComments] = useState<Record<number, WallComment[]>>({})
  const [commentTexts, setCommentTexts] = useState<Record<number, string>>({})
  const [commentLoading, setCommentLoading] = useState<Record<number, boolean>>({})

  // Image upload state
  const [postImageUrls, setPostImageUrls] = useState<string[]>([])
  const [postImageLoading, setPostImageLoading] = useState(false)
  const [postError, setPostError] = useState('')
  const imageInputRef = useRef<HTMLInputElement>(null)

  // Reaction hover state
  const [reactionPickerOpen, setReactionPickerOpen] = useState<number | null>(null)

  const loadAll = useCallback(async () => {
    try {
      const [u, p, att, leave, bday, wallPosts, hier] = await Promise.all([
        api.get<IUser>('/auth/me'),
        api.get<EmployeeProfile>('/profile/me').catch(() => null),
        api.get<AttendanceRecord>('/attendance/today').catch(() => null),
        api.get<EmployeeOnLeave[]>('/dashboard/on-leave-today').catch(() => []),
        api.get<EmployeeBirthday[]>(`/dashboard/birthdays-today?local_date=${localToday()}`).catch(() => []),
        api.get<WallPost[]>('/wall/posts').catch(() => []),
        api.get<HierarchyResponse>('/team/hierarchy').catch(() => null),
      ])
      setUser(u); setProfile(p as EmployeeProfile | null)
      setAttendance(att as AttendanceRecord | null)
      setOnLeave(leave as EmployeeOnLeave[])
      setBirthdays(bday as EmployeeBirthday[])
      setPosts(wallPosts as WallPost[])
      setHierarchy(hier as HierarchyResponse | null)
    } catch {
      clearToken(); navigate('/login')
    } finally { setLoading(false) }
  }, [navigate])

  useEffect(() => {
    if (!sessionStorage.getItem('access_token')) { navigate('/login'); return }
    loadAll()
  }, [loadAll, navigate])

  // Live elapsed timer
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

      if (!location) {
        setLocationModal('location')
        return
      }
      if (!ip) {
        setLocationModal('ip')
        return
      }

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
      // Reload today's record — the closed record may be from a previous day
      const today = await api.get<AttendanceRecord>('/attendance/today').catch(() => null)
      setAttendance(today as AttendanceRecord | null)
    } catch (e: unknown) { setPunchError(e instanceof Error ? e.message : 'Failed') }
    finally { setPunchLoading(false) }
  }

  async function compressImage(file: File, maxSizeMB = 3): Promise<Blob> {
    const isSupportedFormat = file.type === 'image/jpeg' || file.type === 'image/png'
    // Skip compression entirely if already within limit and in a supported format
    if (file.size <= maxSizeMB * 1024 * 1024 && isSupportedFormat) {
      return file
    }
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
          width = Math.round(width * ratio)
          height = Math.round(height * ratio)
        }
        canvas.width = width; canvas.height = height
        canvas.getContext('2d')!.drawImage(img, 0, 0, width, height)
        let quality = 0.85
        const tryCompress = () => {
          canvas.toBlob((blob) => {
            if (!blob) { resolve(new Blob()); return }
            if (blob.size > maxSizeMB * 1024 * 1024 && quality > 0.1) {
              quality = Math.max(0.1, quality - 0.15)
              tryCompress()
            } else {
              resolve(blob)
            }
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
    const remaining = 5 - postImageUrls.length
    const toUpload = files.slice(0, remaining)
    if (!toUpload.length) return
    setPostImageLoading(true)
    setPostError('')
    try {
      const token = sessionStorage.getItem('access_token')
      const uploaded: string[] = []
      for (const file of toUpload) {
        let blob: Blob
        try {
          blob = await compressImage(file, 3)
        } catch {
          setPostError('Failed to process one or more images. Please try a different file.')
          continue
        }
        const isJpeg = blob.type === 'image/jpeg' || blob.type === 'image/jpg'
        const ext = isJpeg ? 'jpg' : 'png'
        const contentType = isJpeg ? 'image/jpeg' : 'image/png'
        const fd = new FormData()
        fd.append('file', new File([blob], file.name.replace(/\.[^.]+$/, `.${ext}`), { type: contentType }))
        const res = await fetch('/api/v1/upload/wall-image', { method: 'POST', headers: { Authorization: `Bearer ${token}` }, body: fd })
        if (!res.ok) {
          const body = await res.json().catch(() => ({ detail: 'Upload failed' }))
          setPostError(body.detail ?? 'Failed to upload image. Please try again.')
          continue
        }
        const { url } = await res.json()
        uploaded.push(url)
      }
      setPostImageUrls(prev => [...prev, ...uploaded])
    } catch {
      setPostError('Something went wrong during upload. Please try again.')
    } finally { setPostImageLoading(false); e.target.value = '' }
  }

  async function handlePostSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!postContent.trim() && !postImageUrls.length) return
    setPostLoading(true)
    setPostError('')
    try {
      const newPost = await api.post<WallPost>('/wall/posts', {
        content: postContent.trim() || ' ',
        post_type: postType,
        image_urls: postImageUrls.length ? postImageUrls : undefined,
      })
      setPosts(prev => [newPost, ...prev])
      setPostContent(''); setPostImageUrls([])
    } catch (err) {
      setPostError(err instanceof Error ? err.message : 'Failed to post. Please try again.')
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
      if (!res.ok) return
      const reactions: WallReactionGroup[] = await res.json()
      setPosts(prev => prev.map(p => p.id === postId ? { ...p, reactions } : p))
    } catch { /* silent */ }
  }

  async function toggleComments(postId: number) {
    if (expandedComments.has(postId)) {
      setExpandedComments(prev => { const s = new Set(prev); s.delete(postId); return s })
      return
    }
    setExpandedComments(prev => new Set([...prev, postId]))
    if (!postComments[postId]) {
      setCommentLoading(prev => ({ ...prev, [postId]: true }))
      try {
        const comments = await api.get<WallComment[]>(`/wall/posts/${postId}/comments`)
        setPostComments(prev => ({ ...prev, [postId]: comments }))
      } finally {
        setCommentLoading(prev => ({ ...prev, [postId]: false }))
      }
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

  const statusColors: Record<string, string> = {
    absent: 'text-red-400 bg-red-500/10 border-red-500/30',
    partial: 'text-yellow-400 bg-yellow-500/10 border-yellow-500/30',
    in_progress: 'text-blue-400 bg-blue-500/10 border-blue-500/30',
    present: 'text-green-400 bg-green-500/10 border-green-500/30',
    not_marked: 'text-gray-400 bg-gray-500/10 border-gray-500/30',
  }
  const statusLabel: Record<string, string> = {
    absent: 'Absent',
    partial: 'Partial Day',
    in_progress: 'In Progress',
    present: 'Present',
    not_marked: 'Not Marked',
  }
  const attStatus = attendance?.status ?? 'not_marked'

  return (
    <AppLayout title="Dashboard">
      <div className="max-w-7xl mx-auto px-4 md:px-8 py-8 grid grid-cols-1 lg:grid-cols-3 gap-6">

        {/* ════ LEFT (2/3) ════ */}
        <div className="lg:col-span-2 flex flex-col gap-6">

          {/* Welcome */}
          <div className="rounded-2xl border border-white/[0.07] p-6 flex items-center gap-4"
            style={{ background: 'linear-gradient(135deg, #1a1500 0%, #1e2d40 100%)' }}>
            <button onClick={() => navigate('/profile')}>
              <Avatar name={fullName} photo={profile?.photo_url} size="xl" />
            </button>
            <div>
              <p className="text-gray-400 text-sm capitalize">
                Good {greeting()},
              </p>
              <h1 className="text-2xl font-bold text-white">{fullName} 👋</h1>
              <p className="text-gray-500 text-xs mt-1">
                {profile?.department ?? 'Artelus'} · {new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
              </p>
            </div>
          </div>

          {/* ── ATTENDANCE ── */}
          <div className="rounded-2xl bg-[#111827] border border-white/[0.07] p-6">
            <div className="flex items-center justify-between mb-5">
              <div className="flex items-center gap-2">
                <Clock size={16} className="text-[#F47B35]" />
                <h2 className="font-bold text-transparent bg-clip-text bg-gradient-to-r from-[#F47B35] to-[#FF9A5C]">Time &amp; Attendance</h2>
              </div>
              <div className="flex items-center gap-2">
                {attendance?.work_mode && (
                  <span className={`text-[10px] font-bold px-2.5 py-1 rounded-full border ${
                    attendance.work_mode === 'wfo'
                      ? 'text-purple-400 bg-purple-500/10 border-purple-500/30'
                      : 'text-cyan-400 bg-cyan-500/10 border-cyan-500/30'
                  }`}>
                    {attendance.work_mode === 'wfo' ? 'WFO' : 'WFH'}
                  </span>
                )}
                <span className={`text-[10px] font-bold px-2.5 py-1 rounded-full border ${statusColors[attStatus]}`}>
                  {statusLabel[attStatus]}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3 mb-5">
              <div className="rounded-xl bg-white/[0.04] border border-white/10 p-3 text-center">
                <p className="text-[9px] text-gray-500 uppercase tracking-widest mb-1">Punch In</p>
                <p className={`text-base font-bold ${hasPunchedIn ? 'text-green-400' : 'text-gray-600'}`}>
                  {formatTime(attendance?.punch_in ?? null)}
                </p>
              </div>
              <div className="rounded-xl bg-white/[0.04] border border-white/10 p-3 text-center">
                <p className="text-[9px] text-gray-500 uppercase tracking-widest mb-1">Punch Out</p>
                <p className={`text-base font-bold ${hasPunchedOut ? 'text-red-400' : 'text-gray-600'}`}>
                  {formatTime(attendance?.punch_out ?? null)}
                </p>
              </div>
              <div className="rounded-xl bg-white/[0.04] border border-white/10 p-3 text-center">
                <p className="text-[9px] text-gray-500 uppercase tracking-widest mb-1">Work Hours</p>
                <p className={`text-base font-bold ${
                  attendance?.effective_hours == null ? 'text-gray-600'
                  : attendance.effective_hours >= 8 ? 'text-green-400'
                  : attendance.effective_hours >= 5 ? 'text-yellow-400' : 'text-red-400'
                }`}>
                  {attendance?.effective_hours != null ? `${attendance.effective_hours}h` : '—'}
                </p>
              </div>
            </div>

            {/* Time progress bar */}
            {attendance?.effective_hours != null && (
              <div className="mb-4">
                <div className="flex justify-between text-[10px] text-gray-500 mb-1">
                  <span>0h</span>
                  <span className="text-gray-400">
                    {attendance.total_minutes != null ? formatDuration(attendance.total_minutes) : ''}
                    {attendance.punch_out ? ' (lunch deducted)' : ''}
                  </span>
                  <span>8h</span>
                </div>
                <div className="h-2 bg-white/[0.08] rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all ${
                      attendance.effective_hours >= 8 ? 'bg-gradient-to-r from-green-500 to-green-400'
                      : attendance.effective_hours >= 5 ? 'bg-gradient-to-r from-yellow-500 to-yellow-400'
                      : 'bg-gradient-to-r from-red-500 to-red-400'
                    }`}
                    style={{ width: `${Math.min(100, (attendance.effective_hours / 8) * 100)}%` }}
                  />
                </div>
                {attendance.effective_hours < 8 && attendance.punch_out && (
                  <p className="text-[10px] text-red-400/80 mt-1.5">
                    ⚠ Less than 8 hours worked — marked as {attStatus === 'partial' ? 'Partial Day' : 'Absent'}
                  </p>
                )}
              </div>
            )}

            {/* Live elapsed timer */}
            {hasPunchedIn && !hasPunchedOut && elapsed && (
              <div className="mb-4 flex items-center justify-center gap-3 py-3 rounded-xl bg-blue-500/10 border border-blue-500/20">
                <Clock size={14} className="text-blue-400 animate-pulse" />
                <span className="font-mono text-xl font-bold text-blue-300 tracking-widest">{elapsed}</span>
                <span className="text-xs text-blue-400/70">elapsed</span>
              </div>
            )}

            {/* Location & IP info — always shown when punched in */}
            {hasPunchedIn && (
              <div className="mb-4 grid grid-cols-1 sm:grid-cols-2 gap-2">
                <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-white/[0.04] border border-white/10">
                  <Wifi size={12} className="text-[#F47B35] flex-shrink-0" />
                  <div className="min-w-0">
                    <p className="text-[9px] text-gray-500 uppercase tracking-widest">Punch-in IP</p>
                    <p className="text-xs font-mono text-gray-300 truncate">
                      {attendance?.ip_address ?? <span className="text-gray-600">Not captured</span>}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-white/[0.04] border border-white/10">
                  <MapPin size={12} className="text-[#F47B35] flex-shrink-0" />
                  <div className="min-w-0">
                    <p className="text-[9px] text-gray-500 uppercase tracking-widest">Punch-in Location</p>
                    <p className="text-xs font-mono text-gray-300 truncate">
                      {attendance?.location ?? <span className="text-gray-600">Permission denied</span>}
                    </p>
                  </div>
                </div>
              </div>
            )}

            {autoClosedWarning && (
              <div className="mb-3 flex items-start gap-2 px-3 py-2.5 rounded-xl bg-yellow-500/10 border border-yellow-500/30 text-yellow-300 text-xs">
                <span className="text-base leading-none">⚠</span>
                <div className="flex-1">
                  <span className="font-semibold">Previous shift auto-closed.</span> Your unclosed shift from yesterday was automatically ended at 10:30 AM and HR has been notified.
                </div>
                <button onClick={() => setAutoClosedWarning(false)} className="text-yellow-400/60 hover:text-yellow-300 ml-1 flex-shrink-0">✕</button>
              </div>
            )}
            {punchError && (
              punchError.includes('previous shift') ? (
                <div className="mb-3 flex items-start gap-2 px-3 py-2.5 rounded-xl bg-orange-500/10 border border-orange-500/30 text-orange-300 text-xs">
                  <span className="text-base leading-none">⚠</span>
                  <div className="flex-1">
                    <span className="font-semibold">Previous shift is still open.</span> Punch out now, or it will be auto-closed at 10:30 AM IST.
                  </div>
                  <button onClick={handlePunchOut} disabled={punchLoading}
                    className="flex-shrink-0 flex items-center gap-1 px-3 py-1 rounded-lg bg-orange-500 hover:bg-orange-400 text-white text-[11px] font-bold transition disabled:opacity-50">
                    {punchLoading
                      ? <span className="w-3 h-3 border border-white/30 border-t-white rounded-full animate-spin" />
                      : <><LogOut size={11} /> Punch Out Now</>}
                  </button>
                </div>
              ) : (
                <p className="text-red-400 text-xs mb-3">{punchError}</p>
              )
            )}
            <div className="flex gap-3">
              {!hasPunchedIn && (
                <button onClick={handlePunchIn} disabled={punchLoading}
                  className="flex-1 flex items-center justify-center gap-3 py-3.5 rounded-xl bg-gradient-to-r from-green-600 to-green-500 hover:from-green-500 hover:to-green-400 text-white font-bold text-sm transition disabled:opacity-50 shadow-[0_4px_16px_rgba(34,197,94,0.3)]">
                  {punchLoading
                    ? <><span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" /> Getting location…</>
                    : <><LogIn size={18} strokeWidth={2.5} /> Punch In — Start Shift</>}
                </button>
              )}
              {hasPunchedIn && !hasPunchedOut && (
                <button onClick={handlePunchOut} disabled={punchLoading}
                  className="flex-1 flex items-center justify-center gap-3 py-3.5 rounded-xl bg-gradient-to-r from-red-600 to-red-500 hover:from-red-500 hover:to-red-400 text-white font-bold text-sm transition disabled:opacity-50 shadow-[0_4px_16px_rgba(239,68,68,0.3)]">
                  {punchLoading
                    ? <><span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" /> Please wait…</>
                    : <><LogOut size={18} strokeWidth={2.5} /> Punch Out — End Shift</>}
                </button>
              )}
              {hasPunchedIn && hasPunchedOut && (
                <div className="flex-1 flex items-center justify-center gap-2 py-3.5 rounded-xl bg-green-500/10 border border-green-500/20 text-green-400 text-sm font-semibold">
                  <CheckCircle2 size={16} /> Attendance marked for today
                </div>
              )}
            </div>
          </div>

          {/* ── COMPANY WALL ── */}
          <div className="rounded-2xl bg-[#111827] border border-white/[0.07] p-6">
            <div className="flex items-center gap-2 mb-5">
              <MessageSquare size={16} className="text-[#F47B35]" />
              <h2 className="font-bold text-transparent bg-clip-text bg-gradient-to-r from-[#F47B35] to-[#FF9A5C]">Company Wall</h2>
            </div>

            <form onSubmit={handlePostSubmit} className="mb-6">
              <div className="flex gap-2 mb-3">
                {(['update', 'achievement', 'praise'] as const).map(type => {
                  const meta = POST_TYPE_META[type]
                  const Icon = meta.icon
                  return (
                    <button key={type} type="button" onClick={() => setPostType(type)}
                      className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition ${
                        postType === type ? `${meta.bg} ${meta.color} border-current` : 'bg-white/[0.04] text-gray-500 border-white/[0.07] hover:border-white/20'
                      }`}>
                      <Icon size={12} /> {meta.label}
                    </button>
                  )
                })}
              </div>
              <div className="flex gap-2">
                <div className="flex-1 flex flex-col gap-2">
                  <textarea rows={2} value={postContent} onChange={e => setPostContent(e.target.value)}
                    placeholder={postType === 'praise' ? 'Praise a colleague…' : postType === 'achievement' ? 'Share an achievement…' : 'Share an update…'}
                    className="w-full bg-white/[0.04] border border-white/[0.12] rounded-xl px-4 py-3 text-sm text-white placeholder-gray-600 outline-none focus:border-[#F47B35]/50 transition resize-none"
                  />
                  {/* Image previews grid */}
                  {postImageUrls.length > 0 && (
                    <div className={`grid gap-1.5 ${postImageUrls.length === 1 ? 'grid-cols-1' : postImageUrls.length === 2 ? 'grid-cols-2' : 'grid-cols-3'}`}>
                      {postImageUrls.map((url, i) => (
                        <div key={url} className="relative rounded-lg overflow-hidden border border-white/10 aspect-square">
                          <img src={url} alt={`attachment ${i + 1}`} className="w-full h-full object-cover" />
                          <button type="button" onClick={() => setPostImageUrls(prev => prev.filter((_, idx) => idx !== i))}
                            className="absolute top-1 right-1 w-5 h-5 rounded-full bg-black/70 text-white flex items-center justify-center hover:bg-black/90 transition">
                            <X size={10} />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                  <div className="flex items-center gap-2">
                    <input ref={imageInputRef} type="file" accept="image/*" multiple className="hidden" onChange={handleWallImageSelect} />
                    <button type="button" onClick={() => imageInputRef.current?.click()}
                      disabled={postImageLoading || postImageUrls.length >= 5}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/[0.04] border border-white/[0.10] text-gray-400 hover:text-white text-xs font-semibold transition disabled:opacity-40">
                      {postImageLoading
                        ? <><span className="w-3 h-3 border border-gray-400/30 border-t-gray-400 rounded-full animate-spin" /> Compressing…</>
                        : <><ImagePlus size={13} /> {postImageUrls.length > 0 ? `Add Photos (${postImageUrls.length}/5)` : 'Add Photos'}</>}
                    </button>
                  </div>
                  {postError && (
                    <p className="text-red-400 text-xs px-1">{postError}</p>
                  )}
                </div>
                <button type="submit" disabled={postLoading || (!postContent.trim() && !postImageUrls.length)}
                  className="px-4 rounded-xl bg-gradient-to-b from-[#F47B35] to-[#E8561E] text-white hover:from-[#FF9A5C] hover:to-[#F47B35] transition disabled:opacity-40 self-start mt-0 h-[74px]">
                  <Send size={16} />
                </button>
              </div>
            </form>

            <div className="flex flex-col gap-3 max-h-96 overflow-y-auto pr-1">
              {posts.length === 0 ? (
                <p className="text-gray-600 text-sm text-center py-6">No posts yet. Be the first to share!</p>
              ) : posts.map(post => {
                const meta = POST_TYPE_META[post.post_type] ?? POST_TYPE_META.update
                const Icon = meta.icon
                return (
                  <div key={post.id} className={`rounded-xl border p-4 ${meta.bg}`}>
                    <div className="flex items-start gap-3">
                      <Avatar name={`${post.author.first_name} ${post.author.last_name}`} photo={post.author.photo_url} size="sm" />
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 mb-1 flex-wrap">
                          <span className="font-semibold text-sm text-white">{post.author.first_name} {post.author.last_name}</span>
                          {post.target_employee && (
                            <><Award size={12} className="text-gray-500" />
                              <span className="text-gray-400 text-xs">{post.target_employee.first_name} {post.target_employee.last_name}</span></>
                          )}
                          <span className={`ml-auto flex items-center gap-1 text-[10px] font-semibold ${meta.color}`}>
                            <Icon size={10} /> {meta.label}
                          </span>
                        </div>
                        {post.content.trim() && <p className="text-gray-300 text-sm leading-relaxed">{post.content}</p>}
                        {(() => {
                          const imgs = post.image_urls?.length ? post.image_urls : post.image_url ? [post.image_url] : []
                          if (!imgs.length) return null
                          return (
                            <div className={`mt-2 grid gap-1 ${imgs.length === 1 ? 'grid-cols-1' : imgs.length === 2 ? 'grid-cols-2' : 'grid-cols-3'}`}>
                              {imgs.map((url, i) => (
                                <div key={url} className={`rounded-xl overflow-hidden border border-white/10 ${imgs.length === 1 ? '' : 'aspect-square'}`}>
                                  <img src={url} alt={`post image ${i + 1}`} className="w-full h-full object-cover" style={imgs.length === 1 ? { maxHeight: '18rem' } : {}} />
                                </div>
                              ))}
                            </div>
                          )
                        })()}
                        {/* Reaction bar */}
                        <div className="flex items-center gap-2 mt-2 flex-wrap">
                          {post.reactions.map(r => (
                            <button key={r.emoji} onClick={() => handleReact(post.id, r.emoji)}
                              className={`flex items-center gap-1 px-2 py-0.5 rounded-full text-xs border transition ${
                                r.reacted_by_me
                                  ? 'bg-[#F47B35]/20 border-[#F47B35]/40 text-[#F47B35]'
                                  : 'bg-white/[0.04] border-white/10 text-gray-400 hover:border-white/20'
                              }`}>
                              {r.emoji} <span className="font-semibold">{r.count}</span>
                            </button>
                          ))}
                          <div className="relative">
                            <button onClick={() => setReactionPickerOpen(reactionPickerOpen === post.id ? null : post.id)}
                              className="px-2 py-0.5 rounded-full text-xs border border-white/10 bg-white/[0.04] text-gray-500 hover:text-white hover:border-white/20 transition">
                              {reactionPickerOpen === post.id ? '✕' : '＋'}
                            </button>
                            {reactionPickerOpen === post.id && (
                              <div className="absolute bottom-full left-0 mb-1 flex gap-1 bg-[#1a2235] border border-white/10 rounded-xl px-2 py-1.5 shadow-xl z-10">
                                {['👍','❤️','🎉','👏'].map(emoji => (
                                  <button key={emoji} onClick={() => handleReact(post.id, emoji)}
                                    className="text-lg hover:scale-125 transition-transform">
                                    {emoji}
                                  </button>
                                ))}
                              </div>
                            )}
                          </div>
                          <p className="text-gray-600 text-[10px] ml-auto">{timeAgo(post.created_at)}</p>
                          <button
                            onClick={() => toggleComments(post.id)}
                            className={`flex items-center gap-1 text-[10px] font-semibold transition ${expandedComments.has(post.id) ? 'text-[#F47B35]' : 'text-gray-500 hover:text-gray-300'}`}
                          >
                            <MessageSquare size={11} />
                            {post.comment_count > 0 ? `${post.comment_count} comment${post.comment_count !== 1 ? 's' : ''}` : 'Comment'}
                          </button>
                        </div>
                      </div>
                    </div>

                    {/* Comments section */}
                    {expandedComments.has(post.id) && (
                      <div className="mt-3 pt-3 border-t border-white/[0.06] space-y-2">
                        {commentLoading[post.id] ? (
                          <div className="flex justify-center py-2">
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
                                  <span className="text-xs font-semibold text-white">{c.author.first_name} {c.author.last_name}</span>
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
                          <button
                            onClick={() => handleCommentSubmit(post.id)}
                            disabled={!commentTexts[post.id]?.trim()}
                            className="p-1.5 rounded-lg bg-[#F47B35]/20 text-[#F47B35] hover:bg-[#F47B35]/30 transition disabled:opacity-30"
                          >
                            <Send size={12} />
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          </div>
        </div>

        {/* ════ RIGHT (1/3) ════ */}
        <div className="flex flex-col gap-6">

          {/* ── PROFILE CARD ── */}
          <div className="rounded-2xl bg-[#111827] border border-white/[0.07] p-5">
            <div className="flex flex-col items-center text-center">
              <div className="ring-4 ring-[#F47B35]/20 rounded-full">
                <Avatar name={fullName} photo={profile?.photo_url} size="xl" />
              </div>
              <h3 className="font-bold text-white mt-3 text-base leading-tight">{fullName}</h3>
              <p className="text-[#F47B35] text-xs font-semibold mt-1">
                {getRoleDescription(user?.role, profile?.designation)}
              </p>
              {profile?.department && (
                <span className="mt-2 px-2.5 py-0.5 rounded-full bg-[#F47B35]/10 text-[#F47B35] text-[10px] font-semibold border border-[#F47B35]/20">
                  {profile.department}
                </span>
              )}
              {user?.email && (
                <div className="flex items-center justify-center gap-1.5 text-gray-400 text-xs mt-3 max-w-full">
                  <Mail size={11} className="text-gray-600 flex-shrink-0" />
                  <span className="truncate">{user.email}</span>
                </div>
              )}
            </div>
          </div>

          {/* ── ON LEAVE TODAY ── */}
          <div className="rounded-2xl bg-[#111827] border border-white/[0.07] p-5">
            <div className="flex items-center gap-2 mb-4">
              <Users size={14} className="text-[#F47B35]" />
              <h2 className="font-bold text-transparent bg-clip-text bg-gradient-to-r from-[#F47B35] to-[#FF9A5C] text-sm">On Leave Today</h2>
              <span className="ml-auto text-[10px] bg-white/[0.07] px-2 py-0.5 rounded-full text-gray-400">{onLeave.length}</span>
            </div>
            {onLeave.length === 0 ? (
              <p className="text-gray-600 text-xs text-center py-3">Everyone is in today!</p>
            ) : (
              <div className="space-y-2">
                {onLeave.map(emp => (
                  <div key={emp.id} className="flex items-center gap-3 p-2.5 rounded-xl bg-white/[0.04] border border-white/10">
                    <Avatar name={`${emp.first_name} ${emp.last_name}`} photo={emp.photo_url} size="sm" />
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-white truncate">{emp.first_name} {emp.last_name}</p>
                      <p className="text-[10px] text-gray-500">{emp.leave_type} · till {new Date(emp.end_date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}</p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* ── BIRTHDAYS ── */}
          <div className="rounded-2xl bg-[#111827] border border-white/[0.07] p-5">
            <div className="flex items-center gap-2 mb-4">
              <Cake size={14} className="text-pink-400" />
              <h2 className="font-bold text-sm" style={{ background: 'linear-gradient(90deg,#f472b6,#c084fc)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent' }}>Birthdays Today</h2>
              <span className="ml-auto text-[10px] bg-white/[0.07] px-2 py-0.5 rounded-full text-gray-400">{birthdays.length}</span>
            </div>
            {birthdays.length === 0 ? (
              <p className="text-gray-600 text-xs text-center py-3">No birthdays today.</p>
            ) : (
              <div className="space-y-2">
                {birthdays.map(emp => (
                  <div key={emp.id} className="flex items-center gap-3 p-2.5 rounded-xl bg-gradient-to-r from-pink-500/10 to-purple-500/10 border border-pink-500/20">
                    <Avatar name={`${emp.first_name} ${emp.last_name}`} photo={emp.photo_url} size="sm" />
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-white truncate">{emp.first_name} {emp.last_name}</p>
                      <p className="text-[10px] text-pink-400">{emp.designation ?? 'Employee'} 🎂</p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* ── TEAM HIERARCHY ── */}
          <div className="rounded-2xl bg-[#111827] border border-white/[0.07] p-5">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <Crown size={14} className="text-[#F47B35]" />
                <h2 className="font-bold text-transparent bg-clip-text bg-gradient-to-r from-[#F47B35] to-[#FF9A5C] text-sm">Team Details</h2>
              </div>
              {hierarchy && (hierarchy.chain.length > 1 || hierarchy.direct_reports.length > 0) && (
                <button
                  onClick={() => navigate('/hierarchy')}
                  className="text-[10px] text-[#F47B35]/70 hover:text-[#F47B35] transition font-semibold"
                >
                  View full tree →
                </button>
              )}
            </div>

            {!hierarchy || (hierarchy.chain.length <= 1 && hierarchy.direct_reports.length === 0) ? (
              <div className="text-center py-4">
                <p className="text-gray-600 text-xs">No hierarchy configured.</p>
                {user?.role === 'project_manager' || user?.role === 'product_owner' ? (
                  <button
                    onClick={() => navigate('/pm/hierarchy')}
                    className="mt-2 text-[10px] text-[#F47B35]/70 hover:text-[#F47B35] transition font-semibold"
                  >
                    Set up team hierarchy →
                  </button>
                ) : (
                  <p className="text-[10px] text-gray-700 mt-1">Contact your Project Manager to set up your reporting structure.</p>
                )}
              </div>
            ) : (
              <div>
                {/* Chain: top→bottom, topmost manager first */}
                {hierarchy.chain.length > 0 && (
                  <div>
                    <p className="text-[9px] text-gray-600 uppercase tracking-widest mb-1.5">Reporting Chain</p>
                    <div className="flex flex-col items-center gap-0">
                      {hierarchy.chain.map((member, idx) => (
                        <HierarchyNode
                          key={member.id}
                          member={member}
                          isLast={idx === hierarchy.chain.length - 1}
                          navigate={navigate}
                        />
                      ))}
                    </div>
                  </div>
                )}

                {/* Direct reports */}
                {hierarchy.direct_reports.length > 0 && (
                  <div className="mt-2 pt-2 border-t border-white/[0.06]">
                    <p className="text-[9px] text-gray-600 uppercase tracking-widest mb-1.5 flex items-center gap-1">
                      <Users size={9} /> Direct Reports ({hierarchy.direct_reports.length})
                    </p>
                    <div className="space-y-1">
                      {hierarchy.direct_reports.map(member => (
                        <div key={member.id} className="flex items-center gap-2 p-1.5 rounded-lg bg-white/[0.04] border border-white/10">
                          <Avatar name={`${member.first_name} ${member.last_name}`} photo={member.photo_url} size="sm" />
                          <div className="min-w-0">
                            <p className="text-[11px] font-semibold text-white truncate">{member.first_name} {member.last_name}</p>
                            {member.designation && <p className="text-[9px] text-gray-500 truncate">{member.designation}</p>}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <button
                  onClick={() => navigate('/hierarchy')}
                  className="w-full mt-3 py-2 rounded-xl border border-white/[0.08] text-gray-500 hover:text-[#F47B35] hover:border-[#F47B35]/30 text-[10px] font-semibold transition"
                >
                  View full org chart →
                </button>
              </div>
            )}
          </div>

        </div>
      </div>

      {/* ── LOCATION / IP BLOCKED MODAL ── */}
      {locationModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 px-4">
          <div className="bg-[#111827] border border-white/10 rounded-2xl p-6 max-w-sm w-full space-y-5 shadow-2xl">

            {/* Icon */}
            <div className="flex justify-center">
              <div className="w-16 h-16 rounded-full bg-red-500/10 border border-red-500/30 flex items-center justify-center">
                <MapPin size={28} className="text-red-400" />
              </div>
            </div>

            {/* Title & message */}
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

            {/* How to fix */}
            {locationModal === 'location' && (
              <div className="rounded-xl bg-white/[0.04] border border-white/10 p-4 space-y-2">
                <p className="text-xs font-bold text-gray-300 uppercase tracking-wider">How to enable location:</p>
                <div className="space-y-1.5 text-xs text-gray-400">
                  <div className="flex items-start gap-2">
                    <span className="text-[#F47B35] font-bold flex-shrink-0">Chrome:</span>
                    <span>Click the lock icon 🔒 in the address bar → Site settings → Location → Allow</span>
                  </div>
                  <div className="flex items-start gap-2">
                    <span className="text-[#F47B35] font-bold flex-shrink-0">Firefox:</span>
                    <span>Click the shield icon in address bar → Permissions → Access Your Location → Allow</span>
                  </div>
                  <div className="flex items-start gap-2">
                    <span className="text-[#F47B35] font-bold flex-shrink-0">Safari:</span>
                    <span>Settings → Safari → Location → Allow</span>
                  </div>
                  <div className="flex items-start gap-2">
                    <span className="text-[#F47B35] font-bold flex-shrink-0">Edge:</span>
                    <span>Click the lock icon → Permissions for this site → Location → Allow</span>
                  </div>
                </div>
              </div>
            )}

            {/* Buttons */}
            <div className="flex gap-3">
              <button
                onClick={() => setLocationModal(null)}
                className="flex-1 py-2.5 rounded-xl border border-white/10 text-gray-400 hover:text-white text-sm transition"
              >
                Cancel
              </button>
              <button
                onClick={() => { setLocationModal(null); handlePunchIn() }}
                className="flex-1 py-2.5 rounded-xl bg-gradient-to-r from-[#F47B35] to-[#E8561E] text-white font-bold text-sm transition hover:from-[#FF9A5C] hover:to-[#F47B35]"
              >
                Try Again
              </button>
            </div>
          </div>
        </div>
      )}

    </AppLayout>
  )
}
