import { act, fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'
import { FlavorTagCleanup } from './FlavorTagCleanup'

const download = vi.fn()
const apply = vi.fn()
const before = ['Brown Sugar', 'Vanilla', 'brown sugar', 'vanilla']
const userDoc = {
  bottles: [{ id: 'hh', name: 'Heaven Hill Double Mash', status: 'open' }],
  pours: [{ id: 'p1', bottleId: 'hh', date: '2026-11-08', rating: 8.2, fip: { noseAromas: [], palateFlavors: before } }],
}
vi.mock('../../features/profile/dataExport', () => ({ downloadUserDataExport: (...a: unknown[]) => download(...a) }))
vi.mock('../../hooks/useUserData', () => ({ useUserData: () => ({ userDoc, applyPourTagChanges: apply }) }))

beforeEach(() => vi.clearAllMocks())
const applyButton = () => screen.getByRole('button', { name: 'Apply to 1 pour' })
const change = { pourId: 'p1', field: 'palateFlavors', before, after: ['Brown Sugar', 'Vanilla'] }

it('shows the dry run and writes nothing until a backup was downloaded and Apply is pressed', async () => {
  apply.mockResolvedValue({ applied: 1, skipped: 0 })
  render(<FlavorTagCleanup />)
  expect(screen.getByText('Heaven Hill Double Mash, Nov 8, 2026')).toBeInTheDocument()
  expect(screen.getByText('Brown Sugar, Vanilla, brown sugar, vanilla')).toBeInTheDocument()
  expect(screen.getByText('Brown Sugar, Vanilla')).toBeInTheDocument()
  expect(applyButton()).toBeDisabled()

  fireEvent.click(screen.getByRole('button', { name: 'Download Backup' }))
  expect(download).toHaveBeenCalledWith(userDoc)
  expect(apply).not.toHaveBeenCalled()

  await act(async () => fireEvent.click(applyButton()))
  expect(apply).toHaveBeenCalledWith([change])
  await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Undo' })))
  expect(apply).toHaveBeenLastCalledWith([{ ...change, before: change.after, after: before }])
})

it('says nothing was changed when saving fails', async () => {
  apply.mockRejectedValue(new Error('offline'))
  render(<FlavorTagCleanup />)
  fireEvent.click(screen.getByRole('button', { name: 'Download Backup' }))
  await act(async () => fireEvent.click(applyButton()))
  expect(screen.getByRole('alert')).toHaveTextContent('Nothing was changed')
})
