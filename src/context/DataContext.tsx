import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { db } from '../lib/supabase'
import { extractSpineColor } from '../lib/color'
import { today } from '../lib/dates'
import { RateLimitError, findBestMatch, findByIsbn } from '../lib/googleBooks'
import { celebrate } from '../lib/celebrate'
import { bookColors } from '../lib/color'
import type { Book, BookInput, BookShelf, Goal, Note, NoteKind, ReadingDay, ReadingLog, Shelf, Status } from '../lib/types'
import { useAuth } from './AuthContext'
import { useToast } from './ToastContext'

interface DataApi {
  loading: boolean
  loadError: string | null
  books: Book[]
  notes: Note[]
  shelves: Shelf[]
  links: BookShelf[]
  goals: Goal[]
  days: ReadingDay[]
  logs: ReadingLog[]
  reload: (opts?: { silent?: boolean }) => Promise<void>
  addBook: (input: BookInput) => Promise<Book | null>
  updateBook: (id: string, patch: Partial<BookInput>) => Promise<Book | null>
  deleteBook: (id: string) => Promise<boolean>
  /** Moves the bookmark; resolves to the saved book (null if nothing changed or it failed). */
  setProgress: (book: Book, page: number) => Promise<Book | null>
  /** The colophon: marks the book as read with its rating, end date and closing line. */
  closeBook: (book: Book, info: { rating: number | null; end_date: string; colophon: string | null }) => Promise<Book | null>
  changeStatus: (book: Book, status: Status) => Promise<void>
  addNote: (bookId: string, kind: NoteKind, content: string, page: number | null) => Promise<boolean>
  updateNote: (id: string, content: string, page: number | null) => Promise<boolean>
  deleteNote: (id: string) => Promise<void>
  createShelf: (name: string) => Promise<Shelf | null>
  renameShelf: (id: string, name: string) => Promise<void>
  deleteShelf: (id: string) => Promise<void>
  toggleShelf: (bookId: string, shelfId: string) => Promise<void>
  setGoal: (year: number, target: number) => Promise<void>
  saveOrder: (ids: string[]) => Promise<void>
  importBooks: (inputs: BookInput[], onProgress: (done: number) => void) => Promise<Book[]>
  enrichBooks: (books: Book[], onProgress: (done: number) => void) => Promise<number>
}

const DataContext = createContext<DataApi | null>(null)

const PAGE = 1000

async function fetchAll<T>(table: string, order: string, ascending = false): Promise<T[]> {
  const out: T[] = []
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await db().from(table).select('*').order(order, { ascending }).range(from, from + PAGE - 1)
    if (error) throw error
    out.push(...(data as T[]))
    if (!data || data.length < PAGE) return out
  }
}

function clean(input: Partial<BookInput>): Partial<BookInput> {
  const out: Record<string, unknown> = {}
  for (const [k, v] of Object.entries(input)) out[k] = typeof v === 'string' ? (v.trim() === '' ? null : v.trim()) : v
  if ('title' in input) out.title = (input.title ?? '').trim()
  if ('current_page' in input) out.current_page = input.current_page ?? 0
  if ('categories' in input) out.categories = input.categories ?? []
  return out as Partial<BookInput>
}

export function DataProvider({ children }: { children: ReactNode }) {
  const { session } = useAuth()
  const toast = useToast()
  const userId = session?.user.id ?? null
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [books, setBooks] = useState<Book[]>([])
  const [notes, setNotes] = useState<Note[]>([])
  const [shelves, setShelves] = useState<Shelf[]>([])
  const [links, setLinks] = useState<BookShelf[]>([])
  const [goals, setGoals] = useState<Goal[]>([])
  const [days, setDays] = useState<ReadingDay[]>([])
  const [logs, setLogs] = useState<ReadingLog[]>([])

  const fail = useCallback((what: string, e: unknown) => {
    const msg = e && typeof e === 'object' && 'message' in e ? String((e as { message: string }).message) : ''
    toast(/fetch|network/i.test(msg) ? `${what}: sem conexão.` : `${what}. Tente de novo.`)
    console.error(what, e)
  }, [toast])

  const lastLoad = useRef(0)

  const reload = useCallback(async (opts?: { silent?: boolean }) => {
    if (!userId) return
    const silent = opts?.silent ?? false
    lastLoad.current = Date.now()
    if (!silent) {
      setLoading(true)
      setLoadError(null)
    }
    try {
      const [b, n, s, l, g, d, rl] = await Promise.all([
        fetchAll<Book>('books', 'created_at'),
        fetchAll<Note>('notes', 'created_at'),
        fetchAll<Shelf>('shelves', 'name', true),
        fetchAll<BookShelf>('book_shelves', 'book_id', true),
        fetchAll<Goal>('goals', 'year'),
        fetchAll<ReadingDay>('reading_days', 'day'),
        // the diary is optional: an older database without the table still loads
        fetchAll<ReadingLog>('reading_log', 'created_at', true).catch((e) => { console.error(e); return [] as ReadingLog[] }),
      ])
      setBooks(b)
      setNotes(n)
      setShelves(s)
      setLinks(l)
      setGoals(g)
      setDays(d)
      setLogs(rl)
      setLoadError(null)
    } catch (e) {
      if (silent) { console.error(e); return }
      const msg = e && typeof e === 'object' && 'message' in e ? String((e as { message: string }).message) : String(e)
      setLoadError(/relation|does not exist|schema cache/i.test(msg)
        ? 'As tabelas do banco ainda não foram criadas. Rode o script supabase/schema.sql no SQL Editor do Supabase.'
        : 'Não foi possível carregar seus livros. Verifique sua conexão.')
      console.error(e)
    } finally {
      setLoading(false)
    }
  }, [userId])

  useEffect(() => {
    if (userId) reload()
    else {
      setBooks([]); setNotes([]); setShelves([]); setLinks([]); setGoals([]); setDays([]); setLogs([])
    }
  }, [userId, reload])

  // Coming back to the app (switching apps, unlocking the phone) refreshes the data
  useEffect(() => {
    if (!userId) return
    const onVisible = () => {
      if (document.visibilityState === 'visible' && Date.now() - lastLoad.current > 15_000) void reload({ silent: true })
    }
    document.addEventListener('visibilitychange', onVisible)
    window.addEventListener('focus', onVisible)
    return () => {
      document.removeEventListener('visibilitychange', onVisible)
      window.removeEventListener('focus', onVisible)
    }
  }, [userId, reload])

  const replaceBook = (b: Book) => setBooks((prev) => prev.map((x) => (x.id === b.id ? b : x)))

  const fillSpineColor = useCallback(async (b: Book) => {
    if (!b.cover_url) return
    const color = await extractSpineColor(b.cover_url)
    if (!color || color === b.spine_color) return
    const { data } = await db().from('books').update({ spine_color: color }).eq('id', b.id).select().single()
    if (data) replaceBook(data as Book)
  }, [])

  const recordDay = useCallback(async (pages: number) => {
    if (!userId) return
    const d = today()
    const row = { user_id: userId, day: d, pages: (days.find((x) => x.day === d)?.pages ?? 0) + Math.max(0, pages) }
    setDays((prev) => [row, ...prev.filter((x) => x.day !== d)])
    const { error } = await db().from('reading_days').upsert(row, { onConflict: 'user_id,day' })
    if (error) console.error(error)
  }, [userId, days])

  const updateBook = useCallback(async (id: string, patch: Partial<BookInput>) => {
    const before = books.find((b) => b.id === id)
    const { data, error } = await db().from('books').update(clean(patch)).eq('id', id).select().single()
    if (error) { fail('Não foi possível salvar', error); return null }
    const b = data as Book
    replaceBook(b)
    if (b.status === 'lido' && before && before.status !== 'lido') {
      celebrate({ kind: 'close', title: b.title, color: bookColors(b.title, b.spine_color)[0] })
      const year = new Date().getFullYear()
      const target = goals.find((g) => g.year === year)?.target
      if (target && b.end_date?.startsWith(String(year))) {
        const done = books.filter((x) => x.id !== b.id && x.status === 'lido' && x.end_date?.startsWith(String(year))).length + 1
        if (done === target) celebrate({ kind: 'goal', done, goal: target, year })
      }
    }
    if ('cover_url' in patch && b.cover_url && b.cover_url !== before?.cover_url) void fillSpineColor(b)
    return b
  }, [books, goals, fail, fillSpineColor])

  const api = useMemo<DataApi>(() => ({
    loading, loadError, books, notes, shelves, links, goals, days, logs, reload, updateBook,

    async addBook(input) {
      const order = books.reduce((m, b) => Math.max(m, b.shelf_order ?? 0), 0) + 1
      const { data, error } = await db().from('books').insert({ ...clean(input), shelf_order: order }).select().single()
      if (error) { fail('Não foi possível adicionar o livro', error); return null }
      const b = data as Book
      setBooks((prev) => [b, ...prev])
      void fillSpineColor(b)
      return b
    },

    async deleteBook(id) {
      const { error } = await db().from('books').delete().eq('id', id)
      if (error) { fail('Não foi possível excluir', error); return false }
      setBooks((prev) => prev.filter((b) => b.id !== id))
      setNotes((prev) => prev.filter((n) => n.book_id !== id))
      setLinks((prev) => prev.filter((l) => l.book_id !== id))
      setLogs((prev) => prev.filter((l) => l.book_id !== id))
      return true
    },

    async setProgress(book, page) {
      const max = book.pages ?? Number.MAX_SAFE_INTEGER
      const p = Math.max(0, Math.min(max, Math.round(page || 0)))
      if (p === book.current_page) return null
      const patch: Partial<BookInput> = { current_page: p }
      if ((book.status === 'quero_ler' || book.status === 'abandonado') && p > 0) {
        patch.status = 'lendo'
        patch.start_date = book.start_date ?? today()
      }
      if (book.status !== 'lido' && !book.start_date && p > 0) patch.start_date = today()
      const saved = await updateBook(book.id, patch)
      if (!saved) return null
      if (p > book.current_page) {
        if (!book.pages || p < book.pages) celebrate({ kind: 'page', page: p, total: book.pages })
        void recordDay(p - book.current_page)
        const { data, error } = await db().from('reading_log').insert({ book_id: book.id, day: today(), from_page: book.current_page, to_page: p }).select().single()
        if (error) console.error(error)
        else setLogs((prev) => [...prev, data as ReadingLog])
      }
      return saved
    },

    async closeBook(book, info) {
      const patch: Partial<BookInput> = {
        status: 'lido',
        end_date: info.end_date,
        start_date: book.start_date ?? (info.end_date < today() ? info.end_date : today()),
        rating: info.rating,
        colophon: info.colophon?.trim() || null,
      }
      if (book.pages) patch.current_page = book.pages
      const saved = await updateBook(book.id, patch)
      if (saved) {
        if (book.pages && book.pages > book.current_page) void recordDay(0)
        toast('Livro fechado. Mais um na prateleira do ano!')
      }
      return saved
    },

    async changeStatus(book, status) {
      if (status === book.status) return
      const patch: Partial<BookInput> = { status }
      if (status === 'lendo') patch.start_date = book.start_date ?? today()
      if (status === 'lido') {
        patch.end_date = book.end_date ?? today()
        if (book.pages) patch.current_page = book.pages
      }
      const saved = await updateBook(book.id, patch)
      if (saved && status === 'lido') toast('Mais um livro lido!')
    },

    async addNote(bookId, kind, content, page) {
      const { data, error } = await db().from('notes').insert({ book_id: bookId, kind, content: content.trim(), page }).select().single()
      if (error) { fail('Não foi possível salvar a anotação', error); return false }
      setNotes((prev) => [data as Note, ...prev])
      void recordDay(0)
      return true
    },

    async updateNote(id, content, page) {
      const { data, error } = await db().from('notes').update({ content: content.trim(), page }).eq('id', id).select().single()
      if (error) { fail('Não foi possível salvar a anotação', error); return false }
      setNotes((prev) => prev.map((n) => (n.id === id ? (data as Note) : n)))
      return true
    },

    async deleteNote(id) {
      const { error } = await db().from('notes').delete().eq('id', id)
      if (error) return fail('Não foi possível excluir', error)
      setNotes((prev) => prev.filter((n) => n.id !== id))
    },

    async createShelf(name) {
      const { data, error } = await db().from('shelves').insert({ name: name.trim() }).select().single()
      if (error) {
        toast(error.code === '23505' ? 'Já existe uma estante com esse nome.' : 'Não foi possível criar a estante.')
        return null
      }
      const s = data as Shelf
      setShelves((prev) => [...prev, s].sort((a, b) => a.name.localeCompare(b.name)))
      return s
    },

    async renameShelf(id, name) {
      const { data, error } = await db().from('shelves').update({ name: name.trim() }).eq('id', id).select().single()
      if (error) return fail('Não foi possível renomear', error)
      setShelves((prev) => prev.map((s) => (s.id === id ? (data as Shelf) : s)).sort((a, b) => a.name.localeCompare(b.name)))
    },

    async deleteShelf(id) {
      const { error } = await db().from('shelves').delete().eq('id', id)
      if (error) return fail('Não foi possível excluir a estante', error)
      setShelves((prev) => prev.filter((s) => s.id !== id))
      setLinks((prev) => prev.filter((l) => l.shelf_id !== id))
    },

    async toggleShelf(bookId, shelfId) {
      const has = links.some((l) => l.book_id === bookId && l.shelf_id === shelfId)
      if (has) {
        const { error } = await db().from('book_shelves').delete().eq('book_id', bookId).eq('shelf_id', shelfId)
        if (error) return fail('Não foi possível atualizar', error)
        setLinks((prev) => prev.filter((l) => !(l.book_id === bookId && l.shelf_id === shelfId)))
      } else {
        const { data, error } = await db().from('book_shelves').insert({ book_id: bookId, shelf_id: shelfId }).select().single()
        if (error) return fail('Não foi possível atualizar', error)
        setLinks((prev) => [...prev, data as BookShelf])
      }
    },

    async setGoal(year, target) {
      if (!userId) return
      const row = { user_id: userId, year, target }
      const { error } = await db().from('goals').upsert(row, { onConflict: 'user_id,year' })
      if (error) return fail('Não foi possível salvar a meta', error)
      setGoals((prev) => [...prev.filter((g) => g.year !== year), row])
    },

    async saveOrder(ids) {
      const changed = ids.map((id, i) => ({ id, order: i + 1 })).filter(({ id, order }) => books.find((b) => b.id === id)?.shelf_order !== order)
      if (!changed.length) return
      setBooks((prev) => prev.map((b) => {
        const c = changed.find((x) => x.id === b.id)
        return c ? { ...b, shelf_order: c.order } : b
      }))
      const results = await Promise.all(changed.map(({ id, order }) => db().from('books').update({ shelf_order: order }).eq('id', id)))
      const err = results.find((r) => r.error)
      if (err) fail('Não foi possível salvar a ordem', err.error)
    },

    async importBooks(inputs, onProgress) {
      const start = books.reduce((m, b) => Math.max(m, b.shelf_order ?? 0), 0) + 1
      const created: Book[] = []
      for (let i = 0; i < inputs.length; i += 200) {
        const chunk = inputs.slice(i, i + 200).map((b, j) => ({ ...clean(b), shelf_order: start + i + j }))
        const { data, error } = await db().from('books').insert(chunk).select()
        if (error) { fail('A importação parou no meio', error); break }
        created.push(...(data as Book[]))
        onProgress(created.length)
      }
      setBooks((prev) => [...created.slice().reverse(), ...prev])
      return created
    },

    async enrichBooks(list, onProgress) {
      let updated = 0
      for (let i = 0; i < list.length; i++) {
        const b = list[i]
        try {
          const found = (b.isbn ? await findByIsbn(b.isbn, b.title) : null) ?? (await findBestMatch(b.title, b.authors))
          if (found) {
            const patch: Partial<BookInput> = {}
            if (!b.cover_url && found.cover_url) patch.cover_url = found.cover_url
            if (!b.synopsis && found.synopsis) patch.synopsis = found.synopsis
            if (!b.categories.length && found.categories.length) patch.categories = found.categories
            if (!b.pages && found.pages) patch.pages = found.pages
            if (!b.isbn && found.isbn) patch.isbn = found.isbn
            if (!b.publisher && found.publisher) patch.publisher = found.publisher
            if (!b.published_year && found.published_year) patch.published_year = found.published_year
            if (Object.keys(patch).length) {
              const { data } = await db().from('books').update(patch).eq('id', b.id).select().single()
              if (data) {
                replaceBook(data as Book)
                updated++
                void fillSpineColor(data as Book)
              }
            }
          }
        } catch (e) {
          if (e instanceof RateLimitError) throw new RateLimitError()
          console.error(e)
        }
        onProgress(i + 1)
        await new Promise((r) => setTimeout(r, 350))
      }
      return updated
    },
  }), [loading, loadError, books, notes, shelves, links, goals, days, logs, reload, updateBook, fail, fillSpineColor, recordDay, toast, userId])

  return <DataContext.Provider value={api}>{children}</DataContext.Provider>
}

export function useData() {
  const ctx = useContext(DataContext)
  if (!ctx) throw new Error('useData fora do DataProvider')
  return ctx
}
