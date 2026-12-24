import type { FipBreakdown, Pour } from '../../data/types'
import { computeFipTotal, type FipComponentScores } from './scoring'

export const NOT_RATED = 'Not rated'

export type RatedPour = Pour & { rating: number }

type Sliders = Pick<FipBreakdown, 'nose' | 'palate' | 'finish' | 'complexity'>

// The four things you judge. Buy Again alone isn't a score.
function untouched(scores: Sliders): boolean {
  return !(scores.nose > 0 || scores.palate > 0 || scores.finish > 0 || scores.complexity > 0)
}

// The score to save, or undefined when nothing was scored.
export function scoreFrom(scores: FipComponentScores): number | undefined {
  return untouched(scores) ? undefined : computeFipTotal(scores)
}

// The one way to read a pour's rating; undefined means "not rated", never 0.
// Before pours could be unrated, an unscored one was saved as 0, or as just
// its Buy Again points. Those read as not rated without being rewritten.
export function ratingOf(pour: Pick<Pour, 'rating'> & { fip?: FipBreakdown }): number | undefined {
  const { rating, fip } = pour
  if (typeof rating !== 'number' || !Number.isFinite(rating) || rating <= 0) return undefined
  if (fip && untouched(fip) && rating === fip.value) return undefined
  return rating
}

export function isRated(pour: Pour): pour is RatedPour {
  return ratingOf(pour) !== undefined
}

export function formatRating(rating: number | undefined): string {
  return rating === undefined ? NOT_RATED : rating.toFixed(1)
}
