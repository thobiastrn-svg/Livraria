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
  const u = links?.thumbnail ?? links?.smallThumbnail ?? ''
  return u.replace(/^http:/, 'https:').replace('&edge=curl', '')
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

export async function searchBooks(query: string, signal?: AbortSignal): Promise<FoundBook[]> {
  const q = query.trim()
  if (!q) return []
  const term = looksLikeIsbn(q) ? `isbn:${q.replace(/[-\s]/g, '')}` : q
  const url = `https://www.googleapis.com/books/v1/volumes?q=${encodeURIComponent(term)}&maxResults=20&printType=books`
  const res = await fetch(url, { signal })
  if (!res.ok) throw new Error(res.status === 429 ? 'Muitas buscas seguidas. Espere um minuto e tente de novo.' : 'A busca de livros não respondeu. Tente de novo.')
  const data = (await res.json()) as { items?: { id: string; volumeInfo: VolumeInfo }[] }
  return (data.items ?? []).map((i) => toFound(i.id, i.volumeInfo))
}

export async function findByIsbn(isbn: string): Promise<FoundBook | null> {
  const results = await searchBooks(isbn)
  return results[0] ?? null
}
