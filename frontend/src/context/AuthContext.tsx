import { createContext, useContext, useState, useEffect, useCallback, type ReactNode } from 'react'
import { api, clearToken } from '../utils/api'
import type { User, UserRole } from '../types'

interface AuthContextType {
  user: User | null
  loading: boolean
  userRole: UserRole
  isAdmin: boolean
  isHR: boolean
  isDirector: boolean
  isProductOwner: boolean
  isProjectManager: boolean
  canAccessAdmin: boolean
  canAccessHR: boolean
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
    } catch {
      clearToken()
      setUser(null)
    }
  }, [])

  useEffect(() => {
    if (!localStorage.getItem('access_token')) {
      setLoading(false)
      return
    }
    refreshUser().finally(() => setLoading(false))
  }, [refreshUser])

  const logout = () => {
    clearToken()
    setUser(null)
  }

  const userRole: UserRole = user?.role ?? 'employee'
  const isAdmin = userRole === 'admin'
  const isHR = userRole === 'hr'
  const isDirector = userRole === 'director'
  const isProductOwner = userRole === 'product_owner'
  const isProjectManager = userRole === 'project_manager'
  const canAccessAdmin = isAdmin || isHR || isDirector || isProductOwner || isProjectManager
  const canAccessHR = isHR || isProductOwner

  return (
    <AuthContext.Provider value={{ user, loading, userRole, isAdmin, isHR, isDirector, isProductOwner, isProjectManager, canAccessAdmin, canAccessHR, refreshUser, logout }}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within AuthProvider')
  return ctx
}
