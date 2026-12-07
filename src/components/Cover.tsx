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

export function Cover({ title, authors, url, spine, width, fontSize, className = '' }: CoverProps) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null)
  const [c1, c2] = bookColors(title, spine)
  const fs = fontSize ?? (typeof width === 'number' ? Math.max(5, Math.round(width / 7)) : 12)
  const style = { width, '--c1': c1, '--c2': c2, '--fs': `${fs}px` } as CSSProperties
  const showImage = url && failedUrl !== url
  const onLoad = (e: SyntheticEvent<HTMLImageElement>) => {
    const { naturalWidth: w, naturalHeight: h } = e.currentTarget
    // Open Library answers a 1×1 picture when it has no cover
    if (w < 8 || h < 8) setFailedUrl(url ?? null)
  }
  return (
    <span className={`cover-shell ${className}`} style={style} aria-hidden="true">
      {showImage ? (
        <img src={url} alt="" loading="lazy" referrerPolicy="no-referrer" onLoad={onLoad} onError={() => setFailedUrl(url)} />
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
