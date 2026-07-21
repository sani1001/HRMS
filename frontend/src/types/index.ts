export type UserRole = 'admin' | 'director' | 'hr' | 'employee' | 'intern' | 'product_owner' | 'project_manager' | 'it_manager'

export interface User {
  id: number
  employee_id?: string | null
  email: string
  username: string
  first_name: string
  last_name: string
  is_active: boolean
  is_system?: boolean
  role?: UserRole
  account_status?: 'active' | 'notice_period' | 'on_hold'
}

export interface EmployeeProfile {
  id: number
  user_id: number
  gender: string | null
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
  manager_id: number | null
  date_of_joining: string | null
  emergency_contact_name: string | null
  emergency_contact_phone: string | null
}

export interface Reimbursement {
  id: number
  user_id: number
  claim_type: string
  amount: number
  claim_date: string
  description: string | null
  bill_url: string | null
  status: 'submitted' | 'approved' | 'paid' | 'rejected'
  submitted_at: string
  updated_at: string | null
  paid_at: string | null
}

export interface AttendanceRecord {
  id: number
  user_id: number
  date: string
  punch_in: string | null
  punch_out: string | null
  ip_address: string | null
  location: string | null
  notes: string | null
  hr_status: 'present' | 'absent' | null
  work_mode: 'wfh' | 'wfo' | null
  effective_hours: number | null
  total_minutes: number | null
  status: 'present' | 'absent' | 'partial' | 'in_progress' | 'not_marked'
}

export interface AttendanceComment {
  id: number
  attendance_id: number
  user_id: number
  comment: string
  created_at: string
  author_name: string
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

export interface EmployeeDocument {
  id: number
  user_id: number
  doc_type: string
  doc_label: string | null
  original_filename: string | null
  file_url: string
  uploaded_at: string
}

export const EMPLOYEE_DOC_TYPES: Record<string, string> = {
  aadhaar_card: 'Aadhaar Card',
  voter_id: 'Voter ID',
  pan_card: 'PAN Card',
  driving_license: 'Driving License',
  passport: 'Passport',
  offer_letter_signed: 'Signed Offer Letter',
  bank_statement: 'Bank Statement',
  educational_certificate: 'Educational Certificate',
  experience_letter: 'Experience Letter',
  other: 'Other',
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

export interface WallAuthor {
  id: number
  first_name: string
  last_name: string
  photo_url: string | null
}

export interface WallReactionGroup {
  emoji: string
  count: number
  reacted_by_me: boolean
}

export interface WallPost {
  id: number
  author_id: number
  target_employee_id: number | null
  content: string
  image_url: string | null
  image_urls: string[] | null
  post_type: 'update' | 'achievement' | 'praise'
  created_at: string
  author: WallAuthor
  target_employee: WallAuthor | null
  comment_count: number
  reactions: WallReactionGroup[]
}

export interface WallComment {
  id: number
  post_id: number
  author_id: number
  content: string
  created_at: string
  author: WallAuthor
}

export interface AppNotification {
  id: number
  title: string
  body: string
  notif_type: string
  is_read: boolean
  related_id: number | null
  created_at: string
}
