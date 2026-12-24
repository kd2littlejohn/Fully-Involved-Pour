import { describe, expect, it } from 'vitest'
import type { Pour } from '../../data/types'
import { getFlavorStats, preferredFlavors } from './flavorStats'

let seq = 0
function pour(bottleId: string, rating: number, tags: string[], id = `p${++seq}`): Pour {
  return { id, bottleId, date: '2026-05-01', rating, fip: { nose: 2, palate: 3, finish: 1.5, complexity: 0.75, value: 0.75, total: rating, noseAromas: [], palateFlavors: tags } }
}
const group = (n: number, rating: number, tags: (i: number) => string[], bottle: (i: number) => string = (i) => `${rating}-${i}`) =>
  Array.from({ length: n }, (_, i) => pour(bottle(i), rating, tags(i)))
const preferred = (pours: Pour[]) => preferredFlavors(getFlavorStats(pours)).map((f) => f.tag)

describe('getFlavorStats counts', () => {
  it('counts pours and different bottles, per flavor, on each side of 8.0', () => {
    const stats = getFlavorStats([pour('a', 9, ['Cherry']), pour('a', 8, ['Cherry', 'Oak']), pour('b', 8.4, ['Oak']), pour('b', 7.9, ['Cherry'])])
    expect(stats).toMatchObject({ highPours: 3, highBottles: 2, lowPours: 1, lowBottles: 1 })
    expect(stats.flavors.find((f) => f.tag === 'Cherry')).toMatchObject({ highPours: 2, highBottles: 1, lowPours: 1, lowBottles: 1 })
    expect(stats.flavors.find((f) => f.tag === 'Oak')).toMatchObject({ highPours: 2, highBottles: 2, lowPours: 0 })
  })

  it('counts any spelling as one flavor, once per pour', () => {
    const stats = getFlavorStats([pour('a', 9, ['Brown Sugar', 'brown sugar', ' Brown  sugar '])])
    expect(stats.flavors).toHaveLength(1)
    expect(stats.flavors[0]).toMatchObject({ tag: 'Brown Sugar', highPours: 1 })
  })

  it('leaves out pours without flavor notes, repeated records, and finish textures', () => {
    const same = pour('a', 9, ['Oak'], 'dup')
    const stats = getFlavorStats([same, same, pour('b', 9, []), pour('c', 9, ['Long', 'Dry'])])
    expect(stats.highPours).toBe(1)
    expect(stats.flavors.map((f) => f.tag)).toEqual(['Oak'])
  })
})

describe('preferred flavors', () => {
  it('is nothing when a flavor is just as common in lower-rated pours, however common it is', () => {
    expect(preferred([...group(16, 8.5, () => ['Vanilla']), ...group(16, 6, () => ['Vanilla'])])).toEqual([])
  })

  it('is nothing without enough pours on both sides', () => {
    expect(preferred(group(30, 9, () => ['Cherry']))).toEqual([])
    expect(preferred([...group(30, 9, () => ['Cherry']), ...group(4, 6, () => ['Oak'])])).toEqual([])
    expect(preferred([...group(30, 9, () => ['Cherry']), ...group(5, 6, () => ['Oak'])])).toEqual(['Cherry'])
  })

  it('needs a gap of at least 20 points, even with many pours', () => {
    const rate = (share: number) => (i: number) => (i % 100 < share ? ['Cherry', 'Oak'] : ['Oak'])
    expect(preferred([...group(400, 9, rate(59)), ...group(400, 6, rate(40))])).toEqual([])
    expect(preferred([...group(400, 9, rate(60)), ...group(400, 6, rate(40))])).toEqual(['Cherry'])
  })

  it('ignores a gap that small numbers produce by luck', () => {
    // 4 of 5 against 3 of 5: 20 points, but one pour.
    expect(preferred([...group(5, 9, (i) => (i < 4 ? ['Cherry'] : ['Oak'])), ...group(5, 6, (i) => (i < 3 ? ['Cherry'] : ['Oak']))])).toEqual([])
  })

  it('never lets one favorite bottle poured often stand in for a preference', () => {
    const low = group(10, 6, () => ['Oak'])
    // Cherry only in one bottle poured ten times.
    expect(preferred([...group(10, 9, () => ['Cherry'], () => 'fave'), ...group(3, 9, () => ['Oak'], (i) => `o${i}`), ...low])).toEqual([])
    // A second Cherry bottle doesn't help when most 8.0+ bottles lack it.
    const mixed = [...group(10, 9, () => ['Cherry'], () => 'fave'), pour('second', 9, ['Cherry']), ...group(12, 9, () => ['Oak'], (i) => `o${i}`)]
    expect(preferred([...mixed, ...low])).toEqual([])
  })
})
