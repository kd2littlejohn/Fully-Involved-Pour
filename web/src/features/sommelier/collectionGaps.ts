import type { Bottle } from '../../data/types'
import { isOnMyBar } from '../collection/inventoryFilters'

// Report only what the saved Type fields establish. These are examples
// for comparison, not a complete taxonomy or an inferred palate.
const styles = [
  ['bourbon', /\bbourbon\b/i],
  ['rye', /\brye\b/i],
  ['Irish whiskey', /\birish\b/i],
  ['Scotch', /\bscotch\b/i],
  ['Japanese whisky', /\bjapanese\b/i],
  ['Canadian whisky', /\bcanadian\b/i],
] as const

export function collectionGaps(prompt: string, bottles: Bottle[]) {
  if (!/^what am i missing from my collection\??$/i.test(prompt.trim())) return null
  const shelf = bottles.filter(isOnMyBar)
  if (!shelf.length) return 'My Bar shows no bottles on hand yet. Add a bottle with its type to compare styles.'
  const types = shelf.map(b => typeof b.type === 'string' ? b.type.trim() : '')
  const found = styles.filter(([, pattern]) => types.some(t => pattern.test(t)))
  if (!found.length) return 'I can’t compare styles from the current bottle types. Check the Type field on your open and sealed bottles.'
  const missing = styles.filter(style => !found.includes(style)).map(([name]) => name)
  const present = found.map(([name]) => name).join(', ')
  const next = missing.length
    ? 'Styles to explore that I don’t see tagged on hand include ' + missing.slice(0, 3).join(', ') + '.'
    : 'All six comparison styles are represented. Try comparing two different proofs within one style.'
  const uncertain = types.some(t => !styles.some(([, pattern]) => pattern.test(t)))
  return 'Based on the types saved in My Bar, I see ' + present + '. ' + next +
    (uncertain ? ' Some entries have missing or other types, so this list may be incomplete.' : '')
}

export function chatFailure(reason: unknown) {
  const code = reason && typeof reason === 'object' && 'code' in reason ? reason.code : null
  switch (code) {
    case 'functions/unauthenticated':
      return { message: 'Sign in again to ask AXE.', blocked: true }
    case 'functions/permission-denied':
      return { message: 'AXE access was denied. Check your signed-in account.', blocked: true }
    case 'functions/resource-exhausted':
      return { message: 'AXE reached a request limit. Try again later.', blocked: false }
    case 'functions/deadline-exceeded':
      return { message: 'AXE took too long to respond. Try again later.', blocked: false }
    case 'functions/unavailable':
      return { message: 'AXE is unreachable. Check your connection or try again later.', blocked: false }
    case 'functions/internal':
      return { message: 'AXE could not complete the request. Try again later.', blocked: false }
    default:
      return { message: "AXE couldn't respond just now. Try again in a moment.", blocked: false }
  }
}
