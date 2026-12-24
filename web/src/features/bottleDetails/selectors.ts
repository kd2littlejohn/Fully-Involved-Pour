import type { Bottle, FillLevel, Memory, Pour } from '../../data/types'
import { resolveDistillery } from '../../data/distillery/search'
import { localIsoDate } from '../../data/localDate'
import { formatRating, isRated, ratingOf } from '../fip/rating'

// Re-exported for existing callers; see data/localDate.ts.
export { parseLocalDate } from '../../data/localDate'

export function mashBillSummary(bottle: Bottle): string | undefined {
  const parts: string[] = []
  if (bottle.mashBillCorn) parts.push(`${bottle.mashBillCorn}% Corn`)
  if (bottle.mashBillRyeWheat) parts.push(`${bottle.mashBillRyeWheat}% Rye/Wheat`)
  if (bottle.mashBillMalted) parts.push(`${bottle.mashBillMalted}% Malted Barley`)
  return parts.length > 0 ? parts.join(' / ') : undefined
}

export function getPoursForBottle(pours: Pour[], bottleId: string): Pour[] {
  return pours.filter((p) => p.bottleId === bottleId).sort((a, b) => b.date.localeCompare(a.date))
}

// The most recent rating. A later pour without one doesn't erase it.
export function getCurrentScore(bottle: Bottle, pours: Pour[]): number | undefined {
  return getPoursForBottle(pours, bottle.id).find(isRated)?.rating ?? bottle.rating
}

// The date behind the score getCurrentScore returns — undefined when that
// score came from bottle.rating (a manually-set bottle-level score) rather
// than an actual pour, since there's no real "when" to show for that case.
export function currentScoreDate(bottle: Bottle, pours: Pour[]): string | undefined {
  return getPoursForBottle(pours, bottle.id).find(isRated)?.date
}

export interface PourHistorySummary {
  firstPouredDate?: string
  lastPouredDate?: string
  pourCount: number
}

// Compact "how much history do I have with this bottle" facts for the Your
// Take card — deliberately just the three raw numbers/dates, not the fuller
// narrative BottleStorySummary builds for the Journey tab.
export function pourHistorySummary(bottle: Bottle, pours: Pour[]): PourHistorySummary {
  const bottlePours = getPoursForBottle(pours, bottle.id)
  if (bottlePours.length === 0) return { pourCount: 0 }
  const chronological = [...bottlePours].sort((a, b) => a.date.localeCompare(b.date))
  return {
    firstPouredDate: chronological[0]!.date,
    lastPouredDate: chronological[chronological.length - 1]!.date,
    pourCount: bottlePours.length,
  }
}

const FILL_LEVEL_PERCENT: Record<FillLevel, number> = {
  full: 100,
  'three-quarter': 75,
  half: 50,
  quarter: 25,
  empty: 0,
}

// A direct, non-fabricated transform of the fillLevel the user already
// picked — never a fine-grained guess, just the enum's own natural percentage.
export function fillLevelPercent(bottle: Bottle): number | undefined {
  return bottle.fillLevel ? FILL_LEVEL_PERCENT[bottle.fillLevel] : undefined
}

// City-level location for the hero ("Frankfort, Kentucky") — resolved only
// against the app's own verified static distillery database, never guessed;
// falls back to the bottle's own (broader, user-entered) region rather than
// showing nothing when the distillery isn't in that database yet.
export function distilleryLocation(bottle: Bottle): string | undefined {
  const resolved = resolveDistillery(bottle.distillery)
  if (resolved) {
    const parts = [resolved.city, resolved.stateProvince].filter(Boolean)
    if (parts.length > 0) return parts.join(', ')
  }
  return bottle.region
}

const PROGRESSION_FULL_LIMIT = 6

// A single calm line, never a chart. Below 2 pours there's nothing to show
// progression of. Up to 6 pours shows every real value; beyond that, only
// the first and last real values (never interpolated) to keep it one line.
export function buildRatingProgression(bottlePours: Pour[]): string | undefined {
  const rated = bottlePours.filter(isRated)
  if (rated.length < 2) return undefined
  const chronological = [...rated].sort((a, b) => a.date.localeCompare(b.date))
  const ratings = chronological.map((p) => p.rating.toFixed(1))
  if (ratings.length <= PROGRESSION_FULL_LIMIT) return ratings.join(' → ')
  return `${ratings[0]} → … → ${ratings[ratings.length - 1]}`
}

export interface ScoreEvolutionPoint {
  label: string
  score: number
  date: string
}

export interface ScoreEvolution {
  points: ScoreEvolutionPoint[]
  // true once points have been trimmed to first/last only — same "keep it
  // one line, never fabricate the middle" discipline as buildRatingProgression.
  truncated: boolean
}

// Same "shown when enough data exists" gate as buildRatingProgression: a
// single pour has no evolution to show yet. The first real pour is always
// "Neck Pour" (the freshly-opened top of the bottle); the last pour on a
// finished bottle is "Bottle Kill" — both real whiskey-community terms, not
// invented labels. Everything between is just numbered.
export function buildScoreEvolution(bottle: Bottle, pours: Pour[]): ScoreEvolution | undefined {
  const chronological = [...getPoursForBottle(pours, bottle.id)].sort((a, b) => a.date.localeCompare(b.date))

  // Labels come from the pour's place among all pours; unrated ones then
  // drop out, since they have no score to plot.
  const points: ScoreEvolutionPoint[] = chronological.flatMap((pour, index) => {
    const isLast = index === chronological.length - 1
    let label: string
    if (index === 0) label = 'Neck Pour'
    else if (isLast && bottle.status === 'finished') label = 'Bottle Kill'
    else label = `Pour ${index + 1}`
    const score = ratingOf(pour)
    return score === undefined ? [] : [{ label, score, date: pour.date }]
  })
  if (points.length < 2) return undefined

  if (points.length <= PROGRESSION_FULL_LIMIT) return { points, truncated: false }
  return { points: [points[0]!, points[points.length - 1]!], truncated: true }
}

export interface FinishedDateInfo {
  date: string
  // true when this date is a best-effort derivation (last pour / opened /
  // added), not a value the user actually entered — see the fallback chain
  // below. Stays true until the user deliberately edits and saves a real
  // finishedDate; never auto-written back to the bottle.
  inferred: boolean
}

// Fallback order, display-only, never persisted: bottle.finishedDate (real,
// user-entered) -> latest real pour date (closest real signal to "when did
// this bottle actually run out") -> openedDate -> createdAt. Only meaningful
// once the bottle is actually finished.
export function getFinishedDate(bottle: Bottle, pours: Pour[]): FinishedDateInfo | undefined {
  if (bottle.status !== 'finished') return undefined
  if (bottle.finishedDate) return { date: bottle.finishedDate, inferred: false }

  const latestPour = getPoursForBottle(pours, bottle.id)[0]
  if (latestPour) return { date: latestPour.date, inferred: true }
  if (bottle.openedDate) return { date: bottle.openedDate, inferred: true }
  if (bottle.createdAt) return { date: localIsoDate(bottle.createdAt), inferred: true }
  return undefined
}

export function getMemoriesForBottle(memories: Memory[], bottleId: string): Memory[] {
  return memories.filter((m) => m.bottleId === bottleId).sort((a, b) => a.date.localeCompare(b.date))
}

export type BottleStoryMilestone = 'First Pour' | 'Highest Rated' | 'Most Recent' | 'Shared Pour'

export interface BottleStoryEvent {
  id: string
  date: string
  label: string
  detail?: string
  pourId?: string
  bottleId?: string
  memoryId?: string
  photoUrl?: string
  tags?: BottleStoryMilestone[]
  inferredDate?: boolean
}

export interface BottleStory {
  events: BottleStoryEvent[]
  totalPourCount: number
  // true once routine pours have been curated out of `events` — the full
  // record is never hidden, just not repeated here (see Pour Stories tab).
  curated: boolean
}

// A pour keeps at most one "position in history" tag (First Pour beats
// Highest Rated beats Most Recent) so a single pour is never labeled twice
// for the same fact — e.g. a bottle's only pour is just "First Pour", never
// also "Highest Rated" and "Most Recent". Ties on Highest Rated resolve to
// the earliest occurrence. "Shared Pour" is a separate, independent fact
// (who was there, not when) so it can still appear alongside a positional
// tag without that being "stacking."
const LONG_HISTORY_POUR_THRESHOLD = 6

export function buildBottleStoryEvents(bottle: Bottle, pours: Pour[], memories: Memory[]): BottleStory {
  const chronological = [...getPoursForBottle(pours, bottle.id)].sort((a, b) => a.date.localeCompare(b.date))

  const firstId = chronological[0]?.id
  const mostRecentId = chronological[chronological.length - 1]?.id
  let highestId: string | undefined
  let highestRating = -Infinity
  for (const pour of chronological) {
    const rating = ratingOf(pour)
    if (rating !== undefined && rating > highestRating) {
      highestRating = rating
      highestId = pour.id
    }
  }

  const curated = chronological.length > LONG_HISTORY_POUR_THRESHOLD
  const events: BottleStoryEvent[] = []

  // createdAt is the exact instant the bottle was added; the timeline shows
  // and orders calendar days, so it becomes the viewer's local day here
  // (a UTC ISO string would sort an evening addition after the next day's
  // opening and pours).
  if (bottle.createdAt) {
    events.push({ id: 'added', date: localIsoDate(bottle.createdAt), label: 'Added to your bar' })
  }
  if (bottle.openedDate) {
    events.push({ id: 'opened', date: bottle.openedDate, label: 'Opened' })
  }

  for (const pour of chronological) {
    const tags: BottleStoryMilestone[] = []
    if (pour.id === firstId) tags.push('First Pour')
    else if (pour.id === highestId) tags.push('Highest Rated')
    else if (pour.id === mostRecentId) tags.push('Most Recent')

    // Curated (>6 pours) view keeps only pours that earned a positional
    // milestone — everything else stays in the Pour Stories tab, not hidden,
    // just not repeated here.
    if (curated && tags.length === 0) continue

    if (pour.companion?.trim()) tags.push('Shared Pour')

    events.push({
      id: `pour-${pour.id}`,
      date: pour.date,
      label: `Pour — ${formatRating(ratingOf(pour))}`,
      detail: pour.memory?.trim() || pour.notes?.trim() || undefined,
      pourId: pour.id,
      bottleId: bottle.id,
      // The richer wizard-captured memory photo takes priority over Quick
      // Pour's simpler photoUrl when both somehow exist — same preference
      // order as PourStoryCard.
      photoUrl: pour.memoryPhoto?.url ?? pour.photoUrl,
      tags: tags.length > 0 ? tags : undefined,
    })
  }

  for (const memory of getMemoriesForBottle(memories, bottle.id)) {
    events.push({
      id: `memory-${memory.id}`,
      date: memory.date,
      label: memory.title,
      detail: memory.story,
      memoryId: memory.id,
      photoUrl: memory.photoUrl,
    })
  }

  const finished = getFinishedDate(bottle, pours)
  if (finished) {
    events.push({ id: 'finished', date: finished.date, label: 'Bottle Finished', inferredDate: finished.inferred })
  }

  events.sort((a, b) => a.date.localeCompare(b.date))

  return { events, totalPourCount: chronological.length, curated }
}

// ABV derived from proof (US proof is exactly 2x ABV), kept to the precision
// the proof itself carries: 90 -> "45%", 101 -> "50.5%", 126.5 -> "63.25%".
// Never rounded to a whole number, and undefined when no proof is recorded.
export function abvFromProof(proof: number | undefined): string | undefined {
  if (typeof proof !== 'number' || !Number.isFinite(proof) || proof <= 0) return undefined
  return `${Number((proof / 2).toFixed(2))}%`
}
