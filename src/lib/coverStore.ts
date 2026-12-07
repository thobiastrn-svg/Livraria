import { db } from './supabase'

/**
 * The app keeps its own copy of every cover: downloaded through the cover-fetch function,
 * trimmed of white borders and scaled to at most 600 × 900 here on the device, then stored in the "covers" bucket.
 */

const BUCKET = 'covers'
const MAX_W = 600
const MAX_H = 900
/** Below this width a cover looks blurry on the book page. */
export const SMALL_COVER = 300

const base = () => (import.meta.env.VITE_SUPABASE_URL as string).replace(/\/$/, '')
const publicPrefix = () => `${base()}/storage/v1/object/public/${BUCKET}/`

/** A cover already kept by the app. */
export const isStored = (url: string | null | undefined) => !!url && url.startsWith(publicPrefix())

/** Thumbnails from Google Images: always tiny. */
export const isThumbnailHost = (url: string | null | undefined) => !!url && /encrypted-tbn\d*\.gstatic\.com|\/\/tbn\d*\.gstatic\.com/.test(url)

export interface KeptCover { url: string; w: number; h: number }

async function download(url: string): Promise<Blob> {
  const { data } = await db().auth.getSession()
  const token = data.session?.access_token
  if (!token) throw new Error('sem sessão')
  const res = await fetch(`${base()}/functions/v1/cover-fetch?url=${encodeURIComponent(url)}`, {
    headers: { Authorization: `Bearer ${token}`, apikey: import.meta.env.VITE_SUPABASE_ANON_KEY as string },
  })
  if (!res.ok) throw new Error(`cover-fetch ${res.status}`)
  return res.blob()
}

const isWhite = (r: number, g: number, b: number) => r > 238 && g > 238 && b > 238 && Math.max(r, g, b) - Math.min(r, g, b) < 14

/** The part of the picture without white bands around it (shop photos, Amazon's square). */
function contentBox(ctx: CanvasRenderingContext2D, w: number, h: number) {
  const { data } = ctx.getImageData(0, 0, w, h)
  const whiteRow = (y: number) => {
    let white = 0
    for (let x = 0; x < w; x++) { const i = (y * w + x) * 4; if (data[i + 3] < 20 || isWhite(data[i], data[i + 1], data[i + 2])) white++ }
    return white / w > 0.985
  }
  const whiteCol = (x: number, top: number, bottom: number) => {
    let white = 0
    for (let y = top; y <= bottom; y++) { const i = (y * w + x) * 4; if (data[i + 3] < 20 || isWhite(data[i], data[i + 1], data[i + 2])) white++ }
    return white / (bottom - top + 1) > 0.985
  }
  let top = 0, bottom = h - 1, left = 0, right = w - 1
  while (top < bottom && whiteRow(top)) top++
  while (bottom > top && whiteRow(bottom)) bottom--
  while (left < right && whiteCol(left, top, bottom)) left++
  while (right > left && whiteCol(right, top, bottom)) right--
  // an all-white or almost empty picture, or a cover that is really white: keep it whole
  if (right - left < w * 0.3 || bottom - top < h * 0.3) return { x: 0, y: 0, w, h }
  return { x: left, y: top, w: right - left + 1, h: bottom - top + 1 }
}

function toBlob(canvas: HTMLCanvasElement, type: string, quality: number) {
  return new Promise<Blob | null>((done) => canvas.toBlob(done, type, quality))
}

/** Encodes a canvas: WebP where the browser can, JPEG otherwise (Safari). */
async function encode(canvas: HTMLCanvasElement) {
  const webp = await toBlob(canvas, 'image/webp', 0.84)
  if (webp && webp.type === 'image/webp') return { blob: webp, ext: 'webp' }
  const jpg = await toBlob(canvas, 'image/jpeg', 0.86)
  if (!jpg) throw new Error('não foi possível gerar a imagem')
  return { blob: jpg, ext: 'jpg' }
}

/** Trims white borders and scales down to 600 × 900 at most. */
export async function prepareImage(source: Blob | HTMLCanvasElement, trim = true, max = { w: MAX_W, h: MAX_H }) {
  let canvas: HTMLCanvasElement
  let box: { x: number; y: number; w: number; h: number }
  if (source instanceof HTMLCanvasElement) {
    canvas = source
    box = { x: 0, y: 0, w: canvas.width, h: canvas.height }
  } else {
    const bmp = await createImageBitmap(source)
    canvas = document.createElement('canvas')
    canvas.width = bmp.width; canvas.height = bmp.height
    const ctx = canvas.getContext('2d', { willReadFrequently: true })!
    ctx.drawImage(bmp, 0, 0)
    bmp.close?.()
    box = trim ? contentBox(ctx, canvas.width, canvas.height) : { x: 0, y: 0, w: canvas.width, h: canvas.height }
  }
  const k = Math.min(1, max.w / box.w, max.h / box.h)
  const out = document.createElement('canvas')
  out.width = Math.max(1, Math.round(box.w * k)); out.height = Math.max(1, Math.round(box.h * k))
  const octx = out.getContext('2d')!
  octx.imageSmoothingQuality = 'high'
  octx.drawImage(canvas, box.x, box.y, box.w, box.h, 0, 0, out.width, out.height)
  const { blob, ext } = await encode(out)
  return { blob, ext, w: box.w, h: box.h }
}

/** Stores a prepared image in the reader's folder and returns its address. */
export async function upload(userId: string, prepared: { blob: Blob; ext: string; w: number; h: number }): Promise<KeptCover> {
  const path = `${userId}/${crypto.randomUUID()}.${prepared.ext}`
  const { error } = await db().storage.from(BUCKET).upload(path, prepared.blob, { contentType: prepared.blob.type, cacheControl: '31536000', upsert: false })
  if (error) throw error
  return { url: `${publicPrefix()}${path}`, w: prepared.w, h: prepared.h }
}

/** Downloads a cover from its address and keeps a treated copy. */
export async function keepCopy(userId: string, url: string): Promise<KeptCover> {
  const blob = await download(url)
  return upload(userId, await prepareImage(blob))
}

/**
 * Opens a cover for the editor: the first address that loads, trimmed of white borders, at a size big enough to crop from.
 * Covers the app keeps come straight from storage; any other address goes through the cover-fetch function.
 */
export async function openForEdit(urls: (string | null | undefined)[]): Promise<string> {
  for (const url of urls) {
    if (!url) continue
    try {
      const blob = isStored(url) ? await fetch(url).then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.blob() }) : await download(url)
      if (!blob.type.startsWith('image/')) continue
      const ready = await prepareImage(blob, true, { w: 1800, h: 1800 })
      return URL.createObjectURL(ready.blob)
    } catch (e) {
      console.warn('cover edit', url, e)
    }
  }
  throw new Error('nenhuma imagem abriu')
}
