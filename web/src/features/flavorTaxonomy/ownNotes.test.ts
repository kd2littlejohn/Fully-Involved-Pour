import { expect, it } from 'vitest'
import type { Pour } from '../../data/types'
import { pourToDraft, untouchedAiNotes } from '../pourWizard/draft'
import { topFlavorTags } from '../flavorRadar/flavorCategories'
import { getFlavorStats } from '../yourPalate/flavorStats'
import { isQualifyingPour } from '../yourPalate/palateProfile'

const pour = (extra: Partial<Pour['fip']>): Pour => ({
  id: 'p1', bottleId: 'b1', date: '2026-12-24', rating: 8.5,
  fip: { nose: 2, palate: 3, finish: 1.5, complexity: 1, value: 1, total: 8.5, noseAromas: [], palateFlavors: [], ...extra },
})
const tags = (p: Pour) => getFlavorStats([p]).flavors.map((f) => f.tag).sort()

it('never counts flavors named only in a note AXE wrote', () => {
  const p = pour({ palateFlavors: ['Cherry'], noseNotes: 'Honey for sure', palateNotes: 'Vanilla and caramel', aiNoteFields: ['palateNotes'] })
  expect(tags(p)).toEqual(['Cherry', 'Honey'])
  expect(topFlavorTags([], [p]).map((t) => t.tag).sort()).toEqual(['Cherry', 'Honey'])
})

it('counts the note once the user has made it their own, and on older pours', () => {
  expect(tags(pour({ palateNotes: 'Vanilla and caramel' }))).toEqual(['Caramel', 'Vanilla'])
})

it('does not treat a pour with only AXE’s notes as a tasting', () => {
  expect(isQualifyingPour(pour({ palateNotes: 'Vanilla and caramel', aiNoteFields: ['palateNotes'] }))).toBe(false)
})

it('remembers AXE’s notes when the pour is edited later', () => {
  const draft = pourToDraft(pour({ palateNotes: 'Vanilla', aiNoteFields: ['palateNotes'] }), [])
  expect(untouchedAiNotes(draft)).toEqual(['palateNotes'])
  expect(untouchedAiNotes({ ...draft, palateNotes: 'Vanilla and smoke' })).toBeUndefined()
})
