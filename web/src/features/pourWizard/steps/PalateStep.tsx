import { useMemo } from 'react'
import { Slider } from '../../../components/ui/Slider'
import { FIP_MAX } from '../../fip/scoring'
import { FlavorPicker } from '../FlavorPicker'
import { OptionalNote } from '../OptionalNote'
import { getUsualFlavors } from '../usualFlavors'
import type { StepProps } from './StepProps'

export function PalateStep({ draft, updateDraft, pours }: StepProps) {
  const usuals = useMemo(() => getUsualFlavors(pours ?? [], 'palateFlavors'), [pours])

  function toggleFlavor(flavor: string) {
    const has = draft.palateFlavors.includes(flavor)
    updateDraft({ palateFlavors: has ? draft.palateFlavors.filter((f) => f !== flavor) : [...draft.palateFlavors, flavor] })
  }

  return (
    <>
      <Slider id="pw-palate" label="Palate" max={FIP_MAX.palate} value={draft.palate} onChange={(palate) => updateDraft({ palate })} />

      <FlavorPicker id="pw-palate-find" title="What did you taste?" noun="flavor" usuals={usuals} selected={draft.palateFlavors} onToggle={toggleFlavor} />

      <OptionalNote id="pw-palate-notes" label="Palate notes" placeholder="What do you taste?" value={draft.palateNotes} onChange={(palateNotes) => updateDraft({ palateNotes })} />
    </>
  )
}
