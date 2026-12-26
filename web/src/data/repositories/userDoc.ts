import { doc, getDoc, runTransaction, setDoc } from 'firebase/firestore'
import { changeQuantity, type QuantityChange } from '../../features/bottleDetails/quantity'
import { applyFill } from '../../features/bottleDetails/quickFill'
import { auth, db } from '../firebase'
import type { Bottle, FillLevel, Pour, UserDoc } from '../types'
import { requestAxeInsightsSync } from './axeInsights'

export const EMPTY_USER_DOC: UserDoc = {
  bottles: [],
  pours: [],
  memories: [],
  infinityBottles: [],
  customLibrary: [],
  people: [],
}

export function userDocRef(uid: string) {
  return doc(db, 'users', uid)
}

export async function fetchUserDoc(uid: string): Promise<UserDoc> {
  const snap = await getDoc(userDocRef(uid))
  if (!snap.exists()) return { ...EMPTY_USER_DOC }
  const data = snap.data() as Partial<UserDoc>
  return {
    ...EMPTY_USER_DOC,
    ...data,
    bottles: data.bottles ?? [],
    pours: data.pours ?? [],
    memories: data.memories ?? [],
    infinityBottles: data.infinityBottles ?? [],
    customLibrary: data.customLibrary ?? [],
    people: data.people ?? [],
  }
}

// Fields AXE Insights reads. A successful save touching any of them tells
// the server to recalculate (coalesced; see axeInsights.ts). Other saves
// (people, Infinity Bottle, preferences...) don't.
const INSIGHT_FIELDS: (keyof UserDoc)[] = ['pours', 'bottles']

export async function saveUserDoc(uid: string, patch: Partial<UserDoc>): Promise<void> {
  await setDoc(userDocRef(uid), { ...patch, updatedAt: Date.now() }, { merge: true })
  if (INSIGHT_FIELDS.some((field) => field in patch)) requestAxeInsightsSync(uid, 'data-changed')
}

// Edits the stored pours atomically: `edit` gets the list as it is on the
// server and returns the new one, or undefined to write nothing. Fails
// offline instead of queueing.
export async function updatePoursInTransaction(uid: string, edit: (pours: Pour[]) => Pour[] | undefined): Promise<void> {
  const wrote = await runTransaction(db, async (tx) => {
    const data = (await tx.get(userDocRef(uid))).data() as Partial<UserDoc> | undefined
    const next = edit(data?.pours ?? [])
    if (next) tx.set(userDocRef(uid), { pours: next, updatedAt: Date.now() }, { merge: true })
    return next !== undefined
  })
  if (wrote) requestAxeInsightsSync(uid, 'data-changed')
}

// Read and patch only this owner's bottles. Never create a missing document.
export async function saveBottleFill(uid: string, expected: Bottle, level: FillLevel): Promise<Bottle[]> {
  return editBottles(uid, data => applyFill(data.bottles ?? [], expected, level))
}

export function saveQuantity(uid: string, expected: Bottle, change: QuantityChange) {
  return editBottles(uid, data => changeQuantity(data, expected, change))
}

async function editBottles(uid: string, edit: (data: Partial<UserDoc>) => Bottle[]) {
  const ref = userDocRef(uid)
  const bottles = await runTransaction(db, async tx => {
    if (!auth.currentUser || auth.currentUser.isAnonymous || auth.currentUser.uid !== uid) throw new Error('Sign in again')
    const data = (await tx.get(ref)).data() as Partial<UserDoc> | undefined
    const next = edit(data ?? {})
    tx.update(ref, { bottles: next, updatedAt: Date.now() })
    return next
  })
  requestAxeInsightsSync(uid, 'data-changed')
  return bottles
}
