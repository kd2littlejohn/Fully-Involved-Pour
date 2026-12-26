import { beforeEach, expect, it, vi } from 'vitest'
import { applyFill, canSetFill } from '../../features/bottleDetails/quickFill'
import { changeQuantity, quantityOf } from '../../features/bottleDetails/quantity'
import { fetchUserDoc, saveBottleFill, saveQuantity } from './userDoc'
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

const change = (target: number, removeId?: string) => ({
  target, removeId, firstId: 'first', extraId: 'extra-' + target, now: 10,
})

it('reopens each count after 1 → 2 → 3 → 2 → 1 and preserves the open bottle and its fill', async () => {
  const first: Bottle = { ...sealed, status: 'open', fillLevel: 'half', imageUrl: 'fixture', price: 25 }
  bottles = [first]
  for (const target of [2, 3, 2, 1]) {
    const before = (await fetchUserDoc('test')).bottles[0]!
    const id = target < quantityOf(before) ? before.instances?.at(-1)?.id : undefined
    await saveQuantity('test', before, change(target, id))
    const doc = await fetchUserDoc('test')
    expect(doc.bottles).toHaveLength(1)
    expect(doc.bottles[0]).toMatchObject({ ...first, quantity: target, activeInstanceId: 'first' })
    expect(doc.bottles[0]?.instances).toHaveLength(target)
    expect(doc.bottles[0]?.instances?.[0]).toMatchObject({ id: 'first', fillLevel: 'half' })
    expect(doc.pours).toEqual([{ id: 'story' }])
  }
  expect(applyFill(bottles, bottles[0]!, 'quarter')[0]?.instances?.[0]?.fillLevel).toBe('quarter')
})

it('updates old counts without fabricating units and preserves unrelated concurrent edits', async () => {
  const old = { ...sealed, quantity: 2 }
  bottles = [{ ...old, proof: 111 }]
  await saveQuantity('test', old, change(3))
  expect(bottles).toEqual([{ ...old, quantity: 3, proof: 111 }])
  await expect(saveQuantity('test', old, change(1))).rejects.toThrow()
})

it('rejects non-owners, guests, invalid quantities, changed groups and linked or detailed extras', async () => {
  await expect(saveQuantity('other', sealed, change(2))).rejects.toThrow('Sign in')
  owner.currentUser.isAnonymous = true
  await expect(saveQuantity('test', sealed, change(2))).rejects.toThrow('Sign in')
  owner.currentUser.isAnonymous = false
  for (const n of [0, -1, 1.5, NaN, Infinity, 1, 9]) {
    await expect(saveQuantity('test', sealed, change(n))).rejects.toThrow()
  }
  const group = changeQuantity({ bottles }, sealed, change(2))[0]!
  const correction = change(1, 'extra-2')
  for (const patch of [{ notes: 'keep' }, { price: 0 }, { fillLevel: 'full' as const }, { status: 'finished' as const },
    { status: 'open' as const }, { id: 'replaced' }, { purchaseDate: '2026-01-01' }]) {
    bottles = [{ ...group, instances: [group.instances![0]!, { ...group.instances![1]!, ...patch }] }]
    await expect(saveQuantity('test', group, correction)).rejects.toThrow()
  }
  expect(() => changeQuantity({ bottles: [group], pours: [{ id: 'p', bottleId: 'one', date: '2026-01-01', bottleInstanceId: 'extra-2',
    fip: { nose: 2, palate: 2, finish: 1, complexity: 1, value: 1, total: 7, noseAromas: [], palateFlavors: [] } }] }, group, correction)).toThrow()
  expect(() => changeQuantity({ bottles: [group], infinityBottles: [{
    id: 'blend', name: 'Test', archived: true, createdAt: 1,
    batches: [{ id: 'batch', status: 'complete', startedAt: 1, tastings: [], additions: [{ id: 'a', bottleName: 'Test', amountMl: 15, date: '2026-01-01', createdAt: 2, sourceBottleInstanceId: 'extra-2' }] }],
  }] }, group, correction)).toThrow()
  expect(update).not.toHaveBeenCalled()
})
