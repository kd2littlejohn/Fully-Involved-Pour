import { useState } from 'react'
import { Modal } from '../../components/ui/Modal'
import { Button } from '../../components/ui/Button'
import { useUserData } from '../../hooks/useUserData'
import type { Bottle } from '../../data/types'
import { countOnly, quantityOf, removableIndex } from '../../features/bottleDetails/quantity'

export function QuantityModal({ bottle, onClose }: { bottle: Bottle; onClose: () => void }) {
  const { userDoc, updateQuantity } = useUserData()
  const [expected] = useState(bottle)
  const original = quantityOf(expected)
  const [target, setTarget] = useState(original)
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  const index = removableIndex(expected, userDoc)
  const legacy = countOnly(expected)
  const locked = original > 1 && !legacy && index < 1
  const decrease = target < original

  async function save() {
    if (busy || target === original || (decrease && locked)) return
    setBusy(true)
    setFailed(false)
    try {
      await updateQuantity(expected, {
        target, now: Date.now(), firstId: crypto.randomUUID(), extraId: crypto.randomUUID(),
        removeId: decrease ? expected.instances?.[index]?.id : undefined,
      })
      onClose()
    } catch {
      setBusy(false)
      setFailed(true)
    }
  }

  return (
    <Modal title="Update quantity" onClose={busy ? () => {} : onClose}>
      <div style={{ display: 'grid', gap: 16 }}>
        <strong>{expected.name}</strong>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <Button variant="secondary" aria-label="Decrease quantity"
            disabled={busy || target <= 1 || decrease || (target === original && locked)}
            onClick={() => setTarget(target - 1)}>−</Button>
          <output aria-label="Quantity">{target}</output>
          <Button variant="secondary" aria-label="Increase quantity"
            disabled={busy || target > original || !Number.isSafeInteger(target + 1)}
            onClick={() => setTarget(target + 1)}>+</Button>
        </div>
        <p>{legacy ? 'This entry tracks a count only. Changing it keeps the current fill and history.'
          : target > original ? 'Add one sealed bottle. Existing bottles keep their details.'
          : locked ? 'No blank sealed extras. Manage individual bottles in Your Bottles to protect their history.'
          : decrease ? `Remove Bottle #${index + 1}, a sealed extra with no details or history.`
          : 'Adjust one bottle at a time. Quantity includes finished bottles kept for history.'}</p>
        {failed && <p role="alert">Couldn’t save quantity. Check your connection or reload if this bottle changed.</p>}
        <Button disabled={busy || target === original || (decrease && locked)} onClick={() => void save()}>
          {busy ? 'Saving…' : 'Save quantity'}
        </Button>
        <Button variant="ghost" disabled={busy} onClick={onClose}>Cancel</Button>
      </div>
    </Modal>
  )
}
