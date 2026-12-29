import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router-dom'
import { useAuth } from '../../hooks/useAuth'
import { useUserData } from '../../hooks/useUserData'
import { SignInButton } from '../../components/domain/SignInButton'
import { EmptyState } from '../../components/ui/EmptyState'
import { LinkButton } from '../../components/ui/LinkButton'
import type { BottleInstance, BottleStatus } from '../../data/types'
import type { LabelScanResult } from '../../data/repositories/ai'
import { deletePhotoIfSafe } from '../../features/photoUpload/uploadPhoto'
import { resolveActiveInstanceId, rollupFromInstances } from '../../features/bottleInstances/selectors'
import { BottlePhotoHero, type BottlePhotoChange } from './BottlePhotoHero'
import { AddBottleEntryChoice } from './AddBottleEntryChoice'
import { EssentialFieldsCard, withoutAutoFilled, type AutoFilled, type EssentialFieldsValues } from './EssentialFieldsCard'
import { OwnershipFieldsCard, type OwnershipFieldsValues } from './OwnershipFieldsCard'
import { BottleInstancesCard, blankInstanceDraft, type InstanceDraft } from './BottleInstancesCard'
import { RarityFieldsCard, blankRarityFieldsValues, type RarityFieldsValues } from './RarityFieldsCard'
import { RouteFallback } from '../../components/layout/RouteFallback'
import { saveBarcodeEntry } from '../../data/repositories/barcode'
import { productFor } from '../../features/barcode/recognition'
import { composeBarName } from '../../features/barcode/inventory'
import { addBottleFeatures } from './addBottleFeatures'
import type { BarcodeHandoff } from '../../features/barcode/ScanBarcodeFlow'
import styles from './AddBottlePage.module.css'

// Loaded only when someone taps Scan Barcode, so the camera/decoder code
// never weighs on a plain Add Bottle.
const ScanBarcodeFlow = lazy(() => import('../../features/barcode/ScanBarcodeFlow').then((m) => ({ default: m.ScanBarcodeFlow })))

function generateInstanceId(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
}

function buildInstance1(ownership: OwnershipFieldsValues, id: string, createdAt: number): BottleInstance {
  return {
    id,
    createdAt,
    status: ownership.status === 'open' || ownership.status === 'sealed' || ownership.status === 'finished' ? ownership.status : 'sealed',
    purchaseDate: ownership.purchaseDate.trim() || undefined,
    price: ownership.price ? Number(ownership.price) : undefined,
    storeLocation: ownership.storeLocation.trim() || undefined,
    openedDate: ownership.openedDate.trim() || undefined,
    finishedDate: ownership.finishedDate.trim() || undefined,
    fillLevel: ownership.fillLevel || undefined,
  }
}

// Every additional instance always starts Sealed regardless of what the
// original bottle's status was — the Status Rules explicitly forbid
// auto-opening more than one bottle just because quantity went up.
function buildDraftInstance(draft: InstanceDraft, id: string, createdAt: number): BottleInstance {
  return {
    id,
    createdAt,
    status: 'sealed',
    label: draft.label.trim() || undefined,
    purchaseDate: draft.purchaseDate.trim() || undefined,
    price: draft.price ? Number(draft.price) : undefined,
    storeLocation: draft.storeLocation.trim() || undefined,
  }
}

// 'choice' only ever applies to a fresh, from-scratch add (see the initial
// state below) — editing an existing bottle or arriving with a prefill
// (e.g. "Add to Wishlist" from Discover) always goes straight to 'form'.
// 'scan' is Scan Barcode (features/barcode/ScanBarcodeFlow), reachable from
// the choice screen or the form of a new bottle; it hands back to 'form'.
type Mode = 'choice' | 'scan' | 'form'

interface LocationState {
  defaultStatus?: BottleStatus
  prefill?: {
    name?: string
    distillery?: string
    type?: string
  }
}

export function AddBottlePage() {
  const navigate = useNavigate()
  const location = useLocation()
  const { bottleId } = useParams<{ bottleId: string }>()
  const isEditing = Boolean(bottleId)
  const { user, loading: authLoading } = useAuth()
  const { userDoc, loading: dataLoading, addBottle, updateBottle } = useUserData()

  const existingBottle = isEditing ? userDoc.bottles.find((b) => b.id === bottleId) : undefined
  // Once a bottle already has more than one physical instance, this whole
  // form stops being the place to edit ownership facts — those live per
  // instance on Bottle Details from here on (see OwnershipFieldsCard's
  // `multiInstance` prop and BatchManagement's equivalent pattern).
  const isExistingMultiInstance = isEditing && (existingBottle?.instances?.length ?? 0) > 1

  const state = location.state as LocationState | null
  const defaultStatus = state?.defaultStatus ?? 'sealed'

  const [photo, setPhoto] = useState<BottlePhotoChange>({ imageUrl: undefined })
  const [essential, setEssential] = useState<EssentialFieldsValues>({
    name: state?.prefill?.name ?? '',
    distillery: state?.prefill?.distillery ?? '',
    type: state?.prefill?.type ?? '',
    proof: '',
    bottleSize: '',
    ageStatement: '',
    region: '',
    mashBillCorn: '',
    mashBillRyeWheat: '',
    mashBillMalted: '',
  })
  const [ownership, setOwnership] = useState<OwnershipFieldsValues>({
    status: defaultStatus,
    fillLevel: '',
    price: '',
    storeLocation: '',
    quantity: '',
    purchaseDate: '',
    openedDate: '',
    expectedDate: '',
    finishedDate: '',
    notes: '',
  })
  const [rarity, setRarity] = useState<RarityFieldsValues>(blankRarityFieldsValues())
  const [nameError, setNameError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState<string | null>(null)
  // Drafts for Bottle 2+ — only ever populated while quantity is 2+ on a
  // bottle that doesn't already have real instances (a fresh add, or a
  // plain single bottle whose quantity is being raised for the first
  // time). Kept in sync with the Quantity field below.
  const [instanceDrafts, setInstanceDrafts] = useState<InstanceDraft[]>([])

  const [mode, setMode] = useState<Mode>(() => (isEditing || state?.prefill?.name ? 'form' : 'choice'))
  // Where Cancel in Scan Barcode returns to.
  const [scanReturnMode, setScanReturnMode] = useState<Mode>('choice')
  // Label photo picked on the choice screen; the form's photo hero scans it.
  const [labelPhoto, setLabelPhoto] = useState<File | null>(null)
  // Set once a scanned bottle has been handed to the form.
  const [barcode, setBarcode] = useState<BarcodeHandoff | null>(null)

  // Reveals/resizes "Your Bottles" the moment Quantity is 2+ — never for an
  // already-multi-instance bottle, which manages its own instances via
  // Bottle Details instead of this transient draft list.
  useEffect(() => {
    if (isExistingMultiInstance) return
    const qty = Number(ownership.quantity)
    const extraCount = Number.isFinite(qty) && qty >= 2 ? qty - 1 : 0
    setInstanceDrafts((prev) => {
      if (extraCount === 0) return prev.length === 0 ? prev : []
      if (prev.length === extraCount) return prev
      if (prev.length > extraCount) return prev.slice(0, extraCount)
      const additional = Array.from({ length: extraCount - prev.length }, () => blankInstanceDraft(generateInstanceId()))
      return [...prev, ...additional]
    })
  }, [ownership.quantity, isExistingMultiInstance])

  // Hydrates the form once the bottle being edited is available — handles
  // both the common case (data already loaded from a prior page) and a
  // fresh/direct load of the edit URL where userDoc arrives asynchronously.
  const hydratedRef = useRef(false)
  useEffect(() => {
    if (!isEditing || hydratedRef.current || !existingBottle) return
    hydratedRef.current = true
    setPhoto({
      imageUrl: existingBottle.imageUrl,
      originalImageUrl: existingBottle.originalImageUrl,
      imageStoragePath: existingBottle.imageStoragePath,
      originalImageStoragePath: existingBottle.originalImageStoragePath,
      imageProcessingStatus: existingBottle.imageProcessingStatus,
    })
    setEssential({
      name: existingBottle.name,
      distillery: existingBottle.distillery ?? '',
      type: existingBottle.type ?? '',
      proof: existingBottle.proof != null ? String(existingBottle.proof) : '',
      bottleSize: existingBottle.bottleSize != null ? String(existingBottle.bottleSize) : '',
      ageStatement: existingBottle.ageStatement ?? '',
      region: existingBottle.region ?? '',
      mashBillCorn: existingBottle.mashBillCorn != null ? String(existingBottle.mashBillCorn) : '',
      mashBillRyeWheat: existingBottle.mashBillRyeWheat != null ? String(existingBottle.mashBillRyeWheat) : '',
      mashBillMalted: existingBottle.mashBillMalted != null ? String(existingBottle.mashBillMalted) : '',
    })
    setOwnership({
      status: existingBottle.status,
      fillLevel: existingBottle.fillLevel ?? '',
      price: existingBottle.price != null ? String(existingBottle.price) : '',
      storeLocation: existingBottle.storeLocation ?? '',
      quantity: existingBottle.quantity != null ? String(existingBottle.quantity) : '',
      purchaseDate: existingBottle.purchaseDate ?? '',
      openedDate: existingBottle.openedDate ?? '',
      expectedDate: existingBottle.expectedDate ?? '',
      // Legacy finished bottles with no stored date load blank rather than
      // being backfilled with an inferred value — the user only ever gets a
      // real, deliberately-entered date here.
      finishedDate: existingBottle.finishedDate ?? '',
      notes: existingBottle.notes ?? '',
    })
    setRarity({
      rarity: existingBottle.rarity ?? '',
      raritySource: existingBottle.raritySource,
      rarityConfidence: existingBottle.rarityConfidence,
      rarityReason: existingBottle.rarityReason,
      rarityConfirmedAt: existingBottle.rarityConfirmedAt,
      raritySuggestion: existingBottle.raritySuggestion,
    })
  }, [isEditing, existingBottle])

  // Batch, barrel and store pick read off the label become part of the name
  // (the existing convention, see features/barcode/inventory.ts), so two
  // batches of one bottle never look like duplicates.
  // What the label says replaces what a name lookup filled in, never what
  // the user typed.
  const autoFilledRef = useRef<AutoFilled>({})
  function handleScanResult(info: LabelScanResult) {
    const scannedName = info.name
      ? composeBarName({ name: info.name, batch: info.batch || null, barrel: info.barrel || null, storePick: info.storePick || null })
      : ''
    const autoFilled = autoFilledRef.current
    setEssential((prev) => {
      const own = withoutAutoFilled(prev, autoFilled)
      return {
        ...prev,
        name: prev.name.trim() || scannedName || prev.name,
        distillery: prev.distillery.trim() || info.distillery || prev.distillery,
        type: info.type || prev.type,
        region: prev.region.trim() || info.region || prev.region,
        proof: own.proof || (info.proof ? String(info.proof) : prev.proof),
        ageStatement: own.ageStatement.trim() || info.ageStatement || prev.ageStatement,
      }
    })
  }

  function openScanner() {
    setScanReturnMode(mode === 'form' ? 'form' : 'choice')
    setMode('scan')
  }

  // Add to My Bar / Wishlist from Scan Barcode: fill the form (the user can
  // still add a photo, price, quantity and rarity), then the normal Add
  // Bottle button saves it. Batch, barrel and store pick become part of the
  // name, the existing convention (see features/barcode/inventory.ts).
  function handleBarcodeUse(handoff: BarcodeHandoff) {
    const b = handoff.bottle
    setEssential((prev) => ({
      ...prev,
      name: composeBarName(b),
      distillery: b.distillery ?? '',
      type: b.category ?? prev.type,
      proof: b.proof != null ? String(b.proof) : '',
      bottleSize: b.sizeMl != null ? String(b.sizeMl) : '',
      ageStatement: b.ageStatement ?? '',
    }))
    setOwnership((prev) => ({ ...prev, status: handoff.status }))
    setNameError(null)
    setBarcode(handoff)
    setMode('form')
  }

  async function handleSubmit() {
    if (submitting) return
    const name = essential.name.trim()
    if (!name) {
      setNameError('Bottle name is required.')
      return
    }
    setNameError(null)
    setSubmitError(null)
    setSubmitting(true)
    try {
      const basePayload = {
        name,
        distillery: essential.distillery.trim() || undefined,
        type: essential.type.trim() || undefined,
        region: essential.region.trim() || undefined,
        proof: essential.proof ? Number(essential.proof) : undefined,
        bottleSize: essential.bottleSize ? Number(essential.bottleSize) : undefined,
        ageStatement: essential.ageStatement.trim() || undefined,
        mashBillCorn: essential.mashBillCorn ? Number(essential.mashBillCorn) : undefined,
        mashBillRyeWheat: essential.mashBillRyeWheat ? Number(essential.mashBillRyeWheat) : undefined,
        mashBillMalted: essential.mashBillMalted ? Number(essential.mashBillMalted) : undefined,
        imageUrl: photo.imageUrl,
        originalImageUrl: photo.originalImageUrl,
        imageStoragePath: photo.imageStoragePath,
        originalImageStoragePath: photo.originalImageStoragePath,
        imageProcessingStatus: photo.imageProcessingStatus,
        // Expected arrival and general notes have no per-instance
        // equivalent — always editable here regardless of instance count.
        expectedDate: ownership.expectedDate.trim() || undefined,
        notes: ownership.notes.trim() || undefined,
        // Rarity is a property of the expression, not any one physical
        // instance — always included here regardless of instance count. A
        // suggestion that was fetched but never accepted is saved too
        // (pending, not confirmed) so it's there to resume next time this
        // bottle is reviewed, without ever affecting the rarity chart.
        rarity: rarity.rarity || undefined,
        raritySource: rarity.raritySource,
        rarityConfidence: rarity.rarityConfidence,
        rarityReason: rarity.rarityReason,
        rarityConfirmedAt: rarity.rarityConfirmedAt,
        raritySuggestion: rarity.raritySuggestion,
        // Only a new bottle added through Scan Barcode carries its barcode;
        // editing never touches an existing bottle's upc.
        ...(!isEditing && barcode?.printedBarcode ? { upc: barcode.printedBarcode } : {}),
      }

      // Once a bottle already has multiple instances, this form never
      // touches status/price/store/dates/quantity/instances at all — those
      // are only ever edited per instance from Bottle Details.
      const ownershipPayload = isExistingMultiInstance
        ? { status: ownership.status } // required by the Bottle type; the rest of the instance-owned facts are never touched here
        : instanceDrafts.length === 0
          ? {
              // Plain single-bottle path — byte-for-byte what this form has
              // always saved, and no `instances` key at all.
              status: ownership.status,
              fillLevel: ownership.fillLevel || undefined,
              price: ownership.price ? Number(ownership.price) : undefined,
              storeLocation: ownership.storeLocation.trim() || undefined,
              quantity: ownership.quantity ? Number(ownership.quantity) : undefined,
              // Every date is saved as entered, independent of the current
              // status — a bottle's history (purchased/opened/finished)
              // stays editable even after its status has since moved on.
              purchaseDate: ownership.purchaseDate.trim() || undefined,
              openedDate: ownership.openedDate.trim() || undefined,
              finishedDate: ownership.finishedDate.trim() || undefined,
            }
          : (() => {
              // Quantity was just raised to 2+ — Bottle 1 inherits exactly
              // what's already in Ownership above (never re-entered), the
              // rest are new sealed instances from the drafts below.
              const now = Date.now()
              const instance1 = buildInstance1(ownership, generateInstanceId(), now)
              const instances = [instance1, ...instanceDrafts.map((draft, i) => buildDraftInstance(draft, generateInstanceId(), now + i + 1))]
              const activeInstanceId = resolveActiveInstanceId(instances, instance1.status === 'open' ? instance1.id : undefined)
              return { instances, activeInstanceId, ...rollupFromInstances(instances, activeInstanceId) }
            })()

      const payload = { ...basePayload, ...ownershipPayload }
      if (isEditing && bottleId) {
        await updateBottle(bottleId, payload)
        // Best-effort cleanup only after the save actually succeeds — never
        // deletes a still-referenced file just because the user picked a
        // new photo then cancelled out of the form before submitting.
        if (existingBottle?.imageStoragePath && existingBottle.imageStoragePath !== payload.imageStoragePath) {
          void deletePhotoIfSafe(existingBottle.imageStoragePath)
        }
        if (
          existingBottle?.originalImageStoragePath &&
          existingBottle.originalImageStoragePath !== payload.originalImageStoragePath
        ) {
          void deletePhotoIfSafe(existingBottle.originalImageStoragePath)
        }
        navigate(`/collection/${bottleId}`)
      } else {
        const id = await addBottle(payload)
        // Remember, privately, which bottle this barcode was — the next scan
        // then answers instantly and offers Increase quantity. Best effort:
        // a failure here never affects the saved bottle. Not for a Google
        // suggestion: Google's terms don't allow keeping its results (the
        // bottle itself, with its barcode, is still in My Bar).
        const origin = barcode?.origin
        if (id && user && barcode?.gtin13 && origin && origin !== 'google') {
          void saveBarcodeEntry(user.uid, {
            gtin13: barcode.gtin13,
            bottle: barcode.bottle,
            origin,
            candidateId: barcode.candidateId,
            bottleId: id,
            submitForReview: barcode.submitForReview,
          }).catch((err) => console.warn('Barcode entry not saved', err))
        }
        navigate(id ? `/collection/${id}` : '/collection')
      }
    } catch (err) {
      // Form data is preserved — nothing is cleared on failure, so the user
      // can just retry without re-entering everything.
      setSubmitError(err instanceof Error ? err.message : 'The bottle could not be saved. Please try again.')
    } finally {
      setSubmitting(false)
    }
  }

  const pageTitle = isEditing ? 'Edit Bottle' : 'Add Bottle'

  if (authLoading || (isEditing && dataLoading)) {
    return <div className={styles.page} />
  }

  if (!user) {
    return (
      <div className={styles.page}>
        <div className={styles.header}>
          <button type="button" className={styles.backButton} onClick={() => navigate(-1)} aria-label="Back">
            ←
          </button>
          <h1 className={styles.title}>{pageTitle}</h1>
          <span className={styles.headerSpacer} aria-hidden="true" />
        </div>
        <EmptyState
          title="Sign in to continue."
          message="Fully Involved Pour uses Google sign-in to sync your bar."
          action={<SignInButton />}
        />
      </div>
    )
  }

  if (isEditing && !existingBottle) {
    return (
      <div className={styles.page}>
        <div className={styles.header}>
          <button type="button" className={styles.backButton} onClick={() => navigate(-1)} aria-label="Back">
            ←
          </button>
          <h1 className={styles.title}>{pageTitle}</h1>
          <span className={styles.headerSpacer} aria-hidden="true" />
        </div>
        <EmptyState
          title="We couldn't find this bottle."
          message="It may have been removed from your bar."
          action={<LinkButton to="/collection">Back to My Bar</LinkButton>}
        />
      </div>
    )
  }

  return (
    <div className={styles.page}>
      <div className={styles.header}>
        <button type="button" className={styles.backButton} onClick={() => navigate(-1)} aria-label="Back" disabled={submitting}>
          ←
        </button>
        <h1 className={styles.title}>{pageTitle}</h1>
        <button type="button" className={styles.cancelButton} onClick={() => navigate(-1)} disabled={submitting}>
          Cancel
        </button>
      </div>

      {mode === 'choice' ? (
        <div className={styles.content}>
          <AddBottleEntryChoice
            onScanLabel={(photo) => {
              setLabelPhoto(photo)
              setMode('form')
            }}
            onManualEntry={() => setMode('form')}
            onScanBarcode={addBottleFeatures.scanBarcode ? openScanner : undefined}
          />
        </div>
      ) : null}

      {mode === 'scan' ? (
        <Suspense fallback={<RouteFallback />}>
          <ScanBarcodeFlow
            onUse={handleBarcodeUse}
            onUpdatedExisting={(id) => navigate(`/collection/${id}`)}
            onCancel={() => setMode(scanReturnMode)}
          />
        </Suspense>
      ) : null}

      {mode === 'form' ? (
        <>
          <div className={styles.content}>
            {barcode ? (
              <p className={styles.barcodeNote}>
                {barcode.printedBarcode ? `From barcode ${barcode.printedBarcode}, adding` : 'Adding'} to{' '}
                {ownership.status === 'wishlist' ? 'your Wishlist' : 'My Bar'}. Check the details, add a photo or price if you like,
                then tap Add Bottle.
              </p>
            ) : null}
            <BottlePhotoHero
              fromBarcode={Boolean(barcode?.printedBarcode ?? existingBottle?.upc)}
              reference={productFor({
                upc: barcode?.printedBarcode ?? existingBottle?.upc, name: essential.name,
                proof: Number(essential.proof), bottleSize: Number(essential.bottleSize),
              })}
              originalPreview={photo.imageProcessingStatus === 'failed' ? photo.originalImageUrl : undefined}
              imageUrl={photo.imageUrl || photo.originalImageUrl} name={essential.name} onImageChange={setPhoto} onScanResult={handleScanResult} autoScanFile={labelPhoto} />

            <div className={styles.cards}>
              <EssentialFieldsCard
                values={essential}
                onChange={(patch) => {
                  setEssential((prev) => ({ ...prev, ...patch }))
                  if (patch.name?.trim()) setNameError(null)
                }}
                nameError={nameError ?? undefined}
                onScanBarcode={isEditing || !addBottleFeatures.scanBarcode ? undefined : openScanner}
                catalogSelection={barcode?.catalogSelection}
                proofVaries={barcode?.bottle.proofVaries ?? false}
                onAutoFilled={(autoFilled) => {
                  autoFilledRef.current = autoFilled
                }}
              />
              <OwnershipFieldsCard
                values={ownership}
                onChange={(patch) => setOwnership((prev) => ({ ...prev, ...patch }))}
                bottleContext={{ name: essential.name, distillery: essential.distillery, type: essential.type, proof: essential.proof }}
                multiInstance={isExistingMultiInstance}
              />
              <RarityFieldsCard
                values={rarity}
                onChange={(patch) => setRarity((prev) => ({ ...prev, ...patch }))}
                bottleContext={{ name: essential.name, distillery: essential.distillery, type: essential.type, region: essential.region, ageStatement: essential.ageStatement, proof: essential.proof }}
              />
              {!isExistingMultiInstance && instanceDrafts.length > 0 ? (
                <BottleInstancesCard
                  instance1={{
                    statusLabel: ownership.status === 'open' ? 'Opened' : ownership.status === 'finished' ? 'Finished' : 'Sealed',
                    purchaseDate: ownership.purchaseDate || undefined,
                    price: ownership.price || undefined,
                    storeLocation: ownership.storeLocation || undefined,
                  }}
                  drafts={instanceDrafts}
                  onDraftsChange={setInstanceDrafts}
                />
              ) : null}
            </div>
          </div>

          <div className={styles.actionBar}>
            {submitError ? (
              <p className={styles.submitError} role="alert">
                {submitError}
              </p>
            ) : null}
            <button type="button" className={styles.primaryButton} onClick={handleSubmit} disabled={submitting}>
              {submitting ? 'Saving…' : isEditing ? 'Save Changes' : 'Add Bottle'}
            </button>
          </div>
        </>
      ) : null}
    </div>
  )
}
