import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom'
import { AuthProvider, useAuth } from './context/AuthContext'
import LoginPage from './pages/LoginPage'
import RegisterPage from './pages/RegisterPage'
import ForgotPasswordPage from './pages/ForgotPasswordPage'
import ResetPasswordPage from './pages/ResetPasswordPage'
import DashboardPage from './pages/DashboardPage'
import ProfileViewPage from './pages/ProfileViewPage'
import ProfilePage from './pages/ProfilePage'
import LeavePage from './pages/employee/LeavePage'
import FinancePage from './pages/employee/FinancePage'
import TimePage from './pages/employee/TimePage'
import ITTicketPage from './pages/employee/ITTicketPage'
import WelfarePage from './pages/employee/WelfarePage'
import HREmployeeDetailPage from './pages/hr/HREmployeeDetailPage'
import AdminPage from './pages/AdminPage'
import HRDashboardPage from './pages/hr/HRDashboardPage'
import HREmployeesPage from './pages/hr/HREmployeesPage'
import HRLeavesPage from './pages/hr/HRLeavesPage'
import HRAttendancePage from './pages/hr/HRAttendancePage'
import HRExitPage from './pages/hr/HRExitPage'
import HRHolidaysPage from './pages/hr/HRHolidaysPage'
import HRRecruitmentPage from './pages/hr/HRRecruitmentPage'
import ComingSoon from './components/ComingSoon'
import BulkUploadPage from './pages/BulkUploadPage'
import PMHierarchyPage from './pages/pm/PMHierarchyPage'
import PMResignationsPage from './pages/pm/PMResignationsPage'
import PMLeaveRequestsPage from './pages/pm/PMLeaveRequestsPage'
import AdminResignationsPage from './pages/AdminResignationsPage'
import HierarchyPage from './pages/HierarchyPage'
import ITManagerPage from './pages/it/ITManagerPage'
import { DoorOpen } from 'lucide-react'

function AccountLockedPage() {
  const { logout } = useAuth()
  return (
    <div className="min-h-screen bg-[#0f172a] flex items-center justify-center px-4">
      <div className="max-w-md w-full text-center space-y-6">
        <div className="w-16 h-16 rounded-full bg-red-500/10 border border-red-500/30 flex items-center justify-center mx-auto">
          <DoorOpen size={28} className="text-red-400" />
        </div>
        <div>
          <h1 className="text-2xl font-bold text-white">Account On Hold</h1>
          <p className="text-gray-400 text-sm mt-2">
            Your notice period has ended and your account has been placed on hold.
            Please contact HR for further assistance.
          </p>
        </div>
        <button
          onClick={() => { logout(); window.location.href = '/login' }}
          className="px-6 py-3 rounded-xl bg-gradient-to-r from-[#F47B35] to-[#E8561E] text-white font-bold text-sm transition hover:from-[#FF9A5C] hover:to-[#F47B35]"
        >
          Back to Login
        </button>
      </div>
    </div>
  )
}

const Spinner = () => (
  <div className="min-h-screen bg-[#0f172a] flex items-center justify-center">
    <div className="w-8 h-8 border-2 border-[#F47B35]/30 border-t-[#F47B35] rounded-full animate-spin" />
  </div>
)

function RequireAdminAccess({ children }: { children: React.ReactNode }) {
  const { user, loading, canAccessAdmin } = useAuth()
  if (loading) return <Spinner />
  if (user && !canAccessAdmin) return <Navigate to="/dashboard" replace />
  return <>{children}</>
}

function RequireAdmin({ children }: { children: React.ReactNode }) {
  const { user, loading, canAccessDeveloper } = useAuth()
  if (loading) return <Spinner />
  if (!user || !canAccessDeveloper) return <Navigate to="/dashboard" replace />
  return <>{children}</>
}

function RequireHR({ children }: { children: React.ReactNode }) {
  const { user, loading, canAccessHR } = useAuth()
  const location = useLocation()
  if (loading) return <Spinner />
  if (!user) return <Navigate to="/login" state={{ from: location.pathname }} replace />
  if (!canAccessHR) return <Navigate to="/dashboard" replace />
  return <>{children}</>
}

function RequirePM({ children }: { children: React.ReactNode }) {
  const { user, loading, canAccessPM } = useAuth()
  const location = useLocation()
  if (loading) return <Spinner />
  if (!user) return <Navigate to="/login" state={{ from: location.pathname }} replace />
  if (!canAccessPM) return <Navigate to="/dashboard" replace />
  return <>{children}</>
}


function RequireIT({ children }: { children: React.ReactNode }) {
  const { user, loading, canAccessIT } = useAuth()
  const location = useLocation()
  if (loading) return <Spinner />
  if (!user) return <Navigate to="/login" state={{ from: location.pathname }} replace />
  if (!canAccessIT) return <Navigate to="/dashboard" replace />
  return <>{children}</>
}

function RequireStrictAdmin({ children }: { children: React.ReactNode }) {
  const { user, loading, isAdmin } = useAuth()
  const location = useLocation()
  if (loading) return <Spinner />
  if (!user) return <Navigate to="/login" state={{ from: location.pathname }} replace />
  if (!isAdmin) return <Navigate to="/dashboard" replace />
  return <>{children}</>
}

function RequireAdminNotSystem({ children }: { children: React.ReactNode }) {
  const { user, loading, isProductOwner } = useAuth()
  const location = useLocation()
  if (loading) return <Spinner />
  if (!user) return <Navigate to="/login" state={{ from: location.pathname }} replace />
  if (!isProductOwner || user.is_system) return <Navigate to="/dashboard" replace />
  return <>{children}</>
}

// Same as RequireAdminNotSystem but without the is_system exclusion — for
// placeholder/no-op pages (e.g. ComingSoon) where there's nothing for the
// system account to be protected from.
function RequireProductOwner({ children }: { children: React.ReactNode }) {
  const { user, loading, isProductOwner } = useAuth()
  const location = useLocation()
  if (loading) return <Spinner />
  if (!user) return <Navigate to="/login" state={{ from: location.pathname }} replace />
  if (!isProductOwner) return <Navigate to="/dashboard" replace />
  return <>{children}</>
}

function RequireEmployee({ children }: { children: React.ReactNode }) {
  const { user, loading, isProductOwner } = useAuth()
  const location = useLocation()
  if (loading) return <Spinner />
  if (!user) return <Navigate to="/login" state={{ from: location.pathname }} replace />
  if (isProductOwner) return <Navigate to="/hr" replace />
  if (user.account_status === 'on_hold') return <Navigate to="/account-locked" replace />
  return <>{children}</>
}

function RequireGuest({ children }: { children: React.ReactNode }) {
  const { user, loading, isProductOwner } = useAuth()
  if (loading) return <Spinner />
  if (user) return <Navigate to={isProductOwner ? '/hr' : '/dashboard'} replace />
  return <>{children}</>
}

function AdminAwareRedirect() {
  const { user, loading, isProductOwner } = useAuth()
  if (loading) return <Spinner />
  if (!user) return <Navigate to="/login" replace />
  if (isProductOwner) return <Navigate to="/hr" replace />
  return <Navigate to="/dashboard" replace />
}

function AppRoutes() {
  return (
    <Routes>
      <Route path="/" element={<AdminAwareRedirect />} />
      <Route path="/login" element={<RequireGuest><LoginPage /></RequireGuest>} />
      <Route path="/register" element={<RequireAdminAccess><RegisterPage /></RequireAdminAccess>} />
      <Route path="/forgot-password" element={<RequireGuest><ForgotPasswordPage /></RequireGuest>} />
      <Route path="/reset-password" element={<ResetPasswordPage />} />
      <Route path="/dashboard" element={<RequireEmployee><DashboardPage /></RequireEmployee>} />
      <Route path="/profile" element={<RequireEmployee><ProfileViewPage /></RequireEmployee>} />
      <Route path="/profile/edit" element={<RequireEmployee><ProfilePage /></RequireEmployee>} />
      <Route path="/leave" element={<RequireEmployee><LeavePage /></RequireEmployee>} />
      <Route path="/finance" element={<RequireEmployee><FinancePage /></RequireEmployee>} />
      <Route path="/time" element={<RequireEmployee><TimePage /></RequireEmployee>} />
      <Route path="/it-support" element={<RequireEmployee><ITTicketPage /></RequireEmployee>} />
      <Route path="/welfare" element={<RequireEmployee><WelfarePage /></RequireEmployee>} />
      <Route path="/developer" element={<RequireAdmin><AdminPage /></RequireAdmin>} />
      <Route path="/bulk-upload" element={<RequireAdminNotSystem><BulkUploadPage /></RequireAdminNotSystem>} />
      <Route path="/punch-upload" element={<RequireProductOwner><ComingSoon title="Punch Data Upload" /></RequireProductOwner>} />

      {/* HR Panel */}
      <Route path="/hr" element={<RequireHR><HRDashboardPage /></RequireHR>} />
      <Route path="/hr/employees" element={<RequireHR><HREmployeesPage /></RequireHR>} />
      <Route path="/hr/employees/:id" element={<RequireHR><HREmployeeDetailPage /></RequireHR>} />
      <Route path="/hr/leaves" element={<RequireHR><HRLeavesPage /></RequireHR>} />
      <Route path="/hr/salary" element={<RequireHR><ComingSoon title="Salary Slip Release" /></RequireHR>} />
      <Route path="/hr/claims" element={<RequireHR><ComingSoon title="Claims" /></RequireHR>} />
      <Route path="/hr/attendance" element={<RequireHR><HRAttendancePage /></RequireHR>} />
      <Route path="/hr/exit" element={<RequireHR><HRExitPage /></RequireHR>} />
      <Route path="/hr/recruitment" element={<RequireHR><HRRecruitmentPage /></RequireHR>} />
      <Route path="/hr/holidays" element={<RequireHR><HRHolidaysPage /></RequireHR>} />

      {/* PM Panel */}
      <Route path="/pm/hierarchy" element={<RequirePM><PMHierarchyPage /></RequirePM>} />
      <Route path="/pm/resignations" element={<RequirePM><PMResignationsPage /></RequirePM>} />
      <Route path="/pm/leaves" element={<RequirePM><PMLeaveRequestsPage /></RequirePM>} />
      <Route path="/hierarchy" element={<RequireEmployee><HierarchyPage /></RequireEmployee>} />

      {/* Admin — resignation final approval */}
      <Route path="/admin/resignations" element={<RequireStrictAdmin><AdminResignationsPage /></RequireStrictAdmin>} />
      <Route path="/admin/leaves" element={<RequireStrictAdmin><HRLeavesPage requestsOnly /></RequireStrictAdmin>} />

      {/* IT Panel */}
      <Route path="/it-manager" element={<RequireIT><ITManagerPage /></RequireIT>} />

      <Route path="/account-locked" element={<AccountLockedPage />} />
      <Route path="*" element={<AdminAwareRedirect />} />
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
