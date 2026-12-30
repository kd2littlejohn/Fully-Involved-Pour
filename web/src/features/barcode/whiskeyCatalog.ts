import { bottlePhotoUrl } from '../photoUpload/bottlePhotoUrl'
import { craftListings } from './craft'
import type { Bottle } from '../../data/types'
import snapshot from './iowa-whiskey-2026-12.json?raw'
import type { BarcodeOption } from './options'
import { normalizeBarcode } from './gtin'
import { producerProducts, productFor } from './recognition'

// Filtered Iowa Liquor Products snapshot. Attribution and license are shown
// alongside the matches. This module loads only with the lazy scanner route.
type Row = [string, string, number | null, string, number[], number[], string[]]
export const catalog: {
  records: Record<string, Row[]>
  publisher: string
  source: string
  license: string
  reportAsOf: string
} = JSON.parse(snapshot)

// Vendor isn't necessarily the distiller. Reported age can be in months.
// Only use an age explicitly stated in years and corroborated by the listing.
export function labelAge(name: string, ages: number[]) {
  const match = /\b([1-9]\d?)\s*[- ]?\s*(?:yr|year)s?\b/i.exec(name)
  return match && ages.length === 1 && ages[0] === Number(match[1]) && !/\d\s*[-–/]\s*\d/.test(name)
    ? match[1] + ' years' : null
}

export function whiskeyOptions(raw: string | null): BarcodeOption[] {
  const code = normalizeBarcode(raw)
  if (code.error !== undefined || code.restricted) return []
  const rows = catalog.records['0' + code.gtin13] ?? []
  const craft = craftListings.find(r => r.upc && '0' + r.upc === code.gtin13)
  const notes = craft ? craft.producer + ' · ' + craft.state + ' producer' : null
  if (!rows.length && craft?.source === 'NC ABC') {
    return [{
      key: 'nc:' + code.gtin13, trust: 'nc', origin: 'manual', candidateId: null,
      bottleId: null, savedByYou: false, notes, sources: [{ url: craft.url, title: 'NC ABC' }],
      bottle: {
        name: craft.name, category: craft.type, sizeMl: craft.size,
        proof: craft.proof, proofVaries: craft.proof === null,
        distillery: null, ageStatement: null, brand: null, expression: null,
        releaseKind: null, batch: null, barrel: null, storePick: null, releaseYear: null,
      },
    }]
  }
  return rows.map(([name, category, sizeMl, , proofs, ages], index) => {
    const exact = craft?.name === name && craft.size === sizeMl ? craft : undefined
    const proof = exact?.proof === null ? null : proofs.length === 1 ? proofs[0] ?? null : null
    const reference = productFor({ upc: code.gtin13, name, proof: proof ?? undefined, bottleSize: sizeMl ?? undefined }, producerProducts)
    // An open photo is display-only. Never infer a distiller or category from it.
    // The three exact manufacturer matches have better expression names and
    // categories than the distributor feed. Never generalize across releases.
    const barrell = reference?.code === '0850053456756'
    return {
      key: 'iowa:' + code.gtin13 + ':' + index,
      trust: 'iowa', origin: 'manual', candidateId: null, bottleId: null, savedByYou: false,
      notes: exact ? notes : null, sources: [],
      bottle: {
        name: reference?.name ?? name,
        category: reference ? (reference.code === '0088004005504' ? 'Rye' : 'Bourbon') : category,
        distillery: reference && !barrell ? 'Buffalo Trace Distillery' : null,
        proof, proofVaries: proof == null, sizeMl, ageStatement: labelAge(name, ages),
        brand: null, expression: null, releaseKind: null, batch: null, barrel: null, storePick: null, releaseYear: null,
      },
    }
  })
}

export function sameListing(a: BarcodeOption, b: BarcodeOption) {
  const x = a.bottle, y = b.bottle
  return x.name.trim().toLowerCase() === y.name.trim().toLowerCase() &&
    x.proof === y.proof && x.sizeMl === y.sizeMl && x.ageStatement === y.ageStatement &&
    x.category === y.category && x.distillery === y.distillery && x.proofVaries === y.proofVaries &&
    x.batch === y.batch && x.barrel === y.barrel && x.storePick === y.storePick &&
    x.expression === y.expression && x.releaseYear === y.releaseYear && x.releaseKind === y.releaseKind
}

// Only consult the original app's already loaded userDoc. No second store.
export function savedOptions(bottles: Bottle[], gtin13: string | null): BarcodeOption[] {
  if (!gtin13) return []
  const result: BarcodeOption[] = []
  for (const b of bottles) {
    if (!b.upc || !b.name.trim()) continue
    const code = normalizeBarcode(b.upc)
    if (code.error !== undefined || code.restricted || code.gtin13 !== gtin13) continue
    const option: BarcodeOption = {
      key: 'saved:' + b.id, trust: 'yours', origin: 'manual', bottleId: b.id,
      savedByYou: true, candidateId: null, notes: null, sources: [],
      bottle: {
        name: b.name, proof: b.proof ?? null, proofVaries: b.proof == null,
        sizeMl: b.bottleSize ?? null, distillery: b.distillery ?? null, category: b.type ?? null,
        ageStatement: b.ageStatement ?? null, brand: null, expression: null,
        releaseKind: null, barrel: null, batch: null, storePick: null, releaseYear: null,
      },
    }
    if (!result.some(o => sameListing(o, option))) result.push(option)
  }
  return result
}

// Preview only. Never transfer another entry's storage path into a new draft.
export function savedPreview(bottles: Bottle[], gtin13: string | null, rows: BarcodeOption[]) {
  const label = rows[0]?.bottle
  if (!gtin13 || rows.length !== 1 || !label || !label.sizeMl || !label.proof || label.proofVaries) return
  const key = (s: string) => s.trim().toLowerCase()
  let photo: string | undefined
  for (const b of bottles) {
    if (!b.upc || b.bottleSize !== label.sizeMl || b.proof !== label.proof ||
        key(b.name) !== key(label.name) ||
        (b.distillery && label.distillery && key(b.distillery) !== key(label.distillery)) ||
        (b.ageStatement && label.ageStatement && key(b.ageStatement) !== key(label.ageStatement))) continue
    const code = normalizeBarcode(b.upc)
    if (code.error !== undefined || code.restricted || code.gtin13 !== gtin13) continue
    const url = bottlePhotoUrl(b)
    if (!url) continue
    if (photo && photo !== url) return
    photo = url
  }
  return photo
}
