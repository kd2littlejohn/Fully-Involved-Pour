import { localIsoDate, parseLocalDate, todayLocalIsoDate } from '../../data/localDate'
import type { Bottle, Pour } from '../../data/types'
import { getCurrentScore } from '../bottleDetails/selectors'

export function getWishlistBottles(bottles: Bottle[]): Bottle[] {
  return [...bottles]
    .filter((b) => b.status === 'wishlist')
    .sort((a, b) => (a.priority ?? Infinity) - (b.priority ?? Infinity) || (b.createdAt ?? 0) - (a.createdAt ?? 0))
}

export interface RatedBottle {
  bottle: Bottle
  score: number
}

export function getTopRatedBottles(bottles: Bottle[], pours: Pour[], limit = 6): RatedBottle[] {
  return bottles
    .map((bottle) => ({ bottle, score: getCurrentScore(bottle, pours) }))
    .filter((entry): entry is RatedBottle => typeof entry.score === 'number')
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
}

export interface DistilleryStat {
  name: string
  count: number
}

export function getDistilleryStats(bottles: Bottle[]): DistilleryStat[] {
  const counts = new Map<string, number>()
  for (const bottle of bottles) {
    const raw = bottle.distillery?.trim()
    if (!raw) continue
    // Only these explicit short names from the US distillery seed. Never
    // strip "Distillery" globally or group brands by their parent company.
    const name = /^buffalo trace( distillery)?$/i.test(raw) ? 'Buffalo Trace'
      : /^heaven hill( distillery)?$/i.test(raw) ? 'Heaven Hill' : raw
    counts.set(name, (counts.get(name) ?? 0) + 1)
  }
  return [...counts.entries()].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))
}

export function recentPours(bottles: Bottle[], pours: Pour[], today = todayLocalIsoDate()) {
  const start = parseLocalDate(today)
  start.setDate(start.getDate() - 29)
  const from = localIsoDate(start)
  const counts = new Map<string, number>()
  const seen = new Set<string>()
  for (const pour of pours) {
    if (!pour.date || pour.date < from || pour.date > today || seen.has(pour.id) ||
        localIsoDate(parseLocalDate(pour.date)) !== pour.date) continue
    seen.add(pour.id)
    counts.set(pour.bottleId, (counts.get(pour.bottleId) ?? 0) + 1)
  }
  return bottles.map(bottle => ({ bottle, count: counts.get(bottle.id) ?? 0 }))
    .filter(row => row.count > 0)
    .sort((a, b) => b.count - a.count || a.bottle.name.localeCompare(b.bottle.name)).slice(0, 5)
}
