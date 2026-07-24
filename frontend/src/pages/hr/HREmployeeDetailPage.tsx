import { useState, useEffect } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import AppLayout from '../../components/AppLayout'
import { api } from '../../utils/api'
import { ArrowLeft, Building2, Briefcase, Phone, Calendar } from 'lucide-react'

interface EmployeeDetail {
  id: number
  employee_id: string | null
  email: string
  first_name: string
  last_name: string
  role: string
  account_status: string
  department: string | null
  designation: string | null
  phone: string | null
  photo_url: string | null
  date_of_birth: string | null
  date_of_joining: string | null
  personal_address_line1: string | null
  personal_city: string | null
}

const STATUS_STYLES: Record<string, string> = {
  active: 'text-green-400 bg-green-500/10 border-green-500/20',
  on_hold: 'text-red-400 bg-red-500/10 border-red-500/20',
  notice_period: 'text-yellow-400 bg-yellow-500/10 border-yellow-500/20',
}

function formatDate(iso: string | null) {
  if (!iso) return '—'
  return new Date(iso).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
}

export default function HREmployeeDetailPage() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()

  const [emp, setEmp] = useState<EmployeeDetail | null>(null)
  const [empLoading, setEmpLoading] = useState(true)

  useEffect(() => {
    if (!id) return
    setEmpLoading(true)
    api.get<EmployeeDetail>(`/hr/employees/${id}`)
      .then(setEmp)
      .catch(() => {})
      .finally(() => setEmpLoading(false))
  }, [id])

  const initials = emp
    ? `${emp.first_name[0] ?? ''}${emp.last_name[0] ?? ''}`.toUpperCase()
    : ''

  if (empLoading) {
    return (
      <AppLayout title="Employee Profile">
        <div className="flex items-center justify-center py-24">
          <div className="w-6 h-6 border-2 border-[#F47B35]/30 border-t-[#F47B35] rounded-full animate-spin" />
        </div>
      </AppLayout>
    )
  }

  if (!emp) {
    return (
      <AppLayout title="Employee Profile">
        <div className="text-center py-24 text-gray-500 text-sm">Employee not found.</div>
      </AppLayout>
    )
  }

  return (
    <AppLayout title="Employee Profile">
      <div className="max-w-4xl mx-auto px-4 md:px-8 py-6 space-y-5">

        {/* Back button */}
        <button
          onClick={() => navigate('/hr/employees')}
          className="flex items-center gap-2 text-sm text-gray-400 hover:text-white transition"
        >
          <ArrowLeft size={15} /> Back to Employees
        </button>

        {/* Employee header */}
        <div className="rounded-2xl bg-[#111827] border border-white/[0.07] p-6">
          <div className="flex items-start gap-5 flex-wrap">
            {emp.photo_url ? (
              <img src={emp.photo_url} alt="" className="w-16 h-16 rounded-full object-cover flex-shrink-0" />
            ) : (
              <div className="w-16 h-16 rounded-full bg-gradient-to-br from-[#F47B35] to-[#E8561E] flex items-center justify-center text-xl font-bold text-white flex-shrink-0">
                {initials}
              </div>
            )}
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-3 flex-wrap">
                <h2 className="text-lg font-bold text-white">
                  {emp.first_name} {emp.last_name}
                </h2>
                <span className={`text-[10px] font-bold px-2.5 py-1 rounded-full border capitalize ${STATUS_STYLES[emp.account_status] ?? 'text-gray-400 bg-white/5 border-white/10'}`}>
                  {emp.account_status.replace('_', ' ')}
                </span>
              </div>
              <p className="text-sm text-gray-400 mt-0.5">{emp.email}</p>
              <div className="flex items-center gap-2 mt-1">
                <p className="text-xs text-[#F47B35] capitalize">{emp.role.replace('_', ' ')}</p>
                {emp.employee_id && (
                  <span className="text-[10px] font-mono text-gray-500 bg-white/[0.04] px-2 py-0.5 rounded-full border border-white/[0.07]">
                    {emp.employee_id}
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="mt-5 grid grid-cols-2 md:grid-cols-4 gap-4">
            {[
              { icon: Building2, label: 'Department', value: emp.department ?? '—' },
              { icon: Briefcase, label: 'Designation', value: emp.designation ?? '—' },
              { icon: Phone, label: 'Phone', value: emp.phone ?? '—' },
              { icon: Calendar, label: 'Joined', value: formatDate(emp.date_of_joining) },
            ].map(({ icon: Icon, label, value }) => (
              <div key={label} className="space-y-1">
                <div className="flex items-center gap-1.5 text-[10px] font-bold tracking-widest uppercase text-gray-500">
                  <Icon size={11} /> {label}
                </div>
                <p className="text-sm text-white truncate">{value}</p>
              </div>
            ))}
          </div>
        </div>

      </div>
    </AppLayout>
  )
}
