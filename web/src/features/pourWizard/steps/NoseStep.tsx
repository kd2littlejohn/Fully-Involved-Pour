import { useMemo } from 'react'
import { Slider } from '../../../components/ui/Slider'
import { FIP_MAX } from '../../fip/scoring'
import { FlavorPicker } from '../FlavorPicker'
import { OptionalNote } from '../OptionalNote'
import { getUsualFlavors } from '../usualFlavors'
import type { StepProps } from './StepProps'

export function NoseStep({ draft, updateDraft, pours }: StepProps) {
  const usuals = useMemo(() => getUsualFlavors(pours ?? [], 'noseAromas'), [pours])

  function toggleAroma(aroma: string) {
    const has = draft.noseAromas.includes(aroma)
    updateDraft({ noseAromas: has ? draft.noseAromas.filter((a) => a !== aroma) : [...draft.noseAromas, aroma] })
  }

  return (
    <>
      <Slider id="pw-nose" label="Nose" max={FIP_MAX.nose} value={draft.nose} onChange={(nose) => updateDraft({ nose })} />

      <FlavorPicker id="pw-nose-find" title="What do you smell?" noun="aroma" usuals={usuals} selected={draft.noseAromas} onToggle={toggleAroma} />

      <OptionalNote id="pw-nose-notes" label="Nose notes" placeholder="What do you smell?" value={draft.noseNotes} onChange={(noseNotes) => updateDraft({ noseNotes })} />
    </>
  )
}
