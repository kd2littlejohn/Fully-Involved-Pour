import { expect, test } from 'vitest'
import photos from './openPhotos.json'
import { savedPreview, whiskeyOptions } from './whiskeyCatalog'
import { products, productFor } from './recognition'

test.each(products)('reference requires matching UPC, label, proof and size for $name', p => {
  const bottle = { name: p.name, proof: p.proof, bottleSize: p.size, upc: '0' + p.code }
  expect(productFor(bottle)).toBe(p)
  for (const change of [{ upc: '' }, { upc: '036000291452' }, { proof: p.proof + 1 }, { bottleSize: 375 }, { name: p.name + ' Reserve' }]) {
    expect(productFor({ ...bottle, ...change })).toBeUndefined()
  }
})

test.each(photos)('reviewed photo $code matches exactly one unchanged listing', photo => {
  const options = whiskeyOptions(photo.code.slice(1))
  expect(options).toHaveLength(1)
  const { bottle } = options[0]!
  expect(bottle).toMatchObject({
    name: photo.name, sizeMl: photo.size, proof: photo.proof, distillery: null,
  })
  const reference = productFor({ ...photo, upc: photo.code, bottleSize: photo.size })
  expect(reference?.image).toBe('/bottle-photos/' + photo.sha256 + '.jpg')
  expect(reference?.credit).toContain('CC BY-SA 3.0')
  expect(reference?.source).toContain('#p' + photo.code)
})

test('does not promote either Weller release or a mismatched size', () => {
  const upc = '088004025649'
  const options = whiskeyOptions(upc)
  expect(options).toHaveLength(2)
  for (const { bottle } of options) {
    expect(productFor({ upc, name: bottle.name, proof: 107, bottleSize: 750 })).toBeUndefined()
  }
  expect(productFor({ upc: '0085246139431', name: "Maker's Mark", proof: 90, bottleSize: 1000 })).toBeUndefined()
})

test('saved previews require one exact listing and an unambiguous photo', () => {
  const code = '0080432105986'
  const rows = whiskeyOptions(code)
  const b = { id: 'one', status: 'sealed' as const, name: 'Yellow Spot', proof: 92, bottleSize: 750,
    upc: '00080432105986', imageUrl: '/one.jpg' }
  expect(savedPreview([b], code, rows)).toBe('/one.jpg')
  for (const change of [{ proof: 90 }, { bottleSize: 375 }, { name: 'Green Spot' }, { upc: '080686006060' }, { imageUrl: '' }]) {
    expect(savedPreview([{ ...b, ...change }], code, rows)).toBeUndefined()
  }
  expect(savedPreview([b], code, [...rows, ...rows])).toBeUndefined()
  expect(savedPreview([b, { ...b, id: 'two', imageUrl: '/two.jpg' }], code, rows)).toBeUndefined()
})
