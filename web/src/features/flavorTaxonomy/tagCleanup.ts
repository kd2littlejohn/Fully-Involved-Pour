import type { Bottle, Pour } from '../../data/types'
import { normalizeTags, TAG_FIELDS, type TagField } from './normalizeTags'

// Cleanup of flavor tags on pours saved before tags were normalized on
// save. Planning is a dry run: it only reads. Applying touches nothing but
// the tag lists named in the plan, and skips any list that no longer
// matches what the plan was made from.

export interface TagChange {
  pourId: string
  field: TagField
  before: string[]
  after: string[]
}

export interface PourCleanup {
  pourId: string
  bottleName: string
  date: string
  changes: TagChange[]
}

const same = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((v, i) => v === b[i])

export function planTagCleanup(pours: Pour[], bottles: Bottle[]): PourCleanup[] {
  const names = new Map(bottles.map((b) => [b.id, b.name]))
  const plan: PourCleanup[] = []
  for (const pour of pours) {
    const changes: TagChange[] = []
    for (const field of TAG_FIELDS) {
      const before = pour.fip?.[field]
      if (!Array.isArray(before)) continue
      const after = normalizeTags(before)
      if (!same(before, after)) changes.push({ pourId: pour.id, field, before, after })
    }
    if (changes.length > 0) {
      plan.push({ pourId: pour.id, bottleName: names.get(pour.bottleId) ?? 'A bottle no longer in your bar', date: pour.date, changes })
    }
  }
  return plan.sort((a, b) => b.date.localeCompare(a.date))
}

export function applyTagChanges(pours: Pour[], changes: TagChange[]): { pours: Pour[]; applied: number; skipped: number } {
  let applied = 0
  const next = pours.map((pour) => {
    let fip = pour.fip
    for (const change of changes) {
      if (change.pourId !== pour.id) continue
      const current = fip?.[change.field]
      if (!Array.isArray(current) || !same(current, change.before)) continue
      fip = { ...fip, [change.field]: change.after }
      applied += 1
    }
    return fip === pour.fip ? pour : { ...pour, fip }
  })
  return { pours: next, applied, skipped: changes.length - applied }
}

// The same changes backwards, for Undo.
export function reverseTagChanges(changes: TagChange[]): TagChange[] {
  return changes.map((c) => ({ ...c, before: c.after, after: c.before }))
}
