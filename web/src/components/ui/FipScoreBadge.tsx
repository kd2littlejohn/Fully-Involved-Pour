import { fipTier } from '../../features/fip/tiers'
import styles from './FipScoreBadge.module.css'
import { NOT_RATED } from '../../features/fip/rating'

interface FipScoreBadgeProps {
  // Undefined when the pour isn't rated.
  score: number | undefined
}

export function FipScoreBadge({ score }: FipScoreBadgeProps) {
  if (score === undefined) {
    return (
      <span className={`${styles.badge} ${styles.unrated}`}>
        <span className={styles.label}>{NOT_RATED}</span>
      </span>
    )
  }
  const tier = fipTier(score)
  return (
    <span className={styles.badge} style={{ color: tier.color }} title={tier.meaning}>
      <span className={styles.score}>{score.toFixed(1)}</span>
      <span className={styles.label}>{tier.label}</span>
    </span>
  )
}
