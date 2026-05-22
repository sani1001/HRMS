export type UserRole = 'admin' | 'director' | 'hr' | 'employee' | 'product_owner' | 'project_manager'

export interface User {
  id: number
  email: string
  username: string
  first_name: string
  last_name: string
  is_active: boolean
  role?: UserRole
  account_status?: 'active' | 'notice_period' | 'on_hold'
}

export interface EmployeeProfile {
  id: number
  user_id: number
  phone: string | null
  date_of_birth: string | null
  department: string | null
  designation: string | null
  photo_url: string | null
  personal_address_line1: string | null
  personal_address_line2: string | null
  personal_city: string | null
  personal_state: string | null
  personal_pincode: string | null
  personal_country: string | null
  permanent_address_line1: string | null
  permanent_address_line2: string | null
  permanent_city: string | null
  permanent_state: string | null
  permanent_pincode: string | null
  permanent_country: string | null
  bank_name: string | null
  account_number: string | null
  ifsc_code: string | null
  account_holder_name: string | null
  branch_name: string | null
  manager_id: number | null
}

export interface AttendanceRecord {
  id: number
  user_id: number
  date: string
  punch_in: string | null
  punch_out: string | null
  total_minutes: number | null
  effective_hours: number | null
  is_absent: boolean
  status: 'absent' | 'in_progress' | 'partial' | 'present'
  ip_address: string | null
  location: string | null
  notes: string | null
}

export interface Resignation {
  id: number
  user_id: number
  status: 'pending' | 'accepted' | 'withdrawn'
  reason: string | null
  notice_days: number
  submitted_at: string | null
  accepted_at: string | null
  notice_end_date: string | null
  withdrawn_at: string | null
}

export interface IdentityDocument {
  id: number
  user_id: number
  doc_type: string
  doc_number: string
  doc_label: string | null
  created_at: string
}

export interface TeamMember {
  id: number
  first_name: string
  last_name: string
  designation: string | null
  department: string | null
  photo_url: string | null
  is_self: boolean
}

export interface HierarchyResponse {
  chain: TeamMember[]
  direct_reports: TeamMember[]
}

export interface EmployeeOnLeave {
  id: number
  first_name: string
  last_name: string
  department: string | null
  designation: string | null
  photo_url: string | null
  leave_type: string
  end_date: string
}

export interface EmployeeBirthday {
  id: number
  first_name: string
  last_name: string
  department: string | null
  designation: string | null
  photo_url: string | null
  date_of_birth: string
}

export interface WallPost {
  id: number
  author_id: number
  target_employee_id: number | null
  content: string
  post_type: 'update' | 'achievement' | 'praise'
  created_at: string
  author: { id: number; first_name: string; last_name: string }
  target_employee: { id: number; first_name: string; last_name: string } | null
  comment_count: number
}

export interface WallComment {
  id: number
  post_id: number
  author_id: number
  content: string
  created_at: string
  author: { id: number; first_name: string; last_name: string }
}
