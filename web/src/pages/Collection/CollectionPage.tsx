import { useEffect, useMemo, useState } from 'react'
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { EmptyState } from '../../components/ui/EmptyState'
import { Button } from '../../components/ui/Button'
import { controlClassName } from '../../components/ui/Field'
import { BottleCard } from '../../components/domain/BottleCard'
import { BottleListRow } from '../../components/domain/BottleListRow'
import { SignInButton } from '../../components/domain/SignInButton'
import { useAuth } from '../../hooks/useAuth'
import { useUserData } from '../../hooks/useUserData'
import { getCoreBarBottles } from '../../features/coreBar/selectors'
import { sortBottles, type SortOption } from '../../features/collection/sortBottles'
import { bottleDistilleryMatches } from '../../data/distillery/search'
import { detectPickFlags } from '../../data/repositories/rarity'
import { RarityDonutChart } from '../../components/ui/RarityDonutChart'
import { rarityBreakdown } from '../../features/rarity/rarityBreakdown'
import { matchesRarityFilter, type RarityFilterValue } from '../../features/rarity/rarityFilter'
import { selectRarityReviewQueue } from '../../features/rarity/rarityReviewQueue'
import { RARITY_LABEL, UNCLASSIFIED_LABEL } from '../../features/rarity/rarityLevels'
import { CollectionOverview } from '../../features/collection/CollectionOverview'
import { MyBarMenu } from '../../features/collection/MyBarMenu'
import { MyBarHero } from '../../features/collection/MyBarHero'
import { LegacyBottleCard } from '../../features/collection/LegacyBottleCard'
import { QuickFilterChips } from '../../features/collection/QuickFilterChips'
import { CollectionFilterSheet } from '../../features/collection/CollectionFilterSheet'
import { matchesFilter, filterLabel, ALL_FILTERS, type Filter } from '../../features/collection/collectionFilters'
import { getInfinityIngredientBottleIds, isOnMyBar } from '../../features/collection/inventoryFilters'
import {
  initialInventoryView,
  inventorySearchString,
  parseInventoryView,
  useInventoryScrollRestoration,
  writeSavedInventory,
} from '../../features/collection/inventoryViewState'
import type { Bottle } from '../../data/types'
import { AxeInlineSuggestion } from '../../features/sommelier/AxeInlineSuggestion'
import styles from './CollectionPage.module.css'

// Rarity levels the chips and the More sheet cover; any other rarity picked on the chart
// keeps the chart open so its selection stays visible.
const QUICK_RARITIES = new Set<RarityFilterValue>(['rare', 'uncommon'])

function matchesQuery(bottle: Bottle, query: string): boolean {
  const q = query.trim().toLowerCase()
  if (!q) return true
  if (
    bottle.name.toLowerCase().includes(q) ||
    (bottle.distillery?.toLowerCase().includes(q) ?? false) ||
    (bottle.type?.toLowerCase().includes(q) ?? false) ||
    (bottle.proof !== undefined && String(bottle.proof).includes(q))
  ) {
    return true
  }
  // Catches e.g. "MGP" finding a bottle stored under "Ross & Squibb
  // Distillery", or "BT" finding one stored under "Buffalo Trace" — see
  // data/distillery/search.ts.
  if (bottleDistilleryMatches(bottle.distillery, q)) return true
  // "store pick" / "single barrel" reuse the same name-based detection the
  // rarity suggestion prompt already relies on (see data/repositories/
  // rarity.ts) rather than a new persisted field.
  const flags = detectPickFlags(bottle.name)
  if (flags.storePick && 'store pick'.includes(q)) return true
  if (flags.singleBarrel && 'single barrel'.includes(q)) return true
  return false
}

export function CollectionPage() {
  const navigate = useNavigate()
  const { user, loading: authLoading } = useAuth()
  const { userDoc, loading: dataLoading, deleteBottles } = useUserData()
  const [, setSearchParams] = useSearchParams()
  const location = useLocation()
  // Search, filters, sort and view mode all live in the URL and a per-tab
  // session copy (features/collection/inventoryViewState.ts), so opening a
  // bottle and coming back, via Back, "Back to My Bar" or the nav,
  // restores the exact list. Explicit URL params (e.g. Home's ?filter=open
  // "View All" link) take precedence over the saved view.
  //
  // URL params apply immediately; the saved view needs the user's id, and
  // useAuth starts every mount as "loading", so restoring waits for it.
  // Until then nothing is written back, so the saved view is never
  // overwritten by the defaults.
  const [initial] = useState(() => parseInventoryView(new URLSearchParams(location.search)))
  const [filter, setFilter] = useState<Filter>(initial.filter)
  const [rarityFilter, setRarityFilter] = useState<RarityFilterValue>(initial.rarity)
  const [query, setQuery] = useState(initial.query)
  const [sort, setSort] = useState<SortOption>(initial.sort)
  const [viewMode, setViewMode] = useState<'grid' | 'list'>(initial.view)
  const [hydrated, setHydrated] = useState(false)

  useEffect(() => {
    if (hydrated || authLoading) return
    const { view, restored } = initialInventoryView(location.search, user?.uid)
    if (restored) {
      setFilter(view.filter)
      setRarityFilter(view.rarity)
      setQuery(view.query)
      setSort(view.sort)
      setViewMode(view.view)
    }
    setHydrated(true)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, as soon as auth has resolved
  }, [authLoading])
  const [selectMode, setSelectMode] = useState(false)
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set())
  const [confirmingBulkDelete, setConfirmingBulkDelete] = useState(false)
  const [bulkDeleting, setBulkDeleting] = useState(false)
  const [showFilterSheet, setShowFilterSheet] = useState(false)

  // Mirrors the view into the URL (replacing, not pushing, so typing and
  // toggling don't pile up history entries) and into the session copy.
  const viewSearch = inventorySearchString({ query, filter, rarity: rarityFilter, sort, view: viewMode })
  useEffect(() => {
    if (!hydrated) return
    if (location.search !== viewSearch) setSearchParams(new URLSearchParams(viewSearch), { replace: true })
    writeSavedInventory(user?.uid, { search: viewSearch })
    // eslint-disable-next-line react-hooks/exhaustive-deps -- keyed on the view itself
  }, [hydrated, viewSearch, user?.uid])

  // Returns the user to where they were in the list (e.g. the bottle they
  // just opened). The list renders straight from cached user data, so
  // there's no refetch to wait for.
  useInventoryScrollRestoration(user?.uid, hydrated && Boolean(user) && !dataLoading, viewSearch)

  function clearFilters() {
    setFilter('all')
    setRarityFilter(null)
  }

  const coreBarBottles = useMemo(() => getCoreBarBottles(userDoc.bottles, userDoc.pours), [userDoc.bottles, userDoc.pours])
  const infinityIngredientIds = useMemo(() => getInfinityIngredientBottleIds(userDoc.infinityBottles), [userDoc.infinityBottles])

  // Searching from All looks through everything, so a wishlist or finished
  // bottle can still be found by name.
  function bottlesFor(value: Filter): Bottle[] {
    if (value === 'core-bar') return coreBarBottles
    if (value === 'all' && query.trim()) return userDoc.bottles
    return userDoc.bottles.filter((bottle) => matchesFilter(bottle, value, userDoc.pours, infinityIngredientIds))
  }

  const filteredBottles = useMemo(() => {
    return bottlesFor(filter).filter((bottle) => matchesQuery(bottle, query)).filter((bottle) => matchesRarityFilter(bottle, rarityFilter))
    // eslint-disable-next-line react-hooks/exhaustive-deps -- bottlesFor closes over the same state already listed below
  }, [userDoc.bottles, userDoc.pours, filter, coreBarBottles, infinityIngredientIds, query, rarityFilter])

  const sortedBottles = useMemo(() => sortBottles(filteredBottles, sort, userDoc.pours), [filteredBottles, sort, userDoc.pours])

  function countForFilter(value: Filter): number {
    return bottlesFor(value).filter((bottle) => matchesQuery(bottle, query)).filter((bottle) => matchesRarityFilter(bottle, rarityFilter)).length
  }

  const summary = useMemo(
    () => ({
      total: countForFilter('all'),
      open: countForFilter('open'),
      sealed: countForFilter('sealed'),
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- countForFilter closes over the same state already listed below
    [userDoc.bottles, userDoc.pours, infinityIngredientIds, query, rarityFilter],
  )

  const rarity = useMemo(() => rarityBreakdown(userDoc.bottles.filter(isOnMyBar)), [userDoc.bottles])
  const rarityReviewQueue = useMemo(() => selectRarityReviewQueue(userDoc.bottles), [userDoc.bottles])
  const hasActiveFilter = filter !== 'all' || rarityFilter !== null

  const allFilteredSelected = filteredBottles.length > 0 && filteredBottles.every((b) => selectedIds.has(b.id))

  function exitSelectMode() {
    setSelectMode(false)
    setSelectedIds(new Set())
    setConfirmingBulkDelete(false)
  }

  function toggleSelected(bottleId: string) {
    setSelectedIds((prev) => {
      const next = new Set(prev)
      if (next.has(bottleId)) next.delete(bottleId)
      else next.add(bottleId)
      return next
    })
  }

  function toggleSelectAll() {
    setSelectedIds(allFilteredSelected ? new Set() : new Set(filteredBottles.map((b) => b.id)))
  }

  async function handleBulkDelete() {
    setBulkDeleting(true)
    await deleteBottles(Array.from(selectedIds))
    setBulkDeleting(false)
    exitSelectMode()
  }

  if (authLoading || dataLoading) {
    return <MyBarHero />
  }

  if (!user) {
    return (
      <>
        <MyBarHero />
        <EmptyState
          title="Your whiskey journey starts here."
          message="Sign in to start building your bar."
          action={<SignInButton />}
        />
      </>
    )
  }

  return (
    <>
      <MyBarHero />

      {userDoc.bottles.length === 0 ? (
        <EmptyState
          title="Your whiskey journey starts here."
          message="Add a bottle to begin building your bar."
          action={<Button onClick={() => navigate('/bottles/new')}>Add a Bottle</Button>}
        />
      ) : (
        <>
          <div className={styles.top}>
            <CollectionOverview summary={summary} defaultExpanded={rarityFilter !== null && !QUICK_RARITIES.has(rarityFilter)}>
              <RarityDonutChart rows={rarity.rows} total={rarity.total} selected={rarityFilter} onSelect={setRarityFilter} />
              <p className={styles.rarityDisclaimer}>
                Rarity reflects how hard a bottle is to find — availability, allocation, and release scarcity — never how good it tastes.
              </p>
            </CollectionOverview>
            <LegacyBottleCard bottles={userDoc.bottles} />
          </div>

          <div className={styles.controls}>
            <div className={styles.searchRow}>
              <div className={styles.searchField}>
                <svg className={styles.searchIcon} width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                  <circle cx="11" cy="11" r="7" />
                  <path d="M20 20l-3.5-3.5" strokeLinecap="round" />
                </svg>
                <input
                  type="search"
                  className={`${controlClassName} ${styles.searchInput}`}
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search your bar"
                  aria-label="Search your bar"
                />
              </div>
              <Button className={styles.addButton} onClick={() => navigate('/bottles/new')} aria-label="Add a Bottle">
                Add
              </Button>
              <MyBarMenu
                sort={sort}
                onSortChange={setSort}
                viewMode={viewMode}
                onViewModeChange={setViewMode}
                onSelect={() => setSelectMode(true)}
                rarityReviewCount={rarityReviewQueue.length}
              />
            </div>
            <QuickFilterChips
              filter={filter}
              rarity={rarityFilter}
              onFilterChange={setFilter}
              onRarityChange={setRarityFilter}
              onMore={() => setShowFilterSheet(true)}
            />
          </div>

          {selectMode ? (
            <div className={styles.selectBar}>
              {confirmingBulkDelete ? (
                <div className={styles.confirm}>
                  <span className={styles.confirmText}>
                    Delete {selectedIds.size} {selectedIds.size === 1 ? 'bottle' : 'bottles'}?
                  </span>
                  <Button variant="ghost" onClick={() => setConfirmingBulkDelete(false)} disabled={bulkDeleting}>
                    Cancel
                  </Button>
                  <Button variant="secondary" onClick={handleBulkDelete} disabled={bulkDeleting}>
                    {bulkDeleting ? 'Deleting…' : 'Confirm Delete'}
                  </Button>
                </div>
              ) : (
                <>
                  <Button variant="ghost" onClick={exitSelectMode}>
                    Cancel
                  </Button>
                  <Button variant="ghost" onClick={toggleSelectAll}>
                    {allFilteredSelected ? 'Deselect All' : 'Select All'}
                  </Button>
                  <span className={styles.selectCount}>{selectedIds.size} selected</span>
                  <Button
                    variant="secondary"
                    onClick={() => setConfirmingBulkDelete(true)}
                    disabled={selectedIds.size === 0}
                  >
                    Delete Selected
                  </Button>
                </>
              )}
            </div>
          ) : null}

          {sortedBottles.length === 0 ? (
            <EmptyState
              title={
                rarityFilter
                  ? `No bottles match ${rarityFilter === 'unclassified' ? UNCLASSIFIED_LABEL : RARITY_LABEL[rarityFilter]} right now.`
                  : query.trim()
                    ? `No bottles match "${query.trim()}".`
                    : filter === 'core-bar'
                      ? 'No Core Bar bottles yet.'
                      : hasActiveFilter
                        ? `No bottles match ${filterLabel(filter)} right now.`
                        : 'No bottles here yet.'
              }
              message={
                query.trim()
                  ? 'Try a different name, distillery, type, or proof, or clear the search.'
                  : filter === 'core-bar'
                    ? 'Log a few Pour Stories for a bottle to see it earn a permanent spot here.'
                    : hasActiveFilter
                      ? 'Try a different view, or clear the filter to see everything.'
                      : 'Try a different filter, or add a bottle to this view.'
              }
              action={hasActiveFilter ? <Button variant="secondary" onClick={clearFilters}>Clear Filters</Button> : undefined}
            />
          ) : viewMode === 'grid' ? (
            <div className={styles.grid}>
              {sortedBottles.map((bottle) => (
                <BottleCard
                  key={bottle.id}
                  bottle={bottle}
                  selectable={selectMode}
                  selected={selectedIds.has(bottle.id)}
                  onToggleSelect={() => toggleSelected(bottle.id)}
                />
              ))}
            </div>
          ) : (
            <div className={styles.list}>
              {sortedBottles.map((bottle) => (
                <BottleListRow
                  key={bottle.id}
                  bottle={bottle}
                  selectable={selectMode}
                  selected={selectedIds.has(bottle.id)}
                  onToggleSelect={() => toggleSelected(bottle.id)}
                />
              ))}
            </div>
          )}

          {!selectMode ? (
            <div className={styles.askAxe}>
              <AxeInlineSuggestion message="Ask AXE about your bar: what to open, what's similar, what's missing." context={{ screen: 'collection' }} />
            </div>
          ) : null}

          {showFilterSheet ? (
            <CollectionFilterSheet
              active={filter}
              counts={Object.fromEntries(ALL_FILTERS.map((f) => [f.value, countForFilter(f.value)])) as Record<Filter, number>}
              rarity={rarityFilter}
              uncommonCount={bottlesFor(filter).filter((b) => matchesQuery(b, query) && matchesRarityFilter(b, 'uncommon')).length}
              onSelect={setFilter}
              onRarityChange={setRarityFilter}
              onClose={() => setShowFilterSheet(false)}
            />
          ) : null}
        </>
      )}
    </>
  )
}
