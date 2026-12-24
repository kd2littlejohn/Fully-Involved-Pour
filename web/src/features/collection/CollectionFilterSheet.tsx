import { Modal } from '../../components/ui/Modal'
import { MORE_FILTERS, type Filter } from './collectionFilters'
import type { RarityFilterValue } from '../rarity/rarityFilter'
import styles from './CollectionFilterSheet.module.css'

interface CollectionFilterSheetProps {
  active: Filter
  counts: Record<Filter, number>
  rarity: RarityFilterValue
  uncommonCount: number
  onSelect: (filter: Filter) => void
  onRarityChange: (rarity: RarityFilterValue) => void
  onClose: () => void
}

// Every My Bar view past the quick chips lives here instead of as more
// permanent buttons on the page itself. One tap picks a view and closes the
// sheet.
export function CollectionFilterSheet({ active, counts, rarity, uncommonCount, onSelect, onRarityChange, onClose }: CollectionFilterSheetProps) {
  return (
    <Modal title="More Filters" onClose={onClose}>
      <div className={styles.list}>
        {MORE_FILTERS.map((meta) => {
          const isActive = active === meta.value
          return (
            <button
              key={meta.value}
              type="button"
              className={isActive ? `${styles.option} ${styles.optionActive}` : styles.option}
              aria-pressed={isActive}
              onClick={() => {
                onSelect(meta.value)
                onClose()
              }}
            >
              <span className={styles.optionMain}>
                <span className={styles.optionLabel}>{meta.label}</span>
                <span className={styles.optionDescription}>{meta.description}</span>
              </span>
              <span className={styles.optionCount}>{counts[meta.value]}</span>
            </button>
          )
        })}
        <button
          type="button"
          className={rarity === 'uncommon' ? `${styles.option} ${styles.optionActive}` : styles.option}
          aria-pressed={rarity === 'uncommon'}
          onClick={() => {
            onRarityChange(rarity === 'uncommon' ? null : 'uncommon')
            onClose()
          }}
        >
          <span className={styles.optionMain}>
            <span className={styles.optionLabel}>Uncommon</span>
            <span className={styles.optionDescription}>Bottles of uncommon rarity. Combines with other filters.</span>
          </span>
          <span className={styles.optionCount}>{uncommonCount}</span>
        </button>
      </div>
    </Modal>
  )
}
