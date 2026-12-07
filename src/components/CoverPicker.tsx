import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { coverCandidates, type CoverOption } from '../lib/googleBooks'
import { cleanCoverUrl } from '../lib/covers'
import { SMALL_COVER, prepareImage, upload } from '../lib/coverStore'
import { Sheet } from './Sheet'

export interface PickedCover {
  url: string
  /** Size, when known (a photo you took, already kept by the app). */
  w?: number
  h?: number
  /** The app already keeps this one (a photo): nothing left to copy. */
  kept?: boolean
}

interface BookLike { title: string; authors?: string | null; isbn?: string | null; cover_url?: string | null }

type Size = { w: number; h: number } | 'fail'

/** "Escolher capa": covers from the sources with their sizes, a photo of your own copy, or an address. */
export function CoverPicker({ book, open, onClose, onPick }: { book: BookLike; open: boolean; onClose: () => void; onPick: (c: PickedCover) => void | Promise<void> }) {
  const [options, setOptions] = useState<CoverOption[] | null>(null)
  const [sizes, setSizes] = useState<Record<string, Size>>({})
  const [sel, setSel] = useState<string | null>(null)
  const [photo, setPhoto] = useState<string | null>(null)
  const [paste, setPaste] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const camera = useRef<HTMLInputElement>(null)
  const gallery = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (!open) return
    setOptions(null); setSel(null); setPhoto(null); setPaste(null); setSizes({})
    let alive = true
    void coverCandidates(book).then((o) => { if (alive) setOptions(o) }).catch(() => { if (alive) setOptions([]) })
    return () => { alive = false }
    // a new search only when the sheet opens
  }, [open])

  // measure every option: its real size, and drop the ones that do not load
  useEffect(() => {
    for (const o of options ?? []) {
      const img = new Image()
      img.referrerPolicy = 'no-referrer'
      img.onload = () => setSizes((s) => ({ ...s, [o.url]: img.naturalWidth < 8 ? 'fail' : { w: img.naturalWidth, h: img.naturalHeight } }))
      img.onerror = () => setSizes((s) => ({ ...s, [o.url]: 'fail' }))
      img.src = o.url
    }
  }, [options])

  const shown = (options ?? []).filter((o) => sizes[o.url] && sizes[o.url] !== 'fail')
  const loading = options === null || (options.length > 0 && Object.keys(sizes).length < options.length)

  const fromFile = (f: File | undefined) => { if (f) setPhoto(URL.createObjectURL(f)) }
  useEffect(() => () => { if (photo) URL.revokeObjectURL(photo) }, [photo])

  const use = async (c: PickedCover) => {
    setBusy(true)
    try { await onPick(c); onClose() } finally { setBusy(false) }
  }

  if (photo) {
    return (
      <Sheet open={open} onClose={onClose} eyebrow="Foto da sua edição" title="Ajustar a foto">
        <PhotoCrop src={photo} busy={busy} onCancel={() => setPhoto(null)} onDone={(c) => use(c)} setBusy={setBusy} />
      </Sheet>
    )
  }

  return (
    <Sheet open={open} onClose={onClose} eyebrow={book.title} title="Escolher capa">
      <p className="mt-1 text-sm text-muted" aria-live="polite">
        {loading ? 'Procurando capas nas fontes…' : shown.length ? `${shown.length} ${shown.length === 1 ? 'opção' : 'opções'} encontradas` : 'Nenhuma capa encontrada nas fontes. Tire uma foto ou cole um endereço.'}
      </p>
      <div className="mt-3 grid grid-cols-3 gap-x-2.5 gap-y-3">
        {shown.map((o) => {
          const s = sizes[o.url] as { w: number; h: number }
          const small = s.w < SMALL_COVER
          return (
            <button key={o.url} type="button" onClick={() => setSel(o.url)} aria-pressed={sel === o.url} className="text-center">
              <span className={`relative block aspect-[2/3] overflow-hidden rounded-[3px_7px_7px_3px] bg-surface2 shadow-sm ${sel === o.url ? 'outline outline-[3px] outline-offset-2 outline-accent' : ''}`}>
                <img src={o.url} alt="" referrerPolicy="no-referrer" className={`absolute inset-0 h-full w-full object-cover ${small ? 'blur-[0.6px]' : ''}`} />
              </span>
              <span className="mt-1.5 block text-[11px] leading-tight text-muted">
                <b className="block font-semibold text-ink">{o.source}</b>
                {s.w} × {s.h}{o.note ? ` · ${o.note}` : ''}
              </span>
              <span className={`mt-1 inline-block rounded-full px-1.5 text-[10.5px] font-semibold ${small ? 'bg-seal-soft text-seal' : 'bg-accent-soft text-accent'}`}>
                {small ? 'pequena' : s.w >= 600 ? 'grande' : 'boa'}
              </span>
            </button>
          )
        })}
        {loading && Array.from({ length: shown.length ? 0 : 6 }, (_, i) => <span key={i} className="aspect-[2/3] animate-pulse rounded-md bg-surface2" />)}
      </div>

      <div className="mt-4 grid grid-cols-3 gap-2">
        <button type="button" onClick={() => camera.current?.click()} className="flex h-16 flex-col items-center justify-center gap-0.5 rounded-xl border border-dashed border-line-strong text-[12.5px]">
          <span aria-hidden="true" className="text-lg">📷</span>Tirar foto
        </button>
        <button type="button" onClick={() => gallery.current?.click()} className="flex h-16 flex-col items-center justify-center gap-0.5 rounded-xl border border-dashed border-line-strong text-[12.5px]">
          <span aria-hidden="true" className="text-lg">🖼️</span>Da galeria
        </button>
        <button type="button" onClick={() => setPaste(paste === null ? '' : null)} className="flex h-16 flex-col items-center justify-center gap-0.5 rounded-xl border border-dashed border-line-strong text-[12.5px]">
          <span aria-hidden="true" className="text-lg">🔗</span>Colar endereço
        </button>
      </div>
      <input ref={camera} type="file" accept="image/*" capture="environment" hidden onChange={(e) => fromFile(e.target.files?.[0])} />
      <input ref={gallery} type="file" accept="image/*" hidden onChange={(e) => fromFile(e.target.files?.[0])} />

      {paste !== null && (
        <form className="mt-3 flex gap-2" onSubmit={(e) => { e.preventDefault(); e.stopPropagation(); const u = cleanCoverUrl(paste); if (u && /^https?:\/\//.test(u)) void use({ url: u }) }}>
          <input data-autofocus className="field flex-1" inputMode="url" value={paste} onChange={(e) => setPaste(e.target.value)} placeholder="https://… endereço da imagem" aria-label="Endereço da imagem da capa" />
          <button type="submit" disabled={!/^https?:\/\//.test(paste.trim())} className="h-12 rounded-full bg-accent px-4 font-semibold text-on-accent disabled:opacity-40">Usar</button>
        </form>
      )}

      <div className="mt-4 flex gap-2">
        <button type="button" onClick={onClose} className="flex h-12 flex-1 items-center justify-center rounded-full border border-line-strong font-semibold">Cancelar</button>
        <button
          type="button"
          disabled={!sel || busy}
          onClick={() => { const s = sel && sizes[sel]; if (sel && s && s !== 'fail') void use({ url: sel, w: s.w, h: s.h }) }}
          className="flex h-12 flex-1 items-center justify-center rounded-full bg-accent font-semibold text-on-accent disabled:opacity-40"
        >
          Usar esta capa
        </button>
      </div>
    </Sheet>
  )
}

/** Fit your photo into the shape of a cover: drag, zoom and turn, then keep it. */
function PhotoCrop({ src, busy, setBusy, onCancel, onDone }: { src: string; busy: boolean; setBusy: (b: boolean) => void; onCancel: () => void; onDone: (c: PickedCover) => void }) {
  const { session } = useAuth()
  const toast = useToast()
  const FW = 220, FH = 330 // the frame on screen, 2:3
  const [img, setImg] = useState<HTMLImageElement | null>(null)
  const [zoom, setZoom] = useState(100)
  const [rot, setRot] = useState(0)
  const [off, setOff] = useState({ x: 0, y: 0 })
  const drag = useRef<{ x: number; y: number } | null>(null)

  useEffect(() => {
    const i = new Image()
    i.onload = () => setImg(i)
    i.onerror = () => { toast('Não foi possível abrir esta foto.'); onCancel() }
    i.src = src
  }, [src, toast, onCancel])

  const base = img ? Math.max(FW / img.naturalWidth, FH / img.naturalHeight) : 1
  const scale = base * (zoom / 100)

  const down = (e: ReactPointerEvent) => { (e.target as Element).setPointerCapture?.(e.pointerId); drag.current = { x: e.clientX - off.x, y: e.clientY - off.y } }
  const move = (e: ReactPointerEvent) => { if (drag.current) setOff({ x: e.clientX - drag.current.x, y: e.clientY - drag.current.y }) }
  const up = () => { drag.current = null }

  const keep = async () => {
    if (!img || !session) return
    setBusy(true)
    try {
      const k = 600 / FW
      const c = document.createElement('canvas')
      c.width = 600; c.height = 900
      const ctx = c.getContext('2d')!
      ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, 600, 900)
      ctx.imageSmoothingQuality = 'high'
      ctx.translate(300 + off.x * k, 450 + off.y * k)
      ctx.rotate((rot * Math.PI) / 180)
      ctx.scale(scale * k, scale * k)
      ctx.drawImage(img, -img.naturalWidth / 2, -img.naturalHeight / 2)
      const kept = await upload(session.user.id, await prepareImage(c, false))
      onDone({ ...kept, kept: true })
    } catch (e) {
      console.error(e)
      toast('Não foi possível guardar a foto. Tente de novo.')
      setBusy(false)
    }
  }

  return (
    <div className="mt-3">
      <div
        className="relative mx-[-24px] h-[400px] touch-none select-none overflow-hidden bg-[#1b1a17]"
        onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
      >
        {img && (
          <img
            src={src}
            alt=""
            draggable={false}
            className="pointer-events-none absolute left-1/2 top-1/2 max-w-none"
            style={{ width: img.naturalWidth, height: img.naturalHeight, transform: `translate(-50%, -50%) translate(${off.x}px, ${off.y}px) rotate(${rot}deg) scale(${scale})` }}
          />
        )}
        <div aria-hidden="true" className="pointer-events-none absolute left-1/2 top-1/2 rounded-[4px] border-2 border-white shadow-[0_0_0_999px_rgba(0,0,0,.55)]" style={{ width: FW, height: FH, marginLeft: -FW / 2, marginTop: -FH / 2 }}>
          <span className="absolute inset-y-0 left-1/3 right-1/3 border-x border-white/35" />
          <span className="absolute inset-x-0 top-1/3 bottom-1/3 border-y border-white/35" />
        </div>
      </div>
      <label className="mt-4 flex justify-between text-sm text-muted">Zoom <span>{zoom}%</span></label>
      <input type="range" min={100} max={300} value={zoom} onChange={(e) => setZoom(+e.target.value)} className="w-full accent-[var(--accent)]" aria-label="Zoom" />
      <label className="mt-2 flex justify-between text-sm text-muted">Girar <span>{rot > 0 ? '+' : ''}{rot}°</span></label>
      <input type="range" min={-15} max={15} value={rot} onChange={(e) => setRot(+e.target.value)} className="w-full accent-[var(--accent)]" aria-label="Girar" />
      <p className="mt-1 text-[12.5px] text-muted">Arraste a foto para centralizar a capa na moldura.</p>
      <div className="mt-4 flex gap-2">
        <button type="button" onClick={onCancel} className="flex h-12 flex-1 items-center justify-center rounded-full border border-line-strong font-semibold">Voltar</button>
        <button type="button" disabled={!img || busy} onClick={() => void keep()} className="flex h-12 flex-1 items-center justify-center rounded-full bg-accent font-semibold text-on-accent disabled:opacity-40">
          {busy ? 'Guardando…' : 'Usar esta foto'}
        </button>
      </div>
    </div>
  )
}
