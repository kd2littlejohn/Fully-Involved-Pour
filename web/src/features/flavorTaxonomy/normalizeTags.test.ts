import { describe, expect, it } from 'vitest'
import { colorForTag } from '../pourWizard/tagColors'
import { canonicalTag, normalizeTags, withNormalizedTags } from './normalizeTags'
import { FINISH_DESCRIPTORS, FLAVOR_DESCRIPTORS, OTHER_LABEL } from './taxonomy'

describe('normalizeTags', () => {
  it('folds the lowercase AI spelling into the chip, so no gray repeat is left', () => {
    const tags = normalizeTags(['Brown Sugar', 'Vanilla', 'brown sugar', 'vanilla', 'baking spices', 'Baking Spice'])
    expect(tags).toEqual(['Brown Sugar', 'Vanilla', 'Baking Spice'])
    for (const tag of tags) expect(colorForTag(tag)).not.toBe(colorForTag(OTHER_LABEL))
  })

  it('matches spacing, plurals, aliases, hyphens and curly apostrophes', () => {
    expect(['  dark   FRUIT ', 'cherries', 'vanilla bean', 'mouth coating', 'confectioners’ sugar'].map(canonicalTag)).toEqual([
      'Dark Fruit', 'Cherry', 'Vanilla', 'Mouth-Coating', "Confectioners' Sugar",
    ])
  })

  it('never changes a label the app itself saves', () => {
    for (const { label } of [...FLAVOR_DESCRIPTORS, ...FINISH_DESCRIPTORS]) expect(canonicalTag(label)).toBe(label)
  })

  it('keeps flavors that are related but different, and words it does not know', () => {
    expect(normalizeTags(['Oak', 'toasted oak', 'light oak', 'Cherry', 'dark cherry'])).toEqual(['Oak', 'Toasted Oak', 'Light Oak', 'Cherry', 'Dark Cherry'])
    expect(normalizeTags(['campfire s’mores', 'BBQ', 'bbq'])).toEqual(['Campfire S’mores', 'BBQ'])
  })

  it('drops blanks and is stable when run twice', () => {
    const once = normalizeTags(['', '  ', 'sweet corn', 'Honey', 'honey'])
    expect(once).toEqual(['Sweet Corn', 'Honey'])
    expect(normalizeTags(once)).toEqual(once)
    expect(normalizeTags(undefined)).toEqual([])
  })
})

describe('withNormalizedTags', () => {
  it('dedupes within a sense, not across senses, and adds no fields', () => {
    const pour = { rating: 8, fip: { noseAromas: ['Vanilla', 'vanilla'], palateFlavors: ['vanilla'] } }
    expect(withNormalizedTags(pour)).toEqual({ rating: 8, fip: { noseAromas: ['Vanilla'], palateFlavors: ['Vanilla'] } })
    expect(pour.fip.noseAromas).toHaveLength(2)
  })

  it('leaves legacy pours without a breakdown alone', () => {
    const legacy: { rating: number; fip?: { noseAromas: string[] } } = { rating: 9 }
    expect(withNormalizedTags(legacy)).toBe(legacy)
  })
})
