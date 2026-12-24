import { normalizeToken, pluralAlternate } from './matching'
import { FINISH_DESCRIPTORS, FLAVOR_DESCRIPTORS } from './taxonomy'

// One spelling per flavor. Chips save the taxonomy's exact labels, but tags
// also arrive as free text (the AI Tasting Note returns lowercase words),
// and an exact comparison treats "Brown Sugar" and "brown sugar" as two
// flavors: a repeat on the pour, shown gray because only the exact label
// has a color. Everything that saves or counts tags goes through here.

function tagKey(tag: string): string {
  return normalizeToken(tag.replace(/[’‘]/g, "'").replace(/-/g, ' '))
}

let cachedLabels: Map<string, string> | undefined
function canonicalLabels(): Map<string, string> {
  if (cachedLabels) return cachedLabels
  const map = new Map<string, string>()
  const add = (phrase: string | undefined, label: string) => {
    const key = phrase ? tagKey(phrase) : ''
    if (key && !map.has(key)) map.set(key, label)
  }
  // Real labels first, so an alias or plural can never shadow one.
  for (const d of [...FLAVOR_DESCRIPTORS, ...FINISH_DESCRIPTORS]) add(d.label, d.label)
  for (const d of FLAVOR_DESCRIPTORS) {
    for (const alias of d.aliases ?? []) add(alias, d.label)
    for (const phrase of [d.label, ...(d.aliases ?? [])]) add(pluralAlternate(phrase), d.label)
  }
  return (cachedLabels = map)
}

// The taxonomy's own label for a tag in any case, spacing, plural or alias.
// Only the whole tag is matched: "light oak" is not turned into "Oak".
// Words the taxonomy doesn't know are kept, just tidied to look like a chip.
export function canonicalTag(tag: string): string {
  const known = canonicalLabels().get(tagKey(tag))
  if (known) return known
  const tidy = tag.trim().replace(/\s+/g, ' ')
  return tidy === tidy.toLowerCase() ? tidy.replace(/(^|\s)\p{L}/gu, (c) => c.toUpperCase()) : tidy
}

// Canonical spelling, each flavor once, first-seen order.
export function normalizeTags(tags: readonly string[] | undefined): string[] {
  const seen = new Map<string, string>()
  for (const raw of Array.isArray(tags) ? tags : []) {
    if (typeof raw !== 'string' || !raw.trim()) continue
    const label = canonicalTag(raw)
    const key = tagKey(label) || label
    if (!seen.has(key)) seen.set(key, label)
  }
  return [...seen.values()]
}

export const TAG_FIELDS = ['noseAromas', 'palateFlavors', 'finishTags'] as const
export type TagField = (typeof TAG_FIELDS)[number]

// Each sense is deduplicated on its own: vanilla on the nose and vanilla on
// the palate are two observations, not a repeat. Fields a pour never had
// stay absent.
export function withNormalizedTags<T extends { fip?: Partial<Record<TagField, string[]>> }>(record: T): T {
  if (!record.fip) return record
  const fip = { ...record.fip }
  for (const field of TAG_FIELDS) if (fip[field]) fip[field] = normalizeTags(fip[field])
  return { ...record, fip }
}
