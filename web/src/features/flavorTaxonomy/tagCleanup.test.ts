import { describe, expect, it } from 'vitest'
import type { Bottle, Pour } from '../../data/types'
import { applyTagChanges, planTagCleanup, reverseTagChanges } from './tagCleanup'

const bottles = [{ id: 'hh', name: 'Heaven Hill Double Mash', status: 'open' }] as Bottle[]
const pour = (id: string, date: string, palateFlavors: string[], extra: object = {}): Pour => ({
  id, bottleId: 'hh', date, rating: 8.2, notes: 'keep me',
  fip: { nose: 2, palate: 3, finish: 1.5, complexity: 0.75, value: 0.75, total: 8.2, noseAromas: ['Oak'], palateFlavors, ...extra },
})
const messy = pour('p1', '2026-11-08', ['Brown Sugar', 'Vanilla', 'brown sugar', 'vanilla'])
const tidy = pour('p2', '2026-11-09', ['Cherry'], { finishTags: ['Long'] })
const legacy = { id: 'p3', bottleId: 'gone', date: '2020-01-01', rating: 9 } as Pour

describe('flavor tag cleanup', () => {
  it('plans only the pours that need it, without editing anything', () => {
    const pours = [messy, tidy, legacy]
    const snapshot = structuredClone(pours)
    expect(planTagCleanup(pours, bottles)).toEqual([
      {
        pourId: 'p1', bottleName: 'Heaven Hill Double Mash', date: '2026-11-08',
        changes: [{ pourId: 'p1', field: 'palateFlavors', before: ['Brown Sugar', 'Vanilla', 'brown sugar', 'vanilla'], after: ['Brown Sugar', 'Vanilla'] }],
      },
    ])
    expect(pours).toEqual(snapshot)
  })

  it('changes only the planned tag lists, and Undo restores the original exactly', () => {
    const pours = [messy, tidy, legacy]
    const changes = planTagCleanup(pours, bottles).flatMap((p) => p.changes)
    const done = applyTagChanges(pours, changes)
    expect(done).toMatchObject({ applied: 1, skipped: 0 })
    expect(done.pours[0]).toEqual({ ...messy, fip: { ...messy.fip, palateFlavors: ['Brown Sugar', 'Vanilla'] } })
    expect(done.pours[1]).toBe(tidy)
    expect(planTagCleanup(done.pours, bottles)).toEqual([])
    expect(applyTagChanges(done.pours, reverseTagChanges(changes)).pours).toEqual(pours)
  })

  it('leaves alone a list edited since the preview, and a deleted pour', () => {
    const changes = planTagCleanup([messy], bottles).flatMap((p) => p.changes)
    const edited = pour('p1', '2026-11-08', ['Honey'])
    expect(applyTagChanges([edited], changes)).toEqual({ pours: [edited], applied: 0, skipped: 1 })
    expect(applyTagChanges([], changes)).toEqual({ pours: [], applied: 0, skipped: 1 })
  })
})
