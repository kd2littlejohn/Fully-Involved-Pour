import type { AiNoteField, FipBreakdown } from '../../data/types'

const NOTE_FIELDS = ['noseNotes', 'palateNotes', 'finishNotes', 'complexityNotes'] as const

// The notes that say something about the drinker's palate: their own words.
// Text AXE wrote and nobody edited is AXE's guess about the bottle, so
// flavors named in it are never counted as tasted.
export function ownNotes(fip: FipBreakdown): (string | undefined)[] {
  return NOTE_FIELDS.filter((field) => !fip.aiNoteFields?.includes(field as AiNoteField)).map((field) => fip[field])
}
