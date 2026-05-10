interface ArtelusLogoProps {
  className?: string
  size?: 'sm' | 'md' | 'lg'
}

const sizes = { sm: 140, md: 200, lg: 260 }

export default function ArtelusLogo({ className = '', size = 'md' }: ArtelusLogoProps) {
  const w = sizes[size]
  const h = Math.round(w * 0.38)

  return (
    <svg
      viewBox="0 0 260 100"
      width={w}
      height={h}
      xmlns="http://www.w3.org/2000/svg"
      className={className}
    >
      {/* Eye outer shape */}
      <ellipse cx="42" cy="50" rx="36" ry="22" fill="none" stroke="#1B3A6B" strokeWidth="4" />

      {/* Iris */}
      <circle cx="42" cy="50" r="14" fill="#1B3A6B" />
      {/* Pupil */}
      <circle cx="42" cy="50" r="6" fill="white" />
      {/* Highlight */}
      <circle cx="46" cy="45" r="3" fill="white" opacity="0.8" />

      {/* Eyelash rays – top */}
      <line x1="42" y1="24" x2="42" y2="18" stroke="#1B3A6B" strokeWidth="3" strokeLinecap="round" />
      <line x1="56" y1="29" x2="59" y2="24" stroke="#1B3A6B" strokeWidth="2.5" strokeLinecap="round" />
      <line x1="28" y1="29" x2="25" y2="24" stroke="#1B3A6B" strokeWidth="2.5" strokeLinecap="round" />
      <line x1="66" y1="40" x2="70" y2="37" stroke="#1B3A6B" strokeWidth="2.5" strokeLinecap="round" />
      <line x1="18" y1="40" x2="14" y2="37" stroke="#1B3A6B" strokeWidth="2.5" strokeLinecap="round" />

      {/* Eyelash rays – bottom */}
      <line x1="42" y1="76" x2="42" y2="82" stroke="#1B3A6B" strokeWidth="3" strokeLinecap="round" />
      <line x1="56" y1="71" x2="59" y2="76" stroke="#1B3A6B" strokeWidth="2.5" strokeLinecap="round" />
      <line x1="28" y1="71" x2="25" y2="76" stroke="#1B3A6B" strokeWidth="2.5" strokeLinecap="round" />
      <line x1="66" y1="60" x2="70" y2="63" stroke="#1B3A6B" strokeWidth="2.5" strokeLinecap="round" />
      <line x1="18" y1="60" x2="14" y2="63" stroke="#1B3A6B" strokeWidth="2.5" strokeLinecap="round" />

      {/* ARTELUS text – A in blue, rest in orange */}
      <text
        x="92"
        y="66"
        fontFamily="'Arial Black', Arial, sans-serif"
        fontWeight="900"
        fontSize="46"
        fill="#1B3A6B"
      >
        A
      </text>
      <text
        x="127"
        y="66"
        fontFamily="'Arial Black', Arial, sans-serif"
        fontWeight="900"
        fontSize="46"
        fill="#E8561E"
      >
        RTELUS
      </text>
    </svg>
  )
}
