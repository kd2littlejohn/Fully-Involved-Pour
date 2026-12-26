import { useState, type ReactNode } from 'react'
import type { Bottle } from '../../data/types'
import { productFor } from '../../features/barcode/recognition'
import { bottlePhotoUrl } from '../../features/photoUpload/bottlePhotoUrl'

// A display fallback only. Keep third-party URLs out of personal uploads,
// story snapshots, sharing, exports and the owner's saved bottle fields.
export function BottleReference({ bottle, className, children, showSource = false }: {
  bottle: Bottle
  className?: string
  children?: ReactNode
  showSource?: boolean
}) {
  const [failed, setFailed] = useState<string>()
  const product = bottlePhotoUrl(bottle) ? undefined : productFor(bottle)
  if (!product || failed === product.image) return children ?? null

  const image = (
    <img
      className={className}
      style={{ objectFit: 'contain' }}
      src={product.image}
      alt={product.name + ' — ' + product.credit}
      title={product.credit}
      loading="lazy"
      decoding="async"
      referrerPolicy="no-referrer"
      onError={() => setFailed(product.image)}
    />
  )
  // Thumbnails may already be inside a button or link.
  if (!showSource) return image
  return (
    <div style={{ textAlign: 'center' }}>
      {image}
      <a href={product.source} target="_blank" rel="noreferrer" style={{ color: 'var(--fip-amber)' }}>
        {product.credit} ↗
      </a>
    </div>
  )
}
