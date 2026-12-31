import { expect, it } from 'vitest'
import type { Bottle } from '../../data/types'
import { chatFailure, collectionGaps } from './collectionGaps'

const q = 'What am I missing from my collection?'
const bottle: Bottle = { id: '1', name: 'Example', status: 'sealed', type: 'Rye' }

it('uses My Bar availability, including remaining stock, and only known tags', () => {
  const bottles: Bottle[] = [
    { ...bottle, status: 'open', fillLevel: 'empty', quantity: 2 },
    { ...bottle, status: 'open', fillLevel: 'empty', type: 'Irish' },
    { ...bottle, status: 'finished', type: 'Scotch' },
    { ...bottle, status: 'incoming', type: 'Canadian' },
    { ...bottle, status: 'wishlist', type: 'Bourbon' },
    { ...bottle, type: '' },
  ]
  expect(collectionGaps(q, bottles)).toContain('I see rye.')
  expect(collectionGaps(q, bottles)).toContain('may be incomplete')
  expect(collectionGaps(q, [])).toContain('no bottles on hand')
  expect(collectionGaps('What should I pour?', bottles)).toBeNull()
})

it('distinguishes request limits, access and connectivity without exposing provider details', () => {
  expect(chatFailure({ code: 'functions/resource-exhausted' }).message).toContain('limit')
  expect(chatFailure({ code: 'functions/permission-denied' }).blocked).toBe(true)
  expect(chatFailure({ code: 'functions/unavailable' }).message).toContain('connection')
})
