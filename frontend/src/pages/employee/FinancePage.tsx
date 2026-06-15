import { DollarSign } from 'lucide-react'
import AppLayout from '../../components/AppLayout'

export default function FinancePage() {
  return (
    <AppLayout title="Finance">
      <div className="max-w-5xl mx-auto px-4 md:px-8 py-24 flex flex-col items-center justify-center text-center gap-6">
        <div className="w-20 h-20 rounded-2xl bg-[#F47B35]/10 border border-[#F47B35]/20 flex items-center justify-center">
          <DollarSign size={36} className="text-[#F47B35]" />
        </div>
        <div>
          <h2 className="text-3xl font-bold text-white mb-3">Coming Soon</h2>
          <p className="text-gray-400 text-sm max-w-md leading-relaxed">
            The Finance module is currently under development. Salary slips, reimbursements, IT filing and health scheme details will be available here soon.
          </p>
        </div>
        <span className="px-4 py-1.5 rounded-full bg-[#F47B35]/10 border border-[#F47B35]/20 text-[#F47B35] text-xs font-semibold tracking-wider uppercase">
          In Progress
        </span>
      </div>
    </AppLayout>
  )
}
