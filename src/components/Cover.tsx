import { useState, type CSSProperties, type SyntheticEvent } from 'react'
import { bookColors } from '../lib/color'

interface CoverProps {
  title: string
  authors?: string | null
  url?: string | null
  spine?: string | null
  width: number | string
  fontSize?: number
  className?: string
}

/** How far from a book's 2:3 shape a picture may be and still fill the frame (a little is cropped). */
const TOLERANCE = 0.12

export function Cover({ title, authors, url, spine, width, fontSize, className = '' }: CoverProps) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null)
  // a picture far from the shape of a book (a box set, a photo of front and back) is shown whole, over a blurred copy of itself
  const [fitUrl, setFitUrl] = useState<string | null>(null)
  const [c1, c2] = bookColors(title, spine)
  const fs = fontSize ?? (typeof width === 'number' ? Math.max(5, Math.round(width / 7)) : 12)
  const style = { width, '--c1': c1, '--c2': c2, '--fs': `${fs}px` } as CSSProperties
  const showImage = url && failedUrl !== url
  const fit = showImage && fitUrl === url
  const onLoad = (e: SyntheticEvent<HTMLImageElement>) => {
    const { naturalWidth: w, naturalHeight: h } = e.currentTarget
    // Open Library answers a 1×1 picture when it has no cover
    if (w < 8 || h < 8) { setFailedUrl(url ?? null); return }
    setFitUrl(Math.abs(w / h / (2 / 3) - 1) > TOLERANCE ? url ?? null : null)
  }
  return (
    <span className={`cover-shell ${fit ? 'cover-fit' : ''} ${className}`} style={style} aria-hidden="true">
      {showImage ? (
        <>
          {fit && <img className="cover-blur" src={url} alt="" loading="lazy" referrerPolicy="no-referrer" />}
          <img src={url} alt="" loading="lazy" referrerPolicy="no-referrer" onLoad={onLoad} onError={() => setFailedUrl(url)} />
        </>
      ) : (
        <span className="gcover">
          {fs >= 7 && (
            <>
              <b>{title}</b>
              <small>{authors}</small>
            </>
          )}
        </span>
      )}
    </span>
  )
}
