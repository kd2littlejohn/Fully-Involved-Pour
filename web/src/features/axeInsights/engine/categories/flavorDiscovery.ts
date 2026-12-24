import { pourFlavorLabels } from '../../../flavorRadar/flavorCategories'
import { FLAVOR_COMPARE_MIN_POURS, FLAVOR_MIN_BOTTLES, getFlavorStats, preferredFlavors, type FlavorStat, type FlavorStats } from '../../../yourPalate/flavorStats'
import { TOP_RATED_MIN_POURS } from '../../../yourPalate/selectors'
import { CATEGORY_WEIGHT, CONFIDENCE_WEIGHT } from '../config'
import { confidenceForSample, uniq, type NormalizedInput } from '../normalize'
import type { InsightCandidate, InsightFact } from '../types'

// Category B — Flavor Discovery. Every number comes from getFlavorStats, the
// same result AXE and Your Palate use. Two kinds, never mixed:
//   flavor-preference: clearly more common in 8.0+ pours than in lower ones.
//   top-rated-flavors: what turns up in 8.0+ bottles. A count, not a liking:
//     a flavor in every pour you log is also in every pour you love.

const MAX_TAGS = 3

function listPhrase(items: string[]): string {
  if (items.length <= 1) return items[0] ?? ''
  if (items.length === 2) return `${items[0]} and ${items[1]}`
  return `${items.slice(0, -1).join(', ')}, and ${items[items.length - 1]}`
}

const pourWord = (n: number) => (n === 1 ? 'pour' : 'pours')

export function flavorDiscoveryCandidates(input: NormalizedInput): InsightCandidate[] {
  const stats = getFlavorStats(input.pours)
  const preferred = preferredFlavors(stats, MAX_TAGS)
  if (preferred.length > 0) return [preferenceCandidate(input, stats, preferred)]

  if (stats.highPours < TOP_RATED_MIN_POURS) return []
  const common = stats.flavors.filter((f) => f.highBottles >= FLAVOR_MIN_BOTTLES).slice(0, MAX_TAGS)
  return common.length > 0 ? [commonCandidate(input, stats, common)] : []
}

function shared(input: NormalizedInput, stats: FlavorStats, tags: string[]) {
  const supporting = input.pours.filter((p) => {
    if (p.rating < stats.threshold) return false
    const labels = pourFlavorLabels(p)
    return tags.some((t) => labels.has(t))
  })
  const thresholdFact: InsightFact = { key: 'ratingThreshold', label: 'High-rated threshold', value: stats.threshold, unit: 'points' }
  return {
    thresholdFact,
    base: {
      category: 'flavor-discovery' as const,
      evidence: { pourIds: supporting.map((p) => p.id), bottleIds: uniq(supporting.map((p) => p.bottleId)), roomIds: [] },
      subjectBottleIds: [],
      actions: [{ id: 'open-palate' as const, label: 'Explore Your Palate' }],
    },
    from: supporting[0]?.date,
    to: supporting[supporting.length - 1]?.date,
  }
}

function preferenceCandidate(input: NormalizedInput, stats: FlavorStats, flavors: FlavorStat[]): InsightCandidate {
  const names = flavors.map((f) => f.tag)
  const { base, thresholdFact, from, to } = shared(input, stats, names)
  // The thinner side decides how sure this is.
  const confidence = confidenceForSample(Math.min(stats.highPours, stats.lowPours))
  const cut = stats.threshold.toFixed(1)
  const line = (f: FlavorStat) =>
    `${f.tag} is in ${f.highPours} of your ${stats.highPours} pours rated ${cut} or higher, and ${f.lowPours} of the ${stats.lowPours} rated lower.`
  return {
    ...base,
    id: `flavor-discovery:flavor-preference:${names.join('|').toLowerCase()}`,
    kind: 'flavor-preference',
    facts: [
      thresholdFact,
      { key: 'highPours', label: `Pours rated ${cut}+ with flavor notes`, value: stats.highPours, unit: 'pours' },
      { key: 'lowPours', label: `Pours rated below ${cut} with flavor notes`, value: stats.lowPours, unit: 'pours' },
      ...flavors.flatMap((f, i): InsightFact[] => [
        { key: `flavor${i + 1}`, label: `Flavor ${i + 1}`, value: f.tag },
        { key: `flavor${i + 1}HighPours`, label: `${f.tag}, pours rated ${cut}+`, value: f.highPours, unit: 'pours' },
        { key: `flavor${i + 1}LowPours`, label: `${f.tag}, pours rated below ${cut}`, value: f.lowPours, unit: 'pours' },
      ]),
    ],
    sampleSize: stats.highPours + stats.lowPours,
    confidence,
    window: { from, to, label: `your pours rated ${cut} or higher, compared with the rest` },
    copy: {
      headline:
        confidence === 'established'
          ? `${listPhrase(names)} ${names.length === 1 ? 'stands' : 'stand'} out in the pours you rate highest.`
          : `${listPhrase(names)} may be part of what you love.`,
      body: line(flavors[0]!),
      expanded: flavors.length > 1 ? flavors.slice(1).map(line).join(' ') : undefined,
    },
    priority: CATEGORY_WEIGHT['flavor-discovery'] + CONFIDENCE_WEIGHT[confidence],
  }
}

function commonCandidate(input: NormalizedInput, stats: FlavorStats, flavors: FlavorStat[]): InsightCandidate {
  const names = flavors.map((f) => f.tag)
  const { base, thresholdFact, from, to } = shared(input, stats, names)
  const cut = stats.threshold.toFixed(1)
  // One count per flavor: they are rarely the same.
  const counts = flavors.map((f, i) => `${f.tag} ${i === 0 ? 'is in' : 'in'} ${f.highBottles}`)
  return {
    ...base,
    id: `flavor-discovery:top-rated-flavors:${names.join('|').toLowerCase()}`,
    kind: 'top-rated-flavors',
    facts: [
      { key: 'topBottles', label: `Bottles you've rated ${cut}+ with flavor notes`, value: stats.highBottles, unit: 'bottles' },
      thresholdFact,
      ...flavors.flatMap((f, i): InsightFact[] => [
        { key: `flavor${i + 1}`, label: `Flavor ${i + 1}`, value: f.tag },
        { key: `flavor${i + 1}Bottles`, label: `Bottles rated ${cut}+ with ${f.tag}`, value: f.highBottles, unit: 'bottles' },
      ]),
      { key: 'highPours', label: `Pours rated ${cut}+ with flavor notes`, value: stats.highPours, unit: 'pours' },
      { key: 'lowPours', label: `Pours rated below ${cut} with flavor notes`, value: stats.lowPours, unit: 'pours' },
      { key: 'comparisonMinimum', label: 'Pours needed on each side to compare', value: FLAVOR_COMPARE_MIN_POURS, unit: 'pours' },
    ],
    sampleSize: stats.highBottles,
    confidence: 'descriptive',
    window: { from, to, label: `your pours rated ${cut} or higher` },
    copy: {
      headline: `${listPhrase(names)} ${names.length === 1 ? 'comes' : 'come'} up most in the bottles you rate highest.`,
      body: `Of the ${stats.highBottles} bottles you've rated ${cut} or higher with flavor notes, ${listPhrase(counts)}.`,
      expanded: stats.enoughToCompare
        ? `Your pours rated below ${cut} don't show a clear difference, so this is what you taste often, not a proven preference.`
        : `Telling a preference from a habit takes at least ${FLAVOR_COMPARE_MIN_POURS} pours with flavor notes on each side of ${cut}. You have ${stats.highPours} ${pourWord(stats.highPours)} at ${cut} or higher and ${stats.lowPours} below.`,
    },
    priority: CATEGORY_WEIGHT['flavor-discovery'] + CONFIDENCE_WEIGHT.descriptive,
  }
}
