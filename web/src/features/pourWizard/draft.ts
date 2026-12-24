import { normalizeTags } from '../flavorTaxonomy/normalizeTags'
import { resolvePouredWith } from './pourPeople'
import type { AiNoteField, BuyAgain, Pour, PourPerson, PourPersonRef } from '../../data/types'
import { todayLocalIsoDate } from '../../data/localDate'

export interface PourDraft {
  date: string
  ounces?: number
  occasion?: string
  companion?: string
  // Structured "Poured With" selections — plain serializable objects, safe
  // to persist alongside the rest of the draft (unlike the pending memory
  // photo File, see steps/StepProps.ts and PourWizard.tsx).
  pouredWith?: PourPersonRef[]
  sharedWithUids?: string[]
  location?: string
  mood?: string
  glass?: string
  weather?: string
  notes?: string
  nose: number
  noseAromas: string[]
  noseNotes?: string
  palate: number
  palateFlavors: string[]
  palateNotes?: string
  finish: number
  finishTags: string[]
  finishNotes?: string
  complexity: number
  complexityNotes?: string
  buyAgain?: BuyAgain
  wouldBuyAgain?: boolean
  memory?: string
  // What AI Tasting Note wrote, to tell it apart from the user's own words.
  aiNotes?: Partial<Record<AiNoteField, string>>
  // Flavors AXE suggests. Never saved: only the ones tapped join palateFlavors.
  suggestedFlavors?: string[]
}

const AI_NOTE_FIELDS: AiNoteField[] = ['noseNotes', 'palateNotes', 'finishNotes']

// Notes still word for word as AXE wrote them. Any edit makes a note the
// user's own.
export function untouchedAiNotes(draft: PourDraft): AiNoteField[] | undefined {
  const fields = AI_NOTE_FIELDS.filter((f) => draft.aiNotes?.[f] && draft[f]?.trim() === draft.aiNotes[f]!.trim())
  return fields.length > 0 ? fields : undefined
}

export function blankDraft(): PourDraft {
  return {
    date: todayLocalIsoDate(),
    nose: 0,
    noseAromas: [],
    palate: 0,
    palateFlavors: [],
    finish: 0,
    finishTags: [],
    complexity: 0,
  }
}

export function pourToDraft(pour: Pour, people: PourPerson[]): PourDraft {
  return {
    date: pour.date,
    ounces: pour.ounces,
    occasion: pour.occasion,
    companion: pour.companion,
    pouredWith: resolvePouredWith(pour, people),
    sharedWithUids: pour.sharedWithUids,
    location: pour.location,
    mood: pour.mood,
    glass: pour.glass,
    weather: pour.weather,
    notes: pour.notes,
    nose: pour.fip.nose,
    // Older pours may hold spellings no chip matches; those couldn't be untapped.
    noseAromas: normalizeTags(pour.fip.noseAromas),
    noseNotes: pour.fip.noseNotes,
    palate: pour.fip.palate,
    palateFlavors: normalizeTags(pour.fip.palateFlavors),
    palateNotes: pour.fip.palateNotes,
    finish: pour.fip.finish,
    finishTags: normalizeTags(pour.fip.finishTags),
    finishNotes: pour.fip.finishNotes,
    complexity: pour.fip.complexity,
    complexityNotes: pour.fip.complexityNotes,
    buyAgain: pour.buyAgain,
    wouldBuyAgain: pour.wouldBuyAgain,
    memory: pour.memory,
    aiNotes: pour.fip.aiNoteFields ? Object.fromEntries(pour.fip.aiNoteFields.map((f) => [f, pour.fip[f]])) : undefined,
  }
}
