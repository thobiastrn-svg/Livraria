const PALETTE: [string, string][] = [
  ['#7d3410', '#d9892b'],
  ['#0f4c5c', '#2a9d8f'],
  ['#2b2d42', '#6d597a'],
  ['#1d3557', '#457b9d'],
  ['#3a0ca3', '#7b2cbf'],
  ['#283618', '#606c38'],
  ['#2f5d3a', '#6a994e'],
  ['#5a3e2b', '#a47148'],
  ['#9d0208', '#e85d04'],
  ['#343a40', '#6c757d'],
  ['#4a1c40', '#b5446e'],
  ['#6b4f1d', '#c9a227'],
  ['#14213d', '#3d5a80'],
  ['#6a040f', '#d00000'],
]

function hash(s: string): number {
  let h = 0
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0
  return Math.abs(h)
}

export function variantOf(seed: string): number {
  return hash(seed) % 3
}

export function bookColors(title: string, spine?: string | null): [string, string] {
  if (spine && /^#[0-9a-f]{6}$/i.test(spine)) return [spine, mix(spine, '#ffffff', 0.35)]
  return PALETTE[hash(title) % PALETTE.length]
}

function mix(a: string, b: string, t: number): string {
  const pa = parseInt(a.slice(1), 16)
  const pb = parseInt(b.slice(1), 16)
  const ch = (shift: number) => Math.round(((pa >> shift) & 255) * (1 - t) + ((pb >> shift) & 255) * t)
  return '#' + [ch(16), ch(8), ch(0)].map((v) => v.toString(16).padStart(2, '0')).join('')
}

export function hue(hex: string): number {
  const n = parseInt(hex.slice(1), 16)
  const r = (n >> 16) / 255
  const g = ((n >> 8) & 255) / 255
  const b = (n & 255) / 255
  const mx = Math.max(r, g, b)
  const mn = Math.min(r, g, b)
  const d = mx - mn
  if (d < 0.08) return 400 + mx
  const x = mx === r ? ((g - b) / d + 6) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4
  return x * 60
}

// Reads the dominant dark-ish colour of a cover image. Returns null when the
// image host does not allow cross-origin pixel reads.
export function extractSpineColor(url: string): Promise<string | null> {
  return new Promise((resolve) => {
    const img = new Image()
    img.crossOrigin = 'anonymous'
    const timer = setTimeout(() => resolve(null), 6000)
    img.onload = () => {
      clearTimeout(timer)
      try {
        const c = document.createElement('canvas')
        c.width = 24
        c.height = 36
        const ctx = c.getContext('2d')
        if (!ctx) return resolve(null)
        ctx.drawImage(img, 0, 0, 24, 36)
        const data = ctx.getImageData(0, 0, 24, 36).data
        const buckets = new Map<string, { n: number; r: number; g: number; b: number }>()
        for (let i = 0; i < data.length; i += 4) {
          const r = data[i], g = data[i + 1], b = data[i + 2]
          const lum = 0.299 * r + 0.587 * g + 0.114 * b
          if (lum > 235 || lum < 12) continue
          const key = `${r >> 5}-${g >> 5}-${b >> 5}`
          const e = buckets.get(key) ?? { n: 0, r: 0, g: 0, b: 0 }
          e.n++; e.r += r; e.g += g; e.b += b
          buckets.set(key, e)
        }
        let best: { n: number; r: number; g: number; b: number } | null = null
        for (const e of buckets.values()) if (!best || e.n > best.n) best = e
        if (!best) return resolve(null)
        let [r, g, b] = [best.r / best.n, best.g / best.n, best.b / best.n]
        const lum = 0.299 * r + 0.587 * g + 0.114 * b
        if (lum > 150) {
          const k = 150 / lum
          r *= k; g *= k; b *= k
        }
        resolve('#' + [r, g, b].map((v) => Math.round(v).toString(16).padStart(2, '0')).join(''))
      } catch {
        resolve(null)
      }
    }
    img.onerror = () => {
      clearTimeout(timer)
      resolve(null)
    }
    img.src = url
  })
}

export function isLight(hex: string): boolean {
  const n = parseInt(hex.slice(1), 16)
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255]
  return 0.299 * r + 0.587 * g + 0.114 * b > 165
}
