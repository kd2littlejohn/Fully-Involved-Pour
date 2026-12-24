import { useState } from 'react'
import { ScoreRing } from '../../../components/ui/ScoreRing'
import { SpecList, type SpecRow } from '../../../components/ui/SpecList'
import { Field, controlClassName } from '../../../components/ui/Field'
import { Button } from '../../../components/ui/Button'
import { TapChip } from '../../../components/ui/TapChip'
import type { AiNoteField } from '../../../data/types'
import { FIP_MAX, buyAgainToValueScore } from '../../fip/scoring'
import { fipTier } from '../../fip/tiers'
import { generateTastingProfile } from '../../../data/repositories/ai'
import { normalizeTags } from '../../flavorTaxonomy/normalizeTags'
import { MemoryPhotoField } from '../MemoryPhotoField'
import type { StepProps } from './StepProps'
import stepStyles from './steps.module.css'
import styles from './SummaryStep.module.css'
import { NOT_RATED, scoreFrom } from '../../fip/rating'

export function SummaryStep({ draft, updateDraft, bottle, memoryPhoto }: StepProps) {
  const value = buyAgainToValueScore(draft.buyAgain)
  const total = scoreFrom({ nose: draft.nose, palate: draft.palate, finish: draft.finish, complexity: draft.complexity, value })
  const tier = total === undefined ? undefined : fipTier(total)
  const [generating, setGenerating] = useState(false)
  const [aiStatus, setAiStatus] = useState<string | null>(null)

  async function handleGenerateTastingNote() {
    if (generating) return
    setGenerating(true)
    setAiStatus('Asking AXE…')
    try {
      const profile = await generateTastingProfile({
        bottleName: bottle?.name ?? 'this bottle',
        distillery: bottle?.distillery,
        type: bottle?.type,
        proof: bottle?.proof,
        flavors: draft.palateFlavors,
      })
      // Only empty notes are filled; anything the user wrote stays.
      const written: Partial<Record<AiNoteField, string>> = {}
      if (!draft.noseNotes?.trim() && profile.nose) written.noseNotes = profile.nose
      if (!draft.palateNotes?.trim() && profile.palate) written.palateNotes = profile.palate
      if (!draft.finishNotes?.trim() && profile.finish) written.finishNotes = profile.finish
      updateDraft({
        ...written,
        aiNotes: { ...draft.aiNotes, ...written },
        suggestedFlavors: normalizeTags(profile.flavors).filter((f) => !draft.palateFlavors.includes(f)),
      })
      setAiStatus(Object.keys(written).length > 0 ? '✨ AI tasting note added to your empty notes.' : 'You already have notes, so AXE left them as they are.')
    } catch {
      setAiStatus("AXE couldn't generate a note just now. Try again in a moment.")
    } finally {
      setGenerating(false)
    }
  }

  function toggleSuggestion(flavor: string) {
    const has = draft.palateFlavors.includes(flavor)
    updateDraft({ palateFlavors: has ? draft.palateFlavors.filter((f) => f !== flavor) : [...draft.palateFlavors, flavor] })
  }

  const rows: SpecRow[] = [
    { label: 'Nose', value: `${draft.nose.toFixed(1)} / ${FIP_MAX.nose}` },
    { label: 'Palate', value: `${draft.palate.toFixed(1)} / ${FIP_MAX.palate}` },
    { label: 'Finish', value: `${draft.finish.toFixed(1)} / ${FIP_MAX.finish}` },
    { label: 'Complexity & Balance', value: `${draft.complexity.toFixed(1)} / ${FIP_MAX.complexity}` },
    { label: 'Value / Buy Again', value: `${value.toFixed(1)} / ${FIP_MAX.value}` },
  ]

  return (
    <>
      <div className={styles.header}>
        <ScoreRing score={total} />
        <div className={styles.headerText}>
          <div className={styles.tierLabel}>{tier?.label ?? NOT_RATED}</div>
          <div className={styles.tierMeaning}>{tier?.meaning ?? 'No score set, so this pour won’t count in your averages or preferences.'}</div>
        </div>
      </div>

      <SpecList rows={rows} />

      <div className={styles.aiRow}>
        <Button type="button" variant="ghost" onClick={handleGenerateTastingNote} disabled={generating}>
          {generating ? 'Asking AXE…' : '✨ AI Tasting Note'}
        </Button>
      </div>
      {aiStatus ? <p className={styles.aiStatus}>{aiStatus}</p> : null}
      {draft.suggestedFlavors && draft.suggestedFlavors.length > 0 ? (
        <section aria-labelledby="pw-suggested">
          <div id="pw-suggested" className={stepStyles.sectionLabel}>
            Did you taste any of these?
          </div>
          <p className={styles.aiStatus}>AXE’s guesses for this bottle. Only the ones you tap are saved.</p>
          <div className={stepStyles.chipRow}>
            {draft.suggestedFlavors.map((flavor) => (
              <TapChip key={flavor} label={flavor} active={draft.palateFlavors.includes(flavor)} onToggle={() => toggleSuggestion(flavor)} />
            ))}
          </div>
        </section>
      ) : null}

      <div className={styles.checkboxRow}>
        <input
          id="pw-would-buy-again"
          type="checkbox"
          checked={draft.wouldBuyAgain ?? false}
          onChange={(e) => updateDraft({ wouldBuyAgain: e.target.checked })}
        />
        <label htmlFor="pw-would-buy-again">I'd buy this again</label>
      </div>

      <Field label="The memory" htmlFor="pw-memory">
        <textarea
          id="pw-memory"
          className={controlClassName}
          rows={4}
          value={draft.memory ?? ''}
          onChange={(e) => updateDraft({ memory: e.target.value })}
          placeholder="What made this pour worth remembering?"
        />
      </Field>

      {memoryPhoto ? <MemoryPhotoField {...memoryPhoto} /> : null}
    </>
  )
}
