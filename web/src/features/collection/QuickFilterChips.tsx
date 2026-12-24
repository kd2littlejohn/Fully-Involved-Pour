import { filterLabel, QUICK_FILTERS, type Filter } from './collectionFilters'
import type { RarityFilterValue } from '../rarity/rarityFilter'
import { RARITY_LABEL, UNCLASSIFIED_LABEL } from '../rarity/rarityLevels'
import styles from './QuickFilterChips.module.css'

interface QuickFilterChipsProps {
  filter: Filter
  rarity: RarityFilterValue
  onFilterChange: (filter: Filter) => void
  onRarityChange: (rarity: RarityFilterValue) => void
  onMore: () => void
}

// My Bar's one row of filters, over its two existing filter dimensions:
// Open/Sealed set the status filter, Rare the rarity filter, so they combine
// (e.g. Sealed + Rare). Tapping an active chip clears it; All clears both.
// Every other view is one tap away under More, which names whichever of
// them is active so the row always shows the whole filter.
export function QuickFilterChips({ filter, rarity, onFilterChange, onRarityChange, onMore }: QuickFilterChipsProps) {
  const others: string[] = []
  if (!QUICK_FILTERS.some((f) => f.value === filter)) others.push(filterLabel(filter))
  if (rarity !== null && rarity !== 'rare') others.push(rarity === 'unclassified' ? UNCLASSIFIED_LABEL : RARITY_LABEL[rarity])
  const moreLabel = others.join(' · ')

  const chips = [
    {
      label: 'All',
      active: filter === 'all' && rarity === null,
      onClick: () => {
        onFilterChange('all')
        onRarityChange(null)
      },
    },
    { label: 'Open', active: filter === 'open', onClick: () => onFilterChange(filter === 'open' ? 'all' : 'open') },
    { label: 'Sealed', active: filter === 'sealed', onClick: () => onFilterChange(filter === 'sealed' ? 'all' : 'sealed') },
    { label: 'Rare', active: rarity === 'rare', onClick: () => onRarityChange(rarity === 'rare' ? null : 'rare') },
  ]

  return (
    <div className={styles.row} role="group" aria-label="Quick filters">
      {chips.map((chip) => (
        <button
          key={chip.label}
          type="button"
          className={chip.active ? `${styles.chip} ${styles.chipActive}` : styles.chip}
          aria-pressed={chip.active}
          onClick={chip.onClick}
        >
          {chip.label}
        </button>
      ))}
      <button
        type="button"
        className={moreLabel ? `${styles.chip} ${styles.chipActive}` : styles.chip}
        aria-haspopup="dialog"
        aria-label={moreLabel ? `More Filters: ${moreLabel}` : 'More Filters'}
        onClick={onMore}
      >
        {moreLabel || 'More'}
      </button>
    </div>
  )
}
