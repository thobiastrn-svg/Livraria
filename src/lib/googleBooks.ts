import { parseSeriesText } from './series'
import { cleanCoverUrl } from './covers'
export interface FoundBook {
  key: string
  title: string
  authors: string
  isbn: string
  cover_url: string
  synopsis: string
  categories: string[]
  pages: number | null
  publisher: string
  published_year: string
}

interface VolumeInfo {
  title?: string
  subtitle?: string
  authors?: string[]
  publisher?: string
  publishedDate?: string
  description?: string
  industryIdentifiers?: { type: string; identifier: string }[]
  pageCount?: number
  categories?: string[]
  imageLinks?: { smallThumbnail?: string; thumbnail?: string }
}

const CATEGORY_PT: Record<string, string> = {
  'fiction': 'Ficção',
  'juvenile fiction': 'Infantojuvenil',
  'juvenile nonfiction': 'Infantojuvenil',
  'young adult fiction': 'Jovem adulto',
  'biography & autobiography': 'Biografia',
  'history': 'História',
  'science': 'Ciência',
  'philosophy': 'Filosofia',
  'business & economics': 'Negócios',
  'self-help': 'Autoajuda',
  'religion': 'Religião',
  'poetry': 'Poesia',
  'psychology': 'Psicologia',
  'literary criticism': 'Crítica literária',
  'cooking': 'Culinária',
  'comics & graphic novels': 'Quadrinhos',
  'social science': 'Ciências sociais',
  'political science': 'Política',
  'art': 'Arte',
  'education': 'Educação',
  'health & fitness': 'Saúde',
  'travel': 'Viagem',
  'computers': 'Tecnologia',
  'technology & engineering': 'Tecnologia',
  'drama': 'Teatro',
  'literary collections': 'Coletâneas',
  'family & relationships': 'Família e relacionamentos',
  'body, mind & spirit': 'Espiritualidade',
  'music': 'Música',
  'nature': 'Natureza',
  'true crime': 'Crime real',
  'law': 'Direito',
  'medical': 'Medicina',
  'mathematics': 'Matemática',
  'language arts & disciplines': 'Linguagem',
  'foreign language study': 'Idiomas',
  'sports & recreation': 'Esportes',
  'humor': 'Humor',
  'performing arts': 'Artes cênicas',
  'design': 'Design',
  'architecture': 'Arquitetura',
  'photography': 'Fotografia',
  'reference': 'Referência',
  'science fiction': 'Ficção científica',
  'fantasy': 'Fantasia',
  'romance': 'Romance',
  'mystery & detective': 'Mistério',
  'thrillers': 'Suspense',
  'horror': 'Terror',
  'classics': 'Clássico',
  'dystopian': 'Distopia',
}

export function translateCategory(raw: string): string {
  const parts = raw.split('/').map((p) => p.trim()).filter((p) => p && p.toLowerCase() !== 'general')
  const pick = parts[parts.length - 1] ?? raw
  return CATEGORY_PT[pick.toLowerCase()] ?? CATEGORY_PT[parts[0]?.toLowerCase() ?? ''] ?? pick
}

function plainText(html: string): string {
  if (!/[<&]/.test(html)) return html
  const doc = new DOMParser().parseFromString(html.replace(/<br\s*\/?>/gi, '\n').replace(/<\/p>/gi, '\n\n'), 'text/html')
  return (doc.body.textContent ?? '').replace(/\n{3,}/g, '\n\n').trim()
}

function bestCover(links?: VolumeInfo['imageLinks']): string {
  return cleanCoverUrl(links?.thumbnail ?? links?.smallThumbnail ?? '') ?? ''
}

function toFound(id: string, v: VolumeInfo): FoundBook {
  const ids = v.industryIdentifiers ?? []
  const isbn = ids.find((i) => i.type === 'ISBN_13')?.identifier ?? ids.find((i) => i.type === 'ISBN_10')?.identifier ?? ''
  const title = v.subtitle && v.title && v.title.length < 40 ? `${v.title}: ${v.subtitle}` : v.title ?? 'Sem título'
  return {
    key: id,
    title,
    authors: (v.authors ?? []).join(', '),
    isbn,
    cover_url: bestCover(v.imageLinks),
    synopsis: plainText(v.description ?? ''),
    categories: [...new Set((v.categories ?? []).map(translateCategory))],
    pages: v.pageCount ?? null,
    publisher: v.publisher ?? '',
    published_year: (v.publishedDate ?? '').slice(0, 4),
  }
}

export function looksLikeIsbn(q: string): boolean {
  const digits = q.replace(/[-\s]/g, '')
  return /^(97[89])?\d{9}[\dXx]$/.test(digits)
}

export class RateLimitError extends Error {
  constructor() {
    super('Muitas buscas seguidas. Espere um minuto e tente de novo.')
    this.name = 'RateLimitError'
  }
}

const GOOGLE_KEY = (import.meta.env.VITE_GOOGLE_BOOKS_KEY as string | undefined) ?? ''
/** After Google refuses (429), go straight to Open Library for a while instead of hammering it. */
let googleBlockedUntil = 0

async function googleSearch(term: string, signal?: AbortSignal, lang?: string): Promise<FoundBook[]> {
  if (Date.now() < googleBlockedUntil) throw new RateLimitError()
  const url =
    `https://www.googleapis.com/books/v1/volumes?q=${encodeURIComponent(term)}&maxResults=20&printType=books` +
    (lang ? `&langRestrict=${lang}` : '') +
    (GOOGLE_KEY ? `&key=${GOOGLE_KEY}` : '')
  const res = await fetch(url, { signal })
  if (res.status === 429 || res.status === 403) {
    googleBlockedUntil = Date.now() + 5 * 60_000
    throw new RateLimitError()
  }
  if (!res.ok) throw new Error('A busca de livros não respondeu. Tente de novo.')
  const data = (await res.json()) as { items?: { id: string; volumeInfo: VolumeInfo }[] }
  return (data.items ?? []).map((i) => toFound(i.id, i.volumeInfo))
}

// ---------------------------------------------------------------------------
// Open Library: open catalogue, no key needed. Used when Google refuses.
// ---------------------------------------------------------------------------
interface OLDoc {
  key: string
  title?: string
  subtitle?: string
  author_name?: string[]
  isbn?: string[]
  cover_i?: number
  number_of_pages_median?: number
  publisher?: string[]
  first_publish_year?: number
  language?: string[]
  subject?: string[]
}

const OL_FIELDS = 'key,title,subtitle,author_name,isbn,cover_i,number_of_pages_median,publisher,first_publish_year,language,subject'

function olToFound(d: OLDoc): FoundBook {
  const isbn = d.isbn?.find((i) => i.length === 13 && /^97[89]65|^97[89]85/.test(i)) ?? d.isbn?.find((i) => i.length === 13) ?? d.isbn?.[0] ?? ''
  const cats = (d.subject ?? []).map(translateCategory).filter((c) => /^[A-ZÁÉÍÓÚÂÊÔÃÕÇ]/.test(c) && c.length < 30)
  return {
    key: 'ol:' + d.key,
    title: d.subtitle && d.title && d.title.length < 40 ? `${d.title}: ${d.subtitle}` : d.title ?? 'Sem título',
    authors: (d.author_name ?? []).slice(0, 3).join(', '),
    isbn,
    cover_url: d.cover_i ? `https://covers.openlibrary.org/b/id/${d.cover_i}-L.jpg` : '',
    synopsis: '',
    categories: [...new Set(cats)].slice(0, 3),
    pages: d.number_of_pages_median ?? null,
    publisher: d.publisher?.[0] ?? '',
    published_year: d.first_publish_year ? String(d.first_publish_year) : '',
  }
}

async function olSearch(params: Record<string, string>, signal?: AbortSignal): Promise<FoundBook[]> {
  const qs = new URLSearchParams({ ...params, fields: OL_FIELDS, limit: '20' })
  const res = await fetch(`https://openlibrary.org/search.json?${qs}`, { signal })
  if (!res.ok) throw new Error('A busca de livros não respondeu. Tente de novo.')
  const data = (await res.json()) as { docs?: OLDoc[] }
  const docs = data.docs ?? []
  // Portuguese editions with a cover first
  const score = (d: OLDoc) => (d.language?.includes('por') ? 2 : 0) + (d.cover_i ? 1 : 0)
  return docs.sort((a, b) => score(b) - score(a)).map(olToFound)
}

async function olSynopsis(found: FoundBook): Promise<string> {
  if (!found.key.startsWith('ol:/works/')) return ''
  try {
    const res = await fetch(`https://openlibrary.org${found.key.slice(3)}.json`)
    if (!res.ok) return ''
    const w = (await res.json()) as { description?: string | { value?: string } }
    const d = typeof w.description === 'string' ? w.description : w.description?.value ?? ''
    return d.replace(/\r/g, '').split(/\n-{3,}|\(\[source\]/)[0].trim()
  } catch {
    return ''
  }
}

// ---------------------------------------------------------------------------
// BrasilAPI: free public lookup of Brazilian ISBNs (it asks the Brazilian book
// databases, where Google and Open Library often have nothing).
// ---------------------------------------------------------------------------
interface BrasilIsbn {
  isbn?: string
  title?: string
  subtitle?: string | null
  authors?: string[]
  publisher?: string | null
  synopsis?: string | null
  year?: number | null
  page_count?: number | null
  subjects?: string[]
  cover_url?: string | null
}

async function brasilApiIsbn(isbn: string, signal?: AbortSignal): Promise<FoundBook[]> {
  const res = await fetch(`https://brasilapi.com.br/api/isbn/v1/${isbn}`, { signal })
  if (res.status === 404 || res.status === 400) return []
  if (!res.ok) throw new Error('A busca de livros não respondeu. Tente de novo.')
  const d = (await res.json()) as BrasilIsbn
  if (!d.title) return []
  const title = d.subtitle && d.title.length < 40 ? `${d.title}: ${d.subtitle}` : d.title
  return [{
    key: 'br:' + (d.isbn ?? isbn),
    title,
    authors: (d.authors ?? []).join(', '),
    isbn: d.isbn ?? isbn,
    cover_url: d.cover_url ?? '',
    synopsis: plainText(d.synopsis ?? ''),
    categories: [...new Set((d.subjects ?? []).map(translateCategory))].slice(0, 3),
    pages: d.page_count ?? null,
    publisher: d.publisher ?? '',
    published_year: d.year ? String(d.year) : '',
  }]
}

/** An ISBN asks every source in turn until one knows the book: Google, Open Library, then the Brazilian databases. */
async function searchIsbn(isbn: string, signal?: AbortSignal): Promise<FoundBook[]> {
  const sources = [
    () => googleSearch(`isbn:${isbn}`, signal),
    () => olSearch({ isbn }, signal),
    () => brasilApiIsbn(isbn, signal),
  ]
  let failure: unknown = null
  for (const source of sources) {
    try {
      const found = await source()
      if (found.length) {
        // no cover in the result: Open Library may still have one for this ISBN (the cover falls back to a drawn one if not)
        return found.map((f) => ({
          ...f,
          isbn: f.isbn || isbn,
          cover_url: f.cover_url || `https://covers.openlibrary.org/b/isbn/${isbn}-L.jpg?default=false`,
        }))
      }
    } catch (e) {
      if ((e as Error).name === 'AbortError') throw e
      failure = e
    }
  }
  if (failure && !(failure instanceof RateLimitError)) throw failure
  return []
}

export async function searchBooks(query: string, signal?: AbortSignal, lang?: string): Promise<FoundBook[]> {
  const q = query.trim()
  if (!q) return []
  if (looksLikeIsbn(q)) return searchIsbn(q.replace(/[-\s]/g, '').toUpperCase(), signal)
  try {
    return await googleSearch(q, signal, lang)
  } catch (e) {
    if ((e as Error).name === 'AbortError') throw e
    return olSearch({ q: q.replace(/\b(intitle|inauthor):/g, ' ') }, signal)
  }
}
/** Looks a book up by ISBN. With expectedTitle, a result whose title does not match is ignored (protects against typos in the ISBN). */
export async function findByIsbn(isbn: string, expectedTitle?: string): Promise<FoundBook | null> {
  const results = await searchBooks(isbn)
  const found = results.find((r) => !expectedTitle || titleMatches(r.title, expectedTitle)) ?? null
  if (found && !found.synopsis) found.synopsis = await olSynopsis(found)
  return found
}

const fold = (s: string) =>
  s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim()

const STOP = new Set(['o', 'a', 'os', 'as', 'de', 'do', 'da', 'dos', 'das', 'e', 'um', 'uma', 'the', 'of', 'and', 'em', 'no', 'na', 'para'])

function titleMatches(candidate: string, wanted: string): boolean {
  const c = fold(candidate)
  const w = fold(wanted)
  if (!c || !w) return false
  if (c === w || c.startsWith(w) || w.startsWith(c)) return true
  const words = w.split(' ').filter((x) => x.length > 1 && !STOP.has(x))
  if (!words.length) return false
  const cw = new Set(c.split(' '))
  return words.filter((x) => cw.has(x)).length / words.length >= 0.75
}

function authorMatches(candidate: string, wanted: string): boolean {
  if (!wanted.trim()) return true
  const c = fold(candidate)
  return fold(wanted).split(' ').filter((x) => x.length > 2).some((x) => c.includes(x))
}

/** Finds the edition that really matches title (and author, when known), preferring Portuguese editions with a cover. */
export async function findBestMatch(title: string, authors: string | null): Promise<FoundBook | null> {
  const author = (authors ?? '').split(',')[0].trim()
  const surname = author.split(/\s+/).pop() ?? ''
  const pick = (results: FoundBook[]) => {
    const good = results.filter((r) => titleMatches(r.title, title) && authorMatches(r.authors, author))
    return good.find((r) => r.cover_url && r.synopsis) ?? good.find((r) => r.cover_url) ?? good[0] ?? null
  }
  const google: [string, string | undefined][] = [
    [`intitle:${title}${surname ? ` inauthor:${surname}` : ''}`, 'pt'],
    [`intitle:${title}${surname ? ` inauthor:${surname}` : ''}`, undefined],
  ]
  try {
    for (const [q, lang] of google) {
      const hit = pick(await googleSearch(q, undefined, lang))
      if (hit) return hit
    }
    return null
  } catch (e) {
    if (!(e instanceof RateLimitError)) throw e
  }
  // Google refused: try Open Library
  const params: Record<string, string> = { title }
  if (author) params.author = surname || author
  let hit = pick(await olSearch(params))
  if (!hit && author) hit = pick(await olSearch({ q: `${title} ${author}` }))
  if (hit && !hit.synopsis) hit.synopsis = await olSynopsis(hit)
  return hit
}

export interface CoverOption {
  url: string
  source: 'Google Books' | 'Open Library'
  /** The edition: publisher and year, or the language when it is not Portuguese. */
  note: string
}

/** Every cover the sources have for this book, across editions, Brazilian ones first. */
export async function coverCandidates(book: { title: string; authors?: string | null; isbn?: string | null }): Promise<CoverOption[]> {
  const author = (book.authors ?? '').split(',')[0].trim()
  const surname = author.split(/\s+/).pop() ?? ''
  const isbn = (book.isbn ?? '').replace(/[^0-9Xx]/g, '')
  const fits = (r: FoundBook) => titleMatches(r.title, book.title) && authorMatches(r.authors, author)
  const note = (r: FoundBook) => [r.publisher, r.published_year].filter(Boolean).join(', ')
  const jobs: Promise<CoverOption[]>[] = []
  const google = (q: string, lang?: string) => googleSearch(q, undefined, lang)
    .then((rs) => rs.filter((r) => r.cover_url && (q.startsWith('isbn:') || fits(r))).map((r) => ({ url: r.cover_url, source: 'Google Books' as const, note: note(r) })))
  if (isbn.length >= 10) jobs.push(google(`isbn:${isbn}`))
  if (book.title.trim()) {
    jobs.push(google(`intitle:${book.title}${surname ? ` inauthor:${surname}` : ''}`, 'pt'))
    jobs.push(google(`intitle:${book.title}${surname ? ` inauthor:${surname}` : ''}`))
    jobs.push(olSearch(author ? { title: book.title, author } : { title: book.title })
      .then((rs) => rs.filter((r) => r.cover_url && fits(r)).map((r) => ({ url: r.cover_url, source: 'Open Library' as const, note: note(r) }))))
  }
  const found = (await Promise.allSettled(jobs)).flatMap((r) => (r.status === 'fulfilled' ? r.value : []))
  if (isbn.length >= 10) found.unshift({ url: `https://covers.openlibrary.org/b/isbn/${isbn}-L.jpg?default=false`, source: 'Open Library', note: 'mesmo ISBN' })
  const seen = new Set<string>()
  return found.filter((o) => !seen.has(o.url) && seen.add(o.url)).slice(0, 15)
}

/**
 * The series of an edition, when the book sources know it. Open Library keeps it on the edition
 * ("Throne of Glass ; 4"); it is common for books in English and rare for Brazilian editions.
 */
export async function seriesFromSources(isbn: string): Promise<{ name: string; number: number | null } | null> {
  const clean = isbn.replace(/[^0-9Xx]/g, '')
  if (clean.length !== 10 && clean.length !== 13) return null
  try {
    const res = await fetch(`https://openlibrary.org/isbn/${clean}.json`)
    if (!res.ok) return null
    const ed = (await res.json()) as { series?: string[] }
    const first = ed.series?.find((x) => typeof x === 'string' && x.trim())
    return first ? parseSeriesText(first) : null
  } catch {
    return null
  }
}
