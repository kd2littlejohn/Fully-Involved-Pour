import type { Bottle, Pour } from '../../data/types'
import { buyAgainToValueScore } from '../fip/scoring'
import { isRated, ratingOf } from '../fip/rating'

export function round1(n: number): number {
  return Math.round(n * 10) / 10
}

// ---------------------------------------------------------------------------
// Overall averages
// ---------------------------------------------------------------------------

export interface PalateStats {
  pourCount: number
  // Rated pours only; undefined when none are.
  averageScore: number | undefined
  averageComponents: { nose: number; palate: number; finish: number; complexity: number; value: number }
}

// Always safe to compute — pure averages, no preference claim, honest at any
// pour count (the caller decides how much surrounding language to add).
//
// Pours logged by the legacy app's guided tasting (legacy/app.js
// logGuidedTastingPour) were saved with a rating but no `fip` breakdown at
// all. They still count toward pour count and average score, but component
// averages only use pours that actually recorded components — a missing
// breakdown is never treated as zeros or guessed at.
export function getPalateStats(pours: Pour[]): PalateStats | undefined {
  if (pours.length === 0) return undefined
  const n = pours.length
  const rated = pours.filter(isRated)
  const withFip = rated.filter((p) => p.fip)
  const avgComponent = (pick: (fip: Pour['fip']) => number | undefined) => {
    const values = withFip.map((p) => pick(p.fip)).filter((v): v is number => typeof v === 'number')
    return values.length > 0 ? round1(values.reduce((s, v) => s + v, 0) / values.length) : 0
  }
  return {
    pourCount: n,
    averageScore: rated.length > 0 ? round1(rated.reduce((s, p) => s + p.rating, 0) / rated.length) : undefined,
    averageComponents: {
      nose: avgComponent((fip) => fip.nose),
      palate: avgComponent((fip) => fip.palate),
      finish: avgComponent((fip) => fip.finish),
      complexity: avgComponent((fip) => fip.complexity),
      value: avgComponent((fip) => fip.value),
    },
  }
}

// ---------------------------------------------------------------------------
// Buy-again rate
// ---------------------------------------------------------------------------

export interface BuyAgainStat {
  rate: number // 0-1, average buyAgainToValueScore across pours that logged one
  consideredCount: number
}

export function getBuyAgainRate(pours: Pour[]): BuyAgainStat | undefined {
  const withValue = pours.filter((p) => p.buyAgain)
  if (withValue.length === 0) return undefined
  const avg = withValue.reduce((s, p) => s + buyAgainToValueScore(p.buyAgain), 0) / withValue.length
  return { rate: avg, consideredCount: withValue.length }
}

// ---------------------------------------------------------------------------
// Repeat-pour / loyalty signal
// ---------------------------------------------------------------------------

export interface LoyaltyStat {
  pouredBottleCount: number
  repeatBottleCount: number
  rate: number
  mostRepeated?: { bottle: Bottle; pourCount: number }
}

export function getLoyaltySignal(bottles: Bottle[], pours: Pour[]): LoyaltyStat | undefined {
  if (pours.length === 0) return undefined
  const countsByBottleId = new Map<string, number>()
  for (const pour of pours) {
    countsByBottleId.set(pour.bottleId, (countsByBottleId.get(pour.bottleId) ?? 0) + 1)
  }
  const pouredBottleCount = countsByBottleId.size
  if (pouredBottleCount === 0) return undefined
  const repeatBottleCount = [...countsByBottleId.values()].filter((c) => c > 1).length

  let bestId: string | undefined
  let bestCount = 0
  for (const [bottleId, count] of countsByBottleId) {
    if (count > bestCount) {
      bestCount = count
      bestId = bottleId
    }
  }
  const bestBottle = bestId ? bottles.find((b) => b.id === bestId) : undefined
  const mostRepeated = bestBottle && bestCount > 1 ? { bottle: bestBottle, pourCount: bestCount } : undefined

  return { pouredBottleCount, repeatBottleCount, rate: repeatBottleCount / pouredBottleCount, mostRepeated }
}

// ---------------------------------------------------------------------------
// Category/type affinity — frequency does not automatically equal preference
// ---------------------------------------------------------------------------

// Exported for reuse by palateProfile.ts's getCategoryScores, which applies
// this exact same eligibility rule but returns every eligible category
// ranked instead of just the single best one.
export const MIN_BUCKETS_FOR_COMPARISON = 2
export const MIN_POURS_PER_BUCKET = 2
// A style or proof range only counts as preferred when its average rating
// beats the average of everything else you've rated (in that dimension)
// by at least this many FIP points. Without it, a tie, or a 0.1-point
// edge, would be presented as a preference. Shared by Your Palate, Profile
// identity and AXE Insights, so they can never disagree.
export const PREFERENCE_MIN_MARGIN = 0.5

function averageOf(entries: { count: number; ratingSum: number }[]): number {
  const count = entries.reduce((s, e) => s + e.count, 0)
  return entries.reduce((s, e) => s + e.ratingSum, 0) / count
}

export interface CategoryAffinity {
  mode: 'rating-supported' | 'frequency-only'
  category: string
  pourCount: number
  averageRating?: number
  // Average rating across every other style (rating-supported mode only).
  othersAverage?: number
}

export function getCategoryAffinity(bottles: Bottle[], pours: Pour[]): CategoryAffinity | undefined {
  // Every pour counts toward "most poured"; only rated ones toward ratings.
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
  if (byCategory.size === 0) return undefined

  const eligible = [...byCategory.entries()].filter(([, v]) => v.count >= MIN_POURS_PER_BUCKET)
  if (eligible.length >= MIN_BUCKETS_FOR_COMPARISON) {
    const [category, stats] = eligible.reduce((best, cur) =>
      cur[1].ratingSum / cur[1].count > best[1].ratingSum / best[1].count ? cur : best,
    )
    const averageRating = round1(stats.ratingSum / stats.count)
    const othersAverage = round1(averageOf([...byCategory.entries()].filter(([c]) => c !== category).map(([, v]) => v)))
    // Without a real lead, fall through to the plain "most poured" fact.
    if (averageRating - othersAverage >= PREFERENCE_MIN_MARGIN) {
      return { mode: 'rating-supported', category, pourCount: stats.count, averageRating, othersAverage }
    }
  }

  const [category, stats] = [...byCategory.entries()].reduce((best, cur) => (cur[1].poured > best[1].poured ? cur : best))
  return { mode: 'frequency-only', category, pourCount: stats.poured }
}

// ---------------------------------------------------------------------------
// Proof affinity — only shown when comparatively supported (no frequency
// fallback: "most poured proof" isn't a meaningful enough fact on its own)
// ---------------------------------------------------------------------------

const PROOF_BUCKETS: { label: string; min: number; max: number }[] = [
  { label: 'Under 90 proof', min: -Infinity, max: 90 },
  { label: '90–100 proof', min: 90, max: 100 },
  { label: '100–110 proof', min: 100, max: 110 },
  { label: '110+ proof', min: 110, max: Infinity },
]

// Exported for reuse by palateMatch/scoring.ts, which needs to know which
// bucket a *candidate* bottle's proof falls into, not just the user's own
// winning bucket.
export function bucketForProof(proof: number): string {
  return PROOF_BUCKETS.find((b) => proof >= b.min && proof < b.max)?.label ?? PROOF_BUCKETS[PROOF_BUCKETS.length - 1]!.label
}

export interface ProofAffinity {
  bucketLabel: string
  averageRating: number
  pourCount: number
  // Average rating across pours in every other proof range.
  othersAverage: number
}

export function getProofAffinity(bottles: Bottle[], pours: Pour[]): ProofAffinity | undefined {
  const byBucket = new Map<string, { count: number; ratingSum: number }>()
  for (const pour of pours.filter(isRated)) {
    const proof = bottles.find((b) => b.id === pour.bottleId)?.proof
    if (typeof proof !== 'number') continue
    const bucket = bucketForProof(proof)
    const entry = byBucket.get(bucket) ?? { count: 0, ratingSum: 0 }
    entry.count += 1
    entry.ratingSum += pour.rating
    byBucket.set(bucket, entry)
  }

  const eligible = [...byBucket.entries()].filter(([, v]) => v.count >= MIN_POURS_PER_BUCKET)
  if (eligible.length < MIN_BUCKETS_FOR_COMPARISON) return undefined

  const [bucketLabel, stats] = eligible.reduce((best, cur) =>
    cur[1].ratingSum / cur[1].count > best[1].ratingSum / best[1].count ? cur : best,
  )
  const averageRating = round1(stats.ratingSum / stats.count)
  const othersAverage = round1(averageOf([...byBucket.entries()].filter(([b]) => b !== bucketLabel).map(([, v]) => v)))
  if (averageRating - othersAverage < PREFERENCE_MIN_MARGIN) return undefined
  return { bucketLabel, averageRating, pourCount: stats.count, othersAverage }
}

// ---------------------------------------------------------------------------
// Most common occasion — verbatim, no invented taxonomy
// ---------------------------------------------------------------------------

const MIN_OCCASION_COUNT = 2

export interface OccasionStat {
  occasion: string
  count: number
}

export function getTopOccasion(pours: Pour[]): OccasionStat | undefined {
  const counts = new Map<string, { display: string; count: number }>()
  for (const pour of pours) {
    const occasion = pour.occasion?.trim()
    if (!occasion) continue
    const key = occasion.toLowerCase()
    const entry = counts.get(key) ?? { display: occasion, count: 0 }
    entry.count += 1
    counts.set(key, entry)
  }
  if (counts.size === 0) return undefined
  const best = [...counts.values()].sort((a, b) => b.count - a.count)[0]
  if (!best || best.count < MIN_OCCASION_COUNT) return undefined
  return { occasion: best.display, count: best.count }
}

// ---------------------------------------------------------------------------
// Palate evolution — oldest 3 vs newest 3, only past a minimum total, never
// forced when the change is noise
// ---------------------------------------------------------------------------

const EVOLUTION_MIN_TOTAL_POURS = 6
const EVOLUTION_SAMPLE_SIZE = 3
const EVOLUTION_NOISE_THRESHOLD = 0.5 // FIP points

export interface EvolutionInsight {
  kind: 'improved' | 'declined' | 'steady'
  oldAverage: number
  newAverage: number
  delta: number
}

export function getPalateEvolution(allPours: Pour[]): EvolutionInsight | undefined {
  const pours = allPours.filter(isRated)
  if (pours.length < EVOLUTION_MIN_TOTAL_POURS) return undefined
  const sorted = [...pours].sort((a, b) => a.date.localeCompare(b.date))
  const oldest = sorted.slice(0, EVOLUTION_SAMPLE_SIZE)
  const newest = sorted.slice(-EVOLUTION_SAMPLE_SIZE)
  const oldAverage = round1(oldest.reduce((s, p) => s + p.rating, 0) / oldest.length)
  const newAverage = round1(newest.reduce((s, p) => s + p.rating, 0) / newest.length)
  const delta = round1(newAverage - oldAverage)
  const kind = Math.abs(delta) < EVOLUTION_NOISE_THRESHOLD ? 'steady' : delta > 0 ? 'improved' : 'declined'
  return { kind, oldAverage, newAverage, delta }
}

// ---------------------------------------------------------------------------
// Proof evolution — same oldest-N vs newest-N shape as score evolution, but
// tracking the proof of the bottles behind those pours instead of the score.
// ---------------------------------------------------------------------------

const PROOF_NOISE_THRESHOLD = 3 // proof points

export interface ProofEvolutionInsight {
  kind: 'higher' | 'lower' | 'steady'
  oldAverage: number
  newAverage: number
  delta: number
}

export function getProofEvolution(bottles: Bottle[], pours: Pour[]): ProofEvolutionInsight | undefined {
  const withProof = pours
    .map((p) => ({ date: p.date, proof: bottles.find((b) => b.id === p.bottleId)?.proof }))
    .filter((x): x is { date: string; proof: number } => typeof x.proof === 'number')
  if (withProof.length < EVOLUTION_MIN_TOTAL_POURS) return undefined

  const sorted = [...withProof].sort((a, b) => a.date.localeCompare(b.date))
  const oldest = sorted.slice(0, EVOLUTION_SAMPLE_SIZE)
  const newest = sorted.slice(-EVOLUTION_SAMPLE_SIZE)
  const oldAverage = round1(oldest.reduce((s, x) => s + x.proof, 0) / oldest.length)
  const newAverage = round1(newest.reduce((s, x) => s + x.proof, 0) / newest.length)
  const delta = round1(newAverage - oldAverage)
  const kind = Math.abs(delta) < PROOF_NOISE_THRESHOLD ? 'steady' : delta > 0 ? 'higher' : 'lower'
  return { kind, oldAverage, newAverage, delta }
}

// ---------------------------------------------------------------------------
// What counts as a high rating. Flavor counts and preferences built on it
// live in flavorStats.ts.
// ---------------------------------------------------------------------------

// Shared with palateMatch/scoring.ts, which applies the same definition when
// comparing a candidate bottle against the user's own best pours.
export const TOP_RATED_THRESHOLD = 8.0 // Working Fire and above, see features/fip/tiers.ts
export const TOP_RATED_MIN_POURS = 3
