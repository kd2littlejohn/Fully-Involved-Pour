import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterAll, expect, it, vi } from 'vitest'
import type { Bottle, Memory, Pour, UserDoc } from '../../data/types'
import { PourStoryDetail } from '../../features/pourWizard/PourStoryDetail'
import { MilestonesRow } from '../../features/profile/MilestonesRow'
import { BlendBreakdownPage } from '../../pages/InfinityBottle/BlendBreakdownPage'
import { InfinityBottlesHomePage } from '../../pages/InfinityBottle/InfinityBottlesHomePage'
import { MemoryCard } from './MemoryCard'
import { PourStoryCard } from './PourStoryCard'

// Dates are calendar days. West of UTC, `new Date('2026-11-09')` is still
// the evening of Nov 8, which is what these screens used to show.
const tz = vi.hoisted(() => {
  const env = (globalThis as unknown as { process: { env: Record<string, string | undefined> } }).process.env
  const previous = env.TZ
  env.TZ = 'America/New_York'
  return { env, previous }
})
afterAll(() => {
  if (tz.previous === undefined) delete tz.env.TZ
  else tz.env.TZ = tz.previous
})

const bottle: Bottle = { id: 'b1', name: 'Heaven Hill', status: 'open' }
const pour: Pour = {
  id: 'p1', bottleId: 'b1', date: '2026-11-09', rating: 8,
  fip: { nose: 2, palate: 3, finish: 1.5, complexity: 0.8, value: 0.7, total: 8, noseAromas: [], palateFlavors: [] },
}
const memory = { id: 'm1', title: 'Porch', date: '2026-11-09', story: 'x', people: [] } as unknown as Memory
const infinityBottles = [
  {
    id: 'i1', name: 'Blend', createdAt: 1, archived: false,
    batches: [{ id: 'x', status: 'active', startedAt: '2026-11-09', additions: [{ id: 'a', bottleName: 'Heaven Hill', amountMl: 30, date: '2026-11-09' }], tastings: [] }],
  },
] as unknown as UserDoc['infinityBottles']

vi.mock('../../data/firebase', () => ({ auth: {}, db: {}, functions: {}, storage: {} }))
vi.mock('../../hooks/useAuth', () => ({ useAuth: () => ({ user: { uid: 'u1' }, loading: false }) }))
vi.mock('../../hooks/useUserData', () => ({
  useUserData: () => ({ userDoc: { bottles: [], pours: [], memories: [], infinityBottles, customLibrary: [], people: [] }, loading: false }),
}))

it('runs west of UTC', () => {
  expect(new Date('2026-11-09').getDate()).toBe(8)
})

it.each([
  ['pour detail', () => <PourStoryDetail pour={pour} bottle={bottle} onClose={() => {}} />],
  ['pour card', () => <PourStoryCard pour={pour} bottle={bottle} />],
  ['memory card', () => <MemoryCard memory={memory} />],
  ['milestones', () => <MilestonesRow milestones={[{ id: 'k', label: 'Bottle Kill', date: '2026-11-09' }]} />],
  ['Infinity Bottle list', () => <InfinityBottlesHomePage />],
  [
    'blend breakdown',
    () => (
      <Routes>
        <Route path="/:id" element={<BlendBreakdownPage />} />
      </Routes>
    ),
  ],
])('%s shows the day that was saved', (_name, screenUnderTest) => {
  const { container } = render(<MemoryRouter initialEntries={['/i1']}>{screenUnderTest()}</MemoryRouter>)
  expect(container.ownerDocument.body.textContent).toMatch(/Nov(ember)? 9, 2026/)
  expect(container.ownerDocument.body.textContent).not.toMatch(/Nov(ember)? 8, 2026/)
})

it('memory detail shows the day that was saved', () => {
  render(<MemoryCard memory={memory} />)
  fireEvent.click(screen.getAllByRole('button')[0]!)
  expect(document.body.textContent).toContain('November 9, 2026')
})
