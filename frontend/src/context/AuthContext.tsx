import { createContext, useContext, useState, useEffect, useCallback, type ReactNode } from 'react'
import { api, clearToken } from '../utils/api'
import type { User, UserRole } from '../types'

const USER_CACHE = 'hrms_u'

interface AuthContextType {
  user: User | null
  loading: boolean
  userRole: UserRole
  isAdmin: boolean
  isHR: boolean
  isDirector: boolean
  isProductOwner: boolean
  isProjectManager: boolean
  isITManager: boolean
  canAccessAdmin: boolean
  canAccessHR: boolean
  canAccessPM: boolean
  canAccessDeveloper: boolean
  canAccessIT: boolean
  refreshUser: () => Promise<void>
  logout: () => void
}

const AuthContext = createContext<AuthContextType | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [loading, setLoading] = useState(true)

  const refreshUser = useCallback(async () => {
    try {
      const u = await api.get<User>('/auth/me')
      setUser(u)
      sessionStorage.setItem(USER_CACHE, JSON.stringify(u))
    } catch {
      clearToken()
      sessionStorage.removeItem(USER_CACHE)
      setUser(null)
    }
  }, [])

  useEffect(() => {
    if (!sessionStorage.getItem('access_token')) {
      setLoading(false)
      return
    }
    // Restore from session cache immediately — no spinner flash on page reload
    const raw = sessionStorage.getItem(USER_CACHE)
    if (raw) {
      try {
        setUser(JSON.parse(raw))
        setLoading(false)
        refreshUser() // silent background revalidation
        return
      } catch {
        sessionStorage.removeItem(USER_CACHE)
      }
    }
    refreshUser().finally(() => setLoading(false))
  }, [refreshUser])

  const logout = () => {
    clearToken()
    sessionStorage.removeItem(USER_CACHE)
    setUser(null)
  }

  const userRole: UserRole = user?.role ?? 'employee'
  const isAdmin = userRole === 'admin'
  const isHR = userRole === 'hr'
  const isDirector = userRole === 'director'
  const isProductOwner = userRole === 'product_owner'
  const isProjectManager = userRole === 'project_manager'
  const isITManager = userRole === 'it_manager'
  const canAccessAdmin = isAdmin || isHR || isDirector || isProductOwner || isProjectManager
  const canAccessHR = isHR || isProductOwner
  const canAccessPM = isProjectManager || isProductOwner
  const canAccessDeveloper = isAdmin || isProductOwner
  const canAccessIT = isITManager || isProductOwner

  return (
    <AuthContext.Provider value={{ user, loading, userRole, isAdmin, isHR, isDirector, isProductOwner, isProjectManager, isITManager, canAccessAdmin, canAccessHR, canAccessPM, canAccessDeveloper, canAccessIT, refreshUser, logout }}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within AuthProvider')
  return ctx
}
