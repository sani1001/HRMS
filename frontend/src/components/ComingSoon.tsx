import { Clock } from 'lucide-react'
import AppLayout from './AppLayout'

export default function ComingSoon({ title }: { title: string }) {
  return (
    <AppLayout title={title}>
      <div className="flex flex-col items-center justify-center h-full min-h-[60vh] gap-6 text-center px-4">
        <div className="w-20 h-20 rounded-full bg-[#F47B35]/10 border border-[#F47B35]/30 flex items-center justify-center">
          <Clock size={36} className="text-[#F47B35]" />
        </div>
        <div>
          <h2 className="text-2xl font-bold text-white mb-2">Coming Soon</h2>
          <p className="text-gray-400 text-sm max-w-sm">
            This feature is under development and will be available soon.
          </p>
        </div>
      </div>
    </AppLayout>
  )
}
