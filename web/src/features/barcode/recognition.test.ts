import { expect, test } from 'vitest'
import { products, productFor } from './recognition'

test.each(products)('reference requires matching UPC, label, proof and size for $name', p => {
  const bottle = { name: p.name, proof: p.proof, bottleSize: p.size, upc: '0' + p.code }
  expect(productFor(bottle)).toBe(p)
  for (const change of [{ upc: '' }, { upc: '036000291452' }, { proof: 80 }, { bottleSize: 375 }, { name: p.name + ' Reserve' }]) {
    expect(productFor({ ...bottle, ...change })).toBeUndefined()
  }
})
