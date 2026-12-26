import { fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import { BottleDetailsPage } from './BottleDetailsPage'
import type { Bottle, Pour } from '../../data/types'

const mockUseAuth = vi.fn()
const mockUseUserData = vi.fn()
const mockOpenAxe = vi.fn()

vi.mock('../../features/sommelier/SommelierProvider', () => ({
  useSommelier: () => ({ openAxe: mockOpenAxe }),
}))

vi.mock('../../hooks/useAuth', () => ({
  useAuth: () => mockUseAuth(),
}))

vi.mock('../../hooks/useUserData', () => ({
  useUserData: () => mockUseUserData(),
}))

vi.mock('../../features/faceoff/repository', () => ({
  castFaceoffVote: vi.fn().mockResolvedValue(undefined),
  getFaceoffTally: vi.fn().mockResolvedValue({ votesForA: 0, votesForB: 0 }),
}))

vi.mock('../../data/repositories/blindRoom', () => ({
  getBottleBlindHistory: vi.fn().mockResolvedValue([]),
}))

vi.mock('../../data/repositories/fipGuide', () => ({
  getFipGuide: vi.fn().mockResolvedValue(undefined),
}))

function renderPage(bottleId: string) {
  return render(
    <MemoryRouter initialEntries={[`/collection/${bottleId}`]}>
      <Routes>
        <Route path="/collection/:bottleId" element={<BottleDetailsPage />} />
        <Route path="/bottles/:bottleId/edit" element={<div>Edit Bottle Page</div>} />
        <Route path="/bottles/new" element={<div>Add Bottle Page</div>} />
      </Routes>
    </MemoryRouter>,
  )
}

async function openBottleMenu() {
  await userEvent.click(screen.getByRole('button', { name: 'Bottle actions' }))
}

const eagleRare: Bottle = {
  id: 'b1',
  name: 'Eagle Rare',
  distillery: 'Buffalo Trace',
  status: 'open',
  proof: 90,
  createdAt: new Date('2026-01-01').getTime(),
  openedDate: '2026-02-01',
}

const wellerSpecial: Bottle = {
  id: 'b2',
  name: 'Weller Special Reserve',
  distillery: 'Buffalo Trace',
  status: 'sealed',
  proof: 90,
  createdAt: new Date('2026-01-05').getTime(),
}

const pour: Pour = {
  id: 'p1',
  bottleId: 'b1',
  date: '2026-03-01',
  rating: 8.2,
  occasion: 'Porch time',
  fip: { nose: 2, palate: 3, finish: 1.6, complexity: 0.8, value: 0.8, total: 8.2, noseAromas: [], palateFlavors: [] },
}

const mockQuantity = vi.fn()
const mockFill = vi.fn().mockResolvedValue(undefined)
const mockDeleteBottle = vi.fn().mockResolvedValue(undefined)
const mockUpdateBottle = vi.fn().mockResolvedValue(undefined)

function mockSignedInWith(bottles: Bottle[], pours: Pour[] = []) {
  mockUseAuth.mockReturnValue({ user: { uid: 'u1' }, loading: false })
  mockUseUserData.mockReturnValue({
    userDoc: { bottles, pours, memories: [], infinityBottles: [], customLibrary: [], people: [] },
    loading: false,
    signedIn: true,
    addBottle: vi.fn(),
    updateQuantity: mockQuantity,
    updateFill: mockFill,
    updateBottle: mockUpdateBottle,
    deleteBottle: mockDeleteBottle,
  })
}

describe('BottleDetailsPage', () => {
  it('shows a not-found state for an unknown bottle id', () => {
    mockSignedInWith([eagleRare])
    renderPage('does-not-exist')
    expect(screen.getByText("We couldn't find this bottle.")).toBeInTheDocument()
  })

  it('opens AXE about this bottle from its inline entry, without changing the bottle', async () => {
    mockSignedInWith([eagleRare], [pour])
    renderPage('b1')
    await userEvent.click(screen.getByRole('button', { name: /Ask about this bottle/ }))
    expect(mockOpenAxe).toHaveBeenCalledWith({ screen: 'bottle', bottleId: 'b1' })
    expect(mockUpdateBottle).not.toHaveBeenCalled()
  })

  it('renders the Overview tab by default with bottle details', () => {
    mockSignedInWith([eagleRare], [pour])
    renderPage('b1')
    expect(screen.getByRole('heading', { name: 'Eagle Rare' })).toBeInTheDocument()
    expect(screen.getAllByText('90').length).toBeGreaterThan(0)
  })

  it('shows real Pour Stories under Your Take → Tasting History', async () => {
    mockSignedInWith([eagleRare], [pour])
    renderPage('b1')
    await userEvent.click(screen.getByRole('tab', { name: 'Your Take' }))
    await userEvent.click(screen.getByRole('button', { name: 'Pour Stories' }))
    expect(screen.getByText('Porch time', { exact: false })).toBeInTheDocument()
  })

  it('orders Journey events chronologically from real fields', async () => {
    mockSignedInWith([eagleRare], [pour])
    renderPage('b1')
    await userEvent.click(screen.getByRole('tab', { name: 'Your Take' }))
    const panel = screen.getByRole('tabpanel')
    const labels = within(panel)
      .getAllByText(/Added to your bar|Opened|Pour —/)
      .map((el) => el.textContent)
    expect(labels).toEqual(['Added to your bar', 'Opened', 'Pour — 8.2'])
  })

  it('opens a Pour Story quick view when a Journey pour event is clicked', async () => {
    mockSignedInWith([eagleRare], [pour])
    renderPage('b1')
    await userEvent.click(screen.getByRole('tab', { name: 'Your Take' }))
    await userEvent.click(screen.getByRole('button', { name: /Pour — 8\.2/ }))

    const dialog = screen.getByRole('dialog', { hidden: true })
    expect(within(dialog).getByRole('heading', { name: 'Eagle Rare' })).toBeInTheDocument()
  })

  it('does not make lifecycle events like "Added to your bar" clickable', async () => {
    mockSignedInWith([eagleRare], [pour])
    renderPage('b1')
    await userEvent.click(screen.getByRole('tab', { name: 'Your Take' }))

    expect(screen.queryByRole('button', { name: /Added to your bar/ })).not.toBeInTheDocument()
  })

  it('requires confirmation before deleting, then calls deleteBottle', async () => {
    mockSignedInWith([eagleRare], [pour])
    renderPage('b1')

    await openBottleMenu()
    await userEvent.click(screen.getByRole('menuitem', { name: 'Delete Bottle' }))
    expect(screen.getByText('Delete this bottle?')).toBeInTheDocument()
    expect(mockDeleteBottle).not.toHaveBeenCalled()

    await userEvent.click(screen.getByRole('button', { name: 'Confirm Delete' }))
    expect(mockDeleteBottle).toHaveBeenCalledWith('b1')
  })

  it('navigates to the edit route when Edit Bottle is picked from the menu', async () => {
    mockSignedInWith([eagleRare], [pour])
    renderPage('b1')

    await openBottleMenu()
    await userEvent.click(screen.getByRole('menuitem', { name: 'Edit Bottle' }))

    expect(screen.getByText('Edit Bottle Page')).toBeInTheDocument()
  })

  it('navigates to Add Bottle, prefilled, when Replace Bottle is picked from the menu', async () => {
    mockSignedInWith([eagleRare], [pour])
    renderPage('b1')

    await openBottleMenu()
    await userEvent.click(screen.getByRole('menuitem', { name: 'Replace Bottle' }))

    expect(screen.getByText('Add Bottle Page')).toBeInTheDocument()
  })

  it('toggles favorite status from the menu', async () => {
    mockSignedInWith([eagleRare], [pour])
    renderPage('b1')

    await openBottleMenu()
    await userEvent.click(screen.getByRole('menuitem', { name: 'Add to Favorites' }))

    expect(mockUpdateBottle).toHaveBeenCalledWith('b1', { favorite: true })
  })

  it('offers a Remove from Favorites label once a bottle is already a favorite', async () => {
    mockSignedInWith([{ ...eagleRare, favorite: true }], [pour])
    renderPage('b1')

    await openBottleMenu()
    await userEvent.click(screen.getByRole('menuitem', { name: 'Remove from Favorites' }))

    expect(mockUpdateBottle).toHaveBeenCalledWith('b1', { favorite: false })
  })

  it('adds a bottle to the replacement list from the menu', async () => {
    mockSignedInWith([eagleRare], [pour])
    renderPage('b1')

    await openBottleMenu()
    await userEvent.click(screen.getByRole('menuitem', { name: 'Add to Replacement List' }))

    expect(mockUpdateBottle).toHaveBeenCalledWith('b1', { wouldReplace: 'yes' })
  })

  it('offers to remove a bottle from the replacement list once flagged', async () => {
    mockSignedInWith([{ ...eagleRare, wouldReplace: 'yes' }], [pour])
    renderPage('b1')

    await openBottleMenu()
    await userEvent.click(screen.getByRole('menuitem', { name: 'Remove from Replacement List' }))

    expect(mockUpdateBottle).toHaveBeenCalledWith('b1', { wouldReplace: undefined })
  })

  it('offers Update Fill Level for a single open bottle, and applies the pick', async () => {
    mockSignedInWith([eagleRare], [pour])
    renderPage('b1')

    await openBottleMenu()
    await userEvent.click(screen.getByRole('menuitem', { name: 'Update Fill Level' }))
    await userEvent.click(screen.getByRole('button', { name: 'Quarter' }))

    await userEvent.click(screen.getByRole('button', { name: 'Save fill' }))
    expect(mockFill).toHaveBeenCalledWith(eagleRare, 'quarter')
  })

  it('does not offer Update Fill Level for a sealed bottle', async () => {
    mockSignedInWith([wellerSpecial], [])
    renderPage('b2')

    await openBottleMenu()
    expect(screen.queryByRole('menuitem', { name: 'Update Fill Level' })).not.toBeInTheDocument()
  })

  it('does not offer Change Status in the menu — the status pill itself is the shortcut', async () => {
    mockSignedInWith([eagleRare], [pour])
    renderPage('b1')

    await openBottleMenu()
    expect(screen.queryByRole('menuitem', { name: 'Change Status' })).not.toBeInTheDocument()
  })

  it('changes a sealed bottle to Opened in one tap, without going through Edit', async () => {
    mockSignedInWith([wellerSpecial], [])
    renderPage('b2')

    await userEvent.click(screen.getByRole('button', { name: 'Sealed' }))
    await userEvent.click(screen.getByRole('button', { name: 'Opened' }))

    expect(mockUpdateBottle).toHaveBeenCalledWith('b2', { status: 'open', openedDate: expect.any(String) })
  })

  it('shows the bottle’s current status as disabled and already marked "Current" in the picker', async () => {
    mockSignedInWith([eagleRare], [pour])
    renderPage('b1')

    await userEvent.click(screen.getByRole('button', { name: 'Opened' }))

    const current = screen.getByText('Current').closest('button')
    expect(current).toHaveTextContent('Opened')
    expect(current).toBeDisabled()
  })

  it('changes an open bottle to Finished, sets a finishedDate, and celebrates', async () => {
    mockSignedInWith([eagleRare], [pour])
    renderPage('b1')

    await userEvent.click(screen.getByRole('button', { name: 'Opened' }))
    await userEvent.click(screen.getByRole('button', { name: 'Finished' }))

    expect(mockUpdateBottle).toHaveBeenCalledWith('b1', { status: 'finished', finishedDate: expect.any(String) })
    expect(screen.getByText('🥃 Bottle Kill')).toBeInTheDocument()
    expect(screen.getByText(/You finished Eagle Rare after 1 pour/)).toBeInTheDocument()
  })

  it('does not celebrate when changing status to anything other than Finished', async () => {
    mockSignedInWith([wellerSpecial], [])
    renderPage('b2')

    await userEvent.click(screen.getByRole('button', { name: 'Sealed' }))
    await userEvent.click(screen.getByRole('button', { name: 'Opened' }))

    expect(screen.queryByText('🥃 Bottle Kill')).not.toBeInTheDocument()
  })

  it('opens a photo quick view when the bottle image is clicked', async () => {
    mockSignedInWith([eagleRare], [pour])
    renderPage('b1')

    await userEvent.click(screen.getByRole('button', { name: 'View photo' }))

    const dialog = screen.getByRole('dialog', { hidden: true })
    expect(within(dialog).getByText('Add Photo')).toBeInTheDocument()

    await userEvent.click(within(dialog).getByRole('button', { name: 'Close' }))
    expect(screen.queryByRole('dialog', { hidden: true })).not.toBeInTheDocument()
  })

  it('shows Replace Photo instead of Add Photo when the bottle already has an image', async () => {
    mockSignedInWith([{ ...eagleRare, imageUrl: 'https://example.com/eagle-rare.jpg' }], [pour])
    renderPage('b1')

    await userEvent.click(screen.getByRole('button', { name: 'View photo' }))

    expect(within(screen.getByRole('dialog', { hidden: true })).getByText('Replace Photo')).toBeInTheDocument()
  })

  it('toggles favorite status from the hero pill directly, not just the overflow menu', async () => {
    mockSignedInWith([eagleRare], [pour])
    renderPage('b1')

    await userEvent.click(screen.getByRole('button', { name: 'Favorite' }))

    expect(mockUpdateBottle).toHaveBeenCalledWith('b1', { favorite: true })
  })

  it('shows the hero favorite pill as active once the bottle is a favorite', () => {
    mockSignedInWith([{ ...eagleRare, favorite: true }], [pour])
    renderPage('b1')

    expect(screen.getByRole('button', { name: 'Favorite' })).toHaveAttribute('aria-pressed', 'true')
  })

  it('resolves a known distillery to its real city/state for the hero location line', () => {
    mockSignedInWith([eagleRare], [pour])
    renderPage('b1')

    expect(screen.getByText('Buffalo Trace · Frankfort, Kentucky')).toBeInTheDocument()
  })

  it('shows the fill level as a percentage in the Fill Level card, which opens the fill picker', async () => {
    mockSignedInWith([{ ...eagleRare, fillLevel: 'three-quarter' }], [pour])
    renderPage('b1')

    const card = screen.getByRole('button', { name: /75%\s*Fill Level/ })
    await userEvent.click(card)
    expect(screen.getByRole('button', { name: 'Quarter' })).toBeInTheDocument()
  })

  it('shows Proof, ABV (exact, from proof) and Size in the hero, with the age statement kept in Bottle Info', () => {
    mockSignedInWith([{ ...eagleRare, proof: 126.5, ageStatement: '10 Year', bottleSize: 750 }], [pour])
    renderPage('b1')

    expect(screen.getAllByText('Proof').length).toBeGreaterThan(0)
    expect(screen.getByText('ABV')).toBeInTheDocument()
    expect(screen.getByText('63.25%')).toBeInTheDocument()
    expect(screen.getByText('Size')).toBeInTheDocument()
    expect(screen.getAllByText('750ml').length).toBeGreaterThan(0)
    expect(screen.getByText('10 Year')).toBeInTheDocument()
  })

  it('marks a missing spec as not recorded instead of guessing it', () => {
    mockSignedInWith([{ ...eagleRare, proof: undefined, bottleSize: undefined }], [pour])
    renderPage('b1')

    expect(screen.getAllByText('Not recorded')).toHaveLength(3)
  })

  it('shows a purchase date card only from purchaseDate, never from the date added', () => {
    mockSignedInWith([{ ...eagleRare, purchaseDate: undefined, createdAt: Date.UTC(2026, 0, 5) }], [pour])
    const { unmount } = renderPage('b1')
    expect(screen.queryByText('Purchased')).not.toBeInTheDocument()
    unmount()

    mockSignedInWith([{ ...eagleRare, purchaseDate: '2026-10-13' }], [pour])
    renderPage('b1')
    expect(screen.getByText('Purchased')).toBeInTheDocument()
    expect(screen.getAllByText('Oct 13, 2026').length).toBeGreaterThan(0)
  })

  it('shows the batch from the bottle name in the hero and as the batch card when there is no FIP availability', () => {
    mockSignedInWith([{ ...eagleRare, name: 'Stagg Kentucky Straight Bourbon Batch 25A' }], [pour])
    renderPage('b1')

    expect(screen.getByRole('heading', { name: 'Stagg Kentucky Straight Bourbon Batch 25A' })).toBeInTheDocument()
    expect(screen.getByText('Batch / Release')).toBeInTheDocument()
  })

  it('offers Edit Bottle and View History as secondary actions', async () => {
    mockSignedInWith([eagleRare], [pour])
    renderPage('b1')

    await userEvent.click(screen.getByRole('button', { name: 'View History' }))
    expect(screen.getByRole('tab', { name: 'Your Take', selected: true })).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Edit Bottle' }))
    expect(screen.getByText('Edit Bottle Page')).toBeInTheDocument()
  })

  it('offers Add to Blend only for an open bottle', () => {
    mockSignedInWith([{ ...eagleRare, status: 'sealed' }], [pour])
    const { unmount } = renderPage('b1')
    expect(screen.queryByRole('button', { name: 'Add to Blend' })).not.toBeInTheDocument()
    unmount()

    mockSignedInWith([eagleRare], [pour])
    renderPage('b1')
    expect(screen.getByRole('button', { name: 'Add to Blend' })).toBeInTheDocument()
  })

  it('shows a type badge and the FIP tier name next to the score', () => {
    mockSignedInWith([{ ...eagleRare, type: 'Bourbon' }], [pour])
    renderPage('b1')

    expect(screen.getAllByText('Bourbon').length).toBeGreaterThan(0)
    // Eagle Rare's only pour rates 8.2 -> Working Fire tier.
    expect(screen.getByText('Working Fire')).toBeInTheDocument()
  })

  it('offers Start a Pour as a prominent, always-visible primary action', () => {
    mockSignedInWith([eagleRare], [pour])
    renderPage('b1')

    expect(screen.getByRole('button', { name: 'Start a Pour' })).toBeInTheDocument()
  })

  it('opens the pour-type chooser, defaulting straight to this bottle, when Start a Pour is tapped', async () => {
    mockSignedInWith([eagleRare], [pour])
    renderPage('b1')

    await userEvent.click(screen.getByRole('button', { name: 'Start a Pour' }))

    expect(screen.getByText('Pouring Eagle Rare')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Quick Pour/ })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Pour Story/ })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Compare/ })).toBeInTheDocument()
  })

  it('initializes the Compare tab from location.state.initialTab (Compare routing target)', () => {
    mockSignedInWith([eagleRare, wellerSpecial], [pour])
    render(
      <MemoryRouter initialEntries={[{ pathname: '/collection/b1', state: { initialTab: 'compare' } }]}>
        <Routes>
          <Route path="/collection/:bottleId" element={<BottleDetailsPage />} />
        </Routes>
      </MemoryRouter>,
    )

    // Compare now lives on the Flavor Profile tab.
    expect(screen.getByRole('tab', { name: 'Flavor Profile', selected: true })).toBeInTheDocument()
    expect(screen.getByLabelText('Compare with')).toBeInTheDocument()
  })

  it('renders the Your Take card with the current score', () => {
    mockSignedInWith([eagleRare], [pour])
    renderPage('b1')

    expect(screen.getByRole('heading', { name: 'Your Take' })).toBeInTheDocument()
    expect(screen.getAllByText('8.2').length).toBeGreaterThan(0)
  })

  it('saves a Your Take pick directly to the bottle', async () => {
    mockSignedInWith([eagleRare], [pour])
    renderPage('b1')

    await userEvent.click(screen.getByRole('tab', { name: 'Your Take' }))
    await userEvent.click(screen.getByRole('button', { name: 'Absolutely' }))

    expect(mockUpdateBottle).toHaveBeenCalledWith('b1', { buyAgain: 'absolutely' })
  })

  it('compares two bottles side by side once one is selected', async () => {
    mockSignedInWith([eagleRare, wellerSpecial], [pour])
    renderPage('b1')
    await userEvent.click(screen.getByRole('tab', { name: 'Flavor Profile' }))
    await userEvent.selectOptions(screen.getByLabelText('Compare with'), 'b2')
    expect(screen.getByRole('columnheader', { name: 'Weller Special Reserve' })).toBeInTheDocument()
    expect(screen.getAllByText('8.2').length).toBeGreaterThan(0)
  })
})

it('stages a sealed fill, cancels without writing, and allows retry after a failed save', async () => {
  mockFill.mockClear()
  mockSignedInWith([wellerSpecial])
  renderPage('b2')
  const tap = (name: string) => userEvent.click(screen.getByRole('button', { name }))
  await tap('Set fill')
  expect(screen.getByText(/will mark this bottle as opened/)).toBeVisible()
  await tap('Half')
  await tap('Cancel')
  expect(mockFill).not.toHaveBeenCalled()
  await tap('Set fill')
  expect(screen.getByRole('button', { name: 'Save fill' })).toBeDisabled()
  await tap('Half')
  mockFill.mockRejectedValueOnce(new Error('offline'))
  await tap('Save fill')
  expect(await screen.findByRole('alert')).toHaveTextContent('Couldn’t save')
  await tap('Save fill')
  expect(mockFill).toHaveBeenLastCalledWith(wellerSpecial, 'half')
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
})

it('lets a count-only entry change quantity with cancel, failure and retry', async () => {
  mockQuantity.mockClear()
  const bottle = { ...eagleRare, quantity: 3 }
  mockSignedInWith([bottle])
  renderPage('b1')
  const tap = (name: string) => userEvent.click(screen.getByRole('button', { name }))
  await tap('Quantity · 3')
  await tap('Increase quantity')
  await tap('Cancel')
  expect(mockQuantity).not.toHaveBeenCalled()
  await tap('Quantity · 3')
  await tap('Decrease quantity')
  mockQuantity.mockRejectedValueOnce(new Error('offline'))
  await tap('Save quantity')
  expect(await screen.findByRole('alert')).toHaveTextContent('Couldn’t save quantity')
  await tap('Save quantity')
  expect(mockQuantity).toHaveBeenLastCalledWith(bottle, expect.objectContaining({ target: 2 }))
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
})

describe('saved barcode reference', () => {
  const scanned: Bottle = {
    ...eagleRare, name: 'E.H. Taylor, Jr. Straight Rye', proof: 100,
    bottleSize: 750, upc: '00088004005504',
  }

  it('shows a credited reference on reopen and links the producer in the viewer', async () => {
    mockSignedInWith([scanned])
    renderPage('b1')
    const view = screen.getByRole('button', { name: 'View photo' })
    const image = within(view).getByRole('img', { name: /Buffalo Trace reference/ })
    expect(image).toHaveAttribute('referrerpolicy', 'no-referrer')
    await userEvent.click(view)
    expect(screen.getByRole('link', { name: /Buffalo Trace reference/ }))
      .toHaveAttribute('href', expect.stringContaining('https://www.buffalotracedistillery.com/'))
  })

  it('restores the placeholder on image failure', () => {
    mockSignedInWith([scanned])
    renderPage('b1')
    const view = screen.getByRole('button', { name: 'View photo' })
    fireEvent.error(within(view).getByRole('img', { name: /Buffalo Trace reference/ }))
    expect(view.querySelector('img')).toBeNull()
    expect(view.firstElementChild).toBeTruthy()
  })

  it.each([
    { name: scanned.name + ' Single Barrel' }, { proof: 101 },
    { bottleSize: 375 }, { upc: '06647988' }, { upc: undefined },
  ])('does not guess a reference for %o', change => {
    mockSignedInWith([{ ...scanned, ...change }])
    renderPage('b1')
    expect(screen.queryByRole('img', { name: /reference/i })).toBeNull()
  })
})
