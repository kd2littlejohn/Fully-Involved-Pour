import { catalog, labelAge } from './whiskeyCatalog'

// Finds a bottle in the Iowa catalog by name, for label scans and typed names
// (a barcode goes straight to its own listing, see whiskeyCatalog.ts).
//
// The listings are a distributor's: abbreviated names, gift sets, minis,
// whole-barrel purchases, the odd ABV in the proof column, some ryes filed as
// bourbon. So this only calls a match clear when the names agree, and leaves
// out any detail the listings make doubtful.

export interface IowaListing {
  key: string
  name: string
  type: string | null
  proof: number | null
  /** Proof differs by batch, barrel or year (or the listings disagree): only the bottle's own label can say. */
  proofVaries: boolean
  ageStatement: string | null
  /** Every full-size bottle listed, in ml, usual size first. */
  sizes: number[]
}

export type IowaMatch =
  | { kind: 'none' }
  | { kind: 'clear'; listing: IowaListing }
  | { kind: 'choices'; listings: IowaListing[]; more: boolean }

/** What is already known about the bottle, from its label or the user. */
export interface KnownDetails {
  proof?: number
  type?: string
}

interface Entry extends IowaListing {
  tokens: Set<string>
  category: string
}

// Not a bottle someone would add on its own: gift sets, minis, multi-packs
// and barrel-program purchases.
const NOT_A_BOTTLE = /^bp\b|\bbtb\b|buy the barrel|barrel (?:buy|program|select)\b|\bw\/|\bvap\b|\bgift\b|\bminis?\b|\bpacks?\b|\bco-pack\b|\bholiday\b|\bglass(?:es)?\b|\bcalendar\b|\bvariety\b|\bcounter unit\b/i

const PROOF_VARIES = /fiddler (?:georgia heartwood|toasted)|(?:barrel|cask|batch)[ -](?:proof|strength)|from the barrel|single barrel|private|store pick|\bpick\b|limited|\breleases?\b|\b20\d\d\b/i

const MAX_CHOICES = 5
// Past this many, the name is still too general to be worth a list.
const TOO_GENERAL = 25

// Words that don't tell one whiskey from another.
const FILLER = new Set(['the', 'whiskey', 'whisky', 'kentucky', 'straight', 'and', 'of', 'edition', 'jr', 'junior', 'colonel', 'col', 'wl', 'dom'])
// Words a full name often has and Iowa's short one drops. Never enough for a
// clear match, only to offer the listing as a choice.
const DROPPED = new Set(['original', 'single', 'barrel', 'small', 'batch'])

// In the words AXE's own lookups use, which insights compare against.
// "Blended whiskey" is left out: it is also Iowa's catch-all.
const TYPE: Record<string, string> = {
  Bourbon: 'Bourbon',
  Rye: 'Rye',
  Scotch: 'Scotch',
  'Single malt Scotch': 'Scotch',
  'Irish whiskey': 'Irish',
  'Tennessee whiskey': 'Tennessee whiskey',
  'Canadian whiskey': 'Canadian whiskey',
  'Corn whiskey': 'Corn whiskey',
}

const AGE = /^\d{1,2}yr$/

export function nameTokens(name: string): Set<string> {
  const text = name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[-\s]*use code \d+/g, '')
    .replace(/['’`]/g, '')
    .replace(/\be\.?\s?h\.?\s/g, 'eh ')
    .replace(/\bw\.?\s?l\.?\s/g, 'wl ')
    .replace(/\bbottled[ -]in[ -]bond\b|\bbonded\b/g, 'bib')
    .replace(/\b(\d{2,3})\s*(?:proof|prf|pf)\b/g, '$1')
    .replace(/\b(\d{1,2})\s*-?\s*(?:years?|yrs?)(?:\s*-?\s*old)?\b/g, '$1yr')
  const tokens = text.match(/[a-z0-9]+/g) ?? []
  // "Eagle Rare 17" and "Eagle Rare 17 Year" are the same bottle.
  return new Set(tokens.map((t) => (/^\d{1,2}$/.test(t) && Number(t) >= 4 && Number(t) <= 40 ? `${t}yr` : t)).filter((t) => !FILLER.has(t)))
}

// Words the category already says.
function impliedBy(category: string): string[] {
  if (/scotch/i.test(category)) return ['scotch', 'single', 'malt']
  if (/irish/i.test(category)) return ['irish']
  if (/tennessee/i.test(category)) return ['tennessee']
  if (/canadian/i.test(category)) return ['canadian']
  if (/bourbon/i.test(category)) return ['bourbon']
  return []
}

function only<T>(values: T[]): T | null {
  const distinct = [...new Set(values)]
  return distinct.length === 1 ? distinct[0]! : null
}

let entries: Entry[] | null = null

function allEntries(): Entry[] {
  if (entries) return entries
  const groups = new Map<string, { names: string[]; tokens: Set<string>; category: string; proofs: number[]; sizes: number[]; ages: (string | null)[] }>()
  for (const rows of Object.values(catalog.records)) {
    for (const [name, category, sizeMl, , proofs, ages] of rows) {
      if (NOT_A_BOTTLE.test(name) || (sizeMl !== null && (sizeMl < 200 || sizeMl > 1750))) continue
      const tokens = nameTokens(name)
      for (const word of impliedBy(category)) tokens.delete(word)
      if (tokens.size === 0) continue
      const key = `${[...tokens].sort().join(' ')}|${category}`
      const group = groups.get(key) ?? { names: [], tokens, category, proofs: [], sizes: [], ages: [] }
      group.names.push(name.replace(/\s*-?\s*use code \d+/i, '').trim())
      group.proofs.push(...proofs)
      if (sizeMl !== null) group.sizes.push(sizeMl)
      group.ages.push(labelAge(name, ages))
      groups.set(key, group)
    }
  }
  entries = [...groups].map(([key, g]) => {
    // Below any whiskey's proof, the column holds the ABV.
    const proofs = [...new Set(g.proofs.filter((p) => p >= 55))]
    const proofVaries = proofs.length > 1 || proofs.some((p) => p >= 120) || g.names.some((n) => PROOF_VARIES.test(n))
    const misfiledRye = g.tokens.has('rye') && g.category !== 'Rye'
    return {
      key,
      name: g.names.reduce((a, b) => (b.length < a.length ? b : a)),
      // "Blended whiskey" is also Iowa's catch-all.
      type: misfiledRye ? null : (TYPE[g.category] ?? null),
      proof: proofVaries ? null : (proofs[0] ?? null),
      proofVaries,
      ageStatement: only(g.ages.filter((a) => a !== null)),
      sizes: [...new Set(g.sizes)].sort((a, b) => Number(b === 750) - Number(a === 750) || a - b),
      tokens: g.tokens,
      category: g.category,
    }
  })
  return entries
}

function family(type: string): string | null {
  return /\b(bourbon|rye|scotch|irish|tennessee|canadian|corn)\b/i.exec(type)?.[1]?.toLowerCase() ?? null
}

function conflicts(entry: Entry, known: KnownDetails): boolean {
  if (known.proof && entry.proof !== null && known.proof !== entry.proof) return true
  const a = known.type ? family(known.type) : null
  const b = entry.type ? family(entry.type) : null
  return a !== null && b !== null && a !== b
}

function toListing({ key, name, type, proof, proofVaries, ageStatement, sizes }: Entry): IowaListing {
  return { key, name, type, proof, proofVaries, ageStatement, sizes }
}

export function matchIowaName(rawName: string, known: KnownDetails = {}): IowaMatch {
  // Batch, barrel and store pick follow an em dash (see inventory.ts).
  const [base = '', ...release] = rawName.split(' — ')
  const query = nameTokens(base)
  if (![...query].some((t) => /[a-z]{3}/.test(t))) return { kind: 'none' }
  // The user's own words can say the proof varies when Iowa's don't.
  const releaseVaries = release.length > 0 || PROOF_VARIES.test(base)
  const finish = (entry: Entry): IowaListing => {
    const listing = toListing(entry)
    return releaseVaries ? { ...listing, proof: null, proofVaries: true } : listing
  }

  const clear: Entry[] = []
  const close: { entry: Entry; distance: number }[] = []
  for (const entry of allEntries()) {
    const implied = new Set(impliedBy(entry.category))
    if (entry.category === 'Rye') implied.add('rye')
    const missing = [...query].filter((t) => !entry.tokens.has(t) && !implied.has(t))
    const extra = [...entry.tokens].filter((t) => !query.has(t))

    if (extra.length === 0 && missing.length === 0) {
      if (conflicts(entry, known)) close.push({ entry, distance: 0 })
      else clear.push(entry)
    } else if (extra.length === 0 && missing.every((t) => AGE.test(t) || DROPPED.has(t))) {
      // "Eagle Rare 10 Year" is listed as just "Eagle Rare". An age Iowa
      // doesn't state needs the proof to agree before it counts as clear.
      if (missing.every((t) => AGE.test(t)) && known.proof && known.proof === entry.proof && !conflicts(entry, known)) clear.push(entry)
      // Last in the list: another listing may state the age.
      else close.push({ entry, distance: 10 + missing.length })
    } else if (missing.length === 0) {
      close.push({ entry, distance: extra.length })
    }
  }

  if (clear.length === 1) return { kind: 'clear', listing: finish(clear[0]!) }
  const candidates = [...clear.map((entry) => ({ entry, distance: 0 })), ...close]
  if (candidates.length === 0 || candidates.length > TOO_GENERAL) return { kind: 'none' }
  candidates.sort((a, b) => a.distance - b.distance || a.entry.name.localeCompare(b.entry.name))
  return {
    kind: 'choices',
    listings: candidates.slice(0, MAX_CHOICES).map((c) => finish(c.entry)),
    more: candidates.length > MAX_CHOICES,
  }
}

export const iowaCredit = {
  publisher: catalog.publisher,
  source: catalog.source,
  license: catalog.license,
  reportAsOf: catalog.reportAsOf,
}
