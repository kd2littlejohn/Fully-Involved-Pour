import { fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import { CollectionPage } from './CollectionPage'
import type { Bottle } from '../../data/types'

const mockUseAuth = vi.fn()
const mockUseUserData = vi.fn()
const mockAddBottle = vi.fn().mockResolvedValue(undefined)
const mockDeleteBottles = vi.fn().mockResolvedValue(undefined)
const mockNavigate = vi.fn()

vi.mock('../../hooks/useAuth', () => ({
  useAuth: () => mockUseAuth(),
}))

vi.mock('../../hooks/useUserData', () => ({
  useUserData: () => mockUseUserData(),
}))

vi.mock('react-router-dom', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react-router-dom')>()
  return { ...actual, useNavigate: () => mockNavigate }
})

// Many tests exercise the rarity chart, which lives in the collapsible collection overview — expanded here unless a test opts out.
function renderCollection(initialEntries: string[] = ['/collection'], { expand = true } = {}) {
  const result = render(
    <MemoryRouter initialEntries={initialEntries}>
      <CollectionPage />
    </MemoryRouter>,
  )
  const overview = screen.queryByRole('button', { expanded: false, name: /Collection insights/ })
  if (expand && overview) fireEvent.click(overview)
  return result
}

const bottles: Bottle[] = [
  { id: 'b1', name: 'Eagle Rare', status: 'open', distillery: 'Buffalo Trace', createdAt: 1 },
  { id: 'b2', name: 'Weller 12', status: 'sealed', distillery: 'Buffalo Trace', createdAt: 2 },
  { id: 'b3', name: 'Pappy 15 (wishlist)', status: 'wishlist', distillery: 'Old Rip Van Winkle', createdAt: 3 },
  { id: 'b4', name: 'Favorite Pick', status: 'sealed', favorite: true, createdAt: 4 },
  { id: 'b5', name: 'Elmer T. Lee', status: 'incoming', createdAt: 5 },
]

async function openBarMenu() {
  await userEvent.click(screen.getByRole('button', { name: 'My Bar options' }))
}

describe('CollectionPage', () => {
  it('shows a sign-in prompt when signed out', () => {
    mockUseAuth.mockReturnValue({ user: null, loading: false })
    mockUseUserData.mockReturnValue({
      userDoc: { bottles: [], pours: [], memories: [], infinityBottles: [], customLibrary: [], people: [] },
      loading: false,
      signedIn: false,
      addBottle: mockAddBottle,
    })

    renderCollection()

    expect(screen.getByText('Your whiskey journey starts here.')).toBeInTheDocument()
  })

  it('reaches Infinity Bottle and Explore Whiskey from the menu', async () => {
    mockUseAuth.mockReturnValue({ user: { uid: 'u1' }, loading: false })
    mockUseUserData.mockReturnValue({
      userDoc: { bottles, pours: [], memories: [], infinityBottles: [], customLibrary: [], people: [] },
      loading: false,
      signedIn: true,
      addBottle: mockAddBottle,
    })

    renderCollection()

    await openBarMenu()
    await userEvent.click(screen.getByRole('menuitem', { name: 'Explore Whiskey' }))
    expect(mockNavigate).toHaveBeenCalledWith('/discover')

    await openBarMenu()
    await userEvent.click(screen.getByRole('menuitem', { name: 'Infinity Bottle' }))
    expect(mockNavigate).toHaveBeenCalledWith('/collection/infinity')
  })

  it('deep-links into the Opened filter via ?filter=open, for Home\'s Open Bottles "View All"', () => {
    mockUseAuth.mockReturnValue({ user: { uid: 'u1' }, loading: false })
    mockUseUserData.mockReturnValue({
      userDoc: { bottles, pours: [], memories: [], infinityBottles: [], customLibrary: [], people: [] },
      loading: false,
      signedIn: true,
      addBottle: mockAddBottle,
    })

    renderCollection(['/collection?filter=open'])

    expect(screen.getByRole('button', { name: 'Open' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: 'All' })).toHaveAttribute('aria-pressed', 'false')
  })

  it('filters the grid by status when a chip is clicked', async () => {
    mockUseAuth.mockReturnValue({ user: { uid: 'u1' }, loading: false })
    mockUseUserData.mockReturnValue({
      userDoc: { bottles, pours: [], memories: [], infinityBottles: [], customLibrary: [], people: [] },
      loading: false,
      signedIn: true,
      addBottle: mockAddBottle,
    })

    renderCollection()

    expect(screen.getByText('Eagle Rare')).toBeInTheDocument()
    expect(screen.getByText('Weller 12')).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Sealed' }))

    expect(screen.getByText('Weller 12')).toBeInTheDocument()
    expect(screen.getByText('Favorite Pick')).toBeInTheDocument()
    expect(screen.queryByText('Eagle Rare')).not.toBeInTheDocument()
    expect(screen.queryByText(/Pappy 15/)).not.toBeInTheDocument()
  })

  it('hides wishlist, incoming and finished bottles from All, but still finds them by filter and by search', async () => {
    mockUseAuth.mockReturnValue({ user: { uid: 'u1' }, loading: false })
    const finished: Bottle = { id: 'b6', name: 'Old Friend', status: 'finished', createdAt: 6 }
    mockUseUserData.mockReturnValue({
      userDoc: { bottles: [...bottles, finished], pours: [], memories: [], infinityBottles: [], customLibrary: [], people: [] },
      loading: false,
      signedIn: true,
    })
    renderCollection()
    expect(screen.queryByText(/Pappy 15/)).not.toBeInTheDocument()
    expect(screen.queryByText('Old Friend')).not.toBeInTheDocument()
    expect(screen.queryByText('Elmer T. Lee')).not.toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'More Filters' }))
    await userEvent.click(screen.getByRole('button', { name: /^Wishlist/ }))
    expect(screen.getByText(/Pappy 15/)).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'All' }))
    await userEvent.type(screen.getByRole('searchbox'), 'old friend')
    expect(screen.getByText('Old Friend')).toBeInTheDocument()
  })

  it('offers Finished and Low Fill, once summary tiles, in the More Filters sheet', async () => {
    mockUseAuth.mockReturnValue({ user: { uid: 'u1' }, loading: false })
    mockUseUserData.mockReturnValue({
      userDoc: { bottles, pours: [], memories: [], infinityBottles: [], customLibrary: [], people: [] },
      loading: false,
      signedIn: true,
    })
    renderCollection()
    await userEvent.click(screen.getByRole('button', { name: 'More Filters' }))
    const sheet = within(screen.getByRole('dialog'))
    expect(sheet.getByRole('button', { name: /^Finished/ })).toBeInTheDocument()
    expect(sheet.getByRole('button', { name: /^Low Fill/ })).toBeInTheDocument()
  })

  it('filters to incoming bottles via the More Filters sheet', async () => {
    mockUseAuth.mockReturnValue({ user: { uid: 'u1' }, loading: false })
    mockUseUserData.mockReturnValue({
      userDoc: { bottles, pours: [], memories: [], infinityBottles: [], customLibrary: [], people: [] },
      loading: false,
      signedIn: true,
      addBottle: mockAddBottle,
    })

    renderCollection()

    await userEvent.click(screen.getByRole('button', { name: 'More Filters' }))
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: /^Incoming/ }))

    expect(screen.getByText('Elmer T. Lee')).toBeInTheDocument()
    expect(screen.queryByText('Eagle Rare')).not.toBeInTheDocument()
  })

  it('searches by bottle name', async () => {
    mockUseAuth.mockReturnValue({ user: { uid: 'u1' }, loading: false })
    mockUseUserData.mockReturnValue({
      userDoc: { bottles, pours: [], memories: [], infinityBottles: [], customLibrary: [], people: [] },
      loading: false,
      signedIn: true,
      addBottle: mockAddBottle,
    })
    renderCollection()

    await userEvent.type(screen.getByLabelText('Search your bar'), 'eagle')

    expect(screen.getByText('Eagle Rare')).toBeInTheDocument()
    expect(screen.queryByText('Weller 12')).not.toBeInTheDocument()
  })

  it('searches by distillery', async () => {
    mockUseAuth.mockReturnValue({ user: { uid: 'u1' }, loading: false })
    mockUseUserData.mockReturnValue({
      userDoc: { bottles, pours: [], memories: [], infinityBottles: [], customLibrary: [], people: [] },
      loading: false,
      signedIn: true,
      addBottle: mockAddBottle,
    })
    renderCollection()

    await userEvent.type(screen.getByLabelText('Search your bar'), 'buffalo trace')

    expect(screen.getByText('Eagle Rare')).toBeInTheDocument()
    expect(screen.getByText('Weller 12')).toBeInTheDocument()
    expect(screen.queryByText(/Pappy 15/)).not.toBeInTheDocument()
  })

  it('combines search with the active status filter and updates summary counts', async () => {
    mockUseAuth.mockReturnValue({ user: { uid: 'u1' }, loading: false })
    mockUseUserData.mockReturnValue({
      userDoc: { bottles, pours: [], memories: [], infinityBottles: [], customLibrary: [], people: [] },
      loading: false,
      signedIn: true,
      addBottle: mockAddBottle,
    })
    renderCollection()

    await userEvent.type(screen.getByLabelText('Search your bar'), 'buffalo trace')
    expect(screen.getByRole('button', { name: '2 bottles, 1 open, 1 sealed. Collection insights' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Sealed' }))

    expect(screen.getByText('Weller 12')).toBeInTheDocument()
    expect(screen.queryByText('Eagle Rare')).not.toBeInTheDocument() // open, not sealed
    expect(screen.queryByText('Favorite Pick')).not.toBeInTheDocument() // sealed, but no distillery match
  })

  it('names an active More filter on its chip, and All clears it', async () => {
    mockUseAuth.mockReturnValue({ user: { uid: 'u1' }, loading: false })
    mockUseUserData.mockReturnValue({
      userDoc: { bottles, pours: [], memories: [], infinityBottles: [], customLibrary: [], people: [] },
      loading: false,
      signedIn: true,
      addBottle: mockAddBottle,
    })
    renderCollection()

    await userEvent.click(screen.getByRole('button', { name: 'More Filters' }))
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: /^Favorites/ }))
    expect(screen.getByRole('button', { name: 'More Filters: Favorites' })).toBeInTheDocument()
    expect(screen.queryByText('Eagle Rare')).not.toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'All' }))
    expect(screen.getByRole('button', { name: 'More Filters' })).toBeInTheDocument()
    expect(screen.getByText('Eagle Rare')).toBeInTheDocument()
  })

  it('offers to clear the filter from the empty state when a filtered view has no matches', async () => {
    mockUseAuth.mockReturnValue({ user: { uid: 'u1' }, loading: false })
    mockUseUserData.mockReturnValue({
      userDoc: { bottles: [{ id: 'b1', name: 'Eagle Rare', status: 'open', createdAt: 1 }], pours: [], memories: [], infinityBottles: [], customLibrary: [], people: [] },
      loading: false,
      signedIn: true,
      addBottle: mockAddBottle,
    })
    renderCollection()

    await userEvent.click(screen.getByRole('button', { name: 'Sealed' }))
    expect(screen.getByText('No bottles match Sealed right now.')).toBeInTheDocument()

    const clearButtons = screen.getAllByRole('button', { name: 'Clear Filters' })
    await userEvent.click(clearButtons[clearButtons.length - 1]!)
    expect(screen.getByText('Eagle Rare')).toBeInTheDocument()
  })

  it('shows a "no matches" empty state for a search with no results', async () => {
    mockUseAuth.mockReturnValue({ user: { uid: 'u1' }, loading: false })
    mockUseUserData.mockReturnValue({
      userDoc: { bottles, pours: [], memories: [], infinityBottles: [], customLibrary: [], people: [] },
      loading: false,
      signedIn: true,
      addBottle: mockAddBottle,
    })
    renderCollection()

    await userEvent.type(screen.getByLabelText('Search your bar'), 'nonexistent bottle')

    expect(screen.getByText('No bottles match "nonexistent bottle".')).toBeInTheDocument()
  })

  it('navigates to the Add Bottle page when Add a Bottle is clicked', async () => {
    mockUseAuth.mockReturnValue({ user: { uid: 'u1' }, loading: false })
    mockUseUserData.mockReturnValue({
      userDoc: { bottles: [], pours: [], memories: [], infinityBottles: [], customLibrary: [], people: [] },
      loading: false,
      signedIn: true,
      addBottle: mockAddBottle,
    })

    renderCollection()

    await userEvent.click(screen.getByRole('button', { name: 'Add a Bottle' }))

    expect(mockNavigate).toHaveBeenCalledWith('/bottles/new')
  })

  it('switches between grid and list view', async () => {
    mockUseAuth.mockReturnValue({ user: { uid: 'u1' }, loading: false })
    mockUseUserData.mockReturnValue({
      userDoc: { bottles, pours: [], memories: [], infinityBottles: [], customLibrary: [], people: [] },
      loading: false,
      signedIn: true,
      addBottle: mockAddBottle,
    })
    renderCollection()

    await openBarMenu()
    expect(screen.getByRole('button', { name: 'Grid view' })).toHaveAttribute('aria-pressed', 'true')

    await userEvent.click(screen.getByRole('button', { name: 'List view' }))

    expect(screen.getByRole('button', { name: 'List view' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: 'Grid view' })).toHaveAttribute('aria-pressed', 'false')
    expect(screen.getAllByText('Eagle Rare').length).toBeGreaterThan(0)
  })

  it('selects all and bulk-deletes with confirmation', async () => {
    mockUseAuth.mockReturnValue({ user: { uid: 'u1' }, loading: false })
    mockUseUserData.mockReturnValue({
      userDoc: { bottles, pours: [], memories: [], infinityBottles: [], customLibrary: [], people: [] },
      loading: false,
      signedIn: true,
      addBottle: mockAddBottle,
      deleteBottles: mockDeleteBottles,
    })
    renderCollection()

    await openBarMenu()
    await userEvent.click(screen.getByRole('menuitem', { name: 'Select bottles' }))
    await userEvent.click(screen.getByRole('button', { name: 'Select All' }))
    expect(screen.getByText('3 selected')).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Delete Selected' }))
    expect(screen.getByText('Delete 3 bottles?')).toBeInTheDocument()
    expect(mockDeleteBottles).not.toHaveBeenCalled()

    await userEvent.click(screen.getByRole('button', { name: 'Confirm Delete' }))
    expect(mockDeleteBottles).toHaveBeenCalledWith(['b1', 'b2', 'b4'])
  })

  it('sorts bottles by name when a sort option is chosen', async () => {
    mockUseAuth.mockReturnValue({ user: { uid: 'u1' }, loading: false })
    mockUseUserData.mockReturnValue({
      userDoc: { bottles, pours: [], memories: [], infinityBottles: [], customLibrary: [], people: [] },
      loading: false,
      signedIn: true,
      addBottle: mockAddBottle,
    })
    renderCollection()

    await openBarMenu()
    await userEvent.selectOptions(screen.getByLabelText('Sort bottles'), 'name-asc')

    const hrefs = screen.getAllByRole('link').map((el) => el.getAttribute('href') ?? '')
    const eagleIndex = hrefs.indexOf('/collection/b1') // Eagle Rare
    const wellerIndex = hrefs.indexOf('/collection/b2') // Weller 12
    expect(eagleIndex).toBeGreaterThanOrEqual(0)
    expect(eagleIndex).toBeLessThan(wellerIndex)
  })

  it('selects individual bottles by clicking their card', async () => {
    mockUseAuth.mockReturnValue({ user: { uid: 'u1' }, loading: false })
    mockUseUserData.mockReturnValue({
      userDoc: { bottles, pours: [], memories: [], infinityBottles: [], customLibrary: [], people: [] },
      loading: false,
      signedIn: true,
      addBottle: mockAddBottle,
      deleteBottles: mockDeleteBottles,
    })
    renderCollection()

    await openBarMenu()
    await userEvent.click(screen.getByRole('menuitem', { name: 'Select bottles' }))
    await userEvent.click(screen.getByRole('checkbox', { name: 'Eagle Rare' }))

    expect(screen.getByText('1 selected')).toBeInTheDocument()
    expect(screen.getByRole('checkbox', { name: 'Eagle Rare' })).toHaveAttribute('aria-checked', 'true')
  })
})

describe('CollectionPage — rarity chart and filter', () => {
  const rarityBottles: Bottle[] = [
    { id: 'r1', name: 'Eagle Rare', status: 'open', distillery: 'Buffalo Trace', createdAt: 1, rarity: 'rare', raritySource: 'manual' },
    { id: 'r2', name: 'Weller 12', status: 'sealed', distillery: 'Buffalo Trace', createdAt: 2, rarity: 'common', raritySource: 'manual' },
    { id: 'r3', name: 'Unclassified Bottle', status: 'sealed', createdAt: 3 },
    { id: 'r4', name: 'Pappy 15 (wishlist)', status: 'wishlist', createdAt: 4, rarity: 'unicorn', raritySource: 'manual' },
    { id: 'r5', name: 'Pending Bottle', status: 'open', createdAt: 5, raritySuggestion: { rarity: 'rare', confidence: 'high', reason: 'x', identityKey: 'k', generatedAt: 1, classifierVersion: 'rarity-v1' } },
  ]

  function renderWithRarityBottles() {
    mockUseAuth.mockReturnValue({ user: { uid: 'u1' }, loading: false })
    mockUseUserData.mockReturnValue({
      userDoc: { bottles: rarityBottles, pours: [], memories: [], infinityBottles: [], customLibrary: [], people: [] },
      loading: false,
      signedIn: true,
      addBottle: mockAddBottle,
    })
    return renderCollection()
  }

  function legend() {
    return within(screen.getByTestId('rarity-legend'))
  }

  it('the chart total excludes wishlist bottles (Pappy 15) even though it has a confirmed rarity', () => {
    renderWithRarityBottles()
    // 4 owned bottles (r1, r2, r3, r5) out of 5 total — r4 is wishlist and excluded.
    expect(screen.getByText('4')).toBeInTheDocument()
  })

  it('clicking the Rare legend row filters the list to only Rare bottles', async () => {
    renderWithRarityBottles()
    await userEvent.click(legend().getByRole('button', { name: /^Rare:/ }))

    expect(screen.getByText('Eagle Rare')).toBeInTheDocument()
    expect(screen.queryByText('Weller 12')).not.toBeInTheDocument()
    expect(screen.queryByText('Unclassified Bottle')).not.toBeInTheDocument()
  })

  it('clicking Unclassified shows bottles without confirmed rarity, including one with a pending suggestion', async () => {
    renderWithRarityBottles()
    await userEvent.click(legend().getByRole('button', { name: /^Unclassified:/ }))

    expect(screen.getByText('Unclassified Bottle')).toBeInTheDocument()
    expect(screen.getByText('Pending Bottle')).toBeInTheDocument()
    expect(screen.queryByText('Eagle Rare')).not.toBeInTheDocument()
  })

  it('clicking the active row again clears the rarity filter', async () => {
    renderWithRarityBottles()
    await userEvent.click(legend().getByRole('button', { name: /^Rare:/ }))
    expect(screen.queryByText('Weller 12')).not.toBeInTheDocument()

    await userEvent.click(legend().getByRole('button', { name: /^Rare:/ }))
    expect(screen.getByText('Weller 12')).toBeInTheDocument()
  })

  it('"All Bottles" clears the rarity filter', async () => {
    renderWithRarityBottles()
    await userEvent.click(legend().getByRole('button', { name: /^Rare:/ }))
    await userEvent.click(screen.getByRole('button', { name: 'All Bottles' }))
    expect(screen.getByText('Weller 12')).toBeInTheDocument()
  })

  it('selecting a different rarity switches the filter rather than combining additively', async () => {
    renderWithRarityBottles()
    await userEvent.click(legend().getByRole('button', { name: /^Rare:/ }))
    await userEvent.click(legend().getByRole('button', { name: /^Common:/ }))

    expect(screen.getByText('Weller 12')).toBeInTheDocument()
    expect(screen.queryByText('Eagle Rare')).not.toBeInTheDocument()
  })

  it('the rarity filter combines with search (AND, not OR)', async () => {
    renderWithRarityBottles()
    await userEvent.click(legend().getByRole('button', { name: /^Common:/ }))
    await userEvent.type(screen.getByLabelText('Search your bar'), 'weller')
    expect(screen.getByText('Weller 12')).toBeInTheDocument()

    await userEvent.clear(screen.getByLabelText('Search your bar'))
    await userEvent.type(screen.getByLabelText('Search your bar'), 'eagle')
    expect(screen.queryByText('Weller 12')).not.toBeInTheDocument()
    // Eagle Rare is Rare, not Common — the AND of search+rarity matches
    // nothing; the rarity-scoped zero-results message takes precedence.
    expect(screen.getByText('No bottles match Common right now.')).toBeInTheDocument()
  })

  it('the rarity filter combines with an existing status filter', async () => {
    renderWithRarityBottles()
    await userEvent.click(screen.getByRole('button', { name: 'Sealed' }))
    await userEvent.click(legend().getByRole('button', { name: /^Rare:/ }))

    // Eagle Rare is Rare but status 'open', not 'sealed' — excluded by the AND.
    expect(screen.queryByText('Eagle Rare')).not.toBeInTheDocument()
  })

  it('shows a rarity-specific zero-results state when nothing matches', async () => {
    renderWithRarityBottles()
    await userEvent.click(legend().getByRole('button', { name: /^Uncommon:/ }))
    expect(screen.getByText('No bottles match Uncommon right now.')).toBeInTheDocument()
  })

  it('reflects an active rarity filter in the count line', async () => {
    renderWithRarityBottles()
    await userEvent.click(legend().getByRole('button', { name: /^Rare:/ }))
    expect(screen.getByRole('button', { name: /^1 bottle, 1 open, 0 sealed/ })).toBeInTheDocument()
  })

  it('shows the "Rarity Suggestions" action only when there are eligible Unclassified bottles', async () => {
    renderWithRarityBottles()
    await openBarMenu()
    await userEvent.click(screen.getByRole('menuitem', { name: /^Rarity Suggestions/ }))
    expect(mockNavigate).toHaveBeenCalledWith('/collection/rarity-review')
  })

  it('hides "Rarity Suggestions" when every owned bottle is already classified', async () => {
    mockUseAuth.mockReturnValue({ user: { uid: 'u1' }, loading: false })
    mockUseUserData.mockReturnValue({
      userDoc: {
        bottles: [{ id: 'r1', name: 'Eagle Rare', status: 'open', createdAt: 1, rarity: 'rare', raritySource: 'manual' }],
        pours: [],
        memories: [],
        infinityBottles: [],
        customLibrary: [],
        people: [],
      },
      loading: false,
      signedIn: true,
      addBottle: mockAddBottle,
    })
    renderCollection()
    await openBarMenu()
    expect(screen.queryByRole('menuitem', { name: /Rarity Suggestions/ })).not.toBeInTheDocument()
  })
})

describe('CollectionPage — compact header and quick filter chips', () => {
  const chipBottles: Bottle[] = [
    { id: 'c1', name: 'Eagle Rare', status: 'open', createdAt: 1, rarity: 'rare', raritySource: 'manual' },
    { id: 'c2', name: 'Weller 12', status: 'sealed', createdAt: 2, rarity: 'uncommon', raritySource: 'manual' },
    { id: 'c3', name: 'Blantons', status: 'sealed', createdAt: 3, rarity: 'rare', raritySource: 'manual' },
  ]

  function renderChips() {
    mockUseAuth.mockReturnValue({ user: { uid: 'u1' }, loading: false })
    mockUseUserData.mockReturnValue({
      userDoc: { bottles: chipBottles, pours: [], memories: [], infinityBottles: [], customLibrary: [], people: [] },
      loading: false,
      signedIn: true,
      addBottle: mockAddBottle,
    })
    return renderCollection(['/collection'], { expand: false })
  }

  function chips() {
    return within(screen.getByRole('group', { name: 'Quick filters' }))
  }

  it('shows the My Bar hero with real text, then the summary, the Legacy prompt and search, in that order', () => {
    renderChips()
    const title = screen.getByRole('heading', { level: 1, name: 'Your Bottles.' })
    const summary = screen.getByRole('button', { name: /Collection insights/ })
    const legacy = screen.getByRole('button', { name: 'Choose a Legacy Bottle' })
    const search = screen.getByLabelText('Search your bar')
    expect(title.compareDocumentPosition(summary) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(summary.compareDocumentPosition(legacy) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(legacy.compareDocumentPosition(search) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('shows total, open and sealed counts, with the rarity chart collapsed until expanded', async () => {
    renderChips()
    const summary = screen.getByRole('button', { name: '3 bottles, 1 open, 2 sealed. Collection insights' })
    expect(summary).toHaveTextContent('1 open · 2 sealed')
    expect(summary).toHaveAttribute('aria-expanded', 'false')
    expect(screen.queryByTestId('rarity-legend')).not.toBeInTheDocument()

    await userEvent.click(summary)
    expect(summary).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getByTestId('rarity-legend')).toBeInTheDocument()
  })

  it('Open and Sealed chips set the status filter; tapping again clears it', async () => {
    renderChips()
    await userEvent.click(chips().getByRole('button', { name: 'Sealed' }))
    expect(chips().getByRole('button', { name: 'Sealed' })).toHaveAttribute('aria-pressed', 'true')
    expect(chips().getByRole('button', { name: 'All' })).toHaveAttribute('aria-pressed', 'false')
    expect(screen.queryByText('Eagle Rare')).not.toBeInTheDocument()
    expect(screen.getByText('Weller 12')).toBeInTheDocument()

    await userEvent.click(chips().getByRole('button', { name: 'Sealed' }))
    expect(screen.getByText('Eagle Rare')).toBeInTheDocument()
    expect(chips().getByRole('button', { name: 'All' })).toHaveAttribute('aria-pressed', 'true')
  })

  it('the Rare chip and Uncommon (under More) set the rarity filter and combine with status', async () => {
    renderChips()
    await userEvent.click(chips().getByRole('button', { name: 'Rare' }))
    expect(screen.getByText('Eagle Rare')).toBeInTheDocument()
    expect(screen.getByText('Blantons')).toBeInTheDocument()
    expect(screen.queryByText('Weller 12')).not.toBeInTheDocument()

    await userEvent.click(chips().getByRole('button', { name: 'Sealed' }))
    expect(screen.queryByText('Eagle Rare')).not.toBeInTheDocument()
    expect(screen.getByText('Blantons')).toBeInTheDocument()

    await userEvent.click(chips().getByRole('button', { name: 'More Filters' }))
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: /^Uncommon/ }))
    expect(chips().getByRole('button', { name: 'More Filters: Uncommon' })).toBeInTheDocument()
    expect(screen.getByText('Weller 12')).toBeInTheDocument()
    expect(screen.queryByText('Blantons')).not.toBeInTheDocument()
  })

  it('All clears both the status and rarity filters', async () => {
    renderChips()
    await userEvent.click(chips().getByRole('button', { name: 'Open' }))
    await userEvent.click(chips().getByRole('button', { name: 'Rare' }))
    await userEvent.click(chips().getByRole('button', { name: 'All' }))
    expect(screen.getByText('Eagle Rare')).toBeInTheDocument()
    expect(screen.getByText('Weller 12')).toBeInTheDocument()
    expect(screen.getByText('Blantons')).toBeInTheDocument()
    expect(chips().getByRole('button', { name: 'All' })).toHaveAttribute('aria-pressed', 'true')
  })

  it('keeps the chart open on load when a rarity filter the chips do not cover is in the URL', () => {
    mockUseAuth.mockReturnValue({ user: { uid: 'u1' }, loading: false })
    mockUseUserData.mockReturnValue({
      userDoc: { bottles: chipBottles, pours: [], memories: [], infinityBottles: [], customLibrary: [], people: [] },
      loading: false,
      signedIn: true,
      addBottle: mockAddBottle,
    })
    renderCollection(['/collection?rarity=unclassified'], { expand: false })
    expect(screen.getByTestId('rarity-legend')).toBeInTheDocument()
  })
})
