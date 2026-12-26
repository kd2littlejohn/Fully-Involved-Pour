import { BottleReference } from './BottleReference'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import type { Bottle } from '../../data/types'
import { splitBottleTitle } from '../../features/collection/bottleTitle'
import { needsReplacement } from '../../features/collection/inventoryFilters'
import { useBottlePourFlow } from '../../features/startAPour/useBottlePourFlow'
import { useUserData } from '../../hooks/useUserData'
import { BottlePlaceholder } from '../ui/BottlePlaceholder'
import { OverflowMenu, type OverflowMenuItem } from '../ui/OverflowMenu'
import { RecommendToFriendModal } from '../../features/friends/RecommendToFriendModal'
import { ChangeBottleStatusModal } from './ChangeBottleStatusModal'
import { FillLevelModal } from './FillLevelModal'
import { StatusLine } from './StatusLine'
import styles from './BottleCard.module.css'
import { bottlePhotoUrl } from '../../features/photoUpload/bottlePhotoUrl'

interface BottleCardProps {
  bottle: Bottle
  selectable?: boolean
  selected?: boolean
  onToggleSelect?: () => void
}

export function BottleCard({ bottle, selectable = false, selected = false, onToggleSelect }: BottleCardProps) {
  const navigate = useNavigate()
  const { updateBottle } = useUserData()
  const { title, subtitle } = splitBottleTitle(bottle.name)
  const { open: openPourFlow, modals } = useBottlePourFlow(bottle.id)
  const [showRecommendModal, setShowRecommendModal] = useState(false)
  const [showStatusModal, setShowStatusModal] = useState(false)
  const [showFillLevelModal, setShowFillLevelModal] = useState(false)

  const currentBottleId = bottle.id
  const currentFavorite = bottle.favorite
  const currentNeedsReplacement = needsReplacement(bottle)
  // A wishlist bottle isn't owned yet — nothing to pour. Matches the same
  // pourable filter StartAPourButton's own bottle picker already applies.
  const canStartAPour = bottle.status !== 'wishlist'

  async function handleToggleFavorite() {
    await updateBottle(currentBottleId, { favorite: !currentFavorite })
  }

  async function handleToggleReplacement() {
    await updateBottle(currentBottleId, { wouldReplace: currentNeedsReplacement ? undefined : 'yes' })
  }

  // One expression is always one card, never one per physical bottle.
  const multiInstance = (bottle.instances?.length ?? 0) > 1
  // Fill level is only ever meaningful for a single, currently-open bottle —
  // ambiguous the moment there's more than one physical copy.
  const canUpdateFillLevel = bottle.status === 'open' && !multiInstance

  // Deliberately short — a handful of real actions in one "⋯" menu instead
  // of a row of buttons crowding every card.
  const menuItems: OverflowMenuItem[] = []
  if (canStartAPour) {
    menuItems.push({ label: 'Start a Pour', onClick: openPourFlow })
  }
  menuItems.push({ label: 'View Bottle', onClick: () => navigate(`/collection/${currentBottleId}`) })
  if (canUpdateFillLevel) {
    menuItems.push({ label: 'Update Fill Level', onClick: () => setShowFillLevelModal(true) })
  }
  menuItems.push(
    { label: currentFavorite ? 'Remove from Favorites' : 'Add to Favorites', onClick: () => void handleToggleFavorite() },
    {
      label: currentNeedsReplacement ? 'Remove from Replacement List' : 'Add to Replacement List',
      onClick: () => void handleToggleReplacement(),
    },
    { label: 'Recommend to Friend', onClick: () => setShowRecommendModal(true) },
    { label: 'Edit', onClick: () => navigate(`/bottles/${currentBottleId}/edit`) },
  )

  const photoUrl = bottlePhotoUrl(bottle)
  // Photo, name, proof and one status line; score, rarity, type and journey
  // stage live on Bottle Details.
  //
  // Photography first. Every card's photo area is the same 4:5 frame; the
  // real photo sits inside it whole (object-fit: contain, never cropped or
  // stretched), over a blurred, darkened copy of itself that fills the
  // rest of the frame edge to edge, so any photo shape reads as one
  // continuous image.
  const linkContent = (
    <>
      <div className={styles.media}>
        {photoUrl ? (
          <>
            <img className={styles.mediaBackdrop} src={photoUrl} alt="" aria-hidden="true" loading="lazy" decoding="async" />
            <img className={styles.image} src={photoUrl} alt="" loading="lazy" decoding="async" />
          </>
        ) : (
          <BottleReference bottle={bottle} className={styles.image}><BottlePlaceholder name={bottle.name} compact /></BottleReference>
        )}
      </div>
      <div className={styles.titleBlock}>
        <div className={styles.name}>{title}</div>
        {subtitle ? <div className={styles.subtitle}>{subtitle}</div> : null}
        {typeof bottle.proof === 'number' ? <div className={styles.specs}>{bottle.proof} proof</div> : null}
      </div>
    </>
  )

  if (selectable) {
    return (
      <div
        className={selected ? `${styles.card} ${styles.cardSelected}` : styles.card}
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
        <span className={selected ? `${styles.checkbox} ${styles.checkboxChecked}` : styles.checkbox} aria-hidden="true">
          {selected ? '✓' : null}
        </span>
        <div className={styles.body}>
          {linkContent}
          <StatusLine bottle={bottle} />
        </div>
      </div>
    )
  }

  return (
    <div className={styles.card}>
      <div className={styles.menuOverlay}>
        <OverflowMenu items={menuItems} label={`${bottle.name} actions`} />
      </div>
      <div className={styles.body}>
        <Link to={`/collection/${bottle.id}`} className={styles.bodyLink}>
          {linkContent}
        </Link>
        <StatusLine bottle={bottle} onClick={() => setShowStatusModal(true)} />
      </div>
      {modals}
      {showRecommendModal ? <RecommendToFriendModal bottle={bottle} onClose={() => setShowRecommendModal(false)} /> : null}
      {showStatusModal ? (
        <ChangeBottleStatusModal bottle={bottle} onUpdate={updateBottle} onClose={() => setShowStatusModal(false)} />
      ) : null}
      {showFillLevelModal ? (
        <FillLevelModal bottle={bottle} onUpdate={updateBottle} onClose={() => setShowFillLevelModal(false)} />
      ) : null}
    </div>
  )
}
