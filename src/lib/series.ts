import type { Book, Status } from './types'

/**
 * Series and sagas. A series is every book with the same series name, ignoring case and accents;
 * each book may say its number in it (fractions for short stories and preludes: 0,5 comes before 1).
 */

export const seriesKey = (name: string | null | undefined) =>
  (name ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim()

/** 1 → "1", 0.5 → "0,5" */
export const numLabel = (n: number | null | undefined) => (n == null ? '' : Number.isInteger(n) ? String(n) : String(n).replace('.', ','))

/** "0,5" or "3.5" → number; empty → null */
export function parseNum(v: string): number | null {
  const t = v.trim().replace(',', '.')
  if (!t) return null
  const n = Number(t)
  return Number.isFinite(n) && n >= 0 && n < 10000 ? Math.round(n * 100) / 100 : null
}

export interface Series {
  key: string
  name: string
  /** books in reading order: by number, the ones without a number last */
  books: Book[]
  /** volumes the series has, when the reader said so */
  total: number | null
  /** whole numbers missing from the shelf (holes in the numbering, or up to the total) */
  missing: number[]
}

const byNumber = (a: Book, b: Book) =>
  (a.series_number ?? Number.MAX_SAFE_INTEGER) - (b.series_number ?? Number.MAX_SAFE_INTEGER) || a.created_at.localeCompare(b.created_at)

export function seriesOf(books: Book[]): Map<string, Series> {
  const m = new Map<string, Book[]>()
  for (const b of books) {
    const k = seriesKey(b.series_name)
    if (k) m.set(k, [...(m.get(k) ?? []), b])
  }
  const out = new Map<string, Series>()
  for (const [key, list] of m) {
    list.sort(byNumber)
    // the name as written in the most recently changed book
    const name = [...list].sort((a, b) => b.updated_at.localeCompare(a.updated_at))[0].series_name!.trim()
    const total = list.reduce<number | null>((t, b) => (b.series_total ? Math.max(t ?? 0, b.series_total) : t), null)
    out.set(key, { key, name, books: list, total, missing: missingOf(list, total) })
  }
  return out
}

function missingOf(list: Book[], total: number | null) {
  const have = new Set(list.filter((b) => b.series_number != null && Number.isInteger(b.series_number)).map((b) => b.series_number!))
  const top = Math.max(total ?? 0, ...have, 0)
  if (!have.size && !total) return []
  const out: number[] = []
  for (let n = 1; n <= Math.min(top, 60); n++) if (!have.has(n)) out.push(n)
  return out
}

/**
 * How far the reader is: whole volumes only. A 0,5 or 2,5 (short story, prelude) shows on the shelf
 * but does not count against the total, so a 3-volume series never reads "4 de 3".
 */
export function progressOf(s: Series): { read: number; total: number } {
  const main = s.books.filter((b) => b.series_number == null || Number.isInteger(b.series_number))
  const total = s.total ?? main.length + s.missing.length
  const read = main.filter((b) => b.status === 'lido').length
  return { read: Math.min(read, total), total }
}

/** A book of the series given up on: the app stops pushing the next volume. */
export const abandonedIn = (s: Series) => s.books.find((b) => b.status === 'abandonado') ?? null

/** The next volume after a book: a book on the shelf, a missing number, or nothing (the end). */
export function nextIn(s: Series, book: Book): { book?: Book; missing?: number } | null {
  const i = s.books.findIndex((b) => b.id === book.id)
  const n = book.series_number
  const after = s.books.slice(i + 1).find((b) => b.series_number == null || n == null || b.series_number > n)
  if (n != null) {
    const gap = s.missing.find((m) => m > n)
    if (gap != null && (!after || after.series_number == null || gap < after.series_number)) return { missing: gap }
  }
  return after ? { book: after } : null
}

// ---------- the shelf ----------

export type Slot =
  | { kind: 'book'; book: Book; series?: SlotSeries; other?: Status }
  | { kind: 'gap'; n: number; series: SlotSeries }

/** Where a volume sits in its series' run on the shelf: the gold cord under it, and its number. */
export interface SlotSeries { key: string; name: string; first: boolean; last: boolean }

/**
 * Lays out one shelf. With `together`, the books of a series stand side by side in order, where the first of them would be.
 * With `pool` (the status grouping), the whole series comes along, the volumes of other statuses marked with theirs.
 * Missing volumes leave a dashed place when the whole series is on the shelf.
 */
export function arrange(list: Book[], opts: { together: boolean; pool?: Book[]; shelfStatus?: Status }): Slot[] {
  if (!opts.together) return list.map((book) => ({ kind: 'book', book }))
  const inList = seriesOf(list)
  const whole = opts.pool ? seriesOf(opts.pool) : null
  const placed = new Set<string>()
  const out: Slot[] = []
  for (const book of list) {
    const k = seriesKey(book.series_name)
    if (!k) { out.push({ kind: 'book', book }); continue }
    if (placed.has(k)) continue
    placed.add(k)
    const s = whole?.get(k) ?? inList.get(k)!
    const run: Slot[] = []
    // every volume in order, with the missing numbers in their places
    const gaps = whole || s.books.length === (inList.get(k)?.books.length ?? 0) ? [...s.missing] : []
    for (const b of s.books) {
      while (gaps.length && b.series_number != null && gaps[0] < b.series_number) run.push({ kind: 'gap', n: gaps.shift()!, series: tag(s) })
      const other = opts.shelfStatus && b.status !== opts.shelfStatus ? b.status : undefined
      run.push({ kind: 'book', book: b, series: tag(s), other })
    }
    for (const n of gaps) run.push({ kind: 'gap', n, series: tag(s) })
    run.forEach((r, i) => { r.series!.first = i === 0; r.series!.last = i === run.length - 1 })
    out.push(...run)
  }
  return out
}
const tag = (s: Series): SlotSeries => ({ key: s.key, name: s.name, first: false, last: false })

// ---------- suggestions when adding a book ----------

export interface SeriesGuess { name: string; number: number | null; why: string }

/** Patterns in a title: "Livro 2", "Vol. 3", "#2", "(Série Tal, 2)", "Tal - Livro 2". */
export function guessFromTitle(title: string): SeriesGuess | null {
  const t = title.trim()
  let m = t.match(/\(([^()]+?)[,;#]\s*(?:livro|vol(?:ume)?\.?|book|n[ºo°.]?)?\s*(\d+(?:[.,]\d+)?)\)\s*$/i)
  if (m) return { name: m[1].trim(), number: parseNum(m[2]), why: 'Pelo título' }
  m = t.match(/^(.+?)\s*[-–—:]\s*(?:livro|vol(?:ume)?\.?|book|parte)\s*(\d+(?:[.,]\d+)?)\b/i)
  if (m) return { name: m[1].trim(), number: parseNum(m[2]), why: 'Pelo título' }
  return null
}

/** "Throne of Glass ; 4", "Série Tal, #2" → name and number (Open Library writes series like this). */
export function parseSeriesText(v: string): { name: string; number: number | null } | null {
  const m = v.match(/^(.*?)(?:\s*[;,#(]\s*(?:livro|vol(?:ume)?\.?|book|n[ºo°.]?)?\s*#?(\d+(?:[.,]\d+)?)\)?)?\s*$/i)
  const name = (m?.[1] ?? v).replace(/^(s[ée]rie|series|cole[cç][aã]o)\s*:?\s*/i, '').replace(/[\s,;:-]+$/, '').trim()
  if (!name) return null
  return { name, number: m?.[2] ? parseNum(m[2]) : null }
}

const firstAuthor = (a: string | null | undefined) => seriesKey((a ?? '').split(',')[0])

/** The reader's own shelf: a series by the same author. */
export function guessFromShelf(book: { title: string; authors?: string | null }, books: Book[]): SeriesGuess | null {
  const au = firstAuthor(book.authors)
  if (!au) return null
  const mine = [...seriesOf(books).values()].filter((s) => s.books.some((b) => firstAuthor(b.authors) === au))
  if (mine.length !== 1) return null
  const s = mine[0]
  const n = s.missing[0] ?? null
  return { name: s.name, number: n, why: `Mesmo autor de ${s.name}, que já está na sua estante` }
}

// ---------- rows: series first, whole, the rest of a row filled with other books ----------

/** One row of a shelf: loose books and runs of a series (a run carries its name; `cont` when it goes on from the row above). */
export type RowItem = { kind: 'one'; slot: Slot } | { kind: 'run'; slots: Slot[]; key: string; name: string; cont: boolean }

/** A series of up to this many places never breaks from one row to the next. */
const KEEP_WHOLE = 5
/** The narrowest a run may be, so its name plate can be read. */
export const RUN_MIN = 64

const hashOf = (s: string) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7)

/**
 * Lays a shelf out in rows `width` wide. The series come first, in alphabetical order, each whole on one row.
 * A series of more than five places starts a row and goes on in the next. What is left of a row takes the first
 * later series that fits it whole; when none does, other books of the shelf, picked in a fixed shuffled order
 * (the same until the shelf changes). After the series, the other books follow in the shelf's own order.
 */
export function packRows(slots: Slot[], opts: { width: number; gap: number; widthOf: (s: Slot) => number; salt: string; ordered?: boolean }): RowItem[][] {
  const { width, gap, widthOf } = opts
  if (opts.ordered) return packInOrder(slots, opts)
  // split the shelf into runs of a series and loose books
  const runs: { key: string; name: string; slots: Slot[] }[] = []
  const loose: Slot[] = []
  for (const s of slots) {
    const ser = s.series
    if (!ser) { loose.push(s); continue }
    const last = runs[runs.length - 1]
    if (last && last.key === ser.key && !ser.first) last.slots.push(s)
    else runs.push({ key: ser.key, name: ser.name, slots: [s] })
  }
  if (!runs.length) return [loose.map((slot) => ({ kind: 'one', slot }))]
  runs.sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'))

  const span = (l: Slot[]) => Math.max(RUN_MIN, l.reduce((t, s) => t + widthOf(s), 0) + Math.max(0, l.length - 1) * gap)
  const rows: RowItem[][] = []
  let row: RowItem[] = []
  let used = 0
  const room = () => width - used - (row.length ? gap : 0)
  const add = (item: RowItem, w: number) => { used += (row.length ? gap : 0) + w; row.push(item) }
  const close = () => { if (row.length) rows.push(row); row = []; used = 0 }
  const id = (s: Slot) => (s.kind === 'book' ? s.book.id : `gap${s.n}`)
  // the books that may fill the end of a row, in an order that stays put while the shelf stays the same
  const fillers = [...loose].sort((a, b) => hashOf(opts.salt + id(a)) - hashOf(opts.salt + id(b)))
  const taken = new Set<Slot>()
  const fill = () => {
    for (const s of fillers) {
      if (taken.has(s)) continue
      const w = widthOf(s)
      if (w <= room()) { add({ kind: 'one', slot: s }, w); taken.add(s) }
    }
  }

  // a big series (more than five places, or wider than a row) always starts a row and goes on in the next ones
  const big = (l: Slot[]) => l.length > KEEP_WHOLE || span(l) > width
  type Piece = { key: string; name: string; slots: Slot[]; cont: boolean }
  const queue: Piece[] = runs.map((r) => ({ ...r, cont: false }))
  while (queue.length) {
    if (!row.length) {
      // a new row: the next series in order, as much of it as fits
      const p = queue.shift()!
      let k = 0
      while (k < p.slots.length && span(p.slots.slice(0, k + 1)) <= room()) k++
      k = Math.max(k, 1)
      add({ kind: 'run', slots: p.slots.slice(0, k), key: p.key, name: p.name, cont: p.cont }, span(p.slots.slice(0, k)))
      if (k < p.slots.length) { queue.unshift({ ...p, slots: p.slots.slice(k), cont: true }); close() }
      continue
    }
    // the rest of the row: the first series, in order, that fits whole; only then other books
    const i = queue.findIndex((p) => !p.cont && !big(p.slots) && span(p.slots) <= room())
    if (i >= 0) {
      const [p] = queue.splice(i, 1)
      add({ kind: 'run', slots: p.slots, key: p.key, name: p.name, cont: false }, span(p.slots))
      continue
    }
    fill()
    close()
  }
  // the other books, in the shelf's order
  for (const s of loose) {
    if (taken.has(s)) continue
    const w = widthOf(s)
    if (row.length && w > room()) close()
    add({ kind: 'one', slot: s }, w)
  }
  close()
  return rows
}

/** Splits a shelf into its series runs and loose books, in the order they stand. */
function unitsOf(slots: Slot[]) {
  const out: ({ kind: 'one'; slot: Slot } | { kind: 'run'; key: string; name: string; slots: Slot[] })[] = []
  for (const s of slots) {
    const last = out[out.length - 1]
    if (s.series && last?.kind === 'run' && last.key === s.series.key && !s.series.first) last.slots.push(s)
    else out.push(s.series ? { kind: 'run', key: s.series.key, name: s.series.name, slots: [s] } : { kind: 'one', slot: s })
  }
  return out
}

/**
 * The reader's own order ("Minha ordem"): everything stands where they put it. A series still never breaks
 * (unless it has more than five places); when it does not fit the end of a row it goes down whole, and that
 * space takes the next loose books, further along, that fit it.
 */
function packInOrder(slots: Slot[], opts: { width: number; gap: number; widthOf: (s: Slot) => number }): RowItem[][] {
  const { width, gap, widthOf } = opts
  const span = (l: Slot[]) => Math.max(RUN_MIN, l.reduce((t, s) => t + widthOf(s), 0) + Math.max(0, l.length - 1) * gap)
  const left = unitsOf(slots)
  const rows: RowItem[][] = []
  let row: RowItem[] = []
  let used = 0
  const room = () => width - used - (row.length ? gap : 0)
  const add = (item: RowItem, w: number) => { used += (row.length ? gap : 0) + w; row.push(item) }
  const close = () => { if (row.length) rows.push(row); row = []; used = 0 }
  let cont = false
  while (left.length) {
    const u = left[0]
    if (u.kind === 'one') {
      const w = widthOf(u.slot)
      if (row.length && w > room()) close()
      add({ kind: 'one', slot: u.slot }, w)
      left.shift()
      continue
    }
    if (span(u.slots) <= room()) { add({ kind: 'run', slots: u.slots, key: u.key, name: u.name, cont }, span(u.slots)); left.shift(); cont = false; continue }
    if (row.length) {
      // the series goes down whole: the end of this row takes loose books further on that fit
      for (let i = 1; i < left.length; i++) {
        const v = left[i]
        if (v.kind === 'one' && widthOf(v.slot) <= room()) { add({ kind: 'one', slot: v.slot }, widthOf(v.slot)); left.splice(i, 1); i-- }
      }
      close()
      continue
    }
    // wider than a whole row: as many volumes as fit, the rest on the next row
    let k = 0
    while (k < u.slots.length && span(u.slots.slice(0, k + 1)) <= room()) k++
    k = Math.max(k, 1)
    add({ kind: 'run', slots: u.slots.slice(0, k), key: u.key, name: u.name, cont }, span(u.slots.slice(0, k)))
    left[0] = { ...u, slots: u.slots.slice(k) }
    cont = true
    close()
  }
  close()
  return rows
}
