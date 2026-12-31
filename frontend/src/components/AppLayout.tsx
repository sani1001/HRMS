import { useState, useEffect, useRef, type ReactNode } from 'react'
import { useNavigate, useLocation } from 'react-router-dom'
import {
  Home, User, Calendar, DollarSign, Clock, HelpCircle, Heart,
  Users, CreditCard, UserPlus, Code2, DoorOpen,
  ChevronLeft, Menu, X, LogOut, LayoutDashboard, Receipt,
  ClipboardList, Ticket, Upload, Bell, Calendar as CalendarIcon,
  CheckCircle2, Info, Fingerprint,
} from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { api } from '../utils/api'
import BrandLogo from './BrandLogo'
import type { AppNotification } from '../types'

interface NavItem {
  path: string
  icon: React.ElementType
  label: string
}

const EMPLOYEE_NAV: NavItem[] = [
  { path: '/dashboard', icon: Home, label: 'Dashboard' },
  { path: '/profile', icon: User, label: 'My Profile' },
  { path: '/leave', icon: Calendar, label: 'Application' },
  { path: '/finance', icon: DollarSign, label: 'Finance' },
  { path: '/time', icon: Clock, label: 'My Attendance' },
  { path: '/it-support', icon: HelpCircle, label: 'IT Support' },
]

const WELFARE_NAV: NavItem[] = [
  { path: '/welfare', icon: Heart, label: 'Employee Welfare' },
]

const PM_NAV: NavItem[] = [
  { path: '/pm/hierarchy', icon: Users, label: 'Team Hierarchy' },
  { path: '/pm/leaves', icon: Calendar, label: 'Leave Requests' },
  { path: '/pm/resignations', icon: DoorOpen, label: 'Resignations' },
]

const ADMIN_PANEL_NAV: NavItem[] = [
  { path: '/developer', icon: Code2, label: 'Access Tokens' },
  { path: '/register', icon: UserPlus, label: 'Add Employee' },
  { path: '/bulk-upload', icon: Upload, label: 'Bulk Upload' },
  { path: '/punch-upload', icon: Fingerprint, label: 'Punch Data Upload' },
]

// Strictly role === 'admin' — never shown to product_owner, matching the
// resignation workflow's stricter "final approval" gate.
const ADMIN_ONLY_NAV: NavItem[] = [
  { path: '/admin/resignations', icon: DoorOpen, label: 'Resignation Approvals' },
  { path: '/admin/leaves', icon: Calendar, label: 'Leave Approvals' },
]

const IT_NAV: NavItem[] = [
  { path: '/it-manager', icon: Ticket, label: 'All IT Tickets' },
]

const HR_NAV: NavItem[] = [
  { path: '/hr', icon: LayoutDashboard, label: 'HR Dashboard' },
  { path: '/hr/employees', icon: Users, label: 'Employees' },
  { path: '/hr/leaves', icon: Calendar, label: 'Leave Approval' },
  { path: '/hr/salary', icon: CreditCard, label: 'Salary Slip Release' },
  { path: '/hr/claims', icon: Receipt, label: 'Claims' },
  { path: '/hr/attendance', icon: ClipboardList, label: 'Attendance' },
  { path: '/hr/exit', icon: DoorOpen, label: 'Exit Requests' },
  { path: '/hr/recruitment', icon: UserPlus, label: 'Recruitment' },
  { path: '/hr/holidays', icon: Calendar, label: 'Holidays' },
]

function NavLinkItem({
  item, isCollapsed, currentPath, onNavigate,
}: {
  item: NavItem; isCollapsed: boolean; currentPath: string; onNavigate: (p: string) => void
}) {
  const Icon = item.icon
  const isActive =
    currentPath === item.path ||
    (item.path !== '/dashboard' && item.path !== '/hr' && currentPath.startsWith(item.path))

  return (
    <button
      onClick={() => onNavigate(item.path)}
      title={isCollapsed ? item.label : undefined}
      className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl transition-all text-sm font-semibold ${
        isCollapsed ? 'justify-center' : ''
      } ${
        isActive
          ? 'bg-[#F47B35] text-white shadow-[0_4px_12px_rgba(244,123,53,0.3)]'
          : 'text-gray-400 hover:bg-white/[0.07] hover:text-white'
      }`}
    >
      <Icon size={18} className="flex-shrink-0" />
      {!isCollapsed && <span className="truncate">{item.label}</span>}
    </button>
  )
}

function Sidebar({ isCollapsed, onNavigate }: { isCollapsed: boolean; onNavigate: (p: string) => void }) {
  const location = useLocation()
  const navigate = useNavigate()
  const { user, canAccessHR, isProductOwner, canAccessPM, canAccessIT, isAdmin, userRole, logout } = useAuth()
  const [photoUrl, setPhotoUrl] = useState<string | null>(null)

  useEffect(() => {
    if (!user) return
    api.get<{ photo_url: string | null }>('/profile/me')
      .then(p => setPhotoUrl(p.photo_url ?? null))
      .catch(() => {})
  }, [user?.id])

  useEffect(() => {
    const handler = (e: Event) => {
      const url = (e as CustomEvent<{ url: string | null }>).detail.url
      setPhotoUrl(url)
    }
    window.addEventListener('profile-photo-updated', handler)
    return () => window.removeEventListener('profile-photo-updated', handler)
  }, [])

  const fullName = user ? `${user.first_name} ${user.last_name}` : ''
  const initials = fullName.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2)

  const handleLogout = () => { logout(); navigate('/login') }

  return (
    <div className="flex flex-col h-full">
      <div className={`flex items-center h-14 border-b border-white/[0.07] flex-shrink-0 ${isCollapsed ? 'justify-center px-2' : 'px-4'}`}>
        <BrandLogo size="sm" dark iconOnly={isCollapsed} />
      </div>

      <nav className="flex-1 overflow-y-auto py-3 px-2 space-y-0.5">

        {/* ── Product Owner: full management view, no employee items ── */}
        {isProductOwner && (
          <>
            <div className="pt-1">
              {!isCollapsed ? (
                <p className="text-[9px] font-bold tracking-[0.2em] text-[#F47B35]/60 uppercase px-3 pb-1.5">
                  Owner Tools
                </p>
              ) : (
                <div className="h-px bg-white/[0.07] mx-2 mb-2" />
              )}
              <div className="space-y-0.5">
                {ADMIN_PANEL_NAV
                  .filter(item => item.path !== '/bulk-upload' || !user?.is_system)
                  .map(item => (
                    <NavLinkItem key={item.path} item={item} isCollapsed={isCollapsed} currentPath={location.pathname} onNavigate={onNavigate} />
                  ))}
              </div>
            </div>

            <div className="pt-3">
              {!isCollapsed ? (
                <p className="text-[9px] font-bold tracking-[0.2em] text-[#F47B35]/60 uppercase px-3 pb-1.5">
                  HR Panel
                </p>
              ) : (
                <div className="h-px bg-white/[0.07] mx-2 mb-2" />
              )}
              <div className="space-y-0.5">
                {HR_NAV.map(item => (
                  <NavLinkItem key={item.path} item={item} isCollapsed={isCollapsed} currentPath={location.pathname} onNavigate={onNavigate} />
                ))}
              </div>
            </div>

            <div className="pt-3">
              {!isCollapsed ? (
                <p className="text-[9px] font-bold tracking-[0.2em] text-[#F47B35]/60 uppercase px-3 pb-1.5">
                  PM Panel
                </p>
              ) : (
                <div className="h-px bg-white/[0.07] mx-2 mb-2" />
              )}
              <div className="space-y-0.5">
                {/* Raising a resignation or reviewing team leave requests are
                    PM-specific actions — Product Owner/Super Admin doesn't
                    need them in their nav. */}
                {PM_NAV.filter(item => item.path !== '/pm/resignations' && item.path !== '/pm/leaves').map(item => (
                  <NavLinkItem key={item.path} item={item} isCollapsed={isCollapsed} currentPath={location.pathname} onNavigate={onNavigate} />
                ))}
              </div>
            </div>

            <div className="pt-3">
              {!isCollapsed ? (
                <p className="text-[9px] font-bold tracking-[0.2em] text-[#F47B35]/60 uppercase px-3 pb-1.5">
                  IT Panel
                </p>
              ) : (
                <div className="h-px bg-white/[0.07] mx-2 mb-2" />
              )}
              <div className="space-y-0.5">
                {IT_NAV.map(item => (
                  <NavLinkItem key={item.path} item={item} isCollapsed={isCollapsed} currentPath={location.pathname} onNavigate={onNavigate} />
                ))}
              </div>
            </div>
          </>
        )}

        {/* ── Regular employees / HR / PM roles ── */}
        {!isProductOwner && (
          <>
            {EMPLOYEE_NAV.map(item => (
              <NavLinkItem key={item.path} item={item} isCollapsed={isCollapsed} currentPath={location.pathname} onNavigate={onNavigate} />
            ))}
            {userRole === 'employee' && WELFARE_NAV.map(item => (
              <NavLinkItem key={item.path} item={item} isCollapsed={isCollapsed} currentPath={location.pathname} onNavigate={onNavigate} />
            ))}

            {canAccessHR && (
              <div className="pt-3">
                {!isCollapsed ? (
                  <p className="text-[9px] font-bold tracking-[0.2em] text-[#F47B35]/60 uppercase px-3 pb-1.5">
                    HR Panel
                  </p>
                ) : (
                  <div className="h-px bg-white/[0.07] mx-2 mb-2" />
                )}
                <div className="space-y-0.5">
                  {HR_NAV.map(item => (
                    <NavLinkItem key={item.path} item={item} isCollapsed={isCollapsed} currentPath={location.pathname} onNavigate={onNavigate} />
                  ))}
                </div>
              </div>
            )}

            {canAccessPM && (
              <div className="pt-3">
                {!isCollapsed ? (
                  <p className="text-[9px] font-bold tracking-[0.2em] text-[#F47B35]/60 uppercase px-3 pb-1.5">
                    PM Panel
                  </p>
                ) : (
                  <div className="h-px bg-white/[0.07] mx-2 mb-2" />
                )}
                <div className="space-y-0.5">
                  {PM_NAV.map(item => (
                    <NavLinkItem key={item.path} item={item} isCollapsed={isCollapsed} currentPath={location.pathname} onNavigate={onNavigate} />
                  ))}
                </div>
              </div>
            )}

            {canAccessIT && (
              <div className="pt-3">
                {!isCollapsed ? (
                  <p className="text-[9px] font-bold tracking-[0.2em] text-[#F47B35]/60 uppercase px-3 pb-1.5">
                    IT Panel
                  </p>
                ) : (
                  <div className="h-px bg-white/[0.07] mx-2 mb-2" />
                )}
                <div className="space-y-0.5">
                  {IT_NAV.map(item => (
                    <NavLinkItem key={item.path} item={item} isCollapsed={isCollapsed} currentPath={location.pathname} onNavigate={onNavigate} />
                  ))}
                </div>
              </div>
            )}

            {isAdmin && (
              <div className="pt-3">
                {!isCollapsed ? (
                  <p className="text-[9px] font-bold tracking-[0.2em] text-[#F47B35]/60 uppercase px-3 pb-1.5">
                    Admin Panel
                  </p>
                ) : (
                  <div className="h-px bg-white/[0.07] mx-2 mb-2" />
                )}
                <div className="space-y-0.5">
                  {ADMIN_ONLY_NAV.map(item => (
                    <NavLinkItem key={item.path} item={item} isCollapsed={isCollapsed} currentPath={location.pathname} onNavigate={onNavigate} />
                  ))}
                </div>
              </div>
            )}

          </>
        )}

      </nav>

      <div className="border-t border-white/[0.07] p-2 flex-shrink-0">
        {isCollapsed ? (
          <div className="flex flex-col items-center gap-2 py-1">
            {photoUrl ? (
              <img src={photoUrl} alt={fullName} className="w-8 h-8 rounded-full object-cover" />
            ) : (
              <div className="w-8 h-8 rounded-full bg-gradient-to-br from-[#F47B35] to-[#E8561E] flex items-center justify-center text-xs font-bold text-white">
                {initials}
              </div>
            )}
            <button onClick={handleLogout} title="Logout"
              className="p-1.5 rounded-lg hover:bg-red-500/10 text-gray-500 hover:text-red-400 transition">
              <LogOut size={15} />
            </button>
          </div>
        ) : (
          <div className="flex items-center gap-2.5 px-2 py-1.5 rounded-xl">
            {photoUrl ? (
              <img src={photoUrl} alt={fullName} className="w-8 h-8 rounded-full object-cover flex-shrink-0" />
            ) : (
              <div className="w-8 h-8 rounded-full bg-gradient-to-br from-[#F47B35] to-[#E8561E] flex items-center justify-center text-xs font-bold text-white flex-shrink-0">
                {initials}
              </div>
            )}
            <div className="flex-1 min-w-0">
              <p className="text-xs font-semibold text-white truncate">{fullName}</p>
              <p className="text-[10px] text-gray-500 capitalize">
                {user?.is_system ? 'Super Admin' : user?.role === 'product_owner' ? 'Admin' : (user?.role ?? 'employee').replace('_', ' ')}
              </p>
            </div>
            <button onClick={handleLogout} title="Logout"
              className="p-1.5 rounded-lg hover:bg-red-500/10 text-gray-500 hover:text-red-400 transition">
              <LogOut size={14} />
            </button>
          </div>
        )}
      </div>
    </div>
  )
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

const NOTIF_ICONS: Record<string, React.ElementType> = {
  leave: CalendarIcon,
  resignation: DoorOpen,
  mention: Bell,
  it_ticket: Ticket,
  recruitment: UserPlus,
  general: Info,
}

function NotificationBell() {
  const [open, setOpen] = useState(false)
  const [notifs, setNotifs] = useState<AppNotification[]>([])
  const ref = useRef<HTMLDivElement>(null)

  const unread = notifs.filter(n => !n.is_read).length

  const load = () => {
    api.get<AppNotification[]>('/notifications').then(setNotifs).catch(() => {})
  }

  useEffect(() => {
    load()
    const t = setInterval(load, 30000)
    return () => clearInterval(t)
  }, [])

  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', handleClick)
    return () => document.removeEventListener('mousedown', handleClick)
  }, [])

  const markAll = async () => {
    await api.post('/notifications/read-all').catch(() => {})
    setNotifs(prev => prev.map(n => ({ ...n, is_read: true })))
  }

  const markOne = async (id: number) => {
    await api.post(`/notifications/${id}/read`).catch(() => {})
    setNotifs(prev => prev.map(n => n.id === id ? { ...n, is_read: true } : n))
  }

  return (
    <div ref={ref} className="relative">
      <button
        onClick={() => setOpen(o => !o)}
        className="relative w-9 h-9 rounded-xl flex items-center justify-center border border-white/[0.07] bg-white/[0.02] text-gray-400 hover:text-white hover:bg-white/[0.06] transition"
      >
        <Bell size={16} />
        {unread > 0 && (
          <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-[#F47B35] ring-2 ring-[#0d1117]" />
        )}
      </button>

      {open && (
        <div className="absolute right-0 top-11 w-80 rounded-2xl bg-[#111827] border border-white/[0.10] shadow-2xl z-50 overflow-hidden">
          <div className="flex items-center justify-between px-4 py-3 border-b border-white/[0.07]">
            <div className="flex items-center gap-2">
              <Bell size={14} className="text-[#F47B35]" />
              <span className="text-sm font-bold text-white">Notifications</span>
              {unread > 0 && (
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#F47B35]/20 text-[#F47B35] border border-[#F47B35]/30">
                  {unread}
                </span>
              )}
            </div>
            {unread > 0 && (
              <button onClick={markAll} className="text-[10px] text-[#F47B35]/70 hover:text-[#F47B35] font-semibold transition">
                Mark all read
              </button>
            )}
          </div>

          <div className="max-h-80 overflow-y-auto">
            {notifs.length === 0 ? (
              <div className="text-center py-8 text-gray-600 text-sm">
                <Bell size={24} className="mx-auto mb-2 opacity-30" />
                No notifications yet
              </div>
            ) : notifs.map(n => {
              const Icon = NOTIF_ICONS[n.notif_type] ?? Info
              return (
                <button
                  key={n.id}
                  onClick={() => markOne(n.id)}
                  className={`w-full text-left flex items-start gap-3 px-4 py-3 border-b border-white/[0.04] hover:bg-white/[0.03] transition ${!n.is_read ? 'bg-[#F47B35]/[0.04]' : ''}`}
                >
                  <div className={`w-8 h-8 rounded-xl flex items-center justify-center flex-shrink-0 mt-0.5 ${
                    n.notif_type === 'leave' ? 'bg-green-500/10 text-green-400'
                    : n.notif_type === 'resignation' ? 'bg-red-500/10 text-red-400'
                    : n.notif_type === 'mention' ? 'bg-blue-500/10 text-blue-400'
                    : 'bg-[#F47B35]/10 text-[#F47B35]'
                  }`}>
                    <Icon size={14} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <p className={`text-xs font-bold truncate ${n.is_read ? 'text-gray-300' : 'text-white'}`}>{n.title}</p>
                      {!n.is_read && <span className="w-1.5 h-1.5 rounded-full bg-[#F47B35] flex-shrink-0" />}
                    </div>
                    <p className="text-[11px] text-gray-500 mt-0.5 leading-snug line-clamp-2">{n.body}</p>
                    <p className="text-[10px] text-gray-600 mt-1">{timeAgo(n.created_at)}</p>
                  </div>
                </button>
              )
            })}
          </div>

          {notifs.length > 0 && (
            <div className="px-4 py-2.5 border-t border-white/[0.07]">
              <button onClick={markAll} className="w-full flex items-center justify-center gap-1.5 text-[11px] text-gray-500 hover:text-[#F47B35] transition font-semibold">
                <CheckCircle2 size={12} /> Clear all notifications
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  )
}

const SIDEBAR_BG = '#0d1117'

export default function AppLayout({ children, title }: { children: ReactNode; title?: string }) {
  const [collapsed, setCollapsed] = useState(false)
  const [mobileOpen, setMobileOpen] = useState(false)
  const navigate = useNavigate()

  const handleNavigate = (path: string) => {
    navigate(path)
    setMobileOpen(false)
  }

  return (
    <div className="flex h-screen bg-[#0f172a] text-white overflow-hidden">

      {mobileOpen && (
        <div className="fixed inset-0 z-40 bg-black/60 lg:hidden" onClick={() => setMobileOpen(false)} />
      )}

      {/* Desktop sidebar */}
      <aside
        className={`hidden lg:flex flex-col flex-shrink-0 border-r border-white/[0.07] transition-all duration-300 overflow-hidden ${collapsed ? 'w-[72px]' : 'w-60'}`}
        style={{ background: SIDEBAR_BG }}
      >
        <Sidebar isCollapsed={collapsed} onNavigate={handleNavigate} />
      </aside>

      {/* Mobile sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 w-60 flex flex-col border-r border-white/[0.07] lg:hidden transition-transform duration-300 ${mobileOpen ? 'translate-x-0' : '-translate-x-full'}`}
        style={{ background: SIDEBAR_BG }}
      >
        <div className="absolute top-3 right-3 z-10">
          <button onClick={() => setMobileOpen(false)}
            className="p-1.5 rounded-lg hover:bg-white/[0.07] text-gray-400 hover:text-white transition">
            <X size={16} />
          </button>
        </div>
        <Sidebar isCollapsed={false} onNavigate={handleNavigate} />
      </aside>

      {/* Main content */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        <header
          className="h-14 flex items-center gap-3 px-4 border-b border-white/[0.07] flex-shrink-0"
          style={{ background: '#0d1117' }}
        >
          <button onClick={() => setMobileOpen(true)}
            className="lg:hidden p-2 rounded-lg hover:bg-white/[0.07] text-gray-400 hover:text-white transition">
            <Menu size={18} />
          </button>
          <button onClick={() => setCollapsed(c => !c)}
            className="hidden lg:flex p-2 rounded-lg hover:bg-white/[0.07] text-gray-400 hover:text-white transition">
            <ChevronLeft size={16} className={`transition-transform duration-300 ${collapsed ? 'rotate-180' : ''}`} />
          </button>
          {title && <h1 className="text-sm font-bold text-white">{title}</h1>}
          <div className="flex-1" />
          <NotificationBell />
        </header>

        <main className="flex-1 overflow-y-auto">
          {children}
        </main>
      </div>
    </div>
  )
}
