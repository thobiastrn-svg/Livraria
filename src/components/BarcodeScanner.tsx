import { useEffect, useRef, useState } from 'react'
import { Icon } from './Icon'

interface Props {
  onResult: (isbn: string) => void
  onClose: () => void
}

const isIsbn = (code: string) => /^97[89]\d{10}$/.test(code)

type Decode = (src: CanvasImageSource, w: number, h: number) => Promise<string | null>

interface Detector { detect(src: CanvasImageSource): Promise<{ rawValue: string }[]> }
type DetectorCtor = { new (o: { formats: string[] }): Detector; getSupportedFormats(): Promise<string[]> }

/**
 * The phone's own barcode reader when the browser has one (Chrome on Android), otherwise ZXing told to
 * look only for book barcodes (EAN-13) and to try harder. Both get the middle band of the frame, enlarged,
 * and the whole frame every other try.
 */
async function makeDecoder(): Promise<Decode> {
  const BD = (window as unknown as { BarcodeDetector?: DetectorCtor }).BarcodeDetector
  if (BD) {
    try {
      const formats = await BD.getSupportedFormats()
      if (formats.includes('ean_13')) {
        const det = new BD({ formats: ['ean_13'] })
        return async (src) => (await det.detect(src))[0]?.rawValue ?? null
      }
    } catch { /* fall back to ZXing */ }
  }
  const [{ BrowserMultiFormatReader }, { BarcodeFormat, DecodeHintType }] = await Promise.all([import('@zxing/browser'), import('@zxing/library')])
  const hints = new Map<number, unknown>([[DecodeHintType.POSSIBLE_FORMATS, [BarcodeFormat.EAN_13]], [DecodeHintType.TRY_HARDER, true]])
  const reader = new BrowserMultiFormatReader(hints as never)
  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!
  let turn = 0
  return async (src, w, h) => {
    turn++
    // middle band (where the guide box is), enlarged; every other try the whole frame
    const band = turn % 2 === 1
    const sh = band ? h * 0.42 : h
    const sy = band ? (h - sh) / 2 : 0
    const scale = Math.min(2, 1400 / w)
    canvas.width = Math.round(w * scale)
    canvas.height = Math.round(sh * scale)
    ctx.drawImage(src, 0, sy, w, sh, 0, 0, canvas.width, canvas.height)
    try { return reader.decodeFromCanvas(canvas).getText() } catch { return null }
  }
}

/** A still photo (taken with the camera app, which focuses well) read the same way, upright and turned. */
async function decodePhoto(file: File, decode: Decode): Promise<string | null> {
  const bmp = await createImageBitmap(file)
  const max = 1800
  const k = Math.min(1, max / Math.max(bmp.width, bmp.height))
  const c = document.createElement('canvas')
  for (const rot of [0, 90]) {
    const w = Math.round(bmp.width * k), h = Math.round(bmp.height * k)
    c.width = rot ? h : w
    c.height = rot ? w : h
    const ctx = c.getContext('2d')!
    ctx.save()
    if (rot) { ctx.translate(h, 0); ctx.rotate(Math.PI / 2) }
    ctx.drawImage(bmp, 0, 0, w, h)
    ctx.restore()
    for (let i = 0; i < 2; i++) {
      const code = await decode(c, c.width, c.height)
      if (code) return code
    }
  }
  return null
}

export function BarcodeScanner({ onResult, onClose }: Props) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const decoder = useRef<Decode | null>(null)
  const track = useRef<MediaStreamTrack | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [note, setNote] = useState<string | null>(null)
  const [slow, setSlow] = useState(false)
  const [torch, setTorch] = useState<boolean | null>(null)
  const [typed, setTyped] = useState('')
  const done = useRef(false)

  const accept = (code: string) => {
    if (done.current) return
    if (!isIsbn(code)) {
      setNote(/^789/.test(code)
        ? 'Esse é o código de loja (789…), não o ISBN. Procure o que começa com 978.'
        : 'Esse código não é um ISBN. Procure o que começa com 978 ou 979.')
      return
    }
    done.current = true
    navigator.vibrate?.(60)
    onResult(code)
  }

  useEffect(() => {
    let cancelled = false
    let stream: MediaStream | null = null
    let timer = 0
    const slowTimer = window.setTimeout(() => setSlow(true), 7000)

    async function start() {
      const video = videoRef.current
      if (!video) return
      decoder.current = await makeDecoder()
      if (!navigator.mediaDevices?.getUserMedia) {
        setError('Este navegador não deixa usar a câmera aqui. Tire uma foto do código ou digite o ISBN.')
        return
      }
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } },
        })
      } catch (e) {
        const name = e && typeof e === 'object' && 'name' in e ? String((e as { name: string }).name) : ''
        setError(name === 'NotAllowedError'
          ? 'Sem permissão para usar a câmera. Libere o acesso nas configurações, ou tire uma foto do código.'
          : 'Não foi possível abrir a câmera. Tire uma foto do código ou digite o ISBN.')
        return
      }
      if (cancelled) { stream.getTracks().forEach((t) => t.stop()); return }
      const t = stream.getVideoTracks()[0]
      track.current = t
      // keep focusing while the book moves; a little zoom so the code fills the box from a focusable distance
      const caps = (t.getCapabilities?.() ?? {}) as MediaTrackCapabilities & { focusMode?: string[]; zoom?: { min: number; max: number }; torch?: boolean }
      const adv: Record<string, unknown>[] = []
      if (caps.focusMode?.includes('continuous')) adv.push({ focusMode: 'continuous' })
      if (caps.zoom && caps.zoom.max >= 1.6) adv.push({ zoom: Math.min(2, caps.zoom.max) })
      if (adv.length) t.applyConstraints({ advanced: adv } as MediaTrackConstraints).catch(() => undefined)
      if (caps.torch) setTorch(false)
      video.srcObject = stream
      await video.play().catch(() => undefined)

      const tick = async () => {
        if (cancelled || done.current) return
        const w = video.videoWidth, h = video.videoHeight
        if (w && h && decoder.current) {
          const code = await decoder.current(video, w, h).catch(() => null)
          if (code && !cancelled) accept(code)
        }
        if (!cancelled && !done.current) timer = window.setTimeout(tick, 90)
      }
      tick()
    }
    start()
    return () => {
      cancelled = true
      clearTimeout(timer)
      clearTimeout(slowTimer)
      stream?.getTracks().forEach((t) => t.stop())
    }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const toggleTorch = () => {
    const on = !torch
    track.current?.applyConstraints({ advanced: [{ torch: on } as MediaTrackConstraintSet] }).then(() => setTorch(on)).catch(() => setTorch(null))
  }

  const onPhoto = async (f: File | undefined) => {
    if (!f) return
    setNote('Lendo a foto…')
    const dec = decoder.current ?? (decoder.current = await makeDecoder())
    const code = await decodePhoto(f, dec).catch(() => null)
    if (code) { setNote(null); accept(code) }
    else setNote('Não achei o código na foto. Tente mais de perto, com o código reto e bem iluminado.')
  }

  const submitTyped = () => {
    const digits = typed.replace(/\D/g, '')
    if (digits.length === 10 || digits.length === 13) { done.current = true; onResult(digits) }
    else setNote('O ISBN tem 10 ou 13 números.')
  }

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-black text-white" role="dialog" aria-label="Ler código de barras">
      <div className="safe-top flex items-center justify-between gap-2 px-4 pb-3">
        <p className="font-semibold">Aponte para o código de barras</p>
        <div className="flex gap-2">
          {torch !== null && (
            <button type="button" onClick={toggleTorch} aria-pressed={torch} aria-label="Lanterna" className={`grid h-11 w-11 place-items-center rounded-lg ${torch ? 'bg-amber text-black' : 'bg-white/15'}`}>
              <Icon name="sun" />
            </button>
          )}
          <button type="button" onClick={onClose} aria-label="Fechar" className="grid h-11 w-11 place-items-center rounded-lg bg-white/15">
            <Icon name="x" />
          </button>
        </div>
      </div>
      <div className="relative flex-1 overflow-hidden">
        <video ref={videoRef} className="absolute inset-0 h-full w-full object-cover" playsInline muted autoPlay />
        <div className="absolute inset-x-8 top-1/2 h-32 -translate-y-1/2 rounded-lg border-2 border-white/80 shadow-[0_0_0_9999px_rgba(0,0,0,.45)]">
          {!error && <i className="scan-line absolute inset-x-3 top-1/2 h-[2px] bg-[#e08a7e]/90" />}
        </div>
        {(error || note) && <p className="absolute inset-x-6 top-6 rounded-lg bg-black/80 p-3 text-center text-sm" role="status">{error ?? note}</p>}
        {slow && !error && !note && (
          <p className="absolute inset-x-6 top-6 rounded-lg bg-black/70 p-3 text-center text-sm">
            Afaste o livro um palmo (uns 20 cm), deixe o código reto e com luz. Se não der, tire uma foto.
          </p>
        )}
      </div>
      <div className="safe-bottom grid gap-2.5 px-5 pt-3">
        <label className="flex h-11 cursor-pointer items-center justify-center gap-2 rounded-full bg-white/15 text-sm font-semibold">
          <Icon name="scan" size={18} /> Tirar foto do código
          <input type="file" accept="image/*" capture="environment" className="sr-only" onChange={(e) => onPhoto(e.target.files?.[0])} />
        </label>
        <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); submitTyped() }}>
          <input
            inputMode="numeric"
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
            placeholder="Ou digite o ISBN (978…)"
            aria-label="Digitar ISBN"
            className="h-11 min-w-0 flex-1 rounded-full bg-white/10 px-4 text-[16px] text-white outline-none placeholder:text-white/50"
          />
          <button type="submit" className="h-11 rounded-full bg-white px-4 text-sm font-semibold text-black">Buscar</button>
        </form>
      </div>
    </div>
  )
}
