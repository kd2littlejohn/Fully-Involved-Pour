import type { Bottle, FillLevel } from '../../data/types'
import { todayLocalIsoDate } from '../../data/localDate'

export function canSetFill(bottle: Bottle) {
  return (bottle.status === 'sealed' || bottle.status === 'open') &&
    (bottle.instances?.length ?? 0) <= 1 && (bottle.quantity ?? 1) === 1
}

// Called again on each Firestore retry. Preserve concurrent edits but never
// apply the draft to a different physical bottle or overwrite newer fill data.
export function applyFill(bottles: Bottle[], expected: Bottle, fillLevel: FillLevel): Bottle[] {
  const matches = bottles.filter(b => b.id === expected.id)
  const current = matches[0]
  const instance = current?.instances?.[0]
  if (matches.length !== 1 || !current || !canSetFill(current) ||
      current.status !== expected.status || current.fillLevel !== expected.fillLevel ||
      instance?.id !== expected.instances?.[0]?.id ||
      (instance && (instance.status !== current.status || instance.fillLevel !== expected.instances?.[0]?.fillLevel))) {
    throw new Error('Bottle changed')
  }
  // Empty is a fill reading. Finishing a bottle remains a separate action.
  const opening = current.status === 'sealed'
    ? { status: 'open' as const, openedDate: instance?.openedDate ?? current.openedDate ?? todayLocalIsoDate() }
    : {}
  const next = { ...current, ...opening, fillLevel }
  if (instance) {
    next.instances = [{ ...instance, ...opening, fillLevel }]
    next.activeInstanceId = instance.id
  }
  return bottles.map(b => b === current ? next : b)
}
