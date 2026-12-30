export type Status = 'quero_comprar' | 'quero_ler' | 'lendo' | 'lido' | 'abandonado'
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
  /** On a copy that came from a loan between accounts: which loan it came from. */
  loan_id?: string | null
  /** Where the cover came from, before the app kept its own copy. */
  cover_original?: string | null
  /** Size of the kept cover, without borders (to spot small ones). */
  cover_w?: number | null
  cover_h?: number | null
  /** Last time keeping a copy of the cover failed. */
  cover_fail_at?: string | null
  /** The series or saga the book belongs to, its number in it (0.5 for a prelude) and how many volumes it has. */
  series_name?: string | null
  series_number?: number | null
  series_total?: number | null
  /** Chosen as one of the favourites of the year it was finished in (1 to 3: its place in the yearbook). */
  favorite_rank?: number | null
  /** A book still to buy: the price you saw, when, and where to buy it. */
  wish_price?: number | null
  wish_price_at?: string | null
  wish_store?: string | null
  created_at: string
  updated_at: string
}

export type BookInput = Omit<Book, 'id' | 'user_id' | 'created_at' | 'updated_at' | 'loan_id'>

export type LoanKind = 'email' | 'link' | 'nome'
export type LoanStatus = 'convite' | 'ativo' | 'devolvendo' | 'devolvido' | 'recusado' | 'cancelado'

/** A loan: the link between the owner's book and the borrower's copy (or just a name). */
export interface Loan {
  id: string
  owner_id: string
  owner_book_id: string | null
  borrower_id: string | null
  borrower_book_id: string | null
  kind: LoanKind
  status: LoanStatus
  token: string | null
  share_progress: boolean
  owner_name: string | null
  borrower_name: string | null
  book_title: string
  book_authors: string | null
  book_cover: string | null
  created_at: string
  accepted_at: string | null
  returned_at: string | null
  closed_at: string | null
  expires_at: string | null
}

/** How far the borrower is, when they let the owner see it. */
export interface LoanProgress {
  loan_id: string
  status: Status
  current_page: number
  pages: number | null
  start_date: string | null
  end_date: string | null
}

export interface Profile {
  id: string
  display_name: string | null
  findable: boolean
  /** The daily reading reminder: on, at what time (HH:MM:SS), on which weekdays (0 = Sunday), and in which time zone. */
  reminder_on?: boolean
  reminder_time?: string
  reminder_days?: number[]
  reminder_skip_read?: boolean
  reminder_tz?: string
  /** Day the last reminder went out (set by the server; cleared when the time changes). */
  reminder_last?: string | null
}

export interface LoanInvite {
  id: string
  owner_name: string | null
  book_title: string
  book_authors: string | null
  book_cover: string | null
  pages: number | null
  status: LoanStatus
  expired: boolean
  own: boolean
  accepted_by_me: boolean
  borrower_book_id: string | null
}

export const OPEN_LOAN: LoanStatus[] = ['convite', 'ativo', 'devolvendo']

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
  quero_comprar: 'Quero comprar',
  lido: 'Lido',
  abandonado: 'Abandonado',
}

export const STATUS_ORDER: Status[] = ['lendo', 'quero_ler', 'quero_comprar', 'lido', 'abandonado']

/** Books you have in hand: everything but the ones still to buy. */
export const owned = (b: { status: Status }) => b.status !== 'quero_comprar'

export const money = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })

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
