import { DollarSign, Receipt, FileText, Shield } from 'lucide-react'
import AppLayout from '../../components/AppLayout'

export default function FinancePage() {
  return (
    <AppLayout title="Finance">
      <div className="max-w-5xl mx-auto px-4 md:px-8 py-6">

        {/* Salary Summary */}
        <div className="rounded-2xl border border-white/[0.07] p-6 mb-5"
          style={{ background: 'linear-gradient(135deg, #1a1500 0%, #1e2d40 100%)' }}>
          <div className="flex items-center gap-2 mb-4">
            <DollarSign size={16} className="text-[#F47B35]" />
            <h3 className="font-bold text-transparent bg-clip-text bg-gradient-to-r from-[#F47B35] to-[#FF9A5C]">
              May 2026 Salary
            </h3>
            <span className="ml-auto text-[10px] px-2.5 py-1 rounded-full bg-yellow-500/10 border border-yellow-500/20 text-yellow-400 font-bold">
              Processing
            </span>
          </div>
          <div className="grid grid-cols-3 gap-4">
            {[
              { label: 'Gross CTC', value: '₹0', sub: 'Annual package' },
              { label: 'Net Take-home', value: '₹0', sub: 'After deductions' },
              { label: 'Deductions', value: '₹0', sub: 'Tax + PF + PT' },
            ].map(item => (
              <div key={item.label} className="rounded-xl bg-white/[0.04] border border-white/[0.07] p-4">
                <p className="text-[10px] text-gray-500 uppercase tracking-widest mb-1">{item.label}</p>
                <p className="text-xl font-bold text-white">{item.value}</p>
                <p className="text-[10px] text-gray-600 mt-0.5">{item.sub}</p>
              </div>
            ))}
          </div>
          <p className="text-[10px] text-yellow-400/70 mt-4">
            ⚠ Salary details will appear once payroll is configured by HR.
          </p>
        </div>

        {/* Salary Slips */}
        <div className="rounded-2xl bg-[#111827] border border-white/[0.07] p-5 mb-5">
          <div className="flex items-center gap-2 mb-4">
            <FileText size={14} className="text-[#F47B35]" />
            <h3 className="text-sm font-bold text-transparent bg-clip-text bg-gradient-to-r from-[#F47B35] to-[#FF9A5C]">Salary Slips</h3>
          </div>
          <p className="text-gray-600 text-xs text-center py-6">No salary slips available yet.</p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">

          {/* Reimbursements */}
          <div className="rounded-2xl bg-[#111827] border border-white/[0.07] p-5">
            <div className="flex items-center gap-2 mb-4">
              <Receipt size={14} className="text-[#F47B35]" />
              <h3 className="text-sm font-bold text-transparent bg-clip-text bg-gradient-to-r from-[#F47B35] to-[#FF9A5C]">Reimbursements</h3>
              <button className="ml-auto text-[10px] px-2.5 py-1 rounded-lg border border-[#F47B35]/30 text-[#F47B35] hover:bg-[#F47B35]/10 transition font-semibold">
                + Claim
              </button>
            </div>
            <div className="space-y-2 mb-4">
              {[
                { label: 'Travel Expense', amount: '₹0', status: 'pending' },
                { label: 'Meal Allowance', amount: '₹0', status: 'approved' },
              ].map((item, i) => (
                <div key={i} className="flex items-center gap-3 p-3 rounded-xl bg-[#0f172a] border border-white/[0.05]">
                  <Receipt size={13} className="text-gray-500 flex-shrink-0" />
                  <span className="flex-1 text-sm text-white">{item.label}</span>
                  <span className="text-sm font-bold text-white">{item.amount}</span>
                  <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border capitalize ${
                    item.status === 'approved'
                      ? 'bg-green-500/10 text-green-400 border-green-500/20'
                      : 'bg-yellow-500/10 text-yellow-400 border-yellow-500/20'
                  }`}>{item.status}</span>
                </div>
              ))}
            </div>
            <p className="text-[10px] text-gray-600 text-center">
              Submit expense claims for travel, meals and other work-related expenses.
            </p>
          </div>

          {/* IT Filing */}
          <div className="rounded-2xl bg-[#111827] border border-white/[0.07] p-5">
            <div className="flex items-center gap-2 mb-4">
              <FileText size={14} className="text-[#F47B35]" />
              <h3 className="text-sm font-bold text-transparent bg-clip-text bg-gradient-to-r from-[#F47B35] to-[#FF9A5C]">IT Filing</h3>
            </div>
            <div className="space-y-2">
              {[
                { label: 'Form 16 FY 2025-26', status: 'Pending', color: 'yellow' },
                { label: 'Form 16 FY 2024-25', status: 'Available', color: 'green' },
              ].map((item, i) => (
                <div key={i} className="flex items-center gap-3 p-3 rounded-xl bg-[#0f172a] border border-white/[0.05]">
                  <FileText size={14} className="text-gray-500 flex-shrink-0" />
                  <span className="flex-1 text-sm text-white">{item.label}</span>
                  <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                    item.color === 'green'
                      ? 'bg-green-500/10 text-green-400 border-green-500/20'
                      : 'bg-yellow-500/10 text-yellow-400 border-yellow-500/20'
                  }`}>{item.status}</span>
                </div>
              ))}
            </div>
            <div className="mt-4 p-3 rounded-xl bg-blue-500/10 border border-blue-500/20 text-blue-400 text-xs">
              Form 16 will be generated after year-end payroll processing.
            </div>
          </div>

          {/* Health Scheme */}
          <div className="rounded-2xl bg-[#111827] border border-white/[0.07] p-5 md:col-span-2">
            <div className="flex items-center gap-2 mb-4">
              <Shield size={14} className="text-[#F47B35]" />
              <h3 className="text-sm font-bold text-transparent bg-clip-text bg-gradient-to-r from-[#F47B35] to-[#FF9A5C]">Health Scheme</h3>
            </div>
            <div className="grid grid-cols-3 gap-3">
              {[
                { label: 'Medical Insurance', status: 'Not Enrolled', emoji: '🏥' },
                { label: 'Dental Cover', status: 'Not Enrolled', emoji: '🦷' },
                { label: 'Vision Care', status: 'Not Enrolled', emoji: '👁' },
              ].map((item, i) => (
                <div key={i} className="rounded-xl bg-[#0f172a] border border-white/[0.05] p-4 text-center">
                  <div className="text-2xl mb-2">{item.emoji}</div>
                  <p className="text-xs font-semibold text-white mb-1">{item.label}</p>
                  <p className="text-[10px] text-gray-500">{item.status}</p>
                  <button className="mt-2 text-[10px] text-[#F47B35] hover:underline">Enroll</button>
                </div>
              ))}
            </div>
            <p className="text-[10px] text-gray-600 mt-3 text-center">
              Contact HR to enroll in company health benefits.
            </p>
          </div>
        </div>
      </div>
    </AppLayout>
  )
}
