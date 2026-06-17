import logoSrc from '../assets/artelusLogo.webp'

interface ArtelusLogoProps {
  className?: string
  size?: 'sm' | 'md' | 'lg'
  dark?: boolean
}

const sizes = { sm: 150, md: 200, lg: 300 }

export default function ArtelusLogo({ className = '', size = 'md' }: ArtelusLogoProps) {
  const w = sizes[size]
  return (
    <img
      src={logoSrc}
      width={w}
      alt="Artelus"
      className={className}
      style={{ height: 'auto', display: 'block', objectFit: 'contain' }}
    />
  )
}
