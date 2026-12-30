import { products } from './recognition'
import { catalog, sameListing, savedOptions, savedPreview, whiskeyOptions } from './whiskeyCatalog'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Button } from '../../components/ui/Button'
import { Field, controlClassName } from '../../components/ui/Field'
import { useUserData } from '../../hooks/useUserData'
import type { Bottle } from '../../data/types'
import {
  identifyBottleLabel,
  lookupBarcode,
  lookupBarcodeWithGoogle,
  type BarcodeBottle,
  type BarcodeLookupResult,
  type EntryOrigin,
  type LabelScanResult,
} from '../../data/repositories/barcode'
import { downscaleImageToJpegBase64 } from '../ai/imageToBase64'
import { decodeImageFile, playPreview, startLiveScan, type DecodedBarcode, type LiveScanner } from './decoder'
import { normalizeBarcode } from './gtin'
import { buildOptions, draftFromLabel, draftFromOption, draftToBottle, type BarcodeOption, type BottleDraft } from './options'
import { findInBar, planIncreaseQuantity, type BarMatches } from './inventory'
import { BarcodeMatchList } from './BarcodeMatchList'
import { BarcodeBottleForm } from './BarcodeBottleForm'
import { BarcodeSaveActions } from './BarcodeSaveActions'
import { GoogleSearchSuggestions } from './GoogleSearchSuggestions'
import { googleMessage } from './googleMessage'
import styles from './ScanBarcodeFlow.module.css'

// The bundled catalog works independently of the signed-in FIP lookup.
// Only explicit actions request Google or AXE. Selection opens an editable draft.
export interface BarcodeHandoff {
  bottle: BarcodeBottle
  status: 'sealed' | 'wishlist'
  gtin13: string | null
  /** Digits as printed on the bottle, stored in Bottle.upc. */
  printedBarcode: string | null
  origin: EntryOrigin
  candidateId: string | null
  catalogSelection?: boolean
  submitForReview: boolean
}

interface ScanBarcodeFlowProps {
  /** Add to My Bar / Wishlist: continue in the Add Bottle form. */
  onUse: (handoff: BarcodeHandoff) => void
  /** Increase quantity / Move to My Bar finished on an existing bottle. */
  onUpdatedExisting: (bottleId: string) => void
  onCancel: () => void
}

type Step = 'scan' | 'choose' | 'details'

const NO_MATCHES: BarMatches = { sameRelease: [], sameBarcode: [] }

function generateId(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
}

function cameraErrorMessage(err: unknown): string {
  const name = err instanceof Error ? err.name : ''
  if (name === 'CameraNoPictureError' || name === 'NotReadableError') {
    return 'The camera opened but showed no picture. Close any other app using the camera, then tap Scan Barcode to try again — or take a photo or type the digits below.'
  }
  if (name === 'NotAllowedError' || name === 'SecurityError') {
    return 'Camera access is off for FIP. Allow it in your browser settings, or take a photo or type the digits below.'
  }
  if (name === 'NotFoundError' || name === 'OverconstrainedError') {
    return 'No camera was found. Take a photo or type the digits below.'
  }
  return 'The camera couldn’t start. Take a photo or type the digits below.'
}

function errorText(err: unknown, fallback: string): string {
  return err instanceof Error && err.message ? err.message : fallback
}

export function ScanBarcodeFlow({ onUse, onUpdatedExisting, onCancel }: ScanBarcodeFlowProps) {
  const { userDoc, updateBottle, addBottleInstance } = useUserData()
  const videoRef = useRef<HTMLVideoElement>(null)
  const scannerRef = useRef<LiveScanner | null>(null)
  const startRef = useRef<AbortController | null>(null)
  // A stream iOS opened but wouldn't auto-play: a tap starts it.
  const tapStreamRef = useRef<MediaStream | null>(null)
  const [needsTap, setNeedsTap] = useState(false)
  const labelInputRef = useRef<HTMLInputElement>(null)

  const [step, setStep] = useState<Step>('scan')
  const [scanning, setScanning] = useState(false)
  const [slow, setSlow] = useState(false)
  useEffect(() => {
    if (!scanning) { setSlow(false); return }
    const timer = window.setTimeout(() => setSlow(true), 6500)
    return () => window.clearTimeout(timer)
  }, [scanning])
  const [cameraError, setCameraError] = useState<string | null>(null)
  const [typed, setTyped] = useState('')
  const [decoded, setDecoded] = useState<DecodedBarcode | null>(null)
  const request = useRef(0)
  const [lookup, setLookup] = useState<BarcodeLookupResult | null>(null)
  const [labelScan, setLabelScan] = useState<LabelScanResult | null>(null)
  const [busy, setBusy] = useState<'catalog' | 'google' | 'axe' | 'label' | 'save' | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [selected, setSelected] = useState<BarcodeOption | null>(null)
  const [draft, setDraft] = useState<BottleDraft | null>(null)
  const [submitForReview, setSubmitForReview] = useState(false)

  const gtin13 = decoded?.normalized.gtin13 ?? null
  const bottles = userDoc.bottles
  const local = useMemo(() => whiskeyOptions(gtin13), [gtin13])
  const saved = useMemo(() => savedPreview(bottles, gtin13, local), [bottles, gtin13, local])
  const [failedPhoto, setFailedPhoto] = useState<string>()
  const [failedReference, setFailedReference] = useState<string>()
  const preview = saved && saved !== failedPhoto ? (
    <figure style={{ margin: 0 }}>
      <img width={144} height={180} style={{ objectFit: 'contain' }} referrerPolicy="no-referrer"
        alt={'Saved preview of ' + local[0]?.bottle.name} src={saved} onError={() => setFailedPhoto(saved)} />
      <figcaption>Your saved photo · {local[0]?.bottle.name}</figcaption>
    </figure>
  ) : null
  const product = products.find(p => p.code === gtin13)
  const pictured = local.find(({ bottle }) => product && bottle.name === product.name &&
    bottle.sizeMl === product.size && bottle.proof === product.proof)
  const options = useMemo(() => {
    const existing = buildOptions(lookup, labelScan)
    for (const saved of savedOptions(bottles, gtin13)) {
      // Reuse the inventory conflict checks for legacy bottles missing proof or size.
      const represented = existing.some(o => o.bottleId === saved.bottleId || sameListing(o, saved) ||
        (o.trust === 'verified' && findInBar(bottles, gtin13 ?? '', o.bottle, o.bottleId)
          .sameRelease.some(b => b.id === saved.bottleId)))
      if (!represented) existing.push(saved)
    }
    return [...existing, ...local.filter(row => row !== pictured && !existing.some(o => sameListing(o, row)))]
  }, [lookup, labelScan, local, pictured, bottles, gtin13])
  const inBarKeys = useMemo(
    () => new Set(options.filter((o) => findInBar(bottles, gtin13 ?? '', o.bottle, o.bottleId).sameRelease.length > 0).map((o) => o.key)),
    [options, bottles, gtin13],
  )
  const matches = useMemo(
    () => (draft && draft.values.name.trim() ? findInBar(bottles, gtin13 ?? '', draftToBottle(draft), selected?.bottleId) : NO_MATCHES),
    [draft, bottles, gtin13, selected],
  )

  function releaseTapStream() {
    if (videoRef.current && videoRef.current.srcObject === tapStreamRef.current) videoRef.current.srcObject = null
    tapStreamRef.current?.getTracks().forEach((track) => track.stop())
    tapStreamRef.current = null
    setNeedsTap(false)
  }

  // Cancels a start still in progress too, so a camera opened after the
  // user moved on is released straight away (on iPhone a camera left open
  // turns the next preview black).
  function stopCamera() {
    startRef.current?.abort()
    startRef.current = null
    scannerRef.current?.stop()
    scannerRef.current = null
    releaseTapStream()
    setScanning(false)
  }

  async function startCamera(stream?: MediaStream) {
    const video = videoRef.current
    if (!video) return
    if (!stream && (startRef.current || scannerRef.current || tapStreamRef.current)) return
    startRef.current?.abort()
    const controller = new AbortController()
    startRef.current = controller
    setCameraError(null)
    setScanning(true)
    try {
      const scanner = await startLiveScan(
        video,
        (result) => {
          scannerRef.current = null
          setScanning(false)
          void accept(result)
        },
        { signal: controller.signal, stream, onStall: message => {
          if (controller.signal.aborted) return
          scannerRef.current = null
          setScanning(false)
          setCameraError(message)
        } },
      )
      if (controller.signal.aborted) {
        scanner.stop()
        return
      }
      scannerRef.current = scanner
    } catch (err) {
      if (controller.signal.aborted) return
      if (err instanceof Error && err.name === 'CameraNeedsTapError') {
        tapStreamRef.current = (err as Error & { stream?: MediaStream }).stream ?? null
        setNeedsTap(true)
        return
      }
      setScanning(false)
      setCameraError(cameraErrorMessage(err))
    } finally {
      if (startRef.current === controller) startRef.current = null
    }
  }

  async function startAfterTap() {
    const video = videoRef.current
    const stream = tapStreamRef.current
    if (!video || !stream) return
    const controller = new AbortController()
    startRef.current = controller
    setNeedsTap(false)
    try {
      await playPreview(video, controller.signal)
      if (controller.signal.aborted) return
      tapStreamRef.current = null
      void startCamera(stream)
    } catch (err) {
      if (controller.signal.aborted) return
      stopCamera()
      setCameraError(cameraErrorMessage(err))
    }
  }

  // The user tapped Scan Barcode to get here, so open the camera straight
  // away; always release it when leaving.
  useEffect(() => {
    const pause = () => {
      if (!startRef.current && !scannerRef.current && !tapStreamRef.current) return
      stopCamera()
      setCameraError('Camera paused. Tap Scan Barcode to resume.')
    }
    const visibility = () => { if (document.hidden) pause() }
    window.addEventListener('pagehide', pause)
    document.addEventListener('visibilitychange', visibility)
    if (!document.hidden) void startCamera()
    return () => {
      window.removeEventListener('pagehide', pause)
      document.removeEventListener('visibilitychange', visibility)
      startRef.current?.abort()
      scannerRef.current?.stop()
      tapStreamRef.current?.getTracks().forEach((track) => track.stop())
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, on open
  }, [])

  async function accept(result: DecodedBarcode) {
    const active = ++request.current
    setSubmitForReview(false)
    setDecoded(result)
    setLookup(null)
    setLabelScan(null)
    setSelected(null)
    setDraft(null)
    setError(null)
    setStep('choose')
    if (result.normalized.restricted) return
    setBusy('catalog')
    try {
      const online = await lookupBarcode(result.normalized.gtin13)
      if (request.current !== active) return
      setLookup(online)
    } catch {
      if (request.current !== active) return
      setError('Online lookup unavailable. You can still use the whiskey catalog or enter details manually.')
      setBusy(null)
      return
    }
    setBusy(null)
  }

  async function askGoogle() {
    if (!lookup?.googleAvailable || !gtin13 || busy || local.length || options.length) return
    const active = ++request.current
    setBusy('google')
    try {
      const answer = await lookupBarcodeWithGoogle(gtin13)
      if (active === request.current) setLookup(answer)
    } catch {
      if (active === request.current) setLookup({ ...lookup, google: { status: 'error', reason: 'network' } })
    } finally {
      if (active === request.current) setBusy(null)
    }
  }

  async function decodePhoto(file: File | undefined) {
    if (!file) return
    stopCamera()
    setCameraError(null)
    const result = await decodeImageFile(file).catch(() => null)
    if (result) void accept(result)
    else setCameraError('No barcode could be read from that photo. Try again closer and in good light, or type the digits.')
  }

  function useTyped() {
    const normalized = normalizeBarcode(typed)
    if (normalized.error !== undefined) {
      setCameraError('Those digits aren’t a valid UPC or EAN barcode. Check them against the bottle.')
      return
    }
    stopCamera()
    void accept({ raw: typed, format: normalized.symbology, engine: 'zxing', normalized, msToDecode: 0 })
  }

  function scanAgain() {
    request.current++
    setBusy(null)
    setSubmitForReview(false)
    setDecoded(null)
    setLookup(null)
    setLabelScan(null)
    setSelected(null)
    setDraft(null)
    setError(null)
    setTyped('')
    setStep('scan')
    void startCamera()
  }

  async function askAxe() {
    if (!gtin13) return
    setBusy('axe')
    setError(null)
    try {
      const withAxe = await lookupBarcode(gtin13, { useAxe: true })
      // Keep Google's suggestions listed alongside AXE's.
      setLookup((previous) => ({ ...withAxe, google: previous?.google }))
    } catch (err) {
      setError(errorText(err, 'AXE can’t look this barcode up right now.'))
    } finally {
      setBusy(null)
    }
  }

  async function scanLabel(file: File | undefined) {
    if (!file) return
    stopCamera()
    setStep('choose')
    setBusy('label')
    setError(null)
    try {
      const imageBase64 = await downscaleImageToJpegBase64(file, 1280)
      const result = await identifyBottleLabel({ barcode: gtin13, imageBase64, mediaType: 'image/jpeg' })
      setLabelScan(result)
      if (selected) setDraft(draftFromOption(selected, result.axe.label))
    } catch (err) {
      setError(errorText(err, 'AXE can’t read this label right now.'))
    } finally {
      setBusy(null)
      if (labelInputRef.current) labelInputRef.current.value = ''
    }
  }

  function finishLookup() {
    request.current++
    setBusy(null)
    setError(null)
  }

  function choose(option: BarcodeOption) {
    finishLookup()
    setSelected(option)
    setDraft(draftFromOption(option, labelScan?.axe.label ?? null))
    setStep('details')
  }

  function enterManually() {
    finishLookup()
    stopCamera()
    setSelected(null)
    setDraft(draftFromLabel(labelScan?.axe.label ?? null))
    setStep('details')
  }

  function handOff(status: 'sealed' | 'wishlist') {
    if (!draft) return
    onUse({
      bottle: draftToBottle(draft),
      status,
      gtin13,
      printedBarcode: decoded ? decoded.raw.replace(/\D/g, '').replace(/^0(?=\d{13}$)/, '') : null,
      origin: selected?.origin ?? (labelScan ? 'axe-label' : 'manual'),
      candidateId: selected?.candidateId ?? null,
      ...(selected?.trust === 'nc' || selected?.trust === 'iowa' ? { catalogSelection: true } : {}),
      submitForReview: submitForReview && selected?.origin !== 'google',
    })
  }

  async function increase(bottle: Bottle) {
    setBusy('save')
    setError(null)
    try {
      const plan = planIncreaseQuantity(bottle, generateId)
      if (plan.kind === 'add-instance') await addBottleInstance(bottle.id)
      else await updateBottle(bottle.id, plan.patch)
      onUpdatedExisting(bottle.id)
    } catch (err) {
      setError(errorText(err, 'That couldn’t be saved. Please try again.'))
    } finally {
      setBusy(null)
    }
  }

  const axe = lookup?.axe
  const google = lookup?.google
  const label = labelScan?.axe.label
  // Only for a barcode nothing in FIP matched (the case Google is for).
  const googleNote = google ? googleMessage(google, lookup?.googleStatus) : null

  return (
    <div className={styles.flow}>
      <input
        ref={labelInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        hidden
        aria-label="Front label photo"
        onChange={(e) => void scanLabel(e.target.files?.[0])}
      />

      {/* Always mounted so the camera can restart from any step (Scan again). */}
      <div className={styles.viewfinder} hidden={!scanning}>
        <video ref={videoRef} className={styles.video} playsInline muted autoPlay />
        <div className={styles.guide} aria-hidden="true" />
        {needsTap ? (
          <button type="button" className={styles.tapToStart} onClick={() => void startAfterTap()}>
            Tap to start the camera
          </button>
        ) : null}
      </div>

      {step === 'scan' ? (
        <section className={styles.card} aria-label="Scan barcode">
          <p className={styles.hint}>{scanning ? slow ? 'Still looking. Move back for focus, tilt away from glare or use a barcode photo below.' : 'Center the whole barcode in the frame, including the white space on both sides.' : 'Scan the barcode on the bottle.'}</p>
          {cameraError ? (
            <p className={styles.error} role="alert">
              {cameraError}
            </p>
          ) : null}
          <div className={styles.actions}>
            {!scanning ? <Button onClick={() => void startCamera()}>Scan Barcode</Button> : null}
            <label className={styles.fileButton}>
              Scan Barcode from Photos
              <input type="file" accept="image/*" onChange={(e) => {
                const file = e.currentTarget.files?.[0]
                e.currentTarget.value = ''
                void decodePhoto(file)
              }} />
            </label>
          </div>
          <div className={styles.typed}>
            <Field label="Or type the barcode digits" htmlFor="scan-typed">
              <input
                id="scan-typed"
                className={controlClassName}
                inputMode="numeric"
                autoComplete="off"
                value={typed}
                onChange={(e) => setTyped(e.target.value)}
              />
            </Field>
            <Button variant="secondary" onClick={useTyped} disabled={!typed.trim()}>
              Look up
            </Button>
          </div>
          <div className={styles.actions}>
            <Button variant="ghost" onClick={() => labelInputRef.current?.click()}>
              No barcode? Scan Front Label with AXE
            </Button>
            <Button variant="ghost" onClick={enterManually}>
              Enter details manually
            </Button>
          </div>
        </section>
      ) : null}

      {step !== 'scan' && decoded ? (
        <div className={styles.scanned}>
          <span>
            Barcode <strong>{decoded.raw.replace(/\D/g, '')}</strong>
          </span>
          <Button variant="ghost" onClick={scanAgain} disabled={busy === 'axe' || busy === 'label' || busy === 'save'}>
            Scan again
          </Button>
        </div>
      ) : null}

      {step === 'choose' ? (
        <section className={styles.card} aria-label="Which bottle is it?">
          <h2 className={styles.heading}>Which bottle is it?</h2>
          {decoded?.normalized.restricted ? (
            <p className={styles.hint}>
              That’s a store’s own price label, not the product barcode. Look for the printed UPC, or scan the front label.
            </p>
          ) : null}
          {busy === 'catalog' ? <p className={styles.hint}>Checking FIP’s catalog…</p> : null}
          {busy === 'google' ? <p className={styles.hint}>Not in FIP’s catalog yet. Searching Google…</p> : null}
          {googleNote && !busy ? (
            <p className={googleNote.kind === 'problem' ? styles.error : styles.hint} role={googleNote.kind === 'problem' ? 'alert' : undefined}>
              {googleNote.text}
            </p>
          ) : null}
          {busy === 'label' ? <p className={styles.hint}>AXE is reading the label…</p> : null}
          {axe && !axe.identified ? <p className={styles.hint}>AXE couldn’t tie this barcode to a product.</p> : null}
          {labelScan && !labelScan.axe.identified ? <p className={styles.hint}>AXE couldn’t identify the bottle from that label.</p> : null}
          {label ? (
            <p className={styles.hint}>
              Read from your label:{' '}
              {[
                label.name,
                label.proof != null ? `${label.proof} proof` : null,
                label.batch ? `batch ${label.batch}` : null,
                label.barrel ? `barrel ${label.barrel}` : null,
                label.storePick ? `${label.storePick} pick` : null,
                label.ageStatement,
              ]
                .filter(Boolean)
                .join(' · ')}
            </p>
          ) : null}
          {error ? (
            <p className={styles.error} role="alert">
              {error}
            </p>
          ) : null}
          {local.some(o => o.trust === 'iowa') && (
            <p className={styles.hint}>
              <a href={catalog.source} target="_blank" rel="noreferrer">{catalog.publisher}</a>
              {' · '}Filtered whiskey listings · {catalog.reportAsOf} · <a href={catalog.license} target="_blank" rel="noreferrer">CC BY 4.0</a>
            </p>
          )}
          {lookup?.googleAvailable && !google && !busy && !local.length && !options.length && (
            <Button variant="ghost" onClick={() => void askGoogle()}>Search Google</Button>
          )}
          {!pictured && (!busy || busy === 'catalog') ? preview : null}
          {product && pictured && (!busy || busy === 'catalog') ? (
            <section className={styles.card} aria-label="Bottle reference">
              <strong>{product.name}</strong>
              <p>{product.proof} proof · {product.size} mL · Check your label before selecting.</p>
              {preview ?? (failedReference === product.image ? (
                <p>Photo unavailable. You can take or choose a photo after selecting.</p>
              ) : (
                <>
                  <img width={144} height={180} style={{ objectFit: 'contain' }} referrerPolicy="no-referrer"
                    key={product.code} alt={product.credit + ' bottle'} src={product.image}
                    onError={() => setFailedReference(product.image)} />
                  <a href={product.source} target="_blank" rel="noreferrer">{product.credit}</a>
                </>
              ))}
              <Button onClick={() => choose(pictured)}>Use this bottle</Button>
              {preview ? <p>Your photo stays with the existing bottle.</p> : failedReference !== product.image &&
                <p>Confirm the details to use this reference photo. You can add your own instead.</p>}
            </section>
          ) : null}
          {(busy !== 'catalog' || options.length > 0) && busy !== 'google' ? (
            <BarcodeMatchList
              emptyText={product ? 'No additional catalog entries.' : decoded?.normalized.restricted ? '' :
                'Barcode read. No whiskey match found. Check the label or enter details manually.'}
              options={options}
              selectedKey={selected?.key ?? null}
              inBarKeys={inBarKeys}
              onSelect={choose}
              googleSearchEntryPoint={google?.searchEntryPoint}
              onAskAxe={busy !== 'catalog' && gtin13 && !decoded?.normalized.restricted && !axe ? () => void askAxe() : undefined}
              askAxeBusy={busy === 'axe'}
              onScanLabel={busy === 'catalog' ? undefined : () => labelInputRef.current?.click()}
              scanLabelBusy={busy === 'label'}
              onManual={enterManually}
            />
          ) : null}
        </section>
      ) : null}

      {step === 'details' && draft ? (
        <section className={styles.card} aria-label="Check the details">
          <h2 className={styles.heading}>Check the details</h2>
          <p className={styles.hint}>
            {selected
              ? selected.trust === 'nc'
                ? 'NC ABC listing. Check the exact release against your bottle.'
                : selected.trust === 'iowa'
                ? 'Iowa catalog listing. Check the exact release against your bottle.'
                : selected.trust === 'verified'
                  ? 'From FIP’s verified catalog.'
                  : selected.trust === 'yours'
                    ? 'From what you saved before.'
                    : selected.trust === 'google'
                      ? 'A Google suggestion — not verified. Check it against your label.'
                      : 'An AXE suggestion — not verified. Check it against your label.'
              : 'Enter what the label says.'}{' '}
            Confirm the size, proof and batch before saving.
          </p>
          {selected?.trust === 'google' && google?.searchEntryPoint ? <GoogleSearchSuggestions html={google.searchEntryPoint} /> : null}
          <BarcodeBottleForm draft={draft} onChange={setDraft} />
          {error ? (
            <p className={styles.error} role="alert">
              {error}
            </p>
          ) : null}
          <BarcodeSaveActions
            gtin13={gtin13}
            matches={matches}
            canSave={Boolean(draft.values.name.trim())}
            busy={busy === 'save'}
            submitForReview={submitForReview && selected?.origin !== 'google'}
            onSubmitForReviewChange={setSubmitForReview}
            canSubmitForReview={selected?.origin !== 'google'}
            onAdd={handOff}
            onIncrease={(bottle) => void increase(bottle)}
          />
          <Button variant="ghost" onClick={() => setStep(decoded || labelScan ? 'choose' : 'scan')}>
            Back
          </Button>
        </section>
      ) : null}

      <Button variant="ghost" onClick={onCancel}>
        Cancel scanning
      </Button>
    </div>
  )
}
