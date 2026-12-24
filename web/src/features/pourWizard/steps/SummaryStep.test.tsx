import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { SummaryStep } from './SummaryStep'
import type { StepProps } from './StepProps'

vi.mock('../../../data/repositories/ai', () => ({
  // What the generateTastingProfile function really returns: lowercase tags.
  generateTastingProfile: vi.fn().mockResolvedValue({ nose: 'n', palate: 'p', finish: 'f', flavors: ['brown sugar', 'vanilla', 'dark fruit'] }),
}))

it('AI Tasting Note never adds a flavor that is already picked', async () => {
  const updateDraft = vi.fn()
  const draft = { nose: 2, palate: 3, finish: 1.5, complexity: 0.8, noseAromas: [], palateFlavors: ['Brown Sugar', 'Vanilla'], finishTags: [] }
  render(<SummaryStep {...({ draft, updateDraft, memoryPhoto: { url: undefined, onSelect: vi.fn(), onRemove: vi.fn() } } as unknown as StepProps)} />)
  fireEvent.click(screen.getByRole('button', { name: /AI Tasting Note/ }))
  await waitFor(() => expect(updateDraft).toHaveBeenCalled())
  // It changes no picked flavor, and suggests only the one that's missing.
  expect(updateDraft.mock.calls[0]![0]).not.toHaveProperty('palateFlavors')
  expect(updateDraft.mock.calls[0]![0].suggestedFlavors).toEqual(['Dark Fruit'])
})
