import { describe, expect, it } from 'vitest'
import { matchIowaName } from './iowaNameMatch'

// Against the real snapshot: these are the names people type and labels say.
function clear(name: string, known = {}) {
  const match = matchIowaName(name, known)
  return match.kind === 'clear' ? match.listing : match
}
function choices(name: string, known = {}) {
  const match = matchIowaName(name, known)
  return match.kind === 'choices' ? match.listings.map((l) => l.name) : match
}

describe('matchIowaName', () => {
  it('sees through Iowa’s abbreviations', () => {
    expect(clear('W.L. Weller 12 Year')).toMatchObject({ name: 'Weller 12YR', type: 'Bourbon', proof: 90, sizes: [750, 1000] })
    expect(clear('Buffalo Trace Kentucky Straight Bourbon Whiskey')).toMatchObject({ proof: 90, type: 'Bourbon' })
    expect(clear('Colonel E.H. Taylor, Jr. Small Batch')).toMatchObject({ proof: 100 })
    expect(clear('Lagavulin 16 Year Old Single Malt Scotch Whisky')).toMatchObject({ type: 'Scotch', proof: 86 })
    expect(clear("Maker's Mark 46")).toMatchObject({ proof: 94 })
  })

  it('does not call a different release a match', () => {
    expect(clear('Elijah Craig Barrel Proof')).toMatchObject({ type: 'Bourbon' })
    expect(choices('Bulleit Rye')).toContain('Bulleit 95 Rye')
    expect(choices('Eagle Rare 17 Year')).toEqual(expect.arrayContaining(['Eagle Rare 17YR 2023', 'Eagle Rare 17 2026 Bourbon']))
    expect(matchIowaName('Completely Made Up Bottle')).toEqual({ kind: 'none' })
  })

  it('needs the proof to agree before accepting an age Iowa leaves out', () => {
    expect(choices('Eagle Rare 10 Year')).toEqual(['Eagle Rare'])
    expect(clear('Eagle Rare 10 Year', { proof: 90, type: 'Bourbon' })).toMatchObject({ name: 'Eagle Rare', ageStatement: null })
  })

  it('offers a choice instead when the label disagrees', () => {
    expect(choices('Four Roses', { proof: 100 })).toContain('Four Roses 100 Proof')
  })

  it.each(['Elijah Craig Barrel Proof', 'Four Roses Single Barrel', "Booker's", 'Buffalo Trace — Oak Street Pick'])('never gives a proof for %s', (name) => {
    expect(clear(name)).toMatchObject({ proof: null, proofVaries: true })
  })

  it('leaves out an ABV recorded as proof', () => {
    expect(clear('Macallan Double Cask 18 Year Old')).toMatchObject({ proof: null, proofVaries: false })
  })

  it('ignores minis, gift sets and barrel purchases, and names too general to help', () => {
    for (const name of ['Eagle Rare', 'Blantons', 'Jack Daniels', 'Woodford Reserve']) {
      const match = matchIowaName(name)
      const listings = match.kind === 'clear' ? [match.listing] : match.kind === 'choices' ? match.listings : []
      for (const l of listings) {
        expect(l.name).not.toMatch(/mini|w\/|buy the barrel|gift/i)
        for (const ml of l.sizes) expect(ml).toBeGreaterThanOrEqual(200)
      }
    }
    expect(matchIowaName('Macallan')).toEqual({ kind: 'none' })
    expect(matchIowaName('Old')).toEqual({ kind: 'none' })
  })
})
