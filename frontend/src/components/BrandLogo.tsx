import pulseIcon from '../assets/pulsehr-icon.png'

interface BrandLogoProps {
  className?: string
  size?: 'sm' | 'md' | 'lg'
  dark?: boolean
  iconOnly?: boolean
}

const config = {
  sm: { icon: 34, title: 17, sub: 8.5, gap: 10, radius: 'rounded-lg' },
  md: { icon: 44, title: 22, sub: 9.5, gap: 12, radius: 'rounded-xl' },
  lg: { icon: 56, title: 28, sub: 11, gap: 14, radius: 'rounded-2xl' },
}

export default function BrandLogo({
  className = '',
  size = 'md',
  dark = false,
  iconOnly = false,
}: BrandLogoProps) {
  const s = config[size]

  return (
    <div
      className={`inline-flex items-center select-none ${className}`}
      style={{ gap: s.gap }}
      aria-label="PulseHR"
    >
      <img
        src={pulseIcon}
        alt="PulseHR"
        width={s.icon}
        height={s.icon}
        className={`flex-shrink-0 object-cover shadow-md ${s.radius}`}
        style={{ width: s.icon, height: s.icon }}
      />

      {!iconOnly && (
        <div className="flex flex-col leading-none">
          <div
            className="font-extrabold tracking-tight"
            style={{
              fontSize: s.title,
              color: dark ? '#FFFFFF' : '#0F172A',
              letterSpacing: '-0.01em',
            }}
          >
            Pulse<span style={{ color: '#F47B35' }}>HR</span>
          </div>
          <span
            className="font-semibold uppercase mt-1"
            style={{
              fontSize: s.sub,
              letterSpacing: '0.18em',
              color: dark ? 'rgba(255,255,255,0.52)' : '#64748B',
            }}
          >
            People Portal
          </span>
        </div>
      )}
    </div>
  )
}
