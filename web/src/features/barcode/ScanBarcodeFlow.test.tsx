import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Bottle } from '../../data/types'
import type { BarcodeLookupResult } from '../../data/repositories/barcode'
import { normalizeBarcode } from './gtin'
import { ScanBarcodeFlow } from './ScanBarcodeFlow'

const mockLookup = vi.fn()
const mockLookupGoogle = vi.fn()
const mockIdentifyLabel = vi.fn()
const mockStartLiveScan = vi.fn()
const mockUpdateBottle = vi.fn()
const mockAddBottleInstance = vi.fn()
let mockBottles: Bottle[] = []
let deliverScan: ((code: string) => void) | null = null

vi.mock('../../data/repositories/barcode', () => ({
  lookupBarcode: (...args: unknown[]) => mockLookup(...args),
  lookupBarcodeWithGoogle: (...args: unknown[]) => mockLookupGoogle(...args),
  identifyBottleLabel: (...args: unknown[]) => mockIdentifyLabel(...args),
}))

vi.mock('../../hooks/useUserData', () => ({
  useUserData: () => ({ userDoc: { bottles: mockBottles }, updateBottle: mockUpdateBottle, addBottleInstance: mockAddBottleInstance }),
}))

vi.mock('./decoder', () => ({
  playPreview: (video: HTMLVideoElement) => video.play(),
  startLiveScan: (...args: unknown[]) => mockStartLiveScan(...args),
  decodeImageFile: vi.fn().mockResolvedValue(null),
}))

const GTIN = '0036000291452'
const verified = (id: string, name: string, extra: Record<string, unknown> = {}) => ({
  id,
  name,
  distillery: 'Example Distillery',
  brand: null,
  expression: null,
  category: 'Bourbon',
  sizeMl: 750,
  proof: null,
  proofVaries: true,
  ageStatement: null,
  releaseKind: 'barrel-proof-batch' as const,
  batch: null,
  barrel: null,
  storePick: null,
  releaseYear: null,
  ...extra,
})
const lookupResult = (overrides: Partial<BarcodeLookupResult> = {}): BarcodeLookupResult => ({
  gtin13: GTIN,
  upcA: '036000291452',
  symbology: 'UPC_A',
  status: 'matched',
  verified: [verified('std', 'Example Bourbon', { releaseKind: 'standard', proof: 90, proofVaries: false }), verified('c924', 'Example Barrel Proof', { batch: 'C924', proof: 124.6, proofVaries: false })],
  yours: [],
  ...overrides,
})

const props = () => ({ onUse: vi.fn(), onUpdatedExisting: vi.fn(), onCancel: vi.fn() })

const SUGGESTIONS = '<div class="container"><a class="chip" href="https://www.google.com/search?q=036000291452">036000291452</a></div>'
const googleCandidate = (id: string, name: string, extra: Record<string, unknown> = {}) => ({
  id,
  name,
  distillery: 'Example Distillery',
  brand: null,
  expression: null,
  category: 'Bourbon',
  sizeMl: 750,
  releaseKind: 'standard' as const,
  proof: 90,
  proofVaries: false,
  ageStatement: null,
  notes: null,
  ...extra,
})
const googleFound = (overrides: Partial<NonNullable<BarcodeLookupResult['google']>['result']> = {}) =>
  lookupResult({
    status: 'suggested',
    verified: [],
    google: {
      status: 'identified',
      searchEntryPoint: SUGGESTIONS,
      result: {
        identified: true,
        upcSharedAcrossVariants: true,
        confidence: 'high',
        sources: [{ url: 'https://vertexaisearch.cloud.google.com/grounding-api-redirect/abc', title: 'example.com' }],
        notes: null,
        label: null,
        candidates: [
          googleCandidate('axe-1', 'Google Bourbon'),
          googleCandidate('axe-2', 'Google Bourbon Barrel Proof', { releaseKind: 'barrel-proof-batch', proof: null, proofVaries: true }),
        ],
        ...overrides,
      },
    },
  })

beforeEach(() => {
  mockLookup.mockReset()
  mockLookupGoogle.mockReset()
  mockIdentifyLabel.mockReset()
  mockUpdateBottle.mockReset()
  mockAddBottleInstance.mockReset()
  mockBottles = []
  deliverScan = null
  mockStartLiveScan.mockReset()
  mockStartLiveScan.mockImplementation(async (_video: unknown, onDecoded: (d: unknown) => void) => {
    deliverScan = (code) => {
      const normalized = normalizeBarcode(code)
      if (normalized.error === undefined) onDecoded({ raw: code, format: normalized.symbology, engine: 'zxing', normalized, msToDecode: 500 })
    }
    return { stop: vi.fn(), stats: { engine: 'zxing', msToCamera: 200, rejectedReads: 0 } }
  })
})

async function scan(code = '036000291452') {
  await waitFor(() => expect(deliverScan).not.toBeNull())
  deliverScan?.(code)
}

describe('ScanBarcodeFlow', () => {
  it('shows the credited Tennessee whiskey photo without changing the bottle or invoking Google', async () => {
    mockLookup.mockResolvedValue(lookupResult({ status: 'no-match', verified: [], googleAvailable: true }))
    const p = props()
    render(<ScanBarcodeFlow {...p} />)
    await scan('082184038727')
    const image = await screen.findByRole('img', { name: /Open Food Facts/ })
    expect(image.getAttribute('src')).toMatch(/^\/bottle-photos\//)
    expect(screen.getByRole('link', { name: /CC BY-SA/ })).toHaveAttribute('href', '/bottle-photos/credits.html#p0082184038727')
    await userEvent.click(screen.getByRole('button', { name: 'Use this bottle' }))
    expect(p.onUse).not.toHaveBeenCalled()
    await userEvent.click(screen.getByRole('button', { name: 'Add to My Bar' }))
    expect(p.onUse).toHaveBeenCalledWith(expect.objectContaining({
      bottle: expect.objectContaining({ name: 'Gentleman Jack', proof: 80, sizeMl: 750 }),
    }))
    expect(mockLookupGoogle).not.toHaveBeenCalled()
  })

  it('confirms a padded retail code with a sourced photo before handing off to the existing form', async () => {
    mockLookup.mockResolvedValue(lookupResult({ status: 'no-match', verified: [], googleAvailable: true }))
    const p = props()
    render(<ScanBarcodeFlow {...p} />)
    await scan('00088004005504')
    expect(await screen.findByRole('img', { name: 'Buffalo Trace reference bottle' })).toBeInTheDocument()
    expect(mockLookup).toHaveBeenCalledWith('0088004005504')
    expect(mockLookupGoogle).not.toHaveBeenCalled()
    await userEvent.click(screen.getByRole('button', { name: 'Use this bottle' }))
    expect(p.onUse).not.toHaveBeenCalled()
    await userEvent.click(screen.getByRole('button', { name: 'Add to My Bar' }))
    expect(p.onUse).toHaveBeenCalledWith(expect.objectContaining({
      gtin13: '0088004005504', printedBarcode: '0088004005504',
      bottle: expect.objectContaining({ name: 'E.H. Taylor, Jr. Straight Rye', proof: 100, sizeMl: 750 }),
    }))
  })

  it('opens the camera, then lists every verified release for the barcode — no AI', async () => {
    mockLookup.mockResolvedValue(lookupResult())
    render(<ScanBarcodeFlow {...props()} />)
    expect(mockStartLiveScan).toHaveBeenCalledTimes(1)
    await scan()
    expect(await screen.findByText('This barcode can be 2 different bottles. Pick yours.')).toBeInTheDocument()
    expect(mockLookup).toHaveBeenCalledWith(GTIN)
    expect(screen.getByText('036000291452')).toBeInTheDocument()
  })

  it('hands the picked release to the Add Bottle form for My Bar or Wishlist', async () => {
    mockLookup.mockResolvedValue(lookupResult())
    const p = props()
    render(<ScanBarcodeFlow {...p} />)
    await scan()
    await userEvent.click(await screen.findByRole('button', { name: /Example Barrel Proof/ }))
    expect(screen.getByLabelText('Batch (from your label)')).toHaveValue('C924')
    await userEvent.click(screen.getByRole('button', { name: 'Add to Wishlist' }))
    expect(p.onUse).toHaveBeenCalledWith(
      expect.objectContaining({
        status: 'wishlist',
        gtin13: GTIN,
        printedBarcode: '036000291452',
        origin: 'verified',
        candidateId: 'c924',
        bottle: expect.objectContaining({ name: 'Example Barrel Proof', batch: 'C924', proof: 124.6 }),
      }),
    )
  })

  it('asks AXE only when the user taps it', async () => {
    mockLookup.mockResolvedValueOnce(lookupResult({ status: 'no-match', verified: [] }))
    mockLookup.mockResolvedValueOnce(
      lookupResult({
        status: 'suggested',
        verified: [],
        axe: {
          identified: true,
          upcSharedAcrossVariants: false,
          confidence: 'medium',
          sources: [{ url: 'https://example.com/p', title: 'Example' }],
          notes: null,
          label: null,
          cached: false,
          candidates: [{ id: 'axe-1', name: 'Suggested Bourbon', distillery: null, brand: null, expression: null, category: 'Bourbon', sizeMl: 750, releaseKind: 'standard', proof: 90, proofVaries: false, ageStatement: null, notes: null }],
        },
      }),
    )
    render(<ScanBarcodeFlow {...props()} />)
    await scan()
    expect(await screen.findByText(/Barcode read. No whiskey match/)).toBeInTheDocument()
    expect(mockLookup).toHaveBeenCalledTimes(1)
    await userEvent.click(screen.getByRole('button', { name: 'Ask AXE about this barcode' }))
    expect(mockLookup).toHaveBeenLastCalledWith(GTIN, { useAxe: true })
    expect(await screen.findByText('AXE suggestion · not verified')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Example' })).toHaveAttribute('href', 'https://example.com/p')
  })

  it('offers Increase quantity for a release already in My Bar and saves it there', async () => {
    mockBottles = [{ id: 'b1', name: 'Example Bourbon', distillery: 'Example Distillery', status: 'sealed', upc: '036000291452' }]
    mockLookup.mockResolvedValue(lookupResult())
    const p = props()
    render(<ScanBarcodeFlow {...p} />)
    await scan()
    expect(await screen.findByText('In your bar')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: /Example Bourbon/ }))
    await userEvent.click(screen.getByRole('button', { name: 'Increase quantity' }))
    await waitFor(() => expect(p.onUpdatedExisting).toHaveBeenCalledWith('b1'))
    expect(mockUpdateBottle).toHaveBeenCalledWith('b1', expect.objectContaining({ quantity: 2 }))
    expect(p.onUse).not.toHaveBeenCalled()
  })

  it('explains a blocked camera and still offers typing the digits', async () => {
    mockStartLiveScan.mockRejectedValue(Object.assign(new Error('denied'), { name: 'NotAllowedError' }))
    mockLookup.mockResolvedValue(lookupResult())
    render(<ScanBarcodeFlow {...props()} />)
    expect(await screen.findByRole('alert')).toHaveTextContent('Camera access is off for FIP')
    await userEvent.type(screen.getByLabelText('Or type the barcode digits'), '036000291452')
    await userEvent.click(screen.getByRole('button', { name: 'Look up' }))
    expect(await screen.findByText('This barcode can be 2 different bottles. Pick yours.')).toBeInTheDocument()
  })

  it('rejects typed digits that fail the check digit, without a lookup', async () => {
    render(<ScanBarcodeFlow {...props()} />)
    await userEvent.type(screen.getByLabelText('Or type the barcode digits'), '036000291453')
    await userEvent.click(screen.getByRole('button', { name: 'Look up' }))
    expect(screen.getByRole('alert')).toHaveTextContent('aren’t a valid UPC or EAN')
    expect(mockLookup).not.toHaveBeenCalled()
  })

  it('never looks up a store’s own price label', async () => {
    render(<ScanBarcodeFlow {...props()} />)
    await scan('212345678909')
    expect(await screen.findByText(/That’s a store’s own price label/)).toBeInTheDocument()
    expect(mockLookup).not.toHaveBeenCalled()
  })

  it('goes straight to manual entry when asked', async () => {
    const p = props()
    render(<ScanBarcodeFlow {...p} />)
    await userEvent.click(screen.getByRole('button', { name: 'Enter details manually' }))
    await userEvent.type(screen.getByLabelText(/Bottle name/), 'Typed Bottle')
    await userEvent.click(screen.getByRole('button', { name: 'Add to My Bar' }))
    expect(p.onUse).toHaveBeenCalledWith(expect.objectContaining({ status: 'sealed', gtin13: null, printedBarcode: null, origin: 'manual' }))
  })

  it('reads a non-whiskey UPC-E and keeps manual entry available without a search', async () => {
    mockLookup.mockResolvedValue(lookupResult({ status: 'no-match', verified: [], googleAvailable: true }))
    render(<ScanBarcodeFlow {...props()} />)
    await scan('06647988')
    expect(await screen.findByText(/No whiskey match/)).toBeInTheDocument()
    expect(mockLookup).toHaveBeenCalledWith('0066479000088')
    expect(mockLookupGoogle).not.toHaveBeenCalled()
    await userEvent.click(screen.getByRole('button', { name: 'Enter details manually' }))
    expect(screen.getByLabelText(/Bottle name/)).toHaveValue('')
  })

  it('keeps both Iowa editions available when online lookup fails, then hands off only the selected draft', async () => {
    mockLookup.mockRejectedValue(new Error('offline'))
    const p = props()
    render(<ScanBarcodeFlow {...p} />)
    await scan('0860007585364')
    expect(await screen.findByRole('button', { name: /Four Roses Single Barrel OBSF/ })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: /Four Roses Single Barrel OBSK/ }))
    expect(screen.getByLabelText('Proof')).toHaveValue('100')
    expect(screen.getByLabelText(/Bottle name/)).toHaveValue('Four Roses Single Barrel OBSK')
    expect(p.onUse).not.toHaveBeenCalled()
    await userEvent.click(screen.getByRole('button', { name: 'Add to My Bar' }))
    expect(p.onUse).toHaveBeenCalledWith(expect.objectContaining({
      origin: 'manual', candidateId: null, catalogSelection: true,
      bottle: expect.objectContaining({ name: 'Four Roses Single Barrel OBSK', sizeMl: 750, proof: 100, ageStatement: null }),
    }))
    expect(mockLookupGoogle).not.toHaveBeenCalled()
  })

  it('can choose the local result before the network responds', async () => {
    mockLookup.mockReturnValue(new Promise(() => {}))
    render(<ScanBarcodeFlow {...props()} />)
    await scan('08043290')
    await userEvent.click(await screen.findByRole('button', { name: /Redbreast American Oak/ }))
    expect(screen.getByLabelText('Type')).toHaveValue('Irish whiskey')
    expect(screen.getByLabelText('Proof')).toHaveValue('101')
    expect(mockLookupGoogle).not.toHaveBeenCalled()
  })

  it('keeps a saved release selectable if the online barcode index is unavailable', async () => {
    mockBottles = [{ id: 'fixture', name: 'Stored edition', upc: '036000291452', status: 'sealed', proof: 92, bottleSize: 750 }]
    mockLookup.mockRejectedValue(new Error('offline'))
    render(<ScanBarcodeFlow {...props()} />)
    await scan()
    await userEvent.click(await screen.findByRole('button', { name: /Stored edition/ }))
    expect(screen.getByLabelText('Proof')).toHaveValue('92')
    expect(screen.getByRole('button', { name: 'Increase quantity' })).toBeInTheDocument()
  })

  describe('Optional Google lookup for an unknown barcode', () => {
    it('searches Google on request when FIP’s catalog has no match, and shows its sources and Search Suggestions', async () => {
      mockLookup.mockResolvedValue(lookupResult({ status: 'no-match', verified: [], googleAvailable: true }))
      mockLookupGoogle.mockResolvedValue(googleFound())
      render(<ScanBarcodeFlow {...props()} />)
      await scan()
      await userEvent.click(await screen.findByRole('button', { name: 'Search Google' }))
      expect(await screen.findByText('This barcode can be 2 different bottles. Pick yours.')).toBeInTheDocument()
      expect(mockLookupGoogle).toHaveBeenCalledWith(GTIN)
      expect(screen.getAllByText('Google suggestion · not verified')).toHaveLength(2)
      expect(screen.getAllByRole('link', { name: 'example.com' })[0]).toHaveAttribute('href', 'https://vertexaisearch.cloud.google.com/grounding-api-redirect/abc')
      expect(screen.getByTitle('Google Search suggestions')).toHaveAttribute('srcdoc', expect.stringContaining(SUGGESTIONS))
      // A variable-proof release never shows a proof.
      expect(screen.getByText(/Barrel-proof batch · Example Distillery · 750 ml · Proof varies/)).toBeInTheDocument()
      // AXE stays one tap away, but isn't called.
      expect(screen.getByRole('button', { name: 'Ask AXE about this barcode' })).toBeInTheDocument()
      expect(mockLookup).toHaveBeenCalledTimes(1)
    })

    it('does not ask Google when the catalog already knows the barcode', async () => {
      mockLookup.mockResolvedValue(lookupResult({ googleAvailable: true }))
      render(<ScanBarcodeFlow {...props()} />)
      await scan()
      expect(await screen.findByText('This barcode can be 2 different bottles. Pick yours.')).toBeInTheDocument()
      expect(mockLookupGoogle).not.toHaveBeenCalled()
    })

    it('does not ask Google when it is switched off, and says so instead of a bare "no match"', async () => {
      mockLookup.mockResolvedValue(lookupResult({ status: 'no-match', verified: [], googleAvailable: false, googleStatus: 'off' }))
      render(<ScanBarcodeFlow {...props()} />)
      await scan()
      expect(await screen.findByText(/Barcode read. No whiskey match/)).toBeInTheDocument()
      expect(screen.queryByRole('alert')).toBeNull()
      expect(mockLookupGoogle).not.toHaveBeenCalled()
    })

    it('shows why Google failed when its key is rejected', async () => {
      mockLookup.mockResolvedValue(lookupResult({ status: 'no-match', verified: [], googleAvailable: true, googleStatus: 'available' }))
      mockLookupGoogle.mockResolvedValue(lookupResult({ status: 'not-found', verified: [], google: { status: 'error', reason: 'auth' } }))
      render(<ScanBarcodeFlow {...props()} />)
      await scan()
      await userEvent.click(await screen.findByRole('button', { name: 'Search Google' }))
      expect(await screen.findByRole('alert')).toHaveTextContent('Google didn’t accept FIP’s API key.')
      expect(screen.getByRole('button', { name: 'Ask AXE about this barcode' })).toBeInTheDocument()
    })

    it('identifies UPC 082184009017 with Google after a catalog miss', async () => {
      const gtin = '0082184009017'
      mockLookup.mockResolvedValue(lookupResult({ gtin13: gtin, upcA: '082184009017', status: 'no-match', verified: [], googleAvailable: true, googleStatus: 'available' }))
      mockLookupGoogle.mockResolvedValue({ ...googleFound(), gtin13: gtin })
      render(<ScanBarcodeFlow {...props()} />)
      await scan('082184009017')
      await userEvent.click(await screen.findByRole('button', { name: 'Search Google' }))
      expect(await screen.findAllByText('Google suggestion · not verified')).toHaveLength(2)
      expect(mockLookup).toHaveBeenCalledWith(gtin)
      expect(mockLookupGoogle).toHaveBeenCalledWith(gtin)
      expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    })

    it('offers AXE when Google can’t identify the barcode, and keeps both answers listed', async () => {
      mockLookup.mockResolvedValueOnce(lookupResult({ status: 'no-match', verified: [], googleAvailable: true }))
      mockLookupGoogle.mockResolvedValue(lookupResult({ status: 'not-found', verified: [], google: { status: 'not-found', searchEntryPoint: SUGGESTIONS, result: { identified: false, candidates: [], upcSharedAcrossVariants: false, confidence: 'low', sources: [], notes: null, label: null } } }))
      mockLookup.mockResolvedValueOnce(
        lookupResult({
          status: 'suggested',
          verified: [],
          axe: { identified: true, upcSharedAcrossVariants: false, confidence: 'medium', sources: [{ url: 'https://example.com/p', title: 'Example' }], notes: null, label: null, cached: false, candidates: [googleCandidate('axe-1', 'AXE Bourbon')] },
        }),
      )
      render(<ScanBarcodeFlow {...props()} />)
      await scan()
      await userEvent.click(await screen.findByRole('button', { name: 'Search Google' }))
      expect(await screen.findByText(/Google couldn’t identify this barcode/)).toBeInTheDocument()
      await userEvent.click(screen.getByRole('button', { name: 'Ask AXE about this barcode' }))
      expect(await screen.findByText('AXE suggestion · not verified')).toBeInTheDocument()
      expect(mockLookup).toHaveBeenLastCalledWith(GTIN, { useAxe: true })
    })

    it('falls back to AXE when Google errors', async () => {
      mockLookup.mockResolvedValue(lookupResult({ status: 'no-match', verified: [], googleAvailable: true }))
      mockLookupGoogle.mockRejectedValue(new Error('network'))
      render(<ScanBarcodeFlow {...props()} />)
      await scan()
      await userEvent.click(await screen.findByRole('button', { name: 'Search Google' }))
      expect(await screen.findByText(/FIP couldn’t reach its server to search Google/)).toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'Ask AXE about this barcode' })).toBeInTheDocument()
    })

    it('hands a Google suggestion on as origin google, never offered to FIP’s catalog', async () => {
      mockLookup.mockResolvedValue(lookupResult({ status: 'no-match', verified: [], googleAvailable: true }))
      mockLookupGoogle.mockResolvedValue(googleFound())
      const p = props()
      render(<ScanBarcodeFlow {...p} />)
      await scan()
      await userEvent.click(await screen.findByRole('button', { name: 'Search Google' }))
      await userEvent.click(await screen.findByRole('button', { name: /Google Bourbon Barrel Proof/ }))
      expect(screen.getByText(/A Google suggestion — not verified/)).toBeInTheDocument()
      expect(screen.getByTitle('Google Search suggestions')).toBeInTheDocument()
      expect(screen.getByLabelText(/Proof/)).toHaveValue('')
      expect(screen.queryByText(/Suggest this bottle for FIP's shared catalog/)).not.toBeInTheDocument()
      await userEvent.click(screen.getByRole('button', { name: 'Add to My Bar' }))
      expect(p.onUse).toHaveBeenCalledWith(
        expect.objectContaining({
          origin: 'google',
          submitForReview: false,
          bottle: expect.objectContaining({ name: 'Google Bourbon Barrel Proof', proof: null, proofVaries: true, batch: null, barrel: null, storePick: null }),
        }),
      )
    })

    it('flags a low-confidence Google answer and points to AXE', async () => {
      mockLookup.mockResolvedValue(lookupResult({ status: 'no-match', verified: [], googleAvailable: true }))
      mockLookupGoogle.mockResolvedValue(googleFound({ confidence: 'low' }))
      render(<ScanBarcodeFlow {...props()} />)
      await scan()
      await userEvent.click(await screen.findByRole('button', { name: 'Search Google' }))
      expect(await screen.findByText(/Google isn’t sure about this one/)).toBeInTheDocument()
    })
  })

  describe('camera', () => {
    it('explains a camera that opened without a picture', async () => {
      mockStartLiveScan.mockRejectedValue(Object.assign(new Error('black'), { name: 'CameraNoPictureError' }))
      render(<ScanBarcodeFlow {...props()} />)
      expect(await screen.findByRole('alert')).toHaveTextContent('The camera opened but showed no picture')
      expect(screen.getByRole('button', { name: 'Scan Barcode' })).toBeInTheDocument()
    })

    it('offers a tap to start when the phone blocks auto-play, then scans with the same stream', async () => {
      const stream = { getTracks: () => [] } as unknown as MediaStream
      mockStartLiveScan.mockRejectedValueOnce(Object.assign(new Error('tap'), { name: 'CameraNeedsTapError', stream }))
      const play = vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined)
      render(<ScanBarcodeFlow {...props()} />)
      await userEvent.click(await screen.findByRole('button', { name: 'Tap to start the camera' }))
      expect(play).toHaveBeenCalled()
      await waitFor(() => expect(mockStartLiveScan).toHaveBeenCalledTimes(2))
      expect(mockStartLiveScan.mock.calls[1]?.[2]).toMatchObject({ stream })
      play.mockRestore()
    })

    it('cancels a camera still starting when the screen closes', async () => {
      let signal: AbortSignal | undefined
      mockStartLiveScan.mockImplementation((_v: unknown, _cb: unknown, opts: { signal: AbortSignal }) => {
        signal = opts.signal
        return new Promise(() => {})
      })
      const { unmount } = render(<ScanBarcodeFlow {...props()} />)
      await waitFor(() => expect(signal).toBeDefined())
      unmount()
      expect(signal?.aborted).toBe(true)
    })
  })
})

it('offers the NC listing for Fiddler Chin Music Toasted for review', async () => {
  mockLookup.mockResolvedValue(lookupResult({ status: 'no-match', verified: [], googleAvailable: true }))
  const p = props()
  render(<ScanBarcodeFlow {...p} />)
  await scan('851748007505')
  expect(await screen.findByRole('link', { name: 'NC ABC' })).toHaveAttribute('href', 'https://abc2.nc.gov/Pricing/ViewItemDetails/156347')
  await userEvent.click(screen.getByRole('button', { name: /Fiddler Chin Music Toasted/ }))
  await userEvent.click(screen.getByRole('button', { name: 'Add to My Bar' }))
  expect(p.onUse).toHaveBeenCalledWith(expect.objectContaining({
    catalogSelection: true, bottle: expect.objectContaining({ name: 'Fiddler Chin Music Toasted', proof: 100, sizeMl: 750 }),
  }))
})

it('shows the saved photo on the matching Yellow Spot entry only and keeps a separate draft independent', async () => {
  const upc = '080432105986'
  const saved: Bottle = { id: 'ys', name: 'Yellow Spot', upc, proof: 92, bottleSize: 750, status: 'sealed',
    originalImageUrl: '/owner.jpg', imageUrl: '/processed.jpg', type: 'Irish whiskey' }
  mockBottles = [saved, { ...saved, id: 'other', name: 'Other edition', imageUrl: '/other.jpg', originalImageUrl: '/other.jpg' }]
  mockLookup.mockResolvedValue(lookupResult({ gtin13: '0' + upc, upcA: upc, status: 'no-match', verified: [] }))
  const p = props()
  render(<ScanBarcodeFlow {...p} />)
  await scan(upc)
  expect(await screen.findByRole('img', { name: 'Saved preview of Yellow Spot' })).toHaveAttribute('src', '/owner.jpg')
  await userEvent.click((await screen.findAllByRole('button', { name: /Yellow Spot/ }))[0]!)
  expect(screen.getByRole('img', { name: 'Your saved photo of Yellow Spot' })).toHaveAttribute('src', '/owner.jpg')
  expect(screen.queryByRole('img', { name: /Other edition/ })).toBeNull()
  await userEvent.click(screen.getByRole('button', { name: 'Add as a separate bottle' }))
  expect(p.onUse).toHaveBeenCalledTimes(1)
  expect(JSON.stringify(p.onUse.mock.calls)).not.toContain('.jpg')
  expect(mockUpdateBottle).not.toHaveBeenCalled()
})

it('previews the owner photo first, then the Iowa match photo, and keeps selection usable on failure', async () => {
  const upc = '080686006060'
  mockBottles = [{ id: 'h', name: 'Jim Beam Honey', upc, proof: 65, bottleSize: 750, status: 'sealed', imageUrl: '/mine.jpg' }]
  mockLookup.mockResolvedValue(lookupResult({ gtin13: '0' + upc, upcA: upc, status: 'no-match', verified: [] }))
  render(<ScanBarcodeFlow {...props()} />)
  await scan(upc)
  const personal = await screen.findByRole('img', { name: 'Saved preview of Jim Beam Honey' })
  expect(personal).toHaveAttribute('src', '/mine.jpg')
  expect(screen.queryByRole('img', { name: /Open Food Facts/ })).toBeNull()
  fireEvent.error(personal)
  const reference = await screen.findByRole('img', { name: /Open Food Facts/ })
  expect(reference.getAttribute('src')).toMatch(/^\/bottle-photos\//)
  fireEvent.error(reference)
  expect(screen.getByText(/Photo unavailable/)).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Use this bottle' })).toBeEnabled()
  expect(mockUpdateBottle).not.toHaveBeenCalled()
})
