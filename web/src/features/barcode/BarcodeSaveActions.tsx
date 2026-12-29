import { useState } from 'react'
import { bottlePhotoUrl } from '../photoUpload/bottlePhotoUrl'
import { normalizeBarcode } from './gtin'
import { Button } from '../../components/ui/Button'
import type { Bottle } from '../../data/types'
import type { BarMatches } from './inventory'
import styles from './Barcode.module.css'

// Where the picked bottle goes. When the same release is already in the
// user's bar, Increase Quantity comes first instead of a duplicate; a
// wishlist copy can move to My Bar. Other releases sharing the barcode are
// mentioned but never treated as duplicates.

function quantityOf(bottle: Bottle): number {
  return bottle.instances?.length || bottle.quantity || 1
}

// Display only on the existing entry. A new bottle must never inherit another
// record's storage path, which could be deleted when that entry is edited.
function SavedPhoto({ bottle, gtin13 }: { bottle: Bottle; gtin13: string | null }) {
  const [failed, setFailed] = useState<string>()
  const url = bottlePhotoUrl(bottle)
  if (!gtin13 || !bottle.upc || !url || failed === url) return null
  const code = normalizeBarcode(bottle.upc)
  if (code.error !== undefined || code.restricted || code.gtin13 !== gtin13) return null
  return (
    <img src={url} alt={'Your saved photo of ' + bottle.name} width={80} height={100}
      style={{ objectFit: 'contain' }} referrerPolicy="no-referrer" onError={() => setFailed(url)} />
  )
}

interface BarcodeSaveActionsProps {
  gtin13?: string | null
  matches: BarMatches
  canSave: boolean
  busy: boolean
  submitForReview: boolean
  onSubmitForReviewChange: (value: boolean) => void
  /** False for a Google suggestion: it can't be offered to FIP's catalog. */
  canSubmitForReview?: boolean
  onAdd: (status: 'sealed' | 'wishlist') => void
  onIncrease: (bottle: Bottle) => void
}

export function BarcodeSaveActions({
  gtin13 = null,
  matches,
  canSave,
  busy,
  submitForReview,
  onSubmitForReviewChange,
  canSubmitForReview = true,
  onAdd,
  onIncrease,
}: BarcodeSaveActionsProps) {
  const existing = matches.sameRelease
  return (
    <div className={styles.stack}>
      {existing.map((bottle) => (
        <div key={bottle.id} className={styles.notice}>
          <SavedPhoto bottle={bottle} gtin13={gtin13} />
          <p>
            <strong>{bottle.name}</strong>{' '}
            {bottle.status === 'wishlist' ? 'is on your Wishlist.' : `is already in My Bar (${quantityOf(bottle)}).`}
          </p>
          <Button onClick={() => onIncrease(bottle)} disabled={busy || !canSave}>
            {bottle.status === 'wishlist' ? 'Move to My Bar' : 'Increase quantity'}
          </Button>
        </div>
      ))}
      {matches.sameBarcode.length > 0 ? (
        <p className={styles.muted}>
          Also in your bar with this barcode: {matches.sameBarcode.map((b) => b.name).join(', ')}.
        </p>
      ) : null}
      <div className={styles.actions}>
        <Button variant={existing.length ? 'secondary' : 'primary'} onClick={() => onAdd('sealed')} disabled={busy || !canSave}>
          {existing.length ? 'Add as a separate bottle' : 'Add to My Bar'}
        </Button>
        <Button variant="secondary" onClick={() => onAdd('wishlist')} disabled={busy || !canSave}>
          Add to Wishlist
        </Button>
      </div>
      {canSubmitForReview ? (
        <label className={styles.checkbox}>
          <input type="checkbox" checked={submitForReview} onChange={(e) => onSubmitForReviewChange(e.target.checked)} />
          Suggest this bottle for FIP's shared catalog. It stays private until FIP checks it.
        </label>
      ) : null}
    </div>
  )
}
