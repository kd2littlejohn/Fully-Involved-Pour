import { expect, it } from 'vitest'
import { craftListings, searchCraft } from './craft'
import { catalog, whiskeyOptions } from './whiskeyCatalog'

it('binds exact UPCs once and never fabricates a code from a brand', () => {
  const codes = craftListings.flatMap(r => r.upc ? [r.upc] : [])
  expect(new Set(codes).size).toBe(44)
  expect(codes).toHaveLength(44)
  for (const row of craftListings) {
    if (!row.upc) continue
    const [option] = whiskeyOptions(row.upc)
    expect(whiskeyOptions(row.upc)).toHaveLength(1)
    expect(option?.bottle).toMatchObject({ name: row.name, proof: row.proof, sizeMl: row.size })
    expect(Boolean(catalog.records['00' + row.upc])).toBe(row.source === 'Iowa')
  }
  expect(whiskeyOptions('06647988')).toEqual([])
})

it('distinguishes releases, partial names and producer aliases', () => {
  expect(searchCraft('short barrel')).toHaveLength(9)
  expect(searchCraft('shortbarrel char 9').map(r => r.proof)).toEqual([126.2])
  expect(searchCraft('shortbarrel char 1')).toEqual([])
  expect(searchCraft('asw fiddler')).toHaveLength(11)
  expect(searchCraft('Fiddler A.S.W. heart wood')[0]?.proof).toBeNull()
  expect(searchCraft('Fiddler Chin Music')).toHaveLength(2)
  expect(searchCraft('Rua')).toHaveLength(4)
  expect(searchCraft('oaklore 4 grain')).toHaveLength(4)
  expect(searchCraft('bourbon')).toEqual([])
})
