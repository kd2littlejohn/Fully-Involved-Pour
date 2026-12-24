// On-device barcode decoding for Scan Barcode. Nothing here touches the
// network: a code is decoded, check-digit validated and normalized locally
// before anything is looked up.
//
// Two engines, same contract:
//  - 'native': the browser's BarcodeDetector (Chrome on Android; not Safari).
//  - 'zxing':  @zxing/browser, a free Apache-2.0 port that runs everywhere
//              getUserMedia does, including iPhone Safari. Lazy-loaded so
//              its code only downloads when someone actually scans.
// 'auto' uses the same decoder on Safari and browsers with partial native support.

import { normalizeBarcode, type NormalizedBarcode } from './gtin'

export type DecodeEngine = 'native' | 'zxing'
export type EnginePreference = DecodeEngine | 'auto'

export interface DecodedBarcode {
  raw: string
  format: string
  engine: DecodeEngine
  normalized: Exclude<NormalizedBarcode, { error: string }>
  /** From the moment the camera was ready (live) or the file was picked (photo). */
  msToDecode: number
}

export interface LiveScanStats {
  engine: DecodeEngine
  /** getUserMedia call → first video frame. */
  msToCamera: number
  /** Raw reads that failed check-digit/format validation (likely misreads). */
  rejectedReads: number
}

export interface LiveScanner {
  stop(): void
  stats: LiveScanStats
}

const NATIVE_FORMATS = ['upc_a', 'upc_e', 'ean_13']

// Minimal typing for the Barcode Detection API (not in TS's DOM lib yet).
interface DetectedBarcode {
  rawValue: string
  format: string
}
interface BarcodeDetectorLike {
  detect(source: CanvasImageSource | ImageBitmap): Promise<DetectedBarcode[]>
}
interface BarcodeDetectorCtor {
  new (options: { formats: string[] }): BarcodeDetectorLike
  getSupportedFormats(): Promise<string[]>
}

function nativeCtor(): BarcodeDetectorCtor | undefined {
  return (globalThis as unknown as { BarcodeDetector?: BarcodeDetectorCtor }).BarcodeDetector
}

export async function hasNativeDetector(): Promise<boolean> {
  const Ctor = nativeCtor()
  if (!Ctor) return false
  try {
    const supported = await Ctor.getSupportedFormats()
    return NATIVE_FORMATS.every((f) => supported.includes(f))
  } catch {
    return false
  }
}

async function resolveEngine(preference: EnginePreference): Promise<DecodeEngine> {
  if (preference !== 'auto') return preference
  return 'zxing'
}

async function createZxingReader() {
  const [{ BrowserMultiFormatOneDReader }, { BarcodeFormat, DecodeHintType }, { applyUpcEFix }] = await Promise.all([
    import('@zxing/browser'),
    import('@zxing/library'),
    import('./zxingUpcEFix'),
  ])
  applyUpcEFix()
  const hints = new Map<number, unknown>([
    [DecodeHintType.POSSIBLE_FORMATS, [BarcodeFormat.UPC_A, BarcodeFormat.UPC_E, BarcodeFormat.EAN_13]],
    [DecodeHintType.TRY_HARDER, true],
  ])
  return { reader: new BrowserMultiFormatOneDReader(hints, { delayBetweenScanAttempts: 80 }), BarcodeFormat }
}

// Exposed for tests: accepts a read only once the same valid code has been
// seen `confirmations` times in a row, so a single noisy frame that happens
// to pass the check digit can't win. UPC-E needs one more: the Phase 0
// benchmark showed glare over half an EAN-13 can leave its other half
// readable as a different, check-digit-valid UPC-E.
export function createReadConfirmer(confirmations: number) {
  let last: string | null = null
  let streak = 0
  let rejected = 0
  return {
    offer(raw: string): Exclude<NormalizedBarcode, { error: string }> | null {
      const normalized = normalizeBarcode(raw)
      if (normalized.error !== undefined) {
        rejected += 1
        last = null
        streak = 0
        return null
      }
      streak = normalized.gtin13 === last ? streak + 1 : 1
      last = normalized.gtin13
      return streak >= confirmations + (normalized.symbology === 'UPC_E' ? 1 : 0) ? normalized : null
    },
    get rejected() {
      return rejected
    },
  }
}

// Tried in order. Some iPhones hand back a stream that never shows a frame
// (a black preview) for a high-resolution request, so the camera is
// re-opened with plainer constraints before giving up.
const CAMERA_ATTEMPTS: MediaStreamConstraints[] = [
  { audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } } },
  { audio: false, video: { facingMode: { ideal: 'environment' } } },
  { audio: false, video: true },
]
const FIRST_FRAME_TIMEOUT_MS = 4000

/** play() was refused (iOS Low Power Mode, autoplay rules): a tap on the preview starts it. */
export class CameraNeedsTapError extends Error {
  constructor() {
    super('Tap to start the camera.')
    this.name = 'CameraNeedsTapError'
  }
}

/** The camera opened but never produced a picture. */
export class CameraNoPictureError extends Error {
  constructor() {
    super('The camera opened but shows no picture.')
    this.name = 'CameraNoPictureError'
  }
}

function abortError(): Error {
  return new DOMException('Camera start cancelled.', 'AbortError')
}

// Some iOS playback promises never settle. Bound both initial and tap playback.
export function playPreview(video: HTMLVideoElement, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    const abort = () => finish(abortError())
    const timer = setTimeout(() => finish(new CameraNoPictureError()), FIRST_FRAME_TIMEOUT_MS)
    function finish(error?: unknown) {
      clearTimeout(timer)
      signal?.removeEventListener('abort', abort)
      if (error) reject(error)
      else resolve()
    }
    if (signal?.aborted) return abort()
    signal?.addEventListener('abort', abort, { once: true })
    try { Promise.resolve(video.play()).then(() => finish(), finish) } catch (error) { finish(error) }
  })
}

function waitForFirstFrame(video: HTMLVideoElement, timeoutMs: number, signal?: AbortSignal): Promise<boolean> {
  const hasFrame = () => video.readyState >= 2 && video.videoWidth > 0
  if (signal?.aborted) return Promise.resolve(false)
  if (hasFrame()) return Promise.resolve(true)
  return new Promise((resolve) => {
    const done = (ok: boolean) => {
      clearTimeout(timer)
      clearInterval(poll)
      signal?.removeEventListener('abort', cancel)
      video.removeEventListener('loadeddata', check)
      video.removeEventListener('playing', check)
      resolve(ok)
    }
    const check = () => {
      if (hasFrame()) done(true)
    }
    const cancel = () => done(false)
    signal?.addEventListener('abort', cancel, { once: true })
    const timer = setTimeout(() => done(hasFrame()), timeoutMs)
    const poll = setInterval(check, 100)
    video.addEventListener('loadeddata', check)
    video.addEventListener('playing', check)
  })
}

function releaseStream(video: HTMLVideoElement, stream: MediaStream | null) {
  stream?.getTracks().forEach((track) => track.stop())
  if (video.srcObject === stream) video.srcObject = null
}

// Opens the back camera into `video` and waits until it really shows a
// picture. Owns the stream (rather than leaving it to ZXing) so that every
// path that gives up — no picture, cancelled, refused — releases the camera:
// on iPhone a camera still held from an earlier attempt makes the next
// preview black.
export async function openCamera(video: HTMLVideoElement, { signal }: { signal?: AbortSignal } = {}): Promise<MediaStream> {
  // iOS Safari plays a camera stream inline only with these set before the
  // stream is attached; without them the preview stays black.
  video.setAttribute('playsinline', 'true')
  video.setAttribute('webkit-playsinline', 'true')
  video.setAttribute('muted', '')
  video.muted = true
  video.autoplay = true

  let lastError: unknown = new CameraNoPictureError()
  for (const constraints of CAMERA_ATTEMPTS) {
    if (signal?.aborted) throw abortError()
    let stream: MediaStream
    try {
      stream = await navigator.mediaDevices.getUserMedia(constraints)
    } catch (err) {
      const name = err instanceof Error ? err.name : ''
      // Permission problems won't change with other constraints.
      if (name === 'NotAllowedError' || name === 'SecurityError') throw err
      lastError = err
      continue
    }
    if (signal?.aborted) {
      releaseStream(video, stream)
      throw abortError()
    }
    video.srcObject = stream
    try {
      await playPreview(video, signal)
    } catch (err) {
      const name = err instanceof Error ? err.name : ''
      if (signal?.aborted || name === 'CameraNoPictureError') {
        releaseStream(video, stream)
        throw err
      }
      if (name === 'NotAllowedError') {
        // Keep the stream attached: a tap on the preview can start it.
        throw Object.assign(new CameraNeedsTapError(), { stream })
      }
      // Other play() rejections (interrupted by a new load) can still end
      // up playing; the frame check below decides.
    }
    if (await waitForFirstFrame(video, FIRST_FRAME_TIMEOUT_MS, signal)) {
      if (signal?.aborted) {
        releaseStream(video, stream)
        throw abortError()
      }
      return stream
    }
    releaseStream(video, stream)
    lastError = new CameraNoPictureError()
  }
  throw lastError
}

export async function startLiveScan(
  video: HTMLVideoElement,
  onDecoded: (decoded: DecodedBarcode) => void,
  {
    engine: preference = 'auto',
    confirmations = 2,
    signal,
    stream: existingStream,
    onStall,
  }: { engine?: EnginePreference; confirmations?: number; signal?: AbortSignal; stream?: MediaStream; onStall?: (message: string) => void } = {},
): Promise<LiveScanner> {
  const engine = await resolveEngine(preference)
  const confirmer = createReadConfirmer(confirmations)
  const cameraStart = performance.now()
  const stats: LiveScanStats = { engine, msToCamera: 0, rejectedReads: 0 }
  const stream = existingStream ?? (await openCamera(video, { signal }))
  if (signal?.aborted) {
    releaseStream(video, stream)
    throw abortError()
  }
  const readyAt = performance.now()
  stats.msToCamera = Math.round(readyAt - cameraStart)
  let done = false
  let stopDecoder = () => {}

  const stop = () => {
    done = true
    stopDecoder()
    releaseStream(video, stream)
  }
  const accept = (raw: string, format: string) => {
    if (done) return
    const normalized = confirmer.offer(raw)
    stats.rejectedReads = confirmer.rejected
    if (!normalized) return
    stop()
    onDecoded({ raw, format, engine, normalized, msToDecode: Math.round(performance.now() - readyAt) })
  }

  try {
    if (engine === 'zxing') {
      const canvas = document.createElement('canvas')
      const ctx = canvas.getContext('2d', { willReadFrequently: true })
      if (!ctx) throw new Error('Camera frame unavailable')
      const worker = new Worker(new URL('./liveReader.worker.ts', import.meta.url), { type: 'module' })
      let frame = 0
      let lastTime = -1
      let lastProgress = performance.now()
      let timer: ReturnType<typeof setTimeout>
      let pending = false
      let sentAt = 0
      const fail = (message: string) => {
        if (done) return
        stop()
        onStall?.(message)
      }
      stopDecoder = () => {
        clearTimeout(timer)
        worker.terminate()
        signal?.removeEventListener('abort', stop)
      }
      signal?.addEventListener('abort', stop, { once: true })
      worker.onerror = () => fail('Reader unavailable. Use a barcode photo or type the digits.')
      worker.onmessage = ({ data }) => {
        if (done) return
        pending = false
        if (data) accept(data.raw, data.format)
      }
      const read = () => {
        if (done) return
        const now = performance.now()
        if (pending && now - sentAt > 5000) return fail('Reader paused. Tap Scan Barcode or use a photo.')
        if (now - lastProgress > 4500) return fail('Video stopped. Tap Scan Barcode to restart or use a photo.')
        const w = video.videoWidth
        const h = video.videoHeight
        if (!pending && !video.paused && video.readyState >= 2 && w && h && video.currentTime !== lastTime) {
          lastTime = video.currentTime
          const turn = frame % 3 === 2
          const zoom = frame % 3 === 1
          frame++
          const width = (turn ? h : w) * (zoom ? 0.72 : 1)
          const scale = Math.min(1.5, 1024 / width)
          const target = Math.round(width * scale)
          const rows = Math.min(112, Math.round((turn ? w : h) * scale))
          if (canvas.width !== target) canvas.width = target
          if (canvas.height !== rows) canvas.height = rows
          ctx.setTransform(1, 0, 0, 1, target / 2, rows / 2)
          if (turn) ctx.rotate(Math.PI / 2)
          ctx.scale(scale, scale)
          try {
            ctx.drawImage(video, -w / 2, -h / 2)
            const pixels = ctx.getImageData(0, 0, target, rows).data
            worker.postMessage({ pixels, width: target, height: rows }, [pixels.buffer])
            pending = true
            sentAt = lastProgress = now
          } catch { /* Temporary unavailable frame. The progress deadline still applies. */ }
        }
        if (!done) timer = setTimeout(read, 180)
      }
      // Give the compositor a chance to present the preview before sampling.
      timer = setTimeout(read, 300)
      return { stats, stop }
    }

    const Ctor = nativeCtor()
    if (!Ctor) throw new Error('This browser has no built-in barcode detector.')
    const detector = new Ctor({ formats: NATIVE_FORMATS })
    let timer: ReturnType<typeof setTimeout> | undefined
    stopDecoder = () => {
      if (timer) clearTimeout(timer)
    }
    const tick = async () => {
      if (done) return
      try {
        if (video.readyState >= 2) {
          for (const found of await detector.detect(video)) accept(found.rawValue, found.format.toUpperCase())
        }
      } catch {
        // A frame that fails to decode is normal; keep scanning.
      }
      if (!done) timer = setTimeout(tick, 80)
    }
    void tick()
    return { stats, stop }
  } catch (err) {
    stop()
    throw err
  }
}

// Still-photo fallback (and the "barcode photo" test): decode one image.
// Returns null when no valid UPC/EAN is found — never a guess.
export async function decodeImageFile(file: Blob, preference: EnginePreference = 'auto'): Promise<DecodedBarcode | null> {
  const engine = await resolveEngine(preference)
  const started = performance.now()
  const finish = (raw: string, format: string): DecodedBarcode | null => {
    const normalized = normalizeBarcode(raw)
    if (normalized.error !== undefined) return null
    return { raw, format, engine, normalized, msToDecode: Math.round(performance.now() - started) }
  }

  if (engine === 'native') {
    const Ctor = nativeCtor()
    if (!Ctor) return null
    const bitmap = await createImageBitmap(file)
    try {
      const found = await new Ctor({ formats: NATIVE_FORMATS }).detect(bitmap)
      for (const f of found) {
        const decoded = finish(f.rawValue, f.format.toUpperCase())
        if (decoded) return decoded
      }
      return null
    } finally {
      bitmap.close()
    }
  }

  const { reader, BarcodeFormat } = await createZxingReader()
  const url = URL.createObjectURL(file)
  try {
    const result = await reader.decodeFromImageUrl(url)
    return finish(result.getText(), BarcodeFormat[result.getBarcodeFormat()])
  } catch {
    return null
  } finally {
    URL.revokeObjectURL(url)
  }
}
