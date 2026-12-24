import { useState } from 'react'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import type { Pour } from '../../data/types'
import { blankDraft } from './draft'
import { FlavorPicker } from './FlavorPicker'
import { OptionalNote } from './OptionalNote'
import { StepProgress } from './StepProgress'
import { stepProgress } from './draftProgress'
import { getUsualFlavors, USUAL_COUNT } from './usualFlavors'

const pour = (id: string, noseAromas: string[], palateFlavors: string[]) => ({ id, fip: { noseAromas, palateFlavors } }) as unknown as Pour

describe('getUsualFlavors', () => {
  it('shows common flavors to someone new', () => {
    expect(getUsualFlavors([], 'noseAromas')).toHaveLength(USUAL_COUNT)
    expect(getUsualFlavors([], 'noseAromas')).toContain('Vanilla')
  })

  it('ranks by how many pours, per sense, once per pour, whatever the spelling', () => {
    const pours = [
      pour('1', ['Mint'], ['Fig', 'fig', 'Plum']),
      pour('2', ['Mint'], ['Plum', 'Rose']),
      pour('3', [], ['plum', 'Fig', 'Mystery Word']),
      pour('4', [], ['Mystery Word']),
    ]
    // Rose was picked once, and the unknown word has no chip.
    expect(getUsualFlavors(pours, 'palateFlavors').slice(0, 3)).toEqual(['Plum', 'Fig', 'Vanilla'])
    expect(getUsualFlavors(pours, 'palateFlavors')).not.toContain('Rose')
    expect(getUsualFlavors(pours, 'palateFlavors')).not.toContain('Mystery Word')
    expect(getUsualFlavors(pours, 'noseAromas')[0]).toBe('Mint')
  })

  it('survives pours without tasting details', () => {
    expect(getUsualFlavors([{ id: 'x' } as Pour], 'palateFlavors')).toHaveLength(USUAL_COUNT)
  })
})

function Harness({ initial = [] }: { initial?: string[] }) {
  const [selected, setSelected] = useState(initial)
  return (
    <FlavorPicker id="f" title="What did you taste?" noun="flavor" usuals={['Vanilla', 'Oak']} selected={selected}
      onToggle={(l) => setSelected((s) => (s.includes(l) ? s.filter((x) => x !== l) : [...s, l]))} />
  )
}
const names = () => screen.getAllByRole('button').map((b) => b.textContent)

describe('FlavorPicker', () => {
  it('lights up a usual in place', async () => {
    render(<Harness />)
    const before = names()
    await userEvent.click(screen.getByRole('button', { name: 'Vanilla' }))
    expect(screen.getByRole('button', { name: 'Vanilla' })).toHaveAttribute('aria-pressed', 'true')
    expect(names()).toEqual(before)
    expect(screen.getByText('1 picked')).toBeInTheDocument()
  })

  it('finds a flavor, adds it to the list, and keeps it there when untapped', async () => {
    render(<Harness />)
    await userEvent.type(screen.getByRole('searchbox', { name: 'Find another flavor' }), 'che')
    const results = screen.getByRole('group', { name: 'Search results' })
    expect(within(results).getAllByRole('button').map((b) => b.textContent)).toEqual(['Cherry', 'Dark Cherry'])
    await userEvent.click(within(results).getByRole('button', { name: 'Dark Cherry' }))
    await userEvent.clear(screen.getByRole('searchbox'))
    const chip = screen.getByRole('button', { name: 'Dark Cherry' })
    expect(chip).toHaveAttribute('aria-pressed', 'true')
    await userEvent.click(chip)
    expect(screen.getByRole('button', { name: 'Dark Cherry' })).toHaveAttribute('aria-pressed', 'false')
  })

  it('says so when nothing matches', async () => {
    render(<Harness />)
    await userEvent.type(screen.getByRole('searchbox'), 'zzz')
    expect(screen.getByText(/No match/)).toBeInTheDocument()
  })

  it('always shows what is picked, even words with no chip', () => {
    render(<Harness initial={['Fig', 'Vanilla Cream']} />)
    expect(screen.getByRole('button', { name: 'Fig' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: 'Vanilla Cream' })).toHaveAttribute('aria-pressed', 'true')
  })

  it('still has every family behind Browse all', async () => {
    render(<Harness />)
    expect(screen.queryByRole('button', { name: 'Fruit' })).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Browse all flavors' }))
    await userEvent.click(screen.getByRole('button', { name: 'Fruit' }))
    await userEvent.click(screen.getByRole('button', { name: 'Fig' }))
    expect(screen.getAllByRole('button', { name: 'Fig' })).toHaveLength(2)
  })
})

describe('OptionalNote', () => {
  const props = { id: 'n', label: 'Nose notes', placeholder: '', onChange: () => {} }
  it('opens when tapped', async () => {
    render(<OptionalNote {...props} value={undefined} />)
    expect(screen.queryByLabelText('Nose notes')).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Add a note' }))
    expect(screen.getByLabelText('Nose notes')).toHaveFocus()
  })
  it('is open when there is already a note, without stealing focus', () => {
    render(<OptionalNote {...props} value="Honey" />)
    expect(screen.getByLabelText('Nose notes')).toHaveValue('Honey')
    expect(screen.getByLabelText('Nose notes')).not.toHaveFocus()
  })
})

describe('progress', () => {
  it('fills from what is done, so skipped steps stay empty', () => {
    const draft = { ...blankDraft(), nose: 2, noseAromas: ['Oak'], finish: 1, buyAgain: 'maybe' as const }
    expect(stepProgress(draft, true)).toEqual([1, 1, 0, 0.5, 0.5, 1])
    expect(stepProgress(blankDraft(), false)).toEqual([1, 0, 0, 0, 0, 0])
  })
  it('counts the user’s own notes but not AXE’s', () => {
    const draft = { ...blankDraft(), noseNotes: 'Honey', palateNotes: 'Vanilla', aiNotes: { palateNotes: 'Vanilla' } }
    expect(stepProgress(draft, false).slice(1, 3)).toEqual([0.5, 0])
  })
  it('announces the step and how much is filled in', () => {
    render(<StepProgress progress={[1, 0.5, 0, 0, 0, 0]} activeIndex={1} />)
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuetext', 'Step 2 of 6, 25% filled in')
    expect(screen.getAllByTestId('step-fill')[1]).toHaveStyle({ width: '50%' })
  })
})
