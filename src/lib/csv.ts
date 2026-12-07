import { numLabel, parseNum } from './series'
import { emptyBook, FORMAT_LABEL, STATUS_LABEL, type Book, type BookInput, type Format, type Status } from './types'

const HEADERS = [
  'Título', 'Autores', 'ISBN', 'Status', 'Formato', 'Páginas', 'Página atual', 'Nota',
  'Início', 'Término', 'Categorias', 'Editora', 'Ano', 'Onde comprei', 'Emprestado para', 'Capa', 'Sinopse',
  'Série', 'Nº na série', 'Volumes da série', 'Preço', 'Onde comprar',
]

function cell(v: unknown): string {
  const s = v == null ? '' : String(v)
  return /[;"\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

export function booksToCsv(books: Book[]): string {
  const rows = books.map((b) => [
    b.title, b.authors, b.isbn, STATUS_LABEL[b.status], FORMAT_LABEL[b.format], b.pages, b.current_page, b.rating,
    b.start_date, b.end_date, b.categories.join(', '), b.publisher, b.published_year, b.purchase_place, b.loaned_to,
    b.cover_url, b.synopsis,
    b.series_name, numLabel(b.series_number), b.series_total,
    b.wish_price != null ? String(b.wish_price).replace('.', ',') : '', b.wish_store,
  ].map(cell).join(';'))
  return '﻿' + [HEADERS.join(';'), ...rows].join('\r\n')
}

export function parseCsv(text: string): string[][] {
  const src = text.replace(/^﻿/, '')
  const firstLine = src.slice(0, src.indexOf('\n') === -1 ? undefined : src.indexOf('\n'))
  const delim = (firstLine.match(/;/g)?.length ?? 0) > (firstLine.match(/,/g)?.length ?? 0) ? ';' : ','
  const rows: string[][] = []
  let row: string[] = []
  let field = ''
  let quoted = false
  for (let i = 0; i < src.length; i++) {
    const ch = src[i]
    if (quoted) {
      if (ch === '"') {
        if (src[i + 1] === '"') { field += '"'; i++ } else quoted = false
      } else field += ch
    } else if (ch === '"') quoted = true
    else if (ch === delim) { row.push(field); field = '' }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && src[i + 1] === '\n') i++
      row.push(field); field = ''
      if (row.some((c) => c.trim())) rows.push(row)
      row = []
    } else field += ch
  }
  row.push(field)
  if (row.some((c) => c.trim())) rows.push(row)
  return rows
}

const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim()

const COLUMN_ALIASES: Record<string, string[]> = {
  title: ['titulo', 'title', 'livro', 'nome'],
  authors: ['autores', 'autor', 'author', 'autor(es)'],
  isbn: ['isbn13', 'isbn', 'isbn 13'],
  status: ['status', 'exclusive shelf', 'situacao', 'estante'],
  format: ['formato', 'binding', 'format'],
  pages: ['paginas', 'number of pages', 'pages', 'num. paginas'],
  current_page: ['pagina atual'],
  rating: ['nota', 'my rating', 'rating', 'avaliacao'],
  start_date: ['inicio', 'data de inicio', 'date started'],
  end_date: ['termino', 'data de termino', 'date read', 'fim', 'lido em'],
  categories: ['categorias', 'categoria', 'genero', 'generos'],
  publisher: ['editora', 'publisher'],
  published_year: ['ano', 'year published', 'original publication year', 'ano de publicacao'],
  purchase_place: ['onde comprei', 'loja'],
  loaned_to: ['emprestado para'],
  cover_url: ['capa', 'cover'],
  synopsis: ['sinopse', 'descricao', 'description'],
  series_name: ['serie', 'saga', 'series', 'colecao'],
  series_number: ['no na serie', 'nº na serie', 'numero na serie', 'volume', 'series number', 'vol.'],
  series_total: ['volumes da serie', 'total de volumes'],
  wish_price: ['preco', 'price'],
  wish_store: ['onde comprar'],
}

function mapStatus(raw: string): Status {
  const v = norm(raw)
  if (['lido', 'read', 'lidos'].includes(v)) return 'lido'
  if (['lendo', 'currently-reading', 'currently reading'].includes(v)) return 'lendo'
  if (['abandonado', 'abandonei', 'did-not-finish', 'dnf'].includes(v)) return 'abandonado'
  if (['quero comprar', 'lista de desejos', 'wishlist', 'comprar'].includes(v)) return 'quero_comprar'
  return 'quero_ler'
}

function mapFormat(raw: string): Format {
  const v = norm(raw)
  if (v.includes('kindle') || v.includes('ebook') || v.includes('e-book') || v.includes('digital')) return 'ebook'
  if (v.includes('audio')) return 'audiolivro'
  return 'fisico'
}

function mapDate(raw: string): string | null {
  const v = raw.trim()
  let m = v.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/)
  if (m) return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`
  m = v.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/)
  if (m) return `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`
  return null
}

const cleanIsbn = (raw: string) => raw.replace(/[^0-9Xx]/g, '')

export interface ImportResult {
  books: BookInput[]
  skipped: number
}

export function csvToBooks(text: string): ImportResult {
  const rows = parseCsv(text)
  if (rows.length < 2) return { books: [], skipped: 0 }
  const header = rows[0].map(norm)
  const col: Partial<Record<keyof typeof COLUMN_ALIASES, number>> = {}
  for (const [key, aliases] of Object.entries(COLUMN_ALIASES)) {
    for (const alias of aliases) {
      const idx = header.indexOf(alias)
      if (idx !== -1) { col[key as keyof typeof COLUMN_ALIASES] = idx; break }
    }
  }
  if (col.title === undefined) throw new Error('A planilha precisa de uma coluna "Título" (ou "Title").')
  const isbnFallback = header.indexOf('isbn')
  const get = (row: string[], key: keyof typeof COLUMN_ALIASES) => {
    const i = col[key]
    return i === undefined ? '' : (row[i] ?? '').trim()
  }
  const books: BookInput[] = []
  let skipped = 0
  for (const row of rows.slice(1)) {
    const title = get(row, 'title')
    if (!title) { skipped++; continue }
    const status = col.status === undefined ? 'quero_ler' : mapStatus(get(row, 'status'))
    const pages = parseInt(get(row, 'pages'), 10)
    const rating = parseInt(get(row, 'rating'), 10)
    let isbn = cleanIsbn(get(row, 'isbn'))
    if (!isbn && isbnFallback !== -1) isbn = cleanIsbn(row[isbnFallback] ?? '')
    const end = mapDate(get(row, 'end_date'))
    const current = parseInt(get(row, 'current_page'), 10)
    books.push({
      ...emptyBook(),
      title,
      authors: get(row, 'authors'),
      isbn,
      status,
      format: col.format === undefined ? 'fisico' : mapFormat(get(row, 'format')),
      pages: Number.isFinite(pages) && pages > 0 ? pages : null,
      current_page: Number.isFinite(current) && current > 0 ? current : status === 'lido' && Number.isFinite(pages) ? pages : 0,
      rating: Number.isFinite(rating) && rating > 0 ? Math.min(5, rating) : null,
      start_date: mapDate(get(row, 'start_date')),
      end_date: end,
      categories: get(row, 'categories').split(/[,|]/).map((c) => c.trim()).filter(Boolean),
      publisher: get(row, 'publisher'),
      published_year: get(row, 'published_year').slice(0, 4),
      purchase_place: get(row, 'purchase_place'),
      loaned_to: get(row, 'loaned_to') || null,
      cover_url: get(row, 'cover_url'),
      synopsis: get(row, 'synopsis'),
      ...(get(row, 'series_name') ? {
        series_name: get(row, 'series_name'),
        series_number: parseNum(get(row, 'series_number')),
        series_total: parseInt(get(row, 'series_total'), 10) > 0 ? Math.min(500, parseInt(get(row, 'series_total'), 10)) : null,
      } : {}),
      ...(status === 'quero_comprar' ? {
        wish_price: Number(get(row, 'wish_price').replace(/[^\d,.]/g, '').replace(',', '.')) || null,
        wish_store: get(row, 'wish_store') || null,
      } : {}),
    })
  }
  return { books, skipped }
}

export function downloadText(filename: string, text: string, mime = 'text/csv;charset=utf-8') {
  const url = URL.createObjectURL(new Blob([text], { type: mime }))
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
