import { BarcodeFormat, BinaryBitmap, DecodeHintType, HybridBinarizer, MultiFormatOneDReader, RGBLuminanceSource } from '@zxing/library'
import { applyUpcEFix } from './zxingUpcEFix'

applyUpcEFix()
const hints = new Map<DecodeHintType, unknown>([
  [DecodeHintType.POSSIBLE_FORMATS, [BarcodeFormat.UPC_A, BarcodeFormat.UPC_E, BarcodeFormat.EAN_13]],
  [DecodeHintType.TRY_HARDER, true],
])
const reader = new MultiFormatOneDReader(hints)
self.onmessage = ({ data }: MessageEvent<{ pixels: Uint8ClampedArray; width: number; height: number }>) => {
  const { pixels, width, height } = data
  const gray = new Uint8ClampedArray(width * height)
  for (let i = 0, j = 0; i < gray.length; i++, j += 4) {
    gray[i] = (pixels[j]! + 2 * pixels[j + 1]! + pixels[j + 2]!) >> 2
  }
  const source = new RGBLuminanceSource(gray, width, height)
  try {
    const result = reader.decode(new BinaryBitmap(new HybridBinarizer(source)), hints)
    self.postMessage({ raw: result.getText(), format: BarcodeFormat[result.getBarcodeFormat()] })
  } catch {
    self.postMessage(null)
  }
}
