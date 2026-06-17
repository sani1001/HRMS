import logoSrc from '../assets/artelusLogo.webp'

interface ArtelusLogoProps {
  className?: string
  size?: 'sm' | 'md' | 'lg'
  dark?: boolean
}

const sizes = { sm: 140, md: 200, lg: 300 }

export default function ArtelusLogo({ className = '', size = 'md', dark = false }: ArtelusLogoProps) {
  const w = sizes[size]

  if (dark) {
    // SVG — transparent background, renders on any dark surface
    const h = Math.round(w * 200 / 600)
    return (
      <svg
        viewBox="0 0 600 200"
        width={w}
        height={h}
        xmlns="http://www.w3.org/2000/svg"
        className={className}
      >
        {/* Blue triangular A — left stroke */}
        <polygon points="72,6 10,190 42,190" fill="#2B68B8" />
        {/* Blue triangular A — right stroke */}
        <polygon points="72,6 134,190 102,190" fill="#2B68B8" />

        {/* Eye white sclera */}
        <ellipse cx="72" cy="138" rx="22" ry="14" fill="white" />
        {/* Iris */}
        <circle cx="72" cy="138" r="10" fill="#3D8B26" />
        {/* Pupil */}
        <circle cx="72" cy="138" r="4.5" fill="#111111" />
        {/* Catchlight */}
        <circle cx="75.5" cy="134" r="2.5" fill="white" opacity="0.85" />

        {/* Eyelashes / brow lines */}
        <path d="M 52 138 Q 72 124 92 138" stroke="#2A6018" strokeWidth="1.6" fill="none" strokeLinecap="round" />
        <line x1="54" y1="132" x2="47" y2="114" stroke="#3D8B26" strokeWidth="2" strokeLinecap="round" />
        <line x1="62" y1="126" x2="57" y2="108" stroke="#3D8B26" strokeWidth="2" strokeLinecap="round" />
        <line x1="72" y1="124" x2="70" y2="105" stroke="#3D8B26" strokeWidth="2" strokeLinecap="round" />
        <line x1="82" y1="126" x2="87" y2="108" stroke="#3D8B26" strokeWidth="2" strokeLinecap="round" />
        <line x1="90" y1="132" x2="97" y2="114" stroke="#3D8B26" strokeWidth="2" strokeLinecap="round" />

        {/* ARTELUS text */}
        <text
          x="155"
          y="168"
          fontFamily="'Arial Black','Arial Bold',Arial,sans-serif"
          fontWeight="900"
          fontSize="136"
          fill="#E8651A"
          letterSpacing="-2"
        >
          ARTELUS
        </text>
      </svg>
    )
  }

  // Light mode — use the image file (for login/registration white containers)
  return (
    <img
      src={logoSrc}
      width={sizes[size]}
      alt="Artelus"
      className={className}
      style={{ height: 'auto', display: 'block' }}
    />
  )
}
