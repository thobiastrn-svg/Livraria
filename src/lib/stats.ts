import { addDays, daysBetween, monthOf, today, yearOf } from './dates'
import { FORMATS, type Book, type Format, type ReadingDay } from './types'

export function pct(b: Book): number {
  if (!b.pages) return 0
  return Math.min(100, Math.round((b.current_page / b.pages) * 100))
}

export function streak(days: ReadingDay[]): { count: number; activeToday: boolean; last7: boolean[] } {
  const set = new Set(days.map((d) => d.day))
  const t = today()
  const activeToday = set.has(t)
  let cursor = activeToday ? t : addDays(t, -1)
  let count = 0
  while (set.has(cursor)) {
    count++
    cursor = addDays(cursor, -1)
  }
  const last7 = Array.from({ length: 7 }, (_, i) => set.has(addDays(t, i - 6)))
  return { count, activeToday, last7 }
}

export function finishedIn(books: Book[], year: number): Book[] {
  return books.filter((b) => b.status === 'lido' && yearOf(b.end_date) === year)
}

export interface YearStats {
  read: Book[]
  pages: number
  avgDays: number | null
  avgRating: number | null
  byMonth: number[]
  categories: [string, number][]
  formats: [Format, number][]
  authors: [string, number][]
}

function topCounts(values: string[], limit: number): [string, number][] {
  const m = new Map<string, number>()
  for (const v of values) m.set(v, (m.get(v) ?? 0) + 1)
  return [...m.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, limit)
}

export function yearStats(books: Book[], year: number): YearStats {
  const read = finishedIn(books, year)
  const pages = read.reduce((s, b) => s + (b.pages ?? 0), 0)
  const durations = read.filter((b) => b.start_date && b.end_date && b.end_date >= b.start_date).map((b) => daysBetween(b.start_date!, b.end_date!))
  const ratings = read.filter((b) => b.rating).map((b) => b.rating!)
  const byMonth = Array(12).fill(0) as number[]
  for (const b of read) byMonth[monthOf(b.end_date!)]++
  return {
    read,
    pages,
    avgDays: durations.length ? Math.round(durations.reduce((a, b) => a + b, 0) / durations.length) : null,
    avgRating: ratings.length ? ratings.reduce((a, b) => a + b, 0) / ratings.length : null,
    byMonth,
    categories: topCounts(read.flatMap((b) => b.categories), 6),
    formats: FORMATS.map((f) => [f, read.filter((b) => b.format === f).length] as [Format, number]),
    authors: topCounts(read.flatMap((b) => (b.authors ? b.authors.split(',').map((a) => a.trim()).filter(Boolean) : [])), 5),
  }
}

export function surname(authors: string | null): string {
  const first = (authors ?? '').split(',')[0].trim()
  const parts = first.split(/\s+/)
  return parts[parts.length - 1] ?? ''
}
