import { expect, it } from 'vitest'
import { normalizeBarcode } from './gtin'
import { catalog, whiskeyOptions, sameListing } from './whiskeyCatalog'

it('reconciles every listing and keeps restricted store labels out of product matching', () => {
  const keys = Object.keys(catalog.records)
  expect(keys).toHaveLength(3469)
  let matches = 0, rows = 0
  for (const key of keys) {
    const normalized = normalizeBarcode(key)
    if (normalized.error !== undefined) throw new Error('Invalid snapshot code')
    const options = whiskeyOptions(key)
    if (normalized.restricted) {
      expect(options).toEqual([])
      continue
    }
    expect(options).toHaveLength(catalog.records[key]!.length)
    matches++
    rows += options.length
  }
  expect([matches, rows]).toEqual([3466, 4042])
})

it('matches UPC-E to its expanded retail identity without mapping unrelated items', () => {
  expect(whiskeyOptions('08043290')[0]?.bottle.name).toBe('Redbreast American Oak')
  expect(whiskeyOptions('08043290')).toEqual(whiskeyOptions('080432000090'))
  for (const code of ['06647988', '08043291', '10088004005504', '00210000102219']) {
    expect(whiskeyOptions(code)).toEqual([])
  }
})

it('uses a verified alias and leaves conflicting proofs and unverified distillers blank', () => {
  expect(whiskeyOptions('088004005504')[0]?.bottle).toMatchObject({
    name: 'E.H. Taylor, Jr. Straight Rye', category: 'Rye', sizeMl: 750, proof: 100,
  })
  expect(whiskeyOptions('00031259001470')[0]?.bottle).toMatchObject({
    proofVaries: true, proof: null, distillery: null, ageStatement: '9 years',
  })
  const editions = whiskeyOptions('0860007585364')
  expect(sameListing(editions[0]!, editions[1]!)).toBe(false)
  expect(sameListing(editions[0]!, editions[0]!)).toBe(true)
})
