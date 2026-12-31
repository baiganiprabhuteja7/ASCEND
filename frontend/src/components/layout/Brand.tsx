import Link from 'next/link'
import { Icon } from '@/components/ui/Icon'
import styles from './Brand.module.css'

interface BrandProps {
  isAuthenticated?: boolean
}

export function Brand({ isAuthenticated = false }: BrandProps) {
  return (
    <Link
      href={isAuthenticated ? '/dashboard' : '/'}
      className={styles.brand}
      aria-label="ASCEND — Turn Goals Into Growth"
    >
      <span className={styles.mark}>
        <Icon name="ascendMark" size={18} />
      </span>
      <span className={styles.copy}>
        <span className={styles.name}>ASCEND</span>
        <span className={styles.tagline}>Turn Goals Into Growth.</span>
      </span>
    </Link>
  )
}
