interface ArtelusLogoProps {
  className?: string
  size?: 'sm' | 'md' | 'lg'
}

const sizes = { sm: 150, md: 230, lg: 320 }

export default function ArtelusLogo({ className = '', size = 'md' }: ArtelusLogoProps) {
  const w = sizes[size]
  const h = Math.round(w * 130 / 520)

  return (
    <svg
      viewBox="0 0 520 130"
      width={w}
      height={h}
      xmlns="http://www.w3.org/2000/svg"
      className={className}
    >
      {/* A — left leg */}
      <polygon points="54,4 3,127 30,127" fill="#2B68B8" />

      {/* A — right leg */}
      <polygon points="54,4 106,127 79,127" fill="#2B68B8" />

      {/* Eye — white sclera centered between the A legs */}
      <ellipse cx="54" cy="90" rx="15" ry="9" fill="white" />

      {/* Eye — green iris */}
      <circle cx="54" cy="90" r="7" fill="#3D8B26" />

      {/* Eye — dark pupil */}
      <circle cx="54" cy="90" r="3.2" fill="#111111" />

      {/* Eye — pupil highlight */}
      <circle cx="56.5" cy="87.5" r="1.8" fill="white" opacity="0.8" />

      {/* Upper eyelid arc */}
      <path
        d="M 40 90 Q 54 80 68 90"
        stroke="#2A6018"
        strokeWidth="1.3"
        fill="none"
        strokeLinecap="round"
      />

      {/* Eyelashes — fanning upward from top edge of eye */}
      <line x1="42" y1="86" x2="36" y2="73" stroke="#3D8B26" strokeWidth="1.8" strokeLinecap="round" />
      <line x1="48" y1="82" x2="44" y2="70" stroke="#3D8B26" strokeWidth="1.8" strokeLinecap="round" />
      <line x1="54" y1="81" x2="52" y2="68" stroke="#3D8B26" strokeWidth="1.8" strokeLinecap="round" />
      <line x1="60" y1="82" x2="63" y2="70" stroke="#3D8B26" strokeWidth="1.8" strokeLinecap="round" />
      <line x1="66" y1="86" x2="71" y2="74" stroke="#3D8B26" strokeWidth="1.8" strokeLinecap="round" />

      {/* RTELUS — bold orange text */}
      <text
        x="118"
        y="107"
        fontFamily="'Arial Black', 'Arial Bold', Arial, sans-serif"
        fontWeight="900"
        fontSize="90"
        fill="#E8651A"
      >
        RTELUS
      </text>
    </svg>
  )
}
