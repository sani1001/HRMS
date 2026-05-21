import { ExternalLink, Heart, BookOpen, Play, FileText, FlaskConical } from 'lucide-react'
import AppLayout from '../../components/AppLayout'

const WELFARE_LINKS = [
  {
    title: 'Employee Assistance Program',
    description: 'Confidential counselling, mental health support, and personal wellbeing resources.',
    url: 'https://www.icareindia.com',
    tag: 'Mental Health',
    tagColor: 'text-pink-400 bg-pink-500/10 border-pink-500/20',
    iconColor: 'text-pink-400',
  },
  {
    title: 'Health & Wellness Portal',
    description: 'Access fitness plans, nutrition guides, and preventive health checkup information.',
    url: 'https://www.healthifyme.com',
    tag: 'Health',
    tagColor: 'text-green-400 bg-green-500/10 border-green-500/20',
    iconColor: 'text-green-400',
  },
  {
    title: 'Financial Wellbeing Guide',
    description: 'Resources for financial planning, tax saving tips, and investment basics.',
    url: 'https://www.etmoney.com',
    tag: 'Finance',
    tagColor: 'text-yellow-400 bg-yellow-500/10 border-yellow-500/20',
    iconColor: 'text-yellow-400',
  },
]

const UPSKILLING_RESOURCES = [
  {
    type: 'video',
    icon: Play,
    label: 'Video Course',
    color: 'text-red-400',
    bg: 'bg-red-500/10 border-red-500/20',
    title: 'Coming Soon',
    description: 'Curated Udemy and YouTube courses will be added here.',
    url: null,
  },
  {
    type: 'article',
    icon: FileText,
    label: 'Article',
    color: 'text-blue-400',
    bg: 'bg-blue-500/10 border-blue-500/20',
    title: 'Coming Soon',
    description: 'Industry articles and blog posts will be linked here.',
    url: null,
  },
  {
    type: 'research',
    icon: FlaskConical,
    label: 'Research Paper',
    color: 'text-purple-400',
    bg: 'bg-purple-500/10 border-purple-500/20',
    title: 'Coming Soon',
    description: 'Research papers and whitepapers relevant to your domain.',
    url: null,
  },
]

function WelfareLinkCard({ item }: { item: typeof WELFARE_LINKS[number] }) {
  return (
    <a
      href={item.url}
      target="_blank"
      rel="noopener noreferrer"
      className="group flex flex-col gap-3 p-5 rounded-2xl bg-[#111827] border border-white/[0.07] hover:border-[#F47B35]/40 transition-all duration-200 hover:shadow-[0_4px_20px_rgba(244,123,53,0.08)]"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-white/[0.05] flex items-center justify-center flex-shrink-0">
            <Heart size={18} className={item.iconColor} />
          </div>
          <div>
            <p className="font-bold text-white text-sm group-hover:text-[#F47B35] transition">{item.title}</p>
            <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border ${item.tagColor}`}>
              {item.tag}
            </span>
          </div>
        </div>
        <ExternalLink size={14} className="text-gray-600 group-hover:text-[#F47B35] transition flex-shrink-0 mt-1" />
      </div>
      <p className="text-gray-400 text-xs leading-relaxed">{item.description}</p>
    </a>
  )
}

function UpskillingCard({ item }: { item: typeof UPSKILLING_RESOURCES[number] }) {
  const Icon = item.icon
  const inner = (
    <div className={`flex flex-col gap-3 p-5 rounded-2xl border ${item.bg} transition-all duration-200 ${item.url ? 'hover:scale-[1.01] cursor-pointer' : 'opacity-60 cursor-default'}`}>
      <div className="flex items-center justify-between">
        <div className={`flex items-center gap-2 text-xs font-bold ${item.color}`}>
          <Icon size={14} />
          {item.label}
        </div>
        {item.url && <ExternalLink size={13} className={item.color} />}
      </div>
      <p className="font-semibold text-white text-sm">{item.title}</p>
      <p className="text-gray-400 text-xs leading-relaxed">{item.description}</p>
    </div>
  )

  if (item.url) {
    return (
      <a href={item.url} target="_blank" rel="noopener noreferrer">
        {inner}
      </a>
    )
  }
  return inner
}

export default function WelfarePage() {
  return (
    <AppLayout title="Employee Welfare">
      <div className="max-w-5xl mx-auto px-4 md:px-8 py-8 space-y-10">

        {/* Header */}
        <div className="rounded-2xl border border-white/[0.07] p-6"
          style={{ background: 'linear-gradient(135deg, #1a0800 0%, #1e2d40 100%)' }}>
          <div className="flex items-center gap-3 mb-2">
            <Heart size={20} className="text-[#F47B35]" />
            <h1 className="text-xl font-bold text-white">Employee Welfare</h1>
          </div>
          <p className="text-gray-400 text-sm leading-relaxed max-w-2xl">
            Your wellbeing and growth matter. This section gives you access to health &amp; wellness resources
            and learning materials to help you thrive personally and professionally.
          </p>
        </div>

        {/* ── SECTION 1: Wellbeing Links ── */}
        <section>
          <div className="flex items-center gap-2 mb-4">
            <Heart size={16} className="text-[#F47B35]" />
            <h2 className="font-bold text-transparent bg-clip-text bg-gradient-to-r from-[#F47B35] to-[#FF9A5C]">
              Wellbeing Resources
            </h2>
            <div className="flex-1 h-px bg-white/[0.06] ml-2" />
          </div>
          <p className="text-gray-500 text-xs mb-5">
            Curated external resources to support your mental, physical, and financial health.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {WELFARE_LINKS.map(item => (
              <WelfareLinkCard key={item.title} item={item} />
            ))}
          </div>
        </section>

        {/* ── SECTION 2: Upskilling ── */}
        <section>
          <div className="flex items-center gap-2 mb-4">
            <BookOpen size={16} className="text-[#F47B35]" />
            <h2 className="font-bold text-transparent bg-clip-text bg-gradient-to-r from-[#F47B35] to-[#FF9A5C]">
              Upskilling &amp; Learning
            </h2>
            <div className="flex-1 h-px bg-white/[0.06] ml-2" />
          </div>
          <p className="text-gray-500 text-xs mb-5">
            Articles, research papers, and video courses will be added here. Check back soon.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {UPSKILLING_RESOURCES.map(item => (
              <UpskillingCard key={item.type} item={item} />
            ))}
          </div>

          {/* Coming soon banner */}
          <div className="mt-6 rounded-2xl border border-[#F47B35]/20 bg-[#F47B35]/5 p-5 flex items-start gap-4">
            <BookOpen size={20} className="text-[#F47B35] flex-shrink-0 mt-0.5" />
            <div>
              <p className="font-bold text-white text-sm mb-1">More content coming soon</p>
              <p className="text-gray-400 text-xs leading-relaxed">
                Udemy courses, YouTube tutorials, industry research papers, and curated articles
                will be linked here. Contact HR if you'd like to suggest a resource.
              </p>
            </div>
          </div>
        </section>

      </div>
    </AppLayout>
  )
}
