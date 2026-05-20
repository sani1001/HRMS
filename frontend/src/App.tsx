import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { AuthProvider, useAuth } from './context/AuthContext'
import LoginPage from './pages/LoginPage'
import RegisterPage from './pages/RegisterPage'
import DashboardPage from './pages/DashboardPage'
import ProfileViewPage from './pages/ProfileViewPage'
import ProfilePage from './pages/ProfilePage'
import LeavePage from './pages/employee/LeavePage'
import FinancePage from './pages/employee/FinancePage'
import TimePage from './pages/employee/TimePage'
import ITTicketPage from './pages/employee/ITTicketPage'
import DeveloperPage from './pages/DeveloperPage'

const Spinner = () => (
  <div className="min-h-screen bg-[#0f172a] flex items-center justify-center">
    <div className="w-8 h-8 border-2 border-[#F47B35]/30 border-t-[#F47B35] rounded-full animate-spin" />
  </div>
)

function RequireAuth({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth()
  if (loading) return <Spinner />
  if (!user) return <Navigate to="/login" replace />
  return <>{children}</>
}

function RequireAdminAccess({ children }: { children: React.ReactNode }) {
  const { user, loading, canAccessAdmin } = useAuth()
  if (loading) return <Spinner />
  // Unauthenticated users can reach /register for initial admin bootstrap.
  // Logged-in employees (non-admin/HR/director) are blocked.
  if (user && !canAccessAdmin) return <Navigate to="/dashboard" replace />
  return <>{children}</>
}

function RequireAdmin({ children }: { children: React.ReactNode }) {
  const { user, loading, isAdmin } = useAuth()
  if (loading) return <Spinner />
  if (!user || !isAdmin) return <Navigate to="/dashboard" replace />
  return <>{children}</>
}

function RequireGuest({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth()
  if (loading) return <Spinner />
  if (user) return <Navigate to="/dashboard" replace />
  return <>{children}</>
}

function AppRoutes() {
  return (
    <Routes>
      <Route path="/" element={<Navigate to="/login" replace />} />
      <Route path="/login" element={<RequireGuest><LoginPage /></RequireGuest>} />
      <Route path="/register" element={<RequireAdminAccess><RegisterPage /></RequireAdminAccess>} />
      <Route path="/dashboard" element={<RequireAuth><DashboardPage /></RequireAuth>} />
      <Route path="/profile" element={<RequireAuth><ProfileViewPage /></RequireAuth>} />
      <Route path="/profile/edit" element={<RequireAuth><ProfilePage /></RequireAuth>} />
      <Route path="/leave" element={<RequireAuth><LeavePage /></RequireAuth>} />
      <Route path="/finance" element={<RequireAuth><FinancePage /></RequireAuth>} />
      <Route path="/time" element={<RequireAuth><TimePage /></RequireAuth>} />
      <Route path="/it-support" element={<RequireAuth><ITTicketPage /></RequireAuth>} />
      <Route path="/developer" element={<RequireAdmin><DeveloperPage /></RequireAdmin>} />
      <Route path="*" element={<Navigate to="/dashboard" replace />} />
    </Routes>
  )
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <AppRoutes />
      </AuthProvider>
    </BrowserRouter>
  )
}
