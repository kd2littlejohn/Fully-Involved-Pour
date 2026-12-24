import type { Pour } from '../../data/types'
import { normalizeTags } from '../flavorTaxonomy/normalizeTags'
import { findDescriptor } from '../flavorTaxonomy/taxonomy'

export const USUAL_COUNT = 8

// What someone new sees, and what fills the row until there's enough history.
const COMMON_BOURBON_FLAVORS = ['Vanilla', 'Caramel', 'Oak', 'Brown Sugar', 'Cherry', 'Baking Spice', 'Honey', 'Black Pepper']

// The flavors this person picks most for one sense, counted once per pour.
// A flavor picked in a single pour isn't a habit yet, so it takes two.
export function getUsualFlavors(pours: Pour[], field: 'noseAromas' | 'palateFlavors'): string[] {
  const counts = new Map<string, number>()
  for (const pour of pours) {
    for (const tag of normalizeTags(pour.fip?.[field])) if (findDescriptor(tag)) counts.set(tag, (counts.get(tag) ?? 0) + 1)
  }
  const mine = [...counts]
    .filter(([, n]) => n >= 2)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([tag]) => tag)
  return [...new Set([...mine, ...COMMON_BOURBON_FLAVORS])].slice(0, USUAL_COUNT)
}
