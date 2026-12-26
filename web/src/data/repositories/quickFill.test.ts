import { beforeEach, expect, it, vi } from 'vitest'
import { applyFill, canSetFill } from '../../features/bottleDetails/quickFill'
import { fetchUserDoc, saveBottleFill } from './userDoc'
import type { Bottle } from '../types'

const sealed: Bottle = { id: 'one', name: 'Test Reserve', status: 'sealed' }
const owner = vi.hoisted(() => ({ currentUser: { uid: 'test', isAnonymous: false } }))
const update = vi.fn()
let bottles: Bottle[]
vi.mock('../firebase', () => ({ auth: owner, db: {} }))
vi.mock('./axeInsights', () => ({ requestAxeInsightsSync: vi.fn() }))
vi.mock('firebase/firestore', () => {
  const get = async (ref: string) => {
    expect(ref).toBe('users/test')
    return { exists: () => true, data: () => ({ bottles, pours: [{ id: 'story' }] }) }
  }
  return {
    doc: (_db: unknown, path: string, uid: string) => path + '/' + uid,
    getDoc: get,
    runTransaction: (_db: unknown, run: (tx: object) => unknown) => run({ get, update }),
  }
})

beforeEach(() => {
  owner.currentUser.isAnonymous = false
  bottles = [sealed]
  update.mockReset().mockImplementation((_ref, patch) => { bottles = patch.bottles })
})

it('reads back the new fill and retains concurrent edits, dates, other bottles and pours', async () => {
  const other = { ...sealed, id: 'other' }
  bottles = [{ ...sealed, proof: 102, openedDate: '2026-01-03' }, other]
  await saveBottleFill('test', sealed, 'half')
  expect(update).toHaveBeenCalledWith('users/test', { bottles, updatedAt: expect.any(Number) })
  const doc = await fetchUserDoc('test')
  expect(doc.bottles).toEqual([{ ...sealed, proof: 102, openedDate: '2026-01-03', status: 'open', fillLevel: 'half' }, other])
  expect(doc.pours).toEqual([{ id: 'story' }])
  await saveBottleFill('test', doc.bottles[0]!, 'empty')
  expect(bottles[0]).toMatchObject({ status: 'open', fillLevel: 'empty' })
})

it('rejects the wrong owner, guests, stale levels, changed status and missing bottles', async () => {
  await expect(saveBottleFill('other', sealed, 'full')).rejects.toThrow('Sign in')
  owner.currentUser.isAnonymous = true
  await expect(saveBottleFill('test', sealed, 'full')).rejects.toThrow('Sign in')
  owner.currentUser.isAnonymous = false
  for (const rows of [[{ ...sealed, fillLevel: 'full' as const }], [{ ...sealed, status: 'finished' as const }], [], [sealed, sealed]]) {
    bottles = rows
    await expect(saveBottleFill('test', sealed, 'quarter')).rejects.toThrow('Bottle changed')
  }
  expect(update).not.toHaveBeenCalled()
})

it('keeps a single physical bottle in sync and leaves multiple bottles to the instance editor', () => {
  const item = { id: 'a', status: 'sealed' as const, createdAt: 1 }
  const bottle = { ...sealed, instances: [item] }
  const [next] = applyFill([bottle], bottle, 'half')
  expect(next).toMatchObject({ activeInstanceId: 'a', instances: [{ ...item, status: 'open', fillLevel: 'half', openedDate: expect.any(String) }] })
  expect(canSetFill({ ...sealed, instances: [item, { ...item, id: 'b' }] })).toBe(false)
  expect(canSetFill({ ...sealed, quantity: 2 })).toBe(false)
  expect(canSetFill({ ...sealed, status: 'wishlist' })).toBe(false)
})
