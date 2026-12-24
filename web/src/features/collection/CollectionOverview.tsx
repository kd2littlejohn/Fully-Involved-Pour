import { useId, useState, type ReactNode } from 'react'
import styles from './CollectionOverview.module.css'

export interface CollectionSummary {
  total: number
  open: number
  sealed: number
}

interface CollectionOverviewProps {
  summary: CollectionSummary
  // Opens on mount when something inside (e.g. a rarity filter picked from
  // the chart) is already in effect, so the active control is never hidden.
  defaultExpanded?: boolean
  // The full breakdown: the interactive rarity chart.
  children: ReactNode
}

// My Bar's one line of counts (total, open, sealed). Tapping it opens the
// rarity chart.
export function CollectionOverview({ summary, defaultExpanded = false, children }: CollectionOverviewProps) {
  const [expanded, setExpanded] = useState(defaultExpanded)
  const panelId = useId()

  return (
    <div className={styles.wrap}>
      <button
        type="button"
        className={styles.summary}
        aria-expanded={expanded}
        aria-controls={panelId}
        aria-label={`${summary.total} ${summary.total === 1 ? 'bottle' : 'bottles'}, ${summary.open} open, ${summary.sealed} sealed. Collection insights`}
        onClick={() => setExpanded((value) => !value)}
      >
        <span className={styles.text}>
          <span className={styles.total}>
            {summary.total} {summary.total === 1 ? 'Bottle' : 'Bottles'}
          </span>
          <span className={styles.counts}>
            {summary.open} open · {summary.sealed} sealed
          </span>
        </span>
        <svg
          className={expanded ? `${styles.chevron} ${styles.chevronOpen}` : styles.chevron}
          width="20"
          height="20"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          aria-hidden="true"
        >
          <path d="M9 6l6 6-6 6" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
      <div id={panelId} className={styles.panel} hidden={!expanded}>
        {expanded ? children : null}
      </div>
    </div>
  )
}
