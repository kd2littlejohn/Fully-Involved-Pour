import { useState } from 'react'
import { fireEvent, render, screen } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { blankDraft, untouchedAiNotes, type PourDraft } from '../draft'
import { SummaryStep } from './SummaryStep'

vi.mock('../../../data/repositories/ai', () => ({
  // What the generateTastingProfile function really returns: lowercase tags.
  generateTastingProfile: vi.fn().mockResolvedValue({ nose: 'Honey.', palate: 'Vanilla.', finish: 'Oak.', flavors: ['brown sugar', 'vanilla', 'dark fruit'] }),
}))

let draft: PourDraft
function Harness({ initial }: { initial: Partial<PourDraft> }) {
  const [state, setState] = useState<PourDraft>({ ...blankDraft(), ...initial })
  draft = state
  return <SummaryStep draft={state} updateDraft={(patch) => setState((s) => ({ ...s, ...patch }))} />
}

async function ask(initial: Partial<PourDraft> = {}) {
  render(<Harness initial={initial} />)
  fireEvent.click(screen.getByRole('button', { name: /AI Tasting Note/ }))
  await screen.findByText('Did you taste any of these?')
}

it('adds no flavor by itself, and suggests only ones not already picked', async () => {
  await ask({ palateFlavors: ['Brown Sugar'] })
  expect(draft.palateFlavors).toEqual(['Brown Sugar'])
  expect(screen.queryByRole('button', { name: 'Brown Sugar' })).not.toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Vanilla' })).toHaveAttribute('aria-pressed', 'false')
})

it('adds a suggestion when tapped and removes it when tapped again', async () => {
  await ask()
  fireEvent.click(screen.getByRole('button', { name: 'Dark Fruit' }))
  expect(draft.palateFlavors).toEqual(['Dark Fruit'])
  fireEvent.click(screen.getByRole('button', { name: 'Dark Fruit' }))
  expect(draft.palateFlavors).toEqual([])
})

it('fills only empty notes, and knows which are still AXE’s words', async () => {
  await ask({ noseNotes: 'Dad’s workshop' })
  expect(draft).toMatchObject({ noseNotes: 'Dad’s workshop', palateNotes: 'Vanilla.', finishNotes: 'Oak.' })
  expect(untouchedAiNotes(draft)).toEqual(['palateNotes', 'finishNotes'])
  expect(untouchedAiNotes({ ...draft, palateNotes: 'Vanilla, and it really was.' })).toEqual(['finishNotes'])
})
