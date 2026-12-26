import { searchCraft, type CraftListing } from '../../features/barcode/craft'
import { useEffect, useRef, useState } from 'react'
import { Field, controlClassName } from '../../components/ui/Field'
import { Combobox } from '../../components/ui/Combobox'
import { Button } from '../../components/ui/Button'
import { lookupBottleInfo, lookupDistillery, type DistilleryInfoResult } from '../../data/repositories/ai'
import { distilleryToOption, searchDistilleries } from '../../data/distillery/search'
import type { IowaListing, IowaMatch } from '../../features/barcode/iowaNameMatch'
import { IowaCatalogNote, type IowaCredit } from './IowaCatalogNote'
import styles from './FieldsCard.module.css'

export interface EssentialFieldsValues {
  name: string
  distillery: string
  type: string
  proof: string
  bottleSize: string
  ageStatement: string
  region: string
  mashBillCorn: string
  mashBillRyeWheat: string
  mashBillMalted: string
}

interface EssentialFieldsCardProps {
  values: EssentialFieldsValues
  onChange: (patch: Partial<EssentialFieldsValues>) => void
  nameError?: string
  /** Shows a Scan Barcode button under the name (new bottles only). */
  onScanBarcode?: () => void
  /**
   * Set when a scanned barcode says this release's proof varies by batch or
   * barrel: AI auto-fill then never supplies a proof — only the user's own
   * label can.
   */
  proofVaries?: boolean
  catalogSelection?: boolean
  /** Told which details a lookup supplied, so a label scan can still replace them. */
  onAutoFilled?: (autoFilled: AutoFilled) => void
}

// How long to let typing settle before auto-firing the lookup — long enough
// that mid-word keystrokes never trigger a call, short enough that it feels
// immediate once you stop typing the name.
const AUTO_LOOKUP_DEBOUNCE_MS = 900

function hasBlankTarget(values: EssentialFieldsValues): boolean {
  return (
    !values.distillery.trim() ||
    !values.type.trim() ||
    !values.region.trim() ||
    !values.proof ||
    !values.ageStatement.trim() ||
    !values.mashBillCorn ||
    !values.mashBillRyeWheat ||
    !values.mashBillMalted
  )
}

// Details a lookup supplies that depend on the exact release, not just the
// brand. Remembered when filled, so finishing or changing the name replaces
// them instead of keeping the previous match's.
type ReleaseField = 'type' | 'proof' | 'bottleSize' | 'ageStatement'
export type AutoFilled = Partial<Record<ReleaseField, string>>

// The form as the user (or their label) left it, without what a lookup filled in.
export function withoutAutoFilled(values: EssentialFieldsValues, autoFilled: AutoFilled): EssentialFieldsValues {
  const own = { ...values }
  for (const [field, filled] of Object.entries(autoFilled) as [ReleaseField, string][]) {
    if (own[field] === filled) own[field] = ''
  }
  return own
}

// The catalog is large, so it loads on the first lookup, not with the form.
async function searchIowa(name: string, known: { proof?: number; type?: string }): Promise<{ match: IowaMatch; credit: IowaCredit } | null> {
  try {
    const { matchIowaName, iowaCredit } = await import('../../features/barcode/iowaNameMatch')
    return { match: matchIowaName(name, known), credit: iowaCredit }
  } catch {
    return null
  }
}

interface DistilleryBioState {
  name: string
  loading: boolean
  info: DistilleryInfoResult | null
}

export function EssentialFieldsCard({ values, onChange, nameError, onScanBarcode, catalogSelection, proofVaries = false, onAutoFilled }: EssentialFieldsCardProps) {
  const craftChosen = useRef(false)
  const [typing, setTyping] = useState(false)
  const suggestions = typing && !catalogSelection ? searchCraft(values.name) : []

  function chooseCraft(row: CraftListing) {
    const next = { ...ownValues(), name: row.name }
    const filled: AutoFilled = {}
    if (!next.type.trim() && row.type) next.type = filled.type = row.type
    if (!next.proof && !proofVaries && row.proof !== null) next.proof = filled.proof = String(row.proof)
    if (!next.bottleSize && row.size) next.bottleSize = filled.bottleSize = String(row.size)
    autoFilledRef.current = filled
    onAutoFilled?.(filled)
    autoLookupDoneForRef.current = next.name
    labelOnlyProofRef.current = row.proof === null
    valuesRef.current = next
    craftChosen.current = true
    setTyping(false)
    setIowa(null)
    setIowaListing(null)
    setAiStatus(null)
    onChange(next)
  }

  const [lookingUp, setLookingUp] = useState(false)
  const [aiStatus, setAiStatus] = useState<string | null>(null)
  const [distilleryBio, setDistilleryBio] = useState<DistilleryBioState | null>(null)
  // The exact name we've already auto-looked-up, so typing elsewhere (or a
  // re-render) never re-fires the same query — only a genuinely new name does.
  const autoLookupDoneForRef = useRef<string | null>(null)
  const [iowa, setIowa] = useState<{ query: string; match: IowaMatch; credit: IowaCredit } | null>(null)
  // The listing whose details were used: a clear match, or the user's pick.
  const [iowaListing, setIowaListing] = useState<IowaListing | null>(null)

  // Lookups take a while, and the user keeps typing: results are merged into
  // what the form holds when they arrive, never what it held when they began.
  const valuesRef = useRef(values)
  useEffect(() => {
    valuesRef.current = values
  }, [values])
  const autoFilledRef = useRef<AutoFilled>({})
  // True once Iowa's match says only the bottle's label can give the proof.
  const labelOnlyProofRef = useRef(false)

  function ownValues(): EssentialFieldsValues {
    return withoutAutoFilled(valuesRef.current, autoFilledRef.current)
  }

  function apply(next: EssentialFieldsValues, filled: AutoFilled) {
    autoFilledRef.current = filled
    onAutoFilled?.(filled)
    valuesRef.current = next
    const { distillery, type, region, proof, bottleSize, ageStatement, mashBillCorn, mashBillRyeWheat, mashBillMalted } = next
    onChange({ distillery, type, region, proof, bottleSize, ageStatement, mashBillCorn, mashBillRyeWheat, mashBillMalted })
  }

  // Blank fields only: a label's or the user's own details always win.
  function applyListing(listing: IowaListing) {
    const own = ownValues()
    const size = listing.sizes.length === 1 && (listing.sizes[0] === 750 || listing.sizes[0] === 700) ? listing.sizes[0] : undefined
    const offered: Record<ReleaseField, string> = {
      type: listing.type ?? '',
      proof: listing.proof !== null && !proofVaries ? String(listing.proof) : '',
      bottleSize: size ? String(size) : '',
      ageStatement: listing.ageStatement ?? '',
    }
    const next = { ...own }
    const filled: AutoFilled = {}
    for (const field of Object.keys(offered) as ReleaseField[]) {
      if (own[field].trim()) continue
      // Anything the listing can't say may stay as AXE filled it, except a
      // proof that has to come from the bottle's own label.
      const value = offered[field] || (field === 'proof' && listing.proofVaries ? '' : valuesRef.current[field])
      next[field] = value
      if (value) filled[field] = value
    }
    labelOnlyProofRef.current = listing.proofVaries
    apply(next, filled)
    setIowaListing(listing)
  }

  // Fires only right after AI supplies the distillery — not on every manual
  // edit of the field, which would mean a lookup call on every keystroke.
  // Ephemeral by design (never saved to the bottle), same as DistilleryList's
  // own use of this same lookupDistillery call — a brief, disposable bio for
  // "here's what AI just filled in," not a persisted distillery profile.
  async function loadDistilleryBio(distilleryName: string) {
    setDistilleryBio({ name: distilleryName, loading: true, info: null })
    try {
      const info = await lookupDistillery(distilleryName)
      setDistilleryBio({ name: distilleryName, loading: false, info })
    } catch {
      setDistilleryBio({ name: distilleryName, loading: false, info: { known: false } })
    }
  }

  async function runLookup(auto: boolean) {
    const query = values.name.trim()
    if (query.length < 3 || lookingUp) return
    setLookingUp(true)
    if (!auto) setAiStatus(`✨ Asking AI about "${query}"...`)
    const own = ownValues()
    const distilleryWasBlank = !own.distillery.trim()
    const stale = () => {
      if (valuesRef.current.name.trim() === query) return false
      setAiStatus(null)
      return true
    }
    // Side by side, but Iowa's details go in first: they are published
    // figures, and AXE fills whatever is still blank after them.
    const iowaSearch = catalogSelection ? Promise.resolve(null) : searchIowa(query, { proof: Number(own.proof) || undefined, type: own.type })
    const aiSearch = lookupBottleInfo(query).catch(() => null)
    try {
      const found = await iowaSearch
      if (stale()) return
      setIowa(found && { query, ...found })
      setIowaListing(null)
      if (Object.keys(autoFilledRef.current).length > 0) apply(ownValues(), {})
      labelOnlyProofRef.current = found?.match.kind === 'choices' && found.match.listings.every((l) => l.proofVaries)
      if (found?.match.kind === 'clear') applyListing(found.match.listing)

      const info = await aiSearch
      if (stale()) return
      if (!info?.known) {
        // A silent no-op for the background auto-run — most typed names
        // simply won't match a known product, and surfacing that as
        // unsolicited "no match" feedback while someone is still typing
        // reads as an error rather than the non-event it is. The manual
        // button still reports it, since that's an explicit ask.
        if (!auto) setAiStatus(found && found.match.kind !== 'none' ? null : 'No close match yet. Keep typing, or save it manually.')
        return
      }
      const current = valuesRef.current
      const labelOnlyProof = proofVaries || labelOnlyProofRef.current
      const next: EssentialFieldsValues = {
        ...current,
        distillery: current.distillery.trim() || info.distillery || current.distillery,
        type: current.type.trim() || info.type || current.type,
        region: current.region.trim() || info.region || current.region,
        proof: current.proof || (info.proof && !labelOnlyProof ? String(info.proof) : current.proof),
        ageStatement: current.ageStatement.trim() || info.ageStatement || current.ageStatement,
        mashBillCorn: current.mashBillCorn || (info.mashBillCorn ? String(info.mashBillCorn) : current.mashBillCorn),
        mashBillRyeWheat:
          current.mashBillRyeWheat || (info.mashBillRyeWheat ? String(info.mashBillRyeWheat) : current.mashBillRyeWheat),
        mashBillMalted: current.mashBillMalted || (info.mashBillMalted ? String(info.mashBillMalted) : current.mashBillMalted),
      }
      const filled = { ...autoFilledRef.current }
      for (const field of ['type', 'proof', 'ageStatement'] as const) {
        if (next[field] !== current[field]) filled[field] = next[field]
      }
      apply(next, filled)
      setAiStatus(`✨ AI filled in ${info.distillery || 'details'} for this bottle.`)
      if (distilleryWasBlank && info.distillery) void loadDistilleryBio(info.distillery)
    } finally {
      setLookingUp(false)
    }
  }

  // Auto-fires once there's a real bottle name to search on — no click
  // needed. Runs the same for a fresh Add Bottle (as soon as you finish
  // typing the name) and for Edit Bottle on an existing bottle (fires right
  // after the form hydrates, if that bottle is still missing any of these
  // fields), since both just mean "the name changed and we haven't already
  // looked this one up."
  useEffect(() => {
    const query = values.name.trim()
    if (catalogSelection || searchCraft(query).length || query.length < 3 || lookingUp) return
    if (autoLookupDoneForRef.current === query) return
    if (!hasBlankTarget(ownValues())) return
    const timer = setTimeout(() => {
      autoLookupDoneForRef.current = query
      void runLookup(true)
    }, AUTO_LOOKUP_DEBOUNCE_MS)
    return () => clearTimeout(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only the name should re-trigger this (or a lookup for an earlier name ending); re-running on every field edit would refire mid-fill
  }, [values.name, lookingUp])

  function handleAskAi() {
    void runLookup(false)
  }

  return (
    <div className={styles.card}>
      <h2 className={styles.cardTitle}>Essential Details</h2>

      <Field label="Bottle name" htmlFor="ab-name" required>
        <input
          id="ab-name"
          className={controlClassName}
          value={values.name}
          onChange={(e) => {
            setTyping(true)
            if (craftChosen.current) {
              craftChosen.current = false
              onChange({ ...withoutAutoFilled(values, autoFilledRef.current), name: e.target.value })
              autoFilledRef.current = {}
              onAutoFilled?.({})
              labelOnlyProofRef.current = false
            } else onChange({ name: e.target.value })
          }}
          placeholder="Eagle Rare 10 Year"
          required
        />
      </Field>
      {suggestions.length > 0 && (
        <div role="group" aria-label="Craft bottle matches">
          <small>Choose your release or keep typing. Check proof on the label.</small>
          {suggestions.map(row => (
            <div key={row.name}>
              <button type="button" className={styles.askAiLink} disabled={lookingUp} onClick={() => chooseCraft(row)}>
                {row.name}
              </button>
              <small>{row.producer} ({row.state}){row.size && ' · ' + row.size + ' mL'}{row.proof && ' · ' + row.proof + ' proof'} · {' '}
                <a href={row.url} target="_blank" rel="noreferrer">{row.source}</a>
                {row.source === 'Iowa' && <> · <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">CC BY 4.0</a></>}
              </small>
            </div>
          ))}
        </div>
      )}
      {nameError ? (
        <p className={styles.fieldError} role="alert">
          {nameError}
        </p>
      ) : null}

      {onScanBarcode ? (
        <Button variant="secondary" onClick={onScanBarcode}>
          Scan Barcode
        </Button>
      ) : null}

      <button
        type="button"
        className={styles.askAiLink}
        onClick={handleAskAi}
        disabled={lookingUp || values.name.trim().length < 3}
      >
        {lookingUp ? 'Asking AI…' : '✨ Ask AI to fill in the rest'}
      </button>
      {aiStatus ? <p className={styles.aiStatus}>{aiStatus}</p> : null}

      {iowa && iowa.query === values.name.trim() && iowa.match.kind !== 'none' ? (
        <IowaCatalogNote
          match={iowa.match}
          credit={iowa.credit}
          chosen={iowaListing}
          bottleSize={values.bottleSize}
          proof={values.proof}
          onChoose={applyListing}
          onDismiss={() => setIowa(null)}
          onSize={(ml) => onChange({ bottleSize: String(ml) })}
        />
      ) : null}

      <Field label="Distillery" htmlFor="ab-distillery">
        <Combobox
          id="ab-distillery"
          value={values.distillery}
          onChange={(value) => onChange({ distillery: value })}
          getOptions={(query) => searchDistilleries(query).map(distilleryToOption)}
          placeholder="Buffalo Trace — or Unknown / Undisclosed Source"
        />
      </Field>

      {distilleryBio && distilleryBio.name === values.distillery ? (
        <div className={styles.distilleryBio}>
          {distilleryBio.loading ? (
            <p className={styles.aiStatus}>Looking up {distilleryBio.name}…</p>
          ) : distilleryBio.info?.known ? (
            <>
              <p className={styles.distilleryBioMeta}>
                {[distilleryBio.info.location, distilleryBio.info.founded ? `founded ${distilleryBio.info.founded}` : null]
                  .filter(Boolean)
                  .join(' · ')}
                {distilleryBio.info.parentCompany ? ` · owned by ${distilleryBio.info.parentCompany}` : ''}
              </p>
              {distilleryBio.info.description ? <p className={styles.distilleryBioText}>{distilleryBio.info.description}</p> : null}
            </>
          ) : null}
        </div>
      ) : null}

      <div className={styles.typeRow}>
        <Field label="Type" htmlFor="ab-type">
          <input
            id="ab-type"
            className={controlClassName}
            value={values.type}
            onChange={(e) => onChange({ type: e.target.value })}
            placeholder="Bourbon"
          />
        </Field>

        <Field label="Proof" htmlFor="ab-proof">
          <input
            id="ab-proof"
            className={controlClassName}
            type="number"
            inputMode="decimal"
            value={values.proof}
            onChange={(e) => onChange({ proof: e.target.value })}
            placeholder={proofVaries || iowaListing?.proofVaries ? 'From your label' : '90'}
          />
        </Field>

        <Field label="Bottle size (ml)" htmlFor="ab-bottle-size">
          <input
            id="ab-bottle-size"
            className={controlClassName}
            type="number"
            inputMode="numeric"
            min="0"
            step="1"
            value={values.bottleSize}
            onChange={(e) => onChange({ bottleSize: e.target.value })}
            placeholder="750"
          />
        </Field>
      </div>

      <div className={styles.row}>
        <Field label="Age statement" htmlFor="ab-age">
          <input
            id="ab-age"
            className={controlClassName}
            value={values.ageStatement}
            onChange={(e) => onChange({ ageStatement: e.target.value })}
            placeholder="10 Year"
          />
        </Field>

        <Field label="Region" htmlFor="ab-region">
          <input
            id="ab-region"
            className={controlClassName}
            value={values.region}
            onChange={(e) => onChange({ region: e.target.value })}
            placeholder="Kentucky"
          />
        </Field>
      </div>

      <p className={styles.groupLabel}>Mash Bill (optional)</p>
      <div className={styles.row3}>
        <Field label="Corn %" htmlFor="ab-mashbill-corn">
          <input
            id="ab-mashbill-corn"
            className={controlClassName}
            type="number"
            inputMode="decimal"
            min="0"
            max="100"
            value={values.mashBillCorn}
            onChange={(e) => onChange({ mashBillCorn: e.target.value })}
            placeholder="75"
          />
        </Field>

        <Field label="Rye/Wheat %" htmlFor="ab-mashbill-ryewheat">
          <input
            id="ab-mashbill-ryewheat"
            className={controlClassName}
            type="number"
            inputMode="decimal"
            min="0"
            max="100"
            value={values.mashBillRyeWheat}
            onChange={(e) => onChange({ mashBillRyeWheat: e.target.value })}
            placeholder="21"
          />
        </Field>

        <Field label="Malted %" htmlFor="ab-mashbill-malted">
          <input
            id="ab-mashbill-malted"
            className={controlClassName}
            type="number"
            inputMode="decimal"
            min="0"
            max="100"
            value={values.mashBillMalted}
            onChange={(e) => onChange({ mashBillMalted: e.target.value })}
            placeholder="4"
          />
        </Field>
      </div>
    </div>
  )
}
