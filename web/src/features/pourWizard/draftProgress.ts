import { untouchedAiNotes, type PourDraft } from './draft'

// How complete each of the six steps is, from 0 to 1, read straight from the
// draft so the bar follows every change. Each tasting step is half its score,
// half its tasting detail. Notes only AXE wrote don't count as detail.
export function stepProgress(draft: PourDraft, onSummary: boolean): number[] {
  const ai = untouchedAiNotes(draft) ?? []
  const half = (done: boolean) => (done ? 0.5 : 0)
  const wrote = (field: 'noseNotes' | 'palateNotes' | 'finishNotes') => Boolean(draft[field]?.trim()) && !ai.includes(field)
  return [
    1, // Session: everything on it is optional
    half(draft.nose > 0) + half(draft.noseAromas.length > 0 || wrote('noseNotes')),
    half(draft.palate > 0) + half(draft.palateFlavors.length > 0 || wrote('palateNotes')),
    half(draft.finish > 0) + half(draft.finishTags.length > 0 || wrote('finishNotes')),
    half(draft.complexity > 0) + half(Boolean(draft.buyAgain)),
    onSummary ? 1 : 0,
  ]
}
