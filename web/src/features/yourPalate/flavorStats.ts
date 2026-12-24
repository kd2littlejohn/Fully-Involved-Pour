import type { Pour } from '../../data/types'
import { validPours } from '../axeInsights/engine/normalize'
import { pourFlavorLabels } from '../flavorRadar/flavorCategories'
import { findDescriptor, findFinishDescriptor } from '../flavorTaxonomy/taxonomy'
import { TOP_RATED_THRESHOLD } from './selectors'

// The one place FIP counts flavors against ratings. The insight card, AXE
// (chat and wording) and Your Palate all read this result; none of them
// count for themselves.

// Below this many pours with flavor notes on EACH side of 8.0, the two
// rates aren't compared at all.
export const FLAVOR_COMPARE_MIN_POURS = 5
// A flavor must show up at least this much more often (share of pours) in
// the 8.0+ pours than in the rest...
export const FLAVOR_MIN_GAP = 0.2
// ...by more than small samples produce by luck: a two-proportion z score,
// where 1.96 is the usual "95%" line. With 5 pours a side a 20-point gap is
// a single pour; this is what stops that from counting.
export const FLAVOR_MIN_Z = 1.96
// ...and across this many different 8.0+ bottles, with the gap also holding
// when each bottle counts once, so one favorite poured often isn't enough.
export const FLAVOR_MIN_BOTTLES = 2

export interface FlavorStat {
  tag: string
  /** 8.0+ pours / different bottles carrying this flavor. */
  highPours: number
  highBottles: number
  /** The same for pours rated below 8.0. */
  lowPours: number
  lowBottles: number
  preferred: boolean
}

export interface FlavorStats {
  threshold: number
  /** Totals: only pours that recorded any flavor. The rest say nothing either way. */
  highPours: number
  highBottles: number
  lowPours: number
  lowBottles: number
  enoughToCompare: boolean
  /** Most common in 8.0+ bottles first. */
  flavors: FlavorStat[]
}

const share = (n: number, total: number) => (total > 0 ? n / total : 0)

function standsOut(f: Omit<FlavorStat, 'preferred'>, t: Omit<FlavorStats, 'flavors'>): boolean {
  if (!t.enoughToCompare || f.highBottles < FLAVOR_MIN_BOTTLES) return false
  // Rounded so 0.7 - 0.5 counts as the 20 points it is.
  const reaches = (gap: number) => Math.round(gap * 1e6) / 1e6 >= FLAVOR_MIN_GAP
  const gap = share(f.highPours, t.highPours) - share(f.lowPours, t.lowPours)
  if (!reaches(gap)) return false
  if (!reaches(share(f.highBottles, t.highBottles) - share(f.lowBottles, t.lowBottles))) return false
  const pooled = (f.highPours + f.lowPours) / (t.highPours + t.lowPours)
  return gap / Math.sqrt(pooled * (1 - pooled) * (1 / t.highPours + 1 / t.lowPours)) >= FLAVOR_MIN_Z
}

// Flavor words only: "Long" or "Dry" describe a finish, not a flavor.
function flavorsOf(pour: Pour): string[] {
  return [...pourFlavorLabels(pour)].filter((l) => findDescriptor(l) || findFinishDescriptor(l)?.family)
}

export function getFlavorStats(pours: Pour[]): FlavorStats {
  const side = () => ({ pours: 0, bottles: new Set<string>(), tags: new Map<string, { pours: number; bottles: Set<string> }>() })
  const high = side()
  const low = side()
  for (const pour of validPours(pours)) {
    const labels = flavorsOf(pour)
    if (labels.length === 0) continue
    const s = pour.rating >= TOP_RATED_THRESHOLD ? high : low
    s.pours += 1
    s.bottles.add(pour.bottleId)
    for (const label of labels) {
      const entry = s.tags.get(label) ?? { pours: 0, bottles: new Set<string>() }
      entry.pours += 1
      entry.bottles.add(pour.bottleId)
      s.tags.set(label, entry)
    }
  }

  const totals = {
    threshold: TOP_RATED_THRESHOLD,
    highPours: high.pours,
    highBottles: high.bottles.size,
    lowPours: low.pours,
    lowBottles: low.bottles.size,
    enoughToCompare: Math.min(high.pours, low.pours) >= FLAVOR_COMPARE_MIN_POURS,
  }
  const flavors = [...new Set([...high.tags.keys(), ...low.tags.keys()])]
    .map((tag) => {
      const h = high.tags.get(tag)
      const l = low.tags.get(tag)
      const counts = { tag, highPours: h?.pours ?? 0, highBottles: h?.bottles.size ?? 0, lowPours: l?.pours ?? 0, lowBottles: l?.bottles.size ?? 0 }
      return { ...counts, preferred: standsOut(counts, totals) }
    })
    .sort((a, b) => b.highBottles - a.highBottles || b.highPours - a.highPours || b.lowPours - a.lowPours || (a.tag < b.tag ? -1 : 1))
  return { ...totals, flavors }
}

// Flavors with a real lead in 8.0+ pours, widest gap first.
export function preferredFlavors(stats: FlavorStats, limit = 4): FlavorStat[] {
  const gap = (f: FlavorStat) => share(f.highPours, stats.highPours) - share(f.lowPours, stats.lowPours)
  return stats.flavors
    .filter((f) => f.preferred)
    .sort((a, b) => gap(b) - gap(a) || (a.tag < b.tag ? -1 : 1))
    .slice(0, limit)
}
