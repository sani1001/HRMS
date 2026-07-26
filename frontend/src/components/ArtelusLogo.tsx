import logoLight from '../assets/artelusLogo.webp'
import logoDark from '../assets/logo-transparent.png'

interface ArtelusLogoProps {
  className?: string
  size?: 'sm' | 'md' | 'lg'
  dark?: boolean
}

const sizes = { sm: 140, md: 200, lg: 300 }

export default function ArtelusLogo({ className = '', size = 'md', dark = false }: ArtelusLogoProps) {
  return (
    <img
      src={dark ? logoDark : logoLight}
      width={sizes[size]}
      alt="Artelus"
      className={className}
      style={{ height: 'auto', display: 'block' }}
    />
  )
}
