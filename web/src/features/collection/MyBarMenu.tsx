import { useNavigate } from 'react-router-dom'
import { OverflowMenu, type OverflowMenuItem } from '../../components/ui/OverflowMenu'
import { SORT_OPTIONS, type SortOption } from './sortBottles'
import styles from './MyBarMenu.module.css'

type ViewMode = 'grid' | 'list'

const VIEWS: { value: ViewMode; label: string }[] = [
  { value: 'grid', label: 'Grid' },
  { value: 'list', label: 'List' },
]

interface MyBarMenuProps {
  sort: SortOption
  onSortChange: (sort: SortOption) => void
  viewMode: ViewMode
  onViewModeChange: (view: ViewMode) => void
  onSelect: () => void
  rarityReviewCount: number
}

// Everything My Bar does besides search, filter and add, in one menu.
export function MyBarMenu({ sort, onSortChange, viewMode, onViewModeChange, onSelect, rarityReviewCount }: MyBarMenuProps) {
  const navigate = useNavigate()

  const items: OverflowMenuItem[] = [
    { label: 'Select bottles', onClick: onSelect },
    { label: 'Infinity Bottle', onClick: () => navigate('/collection/infinity') },
  ]
  if (rarityReviewCount > 0) {
    items.push({ label: 'Rarity Suggestions', hint: `${rarityReviewCount} to review`, onClick: () => navigate('/collection/rarity-review') })
  }
  items.push({ label: 'Explore Whiskey', onClick: () => navigate('/discover') })

  return (
    <div className={styles.menu}>
      <OverflowMenu
        label="My Bar options"
        items={items}
        controls={
          <>
            <label className={styles.control}>
              <span>Sort</span>
              <select className={styles.select} value={sort} onChange={(e) => onSortChange(e.target.value as SortOption)} aria-label="Sort bottles">
                {SORT_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>
            <div className={styles.control} role="group" aria-label="View as">
              <span>View</span>
              <span className={styles.views}>
                {VIEWS.map((view) => (
                  <button
                    key={view.value}
                    type="button"
                    className={viewMode === view.value ? `${styles.view} ${styles.viewActive}` : styles.view}
                    aria-pressed={viewMode === view.value}
                    aria-label={`${view.label} view`}
                    onClick={() => onViewModeChange(view.value)}
                  >
                    {view.label}
                  </button>
                ))}
              </span>
            </div>
          </>
        }
      />
    </div>
  )
}
