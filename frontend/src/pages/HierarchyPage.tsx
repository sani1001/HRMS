import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import AppLayout from '../components/AppLayout'
import { api } from '../utils/api'
import type { HierarchyResponse, TeamMember } from '../types'
import { ArrowDown, Users } from 'lucide-react'
import { useDelayedLoading } from '../hooks/useDelayedLoading'

const ROLE_COLOR: Record<string, string> = {
  product_owner:   'border-purple-500/60 bg-purple-500/10',
  project_manager: 'border-blue-500/60 bg-blue-500/10',
  hr:              'border-green-500/60 bg-green-500/10',
  it_manager:      'border-cyan-500/60 bg-cyan-500/10',
  employee:        'border-white/20 bg-white/[0.04]',
}

function getColor(role?: string) {
  return ROLE_COLOR[role ?? 'employee'] ?? ROLE_COLOR['employee']
}

function Avatar({ name, photo, size = 'md' }: { name: string; photo?: string | null; size?: 'sm' | 'md' | 'lg' }) {
  const sz = size === 'sm' ? 'w-9 h-9 text-xs' : size === 'lg' ? 'w-14 h-14 text-base' : 'w-11 h-11 text-sm'
  const init = name.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2)
  if (photo) return <img src={photo} alt={name} className={`${sz} rounded-full object-cover ring-2 ring-white/10`} />
  return (
    <div className={`${sz} rounded-full bg-gradient-to-br from-[#F47B35] to-[#E8561E] flex items-center justify-center font-bold text-white ring-2 ring-white/10 flex-shrink-0`}>
      {init}
    </div>
  )
}

function OrgCard({ member, isHighlighted = false }: { member: TeamMember & { role?: string }; isHighlighted?: boolean }) {
  const color = isHighlighted
    ? 'border-[#F47B35]/70 bg-gradient-to-b from-[#F47B35]/15 to-[#E8561E]/5'
    : getColor(member.role)
  return (
    <div className={`flex flex-col items-center gap-2 px-4 py-3 rounded-2xl border ${color} min-w-[120px] max-w-[150px] transition`}>
      <Avatar name={`${member.first_name} ${member.last_name}`} photo={member.photo_url} size={isHighlighted ? 'lg' : 'md'} />
      <div className="text-center">
        <p className={`text-xs font-bold leading-tight ${isHighlighted ? 'text-[#F47B35]' : 'text-white'}`}>
          {member.first_name} {member.last_name}
        </p>
        {member.designation && (
          <p className="text-[9px] text-gray-500 mt-0.5 leading-tight">{member.designation}</p>
        )}
        {isHighlighted && (
          <span className="inline-block mt-1 text-[8px] font-bold px-1.5 py-0.5 rounded-full bg-[#F47B35]/20 text-[#F47B35]">YOU</span>
        )}
      </div>
    </div>
  )
}

function Connector() {
  return (
    <div className="flex flex-col items-center my-1.5">
      <div className="w-px h-5 bg-white/15" />
      <ArrowDown size={10} className="text-white/25" />
    </div>
  )
}

export default function HierarchyPage() {
  const navigate = useNavigate()
  const [hierarchy, setHierarchy] = useState<HierarchyResponse | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    api.get<HierarchyResponse>('/team/hierarchy')
      .then(setHierarchy)
      .catch(() => {})
      .finally(() => setLoading(false))
  }, [])

  const showLoading = useDelayedLoading(loading)

  const noHierarchy = !hierarchy || (hierarchy.chain.length <= 1 && hierarchy.direct_reports.length === 0)

  return (
    <AppLayout title="My Team Hierarchy">
      <div className="max-w-3xl mx-auto px-4 md:px-8 py-8">

        <div className="flex items-center gap-2 mb-6">
          <Users size={16} className="text-[#F47B35]" />
          <h2 className="font-bold text-white text-base">Reporting Structure</h2>
        </div>

        {loading ? (
          <div className="flex items-center justify-center h-64">
            {showLoading && <div className="w-8 h-8 border-2 border-[#F47B35]/30 border-t-[#F47B35] rounded-full animate-spin" />}
          </div>
        ) : noHierarchy ? (
          <div className="flex flex-col items-center justify-center py-20 text-center">
            <div className="w-16 h-16 rounded-2xl bg-white/[0.04] border border-white/10 flex items-center justify-center mb-4">
              <Users size={24} className="text-gray-600" />
            </div>
            <p className="text-white font-semibold mb-1">No hierarchy configured yet</p>
            <p className="text-gray-500 text-sm">Your Project Manager will set up your reporting structure.</p>
            <button
              onClick={() => navigate('/dashboard')}
              className="mt-6 px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#F47B35] to-[#E8561E] text-white font-bold text-sm"
            >
              Back to Dashboard
            </button>
          </div>
        ) : (
          <div className="flex flex-col items-center">

            {/* Chain — topmost manager at top, current user at bottom */}
            <div className="flex flex-col items-center">
              {hierarchy!.chain.map((member, idx) => (
                <div key={member.id} className="flex flex-col items-center">
                  <OrgCard member={member} isHighlighted={member.is_self} />
                  {idx < hierarchy!.chain.length - 1 && <Connector />}
                </div>
              ))}
            </div>

            {/* Direct reports */}
            {hierarchy!.direct_reports.length > 0 && (
              <>
                <Connector />
                <div className="w-full">
                  <p className="text-[9px] font-bold text-gray-600 uppercase tracking-widest text-center mb-3">
                    Direct Reports ({hierarchy!.direct_reports.length})
                  </p>

                  {/* Horizontal connector line */}
                  {hierarchy!.direct_reports.length > 1 && (
                    <div className="flex justify-center mb-0">
                      <div
                        className="h-px bg-white/15"
                        style={{ width: `${Math.min(hierarchy!.direct_reports.length * 160, 600)}px` }}
                      />
                    </div>
                  )}

                  {/* Report cards */}
                  <div className="flex flex-wrap justify-center gap-4 mt-2">
                    {hierarchy!.direct_reports.map(member => (
                      <div key={member.id} className="flex flex-col items-center">
                        <div className="w-px h-4 bg-white/15 mb-1" />
                        <OrgCard member={member} />
                      </div>
                    ))}
                  </div>
                </div>
              </>
            )}

            {/* Legend */}
            <div className="flex flex-wrap gap-3 justify-center mt-10 pt-6 border-t border-white/[0.06] w-full">
              {[
                { role: 'product_owner', label: 'Product Owner', color: 'bg-purple-500/40' },
                { role: 'project_manager', label: 'Project Manager', color: 'bg-blue-500/40' },
                { role: 'hr', label: 'HR', color: 'bg-green-500/40' },
                { role: 'employee', label: 'Employee', color: 'bg-white/20' },
              ].map(l => (
                <div key={l.role} className="flex items-center gap-1.5">
                  <div className={`w-2.5 h-2.5 rounded-full ${l.color}`} />
                  <span className="text-[10px] text-gray-500">{l.label}</span>
                </div>
              ))}
              <div className="flex items-center gap-1.5">
                <div className="w-2.5 h-2.5 rounded-full bg-[#F47B35]/60" />
                <span className="text-[10px] text-gray-500">You</span>
              </div>
            </div>
          </div>
        )}
      </div>
    </AppLayout>
  )
}
