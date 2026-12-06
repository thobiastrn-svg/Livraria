export type Status = 'quero_ler' | 'lendo' | 'lido' | 'abandonado'
export type Format = 'fisico' | 'ebook' | 'audiolivro'
export type NoteKind = 'nota' | 'citacao'

export interface Book {
  id: string
  user_id: string
  title: string
  authors: string | null
  isbn: string | null
  cover_url: string | null
  synopsis: string | null
  categories: string[]
  status: Status
  format: Format
  rating: number | null
  pages: number | null
  current_page: number
  start_date: string | null
  end_date: string | null
  publisher: string | null
  published_year: string | null
  purchase_place: string | null
  loaned_to: string | null
  loaned_at: string | null
  spine_color: string | null
  shelf_order: number | null
  colophon: string | null
  created_at: string
  updated_at: string
}

export type BookInput = Omit<Book, 'id' | 'user_id' | 'created_at' | 'updated_at'>

export interface Note {
  id: string
  user_id: string
  book_id: string
  kind: NoteKind
  content: string
  page: number | null
  created_at: string
}

export interface Shelf {
  id: string
  user_id: string
  name: string
  created_at: string
}

export interface BookShelf {
  book_id: string
  shelf_id: string
  user_id: string
}

export interface Goal {
  user_id: string
  year: number
  target: number
}

export interface ReadingDay {
  user_id: string
  day: string
  pages: number
}

export interface ReadingLog {
  id: string
  user_id: string
  book_id: string
  day: string
  from_page: number
  to_page: number
  created_at: string
}

export const STATUS_LABEL: Record<Status, string> = {
  lendo: 'Lendo',
  quero_ler: 'Quero ler',
  lido: 'Lido',
  abandonado: 'Abandonado',
}

export const STATUS_ORDER: Status[] = ['lendo', 'quero_ler', 'lido', 'abandonado']

export const FORMAT_LABEL: Record<Format, string> = {
  fisico: 'Físico',
  ebook: 'E-book',
  audiolivro: 'Audiolivro',
}

export const FORMATS: Format[] = ['fisico', 'ebook', 'audiolivro']

export function emptyBook(): BookInput {
  return {
    title: '',
    authors: '',
    isbn: '',
    cover_url: '',
    synopsis: '',
    categories: [],
    status: 'quero_ler',
    format: 'fisico',
    rating: null,
    pages: null,
    current_page: 0,
    start_date: null,
    end_date: null,
    publisher: '',
    published_year: '',
    purchase_place: '',
    loaned_to: null,
    loaned_at: null,
    spine_color: null,
    shelf_order: null,
    colophon: null,
  }
}
