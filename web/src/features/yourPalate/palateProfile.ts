import type { Bottle, Pour } from '../../data/types'
import { ownNotes } from '../flavorTaxonomy/ownNotes'
import {
  getProofAffinity,
  getLoyaltySignal,
  MIN_BUCKETS_FOR_COMPARISON,
  MIN_POURS_PER_BUCKET,
  round1,
  type ProofAffinity,
  type LoyaltyStat,
} from './selectors'
import { getFlavorStats, preferredFlavors, type FlavorStat } from './flavorStats'
import { ratingOf } from '../fip/rating'

// ---------------------------------------------------------------------------
// Qualifying pours — a pour only teaches FIP something about taste once it
// carries real tasting engagement, not just a bare numeric rating. Prevents
// a run of quick, tag-less ratings from inflating palate maturity toward
// "Established."
// ---------------------------------------------------------------------------

const MIN_QUALIFYING_NOTE_LENGTH = 10

// Legacy guided-tasting pours have no `fip` at all (see selectors.ts
// getPalateStats) — they simply don't qualify, rather than crashing the
// whole palate pipeline.
export function isQualifyingPour(pour: Pour): boolean {
  const fip = pour.fip
  if (!fip) return false
  if ((fip.noseAromas?.length ?? 0) > 0 || (fip.palateFlavors?.length ?? 0) > 0) return true
  return ownNotes(fip).some((note) => (note?.trim().length ?? 0) >= MIN_QUALIFYING_NOTE_LENGTH)
}

// ---------------------------------------------------------------------------
// Maturity ladder — runs against qualifying pours only, never raw pour count.
// Thresholds are intentionally simple constants so they're easy to tune.
// ---------------------------------------------------------------------------

export type PalateMaturity = 'learning' | 'taking-shape' | 'developing' | 'established'

const MATURITY_LADDER: { maxQualifyingPours: number; maturity: PalateMaturity }[] = [
  { maxQualifyingPours: 2, maturity: 'learning' },
  { maxQualifyingPours: 7, maturity: 'taking-shape' },
  { maxQualifyingPours: 14, maturity: 'developing' },
]

export function getPalateMaturity(qualifyingPourCount: number): PalateMaturity {
  const rung = MATURITY_LADDER.find((r) => qualifyingPourCount <= r.maxQualifyingPours)
  return rung?.maturity ?? 'established'
}

// ---------------------------------------------------------------------------
// Category scores — the same eligibility rule as selectors.ts's
// getCategoryAffinity (>=2 pours per category, rating-supported ranking only
// once >=2 categories clear that bar), but returns every eligible category
// ranked instead of just the single best one.
// ---------------------------------------------------------------------------

export interface CategoryScore {
  category: string
  mode: 'rating-supported' | 'frequency-only'
  pourCount: number
  averageRating?: number
}

export function getCategoryScores(bottles: Bottle[], pours: Pour[]): CategoryScore[] {
  const byCategory = new Map<string, { poured: number; count: number; ratingSum: number }>()
  for (const pour of pours) {
    const type = bottles.find((b) => b.id === pour.bottleId)?.type?.trim()
    if (!type) continue
    const entry = byCategory.get(type) ?? { poured: 0, count: 0, ratingSum: 0 }
    const rating = ratingOf(pour)
    entry.poured += 1
    if (rating !== undefined) {
      entry.count += 1
      entry.ratingSum += rating
    }
    byCategory.set(type, entry)
  }
  if (byCategory.size === 0) return []

  const eligible = [...byCategory.entries()].filter(([, v]) => v.count >= MIN_POURS_PER_BUCKET)
  if (eligible.length >= MIN_BUCKETS_FOR_COMPARISON) {
    return eligible
      .map(([category, stats]) => ({
        category,
        mode: 'rating-supported' as const,
        pourCount: stats.count,
        averageRating: round1(stats.ratingSum / stats.count),
      }))
      .sort((a, b) => b.averageRating - a.averageRating)
  }

  return [...byCategory.entries()]
    .map(([category, stats]) => ({ category, mode: 'frequency-only' as const, pourCount: stats.poured }))
    .sort((a, b) => b.pourCount - a.pourCount)
}

// ---------------------------------------------------------------------------
// Palate Profile — the single typed object AI interpretation (Phase 4),
// smarter recommendations (Phase 6), and Palate Match (Phase 5) will all
// read from, instead of each re-deriving their own view of the user's
// history. Every field here is composed from the already-tested selectors
// above and in selectors.ts — no math is re-derived.
// ---------------------------------------------------------------------------

export interface PalateProfile {
  qualifyingPourCount: number
  maturity: PalateMaturity
  categoryScores: CategoryScore[]
  proofAffinity?: ProofAffinity
  preferredFlavors: FlavorStat[]
  loyalty?: LoyaltyStat
  // No structured finish-length or mouthfeel data exists on Pour yet (only a
  // numeric fip.finish score + free-text finishNotes) — deliberately left
  // undefined rather than guessed at, until that data actually exists.
  finishPreference: string | undefined
  mouthfeelPreference: string | undefined
}

export function buildPalateProfile(bottles: Bottle[], pours: Pour[]): PalateProfile {
  const qualifyingPourCount = pours.filter(isQualifyingPour).length
  return {
    qualifyingPourCount,
    maturity: getPalateMaturity(qualifyingPourCount),
    categoryScores: getCategoryScores(bottles, pours),
    proofAffinity: getProofAffinity(bottles, pours),
    preferredFlavors: preferredFlavors(getFlavorStats(pours)),
    loyalty: getLoyaltySignal(bottles, pours),
    finishPreference: undefined,
    mouthfeelPreference: undefined,
  }
}
