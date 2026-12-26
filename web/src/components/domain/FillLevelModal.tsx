import { useState } from 'react'
import { Modal } from '../ui/Modal'
import type { Bottle, FillLevel } from '../../data/types'
import type { BottlePatch } from '../../hooks/useUserData'
import styles from './FillLevelModal.module.css'

const FILL_LEVEL_OPTIONS: { value: FillLevel; label: string }[] = [
  { value: 'full', label: 'Full' },
  { value: 'three-quarter', label: 'Three Quarter' },
  { value: 'half', label: 'Half' },
  { value: 'quarter', label: 'Quarter' },
  { value: 'empty', label: 'Empty' },
]

type FillLevelModalProps = {
  bottle: Bottle
  onClose: () => void
} & ({
  onConfirm: (expected: Bottle, level: FillLevel) => Promise<void>
  onUpdate?: never
} | {
  onConfirm?: never
  onUpdate: (bottleId: string, patch: BottlePatch) => Promise<void>
})

// My Bar keeps its one-tap behavior. Details stages the selection until Save.
export function FillLevelModal({ bottle, onUpdate, onConfirm, onClose }: FillLevelModalProps) {
  const [expected] = useState(bottle)
  const [selected, select] = useState<FillLevel>()
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState(false)
  const sealed = expected.status === 'sealed'

  async function save(level: FillLevel) {
    if (saving) return
    setSaving(true)
    setError(false)
    try {
      if (onConfirm) await onConfirm(expected, level)
      else await onUpdate(bottle.id, { fillLevel: level })
      onClose()
    } catch {
      setSaving(false)
      setError(true)
    }
  }

  return (
    <Modal title="Update Fill Level" onClose={saving ? () => {} : onClose}>
      <div className={styles.list}>
        {sealed && <p>Saving will mark this bottle as opened.</p>}
        {FILL_LEVEL_OPTIONS.map((option) => {
          const isCurrent = !sealed && option.value === expected.fillLevel
          const active = selected ? selected === option.value : isCurrent
          return (
            <button
              key={option.value}
              type="button"
              className={active ? `${styles.option} ${styles.optionCurrent}` : styles.option}
              aria-pressed={onConfirm ? active : undefined}
              onClick={() => onConfirm ? select(option.value) : void save(option.value)}
              disabled={saving || (!onConfirm && isCurrent)}
            >
              {option.label}
              {isCurrent ? <span className={styles.currentTag}>Current</span> : null}
            </button>
          )
        })}
        {onConfirm && (
          <>
            {selected === 'empty' && <p>Empty records 0% full. Use the status badge to mark it Finished.</p>}
            <button type="button" className={styles.option} disabled={saving || !selected || (!sealed && selected === expected.fillLevel)}
              style={{ background: 'var(--fip-amber)', color: 'var(--fip-oak-deep)', justifyContent: 'center' }}
              onClick={() => selected && void save(selected)}>
              {saving ? 'Saving…' : 'Save fill'}
            </button>
            <button type="button" className={styles.option} disabled={saving} onClick={onClose}>Cancel</button>
          </>
        )}
        {error && <p role="alert">Couldn’t save the fill. Check your connection or reload if the bottle changed.</p>}
      </div>
    </Modal>
  )
}
