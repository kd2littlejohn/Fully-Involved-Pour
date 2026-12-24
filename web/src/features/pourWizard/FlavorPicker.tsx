import { useState } from 'react'
import { FlavorFamilySelector } from '../../components/domain/FlavorFamilySelector'
import { controlClassName } from '../../components/ui/Field'
import { TapChip } from '../../components/ui/TapChip'
import { FLAVOR_DESCRIPTORS } from '../flavorTaxonomy/taxonomy'
import styles from './FlavorPicker.module.css'

interface FlavorPickerProps {
  id: string
  title: string
  noun: string
  usuals: string[]
  selected: string[]
  onToggle: (label: string) => void
}

function search(query: string): string[] {
  const q = query.trim().toLowerCase()
  if (!q) return []
  const hits = FLAVOR_DESCRIPTORS.filter((d) => [d.label, ...(d.aliases ?? [])].some((name) => name.toLowerCase().includes(q))).map((d) => d.label)
  // Names that start with what was typed come first.
  return [...hits.filter((l) => l.toLowerCase().startsWith(q)), ...hits.filter((l) => !l.toLowerCase().startsWith(q))]
}

// The usual flavors first, then search, then all of them by family. Picks
// light up where they are. One found by search or browsing joins the end of
// the first list and stays there even when untapped, so chips never move
// under a finger.
export function FlavorPicker({ id, title, noun, usuals, selected, onToggle }: FlavorPickerProps) {
  const [added, setAdded] = useState<string[]>(selected)
  const [query, setQuery] = useState('')
  const [browsing, setBrowsing] = useState(false)

  const shown = [...new Set([...usuals, ...added, ...selected])]
  const found = search(query)

  function toggle(label: string) {
    if (!shown.includes(label)) setAdded((prev) => [...prev, label])
    onToggle(label)
  }

  const chips = (labels: string[]) =>
    labels.map((label) => <TapChip key={label} label={label} active={selected.includes(label)} onToggle={() => toggle(label)} />)

  return (
    <div className={styles.wrap}>
      <div className={styles.header}>
        <span className={styles.title}>{title}</span>
        <span className={styles.count} aria-live="polite">
          {selected.length > 0 ? `${selected.length} picked` : ''}
        </span>
      </div>
      <div className={styles.chips}>{chips(shown)}</div>

      <input
        id={id}
        type="search"
        className={controlClassName}
        aria-label={`Find another ${noun}`}
        placeholder={`Find another ${noun}`}
        autoComplete="off"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />
      {found.length > 0 ? (
        <div className={`${styles.chips} ${styles.found}`} role="group" aria-label="Search results">
          {chips(found)}
        </div>
      ) : null}
      {query.trim() && found.length === 0 ? <p className={styles.none}>No match. Try another word, or put it in a note.</p> : null}

      <button type="button" className={styles.browse} aria-expanded={browsing} onClick={() => setBrowsing(!browsing)}>
        Browse all {noun}s
        <span aria-hidden="true">{browsing ? '−' : '+'}</span>
      </button>
      {browsing ? <FlavorFamilySelector descriptors={FLAVOR_DESCRIPTORS} selected={selected} onToggle={toggle} startCollapsed /> : null}
    </div>
  )
}
