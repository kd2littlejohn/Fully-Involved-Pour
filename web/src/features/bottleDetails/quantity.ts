import type { Bottle, BottleInstance, UserDoc } from '../../data/types'
import { blankInstance, instanceFromLegacyFields, resolveActiveInstanceId, rollupFromInstances } from '../bottleInstances/selectors'

export const quantityOf = (b: Bottle) => b.instances?.length || (b.quantity ?? 1)
export const countOnly = (b: Bottle) => !b.instances?.length && quantityOf(b) > 1
export const canAdjust = (b: Bottle) => (b.status === 'sealed' || b.status === 'open') &&
  Number.isSafeInteger(quantityOf(b)) && quantityOf(b) >= 1

// A correction may only discard a blank, sealed extra. Never renumber the
// original by discarding it, or unlink historical pours or blend additions.
export function removableIndex(b: Bottle, doc: Partial<UserDoc>) {
  const rows = b.instances ?? []
  for (let i = rows.length - 1; i > 0; i--) {
    const item = rows[i]!
    if (item.status !== 'sealed' || item.id === b.activeInstanceId ||
        Object.entries(item).some(([key, value]) => value != null && !['id', 'status', 'createdAt'].includes(key))) continue
    if (doc.pours?.some(p => p.bottleInstanceId === item.id) ||
        doc.infinityBottles?.some(v => v.batches.some(batch => batch.additions.some(a => a.sourceBottleInstanceId === item.id)))) continue
    return i
  }
  return -1
}

export interface QuantityChange {
  target: number
  removeId?: string
  firstId: string
  extraId: string
  now: number
}

export function changeQuantity(doc: Partial<UserDoc>, expected: Bottle, change: QuantityChange): Bottle[] {
  const bottles = doc.bottles ?? []
  const matches = bottles.filter(b => b.id === expected.id)
  const b = matches[0]
  const { target, removeId, firstId, extraId, now } = change
  if (!b || matches.length !== 1 || !canAdjust(b) || b.status !== expected.status ||
      quantityOf(b) !== quantityOf(expected) || !Number.isSafeInteger(target) || target < 1 ||
      Math.abs(target - quantityOf(b)) !== 1 ||
      (b.instances?.length ?? 0) !== (expected.instances?.length ?? 0) ||
      b.instances?.some((row, i) => !row.id || row.id !== expected.instances?.[i]?.id) ||
      new Set(b.instances?.map(row => row.id)).size !== (b.instances?.length ?? 0)) throw new Error('Quantity changed')

  let next: Bottle
  if (countOnly(b)) {
    // Legacy counts have no per-unit history. Do not invent dates or identities.
    next = { ...b, quantity: target }
  } else {
    // The normal editor also supports a single remaining unit. Keep its
    // stable identity even if the legacy top-level fields were edited.
    const instances: BottleInstance[] = b.instances?.length ? [...b.instances] :
      [instanceFromLegacyFields(b, firstId, b.createdAt ?? now)]
    if (instances.length === 1 && b.instances?.length) {
      const first = instances[0]!
      if (first.status !== b.status || first.fillLevel !== b.fillLevel) throw new Error('Review the remaining bottle')
    }
    if (target > instances.length) {
      if (instances.some(row => row.id === extraId)) throw new Error('Duplicate bottle')
      instances.push(blankInstance(extraId, now))
    } else {
      const index = removableIndex(b, doc)
      if (index < 1 || instances[index]?.id !== removeId) throw new Error('Bottle is no longer removable')
      instances.splice(index, 1)
    }
    const activeInstanceId = resolveActiveInstanceId(instances, b.activeInstanceId)
    next = { ...b, ...rollupFromInstances(instances, activeInstanceId), instances, activeInstanceId }
    if (!activeInstanceId) delete next.activeInstanceId
  }
  return bottles.map(row => row === b ? next : row)
}
