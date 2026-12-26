import { BottleReference } from './BottleReference'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import type { Bottle } from '../../data/types'
import { useUserData } from '../../hooks/useUserData'
import { BottlePlaceholder } from '../ui/BottlePlaceholder'
import { ChangeBottleStatusModal } from './ChangeBottleStatusModal'
import { StatusLine } from './StatusLine'
import styles from './BottleListRow.module.css'
import { bottlePhotoUrl } from '../../features/photoUpload/bottlePhotoUrl'

interface BottleListRowProps {
  bottle: Bottle
  selectable?: boolean
  selected?: boolean
  onToggleSelect?: () => void
}

export function BottleListRow({ bottle, selectable = false, selected = false, onToggleSelect }: BottleListRowProps) {
  const { updateBottle } = useUserData()
  const [showStatusModal, setShowStatusModal] = useState(false)

  const mainContent = (
    <>
      {selectable ? (
        <span className={selected ? `${styles.checkbox} ${styles.checkboxChecked}` : styles.checkbox} aria-hidden="true">
          {selected ? '✓' : null}
        </span>
      ) : null}
      <div className={styles.imageWrap}>
        {bottlePhotoUrl(bottle) ? <img className={styles.image} src={bottlePhotoUrl(bottle)} alt="" /> : <BottleReference bottle={bottle} className={styles.image}><BottlePlaceholder compact name={bottle.name} /></BottleReference>}
      </div>

      <div className={styles.info}>
        <div className={styles.name}>{bottle.name}</div>
        {typeof bottle.proof === 'number' ? <div className={styles.proof}>{bottle.proof} proof</div> : null}
      </div>
    </>
  )

  if (selectable) {
    return (
      <div
        className={`${styles.row} ${styles.rowLink}`}
        role="checkbox"
        aria-checked={selected}
        aria-label={bottle.name}
        tabIndex={0}
        onClick={onToggleSelect}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault()
            onToggleSelect?.()
          }
        }}
      >
        {mainContent}
        <div className={styles.status}>
          <StatusLine bottle={bottle} />
        </div>
      </div>
    )
  }

  return (
    <div className={styles.row}>
      <Link to={`/collection/${bottle.id}`} className={styles.rowLink}>
        {mainContent}
      </Link>
      <div className={styles.status}>
        <StatusLine bottle={bottle} onClick={() => setShowStatusModal(true)} />
      </div>
      {showStatusModal ? (
        <ChangeBottleStatusModal bottle={bottle} onUpdate={updateBottle} onClose={() => setShowStatusModal(false)} />
      ) : null}
    </div>
  )
}
