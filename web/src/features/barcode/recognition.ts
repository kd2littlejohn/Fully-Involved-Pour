import type { Bottle } from '../../data/types'
import { normalizeBarcode } from './gtin'
import openPhotos from './openPhotos.json'

// Only the original three producer records supply catalog corrections.
export const producerProducts = [
  {
    code: '0088004005504', name: 'E.H. Taylor, Jr. Straight Rye', proof: 100, size: 750,
    aliases: ['EH Taylor Straight Rye Whiskey'],
    image: 'https://cms.buffalotracedistillery.com/wp-content/uploads/2025/11/E.H.TAYLOR_STRAIGHT_RYE_BOTTLE.png',
    source: 'https://www.buffalotracedistillery.com/our-brands/e-h-taylor-jr/e-h-taylor-jr-straight-rye/',
    credit: 'Buffalo Trace reference',
  },
  {
    code: '0850053456756', name: 'Barrell Bourbon Cigar Blend', proof: 111, size: 750,
    aliases: ['Barrell Cigar Blend Bourbon'],
    image: 'https://static.wixstatic.com/media/12d4f8_003a1e9766574e3084b7ffa618734a51~mv2.png/v1/crop/x_173,y_0,w_2491,h_3780/fill/w_367,h_557,al_c,q_85,usm_0.66_1.00_0.01,enc_avif,quality_auto/Barrell%20Cigar%20Blend%20Bourbon.png',
    source: 'https://www.barrellbourbon.com/cigarblend',
    credit: 'Barrell Craft Spirits reference',
  },
  {
    code: '0080244009236', name: 'Buffalo Trace Bourbon', proof: 90, size: 750,
    aliases: ['Buffalo Trace Kentucky Straight Bourbon Whiskey'],
    image: 'https://cms.buffalotracedistillery.com/wp-content/uploads/2025/11/BUFFALO_TRACE_BOTTLE-e1765117225509.png',
    source: 'https://www.buffalotracedistillery.com/our-brands/buffalo-trace/buffalo-trace-bourbon/',
    credit: 'Buffalo Trace reference',
  },
]

export const products = [
  ...producerProducts,
  ...openPhotos.map(({ code, name, size, proof, author, sha256 }) => ({
    code, name, size, proof,
    aliases: name === 'Makers Mark' ? ["Maker's Mark"] :
      name === 'Jack Daniels Old #7 Black Label' ? ["Jack Daniel's Old No. 7"] : [],
    image: '/bottle-photos/' + sha256 + '.jpg',
    source: '/bottle-photos/credits.html#p' + code,
    credit: author + ' · Open Food Facts · CC BY-SA 3.0',
  })),
]

function retailCode(value: string) {
  const normalized = normalizeBarcode(value)
  return normalized.error === undefined && !normalized.restricted ? normalized.gtin13 : undefined
}

const key = (name: string) => name.trim().toLowerCase().replace(/[.,\s]/g, '')
type Label = Pick<Bottle, 'name' | 'proof' | 'bottleSize' | 'upc'>

// Never infer an image from the name alone or after a conflicting edit.
export function productFor(bottle: Label, candidates = products) {
  const code = bottle.upc ? retailCode(bottle.upc) : undefined
  return candidates.find(p =>
    code === p.code && bottle.bottleSize === p.size &&
    bottle.proof === p.proof &&
    [p.name, ...p.aliases].some(n => key(n) === key(bottle.name)))
}
