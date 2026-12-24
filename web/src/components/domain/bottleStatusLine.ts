import type { Bottle, BottleStatus } from '../../data/types'
import { fillLevelPercent } from '../../features/bottleDetails/selectors'
import { summarizeInstanceStatuses } from '../../features/bottleInstances/selectors'

const STATUS_LABEL: Record<BottleStatus, string> = {
  open: 'Open',
  sealed: 'Sealed',
  wishlist: 'Wishlist',
  finished: 'Finished',
  incoming: 'Incoming',
}

const STATUS_COLOR: Record<BottleStatus, string> = {
  open: 'var(--fip-amber)',
  sealed: 'var(--fip-cream-soft)',
  wishlist: 'var(--fip-brass)',
  finished: 'var(--fip-stone)',
  incoming: 'var(--fip-copper)',
}

export interface BottleStatusLine {
  text: string
  color: string
  // False once there is more than one physical bottle: which one a status
  // change would mean is ambiguous, so it happens on Bottle Details instead.
  editable: boolean
}

// The one status line My Bar's cards and rows show: status, then fill level
// (open bottles only) and quantity when there is more than one.
export function bottleStatusLine(bottle: Bottle): BottleStatusLine {
  const color = STATUS_COLOR[bottle.status]
  const instances = bottle.instances ?? []
  if (instances.length > 1) {
    return { text: `${instances.length} bottles · ${summarizeInstanceStatuses(instances)}`, color, editable: false }
  }
  const fill = bottle.status === 'open' ? fillLevelPercent(bottle) : undefined
  const quantity = bottle.instances?.length ?? bottle.quantity ?? 1
  const parts = [STATUS_LABEL[bottle.status]]
  if (fill !== undefined) parts.push(`${fill}% full`)
  if (quantity > 1) parts.push(`${quantity} bottles`)
  return { text: parts.join(' · '), color, editable: true }
}
