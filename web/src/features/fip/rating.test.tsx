import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import type { Bottle, FipBreakdown, Pour } from '../../data/types'
import { ScoreRing } from '../../components/ui/ScoreRing'
import { FipScoreBadge } from '../../components/ui/FipScoreBadge'
import { buildBottleTastingSummary } from '../../data/bottleTastingSummary'
import { bottleRediscoveryCandidates, collectionDiscoveryCandidates } from '../axeInsights/engine/categories/collection'
import { normalizeInput } from '../axeInsights/engine/normalize'
import { buildBottleStoryEvents, buildScoreEvolution, currentScoreDate, getCurrentScore } from '../bottleDetails/selectors'
import { BottleStorySummary } from '../bottleDetails/BottleStorySummary'
import { getJournalTimeline } from '../journal/selectors'
import { getFlavorStats } from '../yourPalate/flavorStats'
import { getCategoryAffinity, getPalateStats, getProofAffinity } from '../yourPalate/selectors'
import { isRated, ratingOf, scoreFrom } from './rating'

const bottle: Bottle = { id: 'b', name: 'Fiddler', status: 'open', type: 'Bourbon', proof: 100 }
const zeros = { nose: 0, palate: 0, finish: 0, complexity: 0, value: 0 }
const fip = (extra: Partial<FipBreakdown> = {}): FipBreakdown => ({ nose: 2, palate: 3, finish: 1.5, complexity: 1, value: 1, noseAromas: [], palateFlavors: ['Oak'], ...extra })
const rated = (id: string, date: string, rating = 8.5, extra: Partial<Pour> = {}): Pour => ({ id, bottleId: 'b', date, rating, fip: fip({ total: rating }), ...extra })
const unrated = (id: string, date: string, extra: Partial<Pour> = {}): Pour => ({ id, bottleId: 'b', date, fip: fip(zeros), ...extra })

describe('what counts as rated', () => {
  it('needs a slider set; Buy Again alone is not a score', () => {
    expect(scoreFrom(zeros)).toBeUndefined()
    expect(scoreFrom({ ...zeros, value: 1 })).toBeUndefined()
    expect(scoreFrom({ ...zeros, nose: 2, value: 1 })).toBe(3)
  })

  it('reads older unscored pours as not rated', () => {
    expect(ratingOf(unrated('p', '2026-12-24', { rating: 0 }))).toBeUndefined()
    expect(ratingOf({ rating: 1, fip: fip({ ...zeros, value: 1 }) })).toBeUndefined()
  })

  it('keeps real ratings, including pours with no breakdown or only an overall score', () => {
    expect(ratingOf({ rating: 4 })).toBe(4)
    expect(ratingOf({ rating: 8, fip: fip(zeros) })).toBe(8)
    expect(isRated(rated('p', '2026-12-24', 0.5))).toBe(true)
  })
})

describe('an unrated pour stays out of averages and preferences', () => {
  const scored = [rated('1', '2026-01-01', 8), rated('2', '2026-02-01', 9)]
  // Both ways one can be stored.
  for (const [how, extra] of [['no rating', {}], ['an older 0', { rating: 0 }]] as const) {
    const pours = [...scored, unrated('3', '2026-03-01', extra)]
    it(`stored as ${how}`, () => {
      expect(getPalateStats(pours)).toMatchObject({ pourCount: 3, averageScore: 8.5, averageComponents: { nose: 2, palate: 3 } })
      expect(getFlavorStats(pours)).toEqual(getFlavorStats(scored))
      expect(getProofAffinity([bottle], pours)).toEqual(getProofAffinity([bottle], scored))
      expect(buildBottleTastingSummary(bottle, pours)).toMatchObject({ score: 9, averageScore: 8.5, pourCount: 3 })
    })
    it(`the bottle keeps its last real score (${how})`, () => {
      expect(getCurrentScore(bottle, pours)).toBe(9)
      expect(currentScoreDate(bottle, pours)).toBe('2026-02-01')
    })
  }

  it('still counts as a pour, and as most poured', () => {
    expect(getCategoryAffinity([bottle], [unrated('1', '2026-01-01')])).toEqual({ mode: 'frequency-only', category: 'Bourbon', pourCount: 1 })
  })

  it('has no average when nothing is rated', () => {
    expect(getPalateStats([unrated('1', '2026-01-01')])).toMatchObject({ pourCount: 1, averageScore: undefined })
    expect(getCurrentScore(bottle, [unrated('1', '2026-01-01')])).toBeUndefined()
  })
})

describe('AXE insights', () => {
  const input = (pours: Pour[], bottles = [bottle]) => normalizeInput({ bottles, pours, today: '2026-12-24' } as Parameters<typeof normalizeInput>[0])

  it('does not call a bottle neglected after an unrated pour', () => {
    const old = [rated('1', '2026-01-01', 9)]
    expect(bottleRediscoveryCandidates(input(old))).toHaveLength(1)
    expect(bottleRediscoveryCandidates(input([...old, unrated('2', '2026-12-20')]))).toHaveLength(0)
  })

  it('does not call a bottle untried after an unrated pour', () => {
    const rye: Bottle = { id: 'r', name: 'Rye', status: 'open', type: 'Rye', proof: 100 }
    const sealed: Bottle = { ...bottle, id: 's', status: 'sealed' }
    const pours = [1, 2, 3, 4, 5].flatMap((n) => [rated(`b${n}`, `2026-01-0${n}`, 9), rated(`r${n}`, `2026-01-0${n}`, 7, { bottleId: 'r' })])
    const bottles = [bottle, rye, sealed]
    expect(collectionDiscoveryCandidates(input(pours, bottles))).toHaveLength(1)
    expect(collectionDiscoveryCandidates(input([...pours, unrated('x', '2026-12-01', { bottleId: 's' })], bottles))).toHaveLength(0)
  })
})

describe('how it looks', () => {
  it('says Not rated instead of 0.0', () => {
    render(<><FipScoreBadge score={undefined} /><ScoreRing score={undefined} /></>)
    expect(screen.getByText('Not rated')).toBeInTheDocument()
    expect(screen.queryByText('0.0')).not.toBeInTheDocument()
  })

  it('stays in the journal and the bottle story', () => {
    const pours = [unrated('1', '2026-01-01'), rated('2', '2026-02-01', 8), rated('3', '2026-03-01', 9)]
    expect(getJournalTimeline([bottle], pours)[2]!.label).toBe('Fiddler — Not rated')
    expect(buildBottleStoryEvents(bottle, pours, []).events[0]!.label).toBe('Pour — Not rated')
    // The first pour wasn't rated, so the second isn't called the Neck Pour.
    expect(buildScoreEvolution(bottle, pours)!.points.map((p) => p.label)).toEqual(['Pour 2', 'Pour 3'])
  })

  it('summarizes a bottle with no rated pours', () => {
    render(<BottleStorySummary bottle={bottle} pours={[unrated('1', '2026-01-01')]} />)
    expect(screen.getByText('Not rated')).toBeInTheDocument()
  })
})
