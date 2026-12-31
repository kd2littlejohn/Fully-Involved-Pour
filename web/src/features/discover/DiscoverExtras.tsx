import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Section } from '../../components/layout/Section'
import type { Bottle, Pour } from '../../data/types'
import { recentPours } from './selectors'
import stores from './ncStores.json'
import styles from './DiscoverExtras.module.css'

// Editorial list, newest first. Dates refer to the named event, not store availability.
const releases = [
  ['Orphan Barrel Latverian Cask', 'Nov 1, 2026 · American light whiskey · Release',
    'https://www.prnewswire.com/news-releases/orphan-barrel-unveils-latverian-cask-inspired-by-marvel-studios-avengers-doomsday-302922950.html'],
  ['Heaven Hill Phoenix', 'Oct 27, 2026 · 18-year bourbon · Announced',
    'https://heavenhill.com/news-and-notes/heaven-hill-distillery-announces-heaven-hill-phoenix-a-limited-edition-bourbon-commemorating-three-decades-of-resilience/'],
  ['Parker’s Heritage Collection · 20th edition', 'Sep 8, 2026 · 14-year bourbon · Announced',
    'https://heavenhill.com/news-and-notes/heaven-hill-distillery-announces-2026-parkers-heritage-collection-limited-edition-bottling/'],
] as const

function cityKey(value: string) {
  return value.toLowerCase().replace(/[-\s]+/g, ' ').trim()
}

// Public address facts from the six linked NC ABC Commission board
// directories, checked Dec 31, 2026. Search never leaves the device.
function NearbyStores() {
  const [query, setQuery] = useState('')
  const [all, setAll] = useState(false)
  const term = cityKey(query)
  const matches = term ? stores.filter(({ address }) => {
    const city = address.split(',').at(-2) ?? ''
    return /^\d{5}$/.test(term) ? address.endsWith(term) : cityKey(city) === term
  }) : []
  return (
    <div className={styles.list}>
      <label>NC city or ZIP
        <input type="search" autoComplete="off" placeholder="Raleigh or 27502" value={query}
          onChange={event => { setQuery(event.target.value); setAll(false) }} />
      </label>
      <small role="status">{term
        ? matches.length ? matches.length + ' matching locations' : 'No exact local match. Try the statewide locator below.'
        : 'Search 90 NC ABC locations across six boards on this device. No stock or hours data.'}</small>
      {matches.slice(0, all ? matches.length : 3).map(({ board, address }) => (
        <a key={address} href={'https://abc2.nc.gov/Districts/Board/' + board} target="_blank" rel="noreferrer">
          {address}<small>Check board directory ↗</small>
        </a>
      ))}
      {matches.length > 3 && <button type="button" aria-expanded={all} onClick={() => setAll(!all)}>
        {all ? 'Fewer stores' : 'Show all matching stores'}
      </button>}
      <a href="https://abc2.nc.gov/Search/ABCStoreLocator" target="_blank" rel="noreferrer">Statewide NC ABC locator ↗</a>
    </div>
  )
}

export function DiscoverExtras({ bottles, pours }: { bottles: Bottle[]; pours: Pour[] }) {
  const ranked = recentPours(bottles, pours)
  return (
    <>
      <Section title="New Releases">
        <div className={styles.list}>
          <small>Selected 2026 releases · Tap for the producer announcement.</small>
          {releases.map(([name, date, href]) => (
            <a key={href} href={href} target="_blank" rel="noreferrer">{name} ↗<small>{date}</small></a>
          ))}
        </div>
      </Section>
      <Section title="Trending">
        <div className={styles.list}>
          <small>Your most logged pours · Last 30 days</small>
          {ranked.length ? ranked.map(({ bottle, count }) => (
            <Link key={bottle.id} to={'/collection/' + encodeURIComponent(bottle.id)}>
              {bottle.name} · {count} {count === 1 ? 'pour' : 'pours'}
            </Link>
          )) : <Link to="/collection">Log a Pour Story from My Bar to start your ranking →</Link>}
        </div>
      </Section>
      <Section title="Nearby Stores"><NearbyStores /></Section>
    </>
  )
}
