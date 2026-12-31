import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { db } from '../lib/supabase'
import { extractSpineColor } from '../lib/color'
import { toISODate, today } from '../lib/dates'
import { RateLimitError, findBestMatch, findByIsbn } from '../lib/googleBooks'
import { celebrate } from '../lib/celebrate'
import { cleanCoverUrl } from '../lib/covers'
import { isStored, keepCopy } from '../lib/coverStore'
import { bookColors } from '../lib/color'
import type { Book, BookInput, BookShelf, Goal, Loan, LoanInvite, LoanProgress, Note, NoteKind, Profile, ReadingDay, ReadingLog, Shelf, Status } from '../lib/types'
import { useAuth } from './AuthContext'
import { healPush } from '../lib/push'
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
  /** Loans you are part of, on either side. */
  loans: Loan[]
  /** How far your borrowers are (only those who share it). */
  progress: LoanProgress[]
  profile: Profile | null
  saveProfile: (patch: Partial<Omit<Profile, 'id'>>) => Promise<boolean>
  /** Someone with the app, by exact e-mail. Null when not found (or they don't want to be found). */
  findReader: (email: string) => Promise<{ id: string; name: string } | null>
  /** Lend a book: to someone found by e-mail, by a WhatsApp link, or just a name. */
  lend: (book: Book, how: { kind: 'email'; id: string } | { kind: 'link' } | { kind: 'nome'; name: string }) => Promise<Loan | null>
  loanInvite: (token: string) => Promise<LoanInvite | null>
  /** Accepts an invitation; resolves to the id of your new copy. */
  acceptLoan: (loanId: string, share: boolean) => Promise<string | null>
  /** The other loan steps: decline, cancel, returned (borrower), received back / not yet (owner), share on/off. */
  loanAction: (fn: 'decline_loan' | 'cancel_loan' | 'return_loan' | 'confirm_return' | 'deny_return', loanId: string) => Promise<boolean>
  setLoanShare: (loanId: string, share: boolean) => Promise<boolean>
  reload: (opts?: { silent?: boolean }) => Promise<void>
  addBook: (input: BookInput) => Promise<Book | null>
  updateBook: (id: string, patch: Partial<BookInput>) => Promise<Book | null>
  /** The same change in several books at once (a series' number of volumes, joining books to a series). */
  updateBooks: (ids: string[], patch: Partial<BookInput>) => Promise<boolean>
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
  if (typeof out.cover_url === 'string') out.cover_url = cleanCoverUrl(out.cover_url)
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
  const [loans, setLoans] = useState<Loan[]>([])
  const [progress, setProgress] = useState<LoanProgress[]>([])
  const [profile, setProfile] = useState<Profile | null>(null)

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
      // loans between accounts are optional too: an older database without them still loads
      const [ln, pr, pf] = await Promise.all([
        fetchAll<Loan>('loans', 'created_at').catch((e) => { console.error(e); return [] as Loan[] }),
        db().rpc('lent_progress').then(({ data, error }) => { if (error) console.error(error); return (data ?? []) as LoanProgress[] }),
        db().from('profiles').select('*').eq('id', userId).maybeSingle().then(({ data }) => data as Profile | null),
      ])
      setLoans(ln)
      setProgress(pr)
      setProfile(pf ?? { id: userId, display_name: null, findable: true })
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
      setBooks([]); setNotes([]); setShelves([]); setLinks([]); setGoals([]); setDays([]); setLogs([]); setLoans([]); setProgress([]); setProfile(null)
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

  // Live changes from the other side of a loan: the owner completing the book reaches the borrowed copy,
  // and invitations, returns and confirmations show up without leaving the app
  useEffect(() => {
    if (!userId) return
    let timer: ReturnType<typeof setTimeout> | undefined
    const soon = () => { clearTimeout(timer); timer = setTimeout(() => void reload({ silent: true }), 1200) }
    const channel = db().channel(`live-${userId}`)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'books', filter: `user_id=eq.${userId}` }, (p) => {
        if ((p.new as Partial<Book>).loan_id) soon()
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'loans' }, soon)
      .subscribe()
    return () => { clearTimeout(timer); void db().removeChannel(channel) }
  }, [userId, reload])

  // with the reminder on, make sure this device is still registered for it (once per opening)
  const healed = useRef(false)
  useEffect(() => {
    if (!profile?.reminder_on || healed.current) return
    healed.current = true
    void healPush()
  }, [profile?.reminder_on])

  // the reading calendar and the diary, fetched again after the database changed them
  const refreshReading = useCallback(async () => {
    try {
      const [d, rl] = await Promise.all([
        fetchAll<ReadingDay>('reading_days', 'day'),
        fetchAll<ReadingLog>('reading_log', 'created_at', true),
      ])
      setDays(d)
      setLogs(rl)
    } catch (e) { console.error(e) }
  }, [])

  // Books read before the account existed have their pages placed on the reading's own dates by the
  // database (log_past_reading). When one of them changes, fetch the calendar and the diary again.
  const since = session?.user.created_at ? toISODate(new Date(session.user.created_at)) : null
  const pastKey = useMemo(() => since
    ? books.filter((b) => b.status === 'lido' && b.end_date && b.end_date < since && (b.pages ?? 0) > 0)
      .map((b) => `${b.id}:${b.start_date}:${b.end_date}:${b.pages}`).sort().join('|')
    : '', [books, since])
  const lastPast = useRef<string | null>(null)
  useEffect(() => {
    if (loading || !userId) return
    if (lastPast.current === null || lastPast.current === pastKey) { lastPast.current = pastKey; return }
    lastPast.current = pastKey
    void refreshReading()
  }, [pastKey, loading, userId, refreshReading])

  const replaceBook = (b: Book) => setBooks((prev) => prev.map((x) => (x.id === b.id ? b : x)))

  // The app keeps its own copy of each cover (trimmed, at most 600 × 900): it never breaks and has no white bands.
  const copying = useRef(new Set<string>())
  const keepCover = useCallback(async (b: Book) => {
    const src = b.cover_url
    if (!userId || !src || isStored(src) || copying.current.has(b.id)) return
    copying.current.add(b.id)
    try {
      const kept = await keepCopy(userId, src)
      // only if the cover was not changed meanwhile
      const { data, error } = await db().from('books')
        .update({ cover_url: kept.url, cover_original: src, cover_w: kept.w, cover_h: kept.h, cover_fail_at: null })
        .eq('id', b.id).eq('cover_url', src).select().maybeSingle()
      if (error) throw error
      if (data) replaceBook(data as Book)
    } catch (e) {
      console.warn('Cópia da capa não deu certo', b.title, e)
      const at = new Date().toISOString()
      const { data } = await db().from('books').update({ cover_fail_at: at }).eq('id', b.id).eq('cover_url', src).select().maybeSingle()
      if (data) replaceBook(data as Book)
    } finally {
      copying.current.delete(b.id)
    }
  }, [userId])

  // The covers kept so far only by their address are copied little by little, a few each time the app opens
  const booksRef = useRef<Book[]>([])
  booksRef.current = books
  const copiedThisSession = useRef(false)
  useEffect(() => {
    if (!userId || loading || copiedThisSession.current) return
    let alive = true
    const week = 7 * 86400000
    const timer = setTimeout(async () => {
      if (copiedThisSession.current) return
      copiedThisSession.current = true
      const todo = booksRef.current.filter((b) => b.cover_url && !isStored(b.cover_url) && (!b.cover_fail_at || Date.now() - new Date(b.cover_fail_at).getTime() > week)).slice(0, 12)
      for (const b of todo) {
        if (!alive || !navigator.onLine) break
        if (document.visibilityState !== 'visible') await new Promise((r) => setTimeout(r, 3000))
        await keepCover(b)
        await new Promise((r) => setTimeout(r, 800))
      }
    }, 4000)
    return () => { alive = false; clearTimeout(timer) }
  }, [userId, loading, keepCover])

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
    if ('cover_url' in patch && b.cover_url && b.cover_url !== before?.cover_url) { void fillSpineColor(b); void keepCover(b) }
    // the database takes back pages when the page goes back or the book returns to a wish list (trim_book_reading)
    const wish = (s?: Status) => s === 'quero_ler' || s === 'quero_comprar'
    if (before && (b.current_page < before.current_page || (wish(b.status) && !wish(before.status)))) await refreshReading()
    return b
  }, [books, goals, fail, fillSpineColor, keepCover, refreshReading])

  // the database explains itself in Portuguese (create_loan, accept_loan, ...); other errors get a plain message
  const rpcFail = useCallback((e: { message?: string; code?: string } | null, what: string) => {
    const msg = e?.message ?? ''
    toast(e?.code === 'P0001' && msg ? msg : /fetch|network/i.test(msg) ? `${what}: sem conexão.` : `${what}. Tente de novo.`)
    console.error(what, e)
  }, [toast])

  const api = useMemo<DataApi>(() => ({
    loading, loadError, books, notes, shelves, links, goals, days, logs, loans, progress, profile, reload, updateBook,

    async updateBooks(ids, patch) {
      if (!ids.length) return true
      const { data, error } = await db().from('books').update(clean(patch)).in('id', ids).select()
      if (error) { fail('Não foi possível salvar', error); return false }
      for (const b of data as Book[]) replaceBook(b)
      return true
    },

    async saveProfile(patch) {
      if (!userId) return false
      const { data, error } = await db().from('profiles').upsert({ id: userId, ...patch }, { onConflict: 'id' }).select().single()
      if (error) { fail('Não foi possível salvar', error); return false }
      setProfile(data as Profile)
      return true
    },

    async findReader(email) {
      const { data, error } = await db().rpc('find_reader', { p_email: email.trim() })
      if (error) { rpcFail(error, 'Não foi possível procurar'); return null }
      const row = (data as { id: string; name: string }[] | null)?.[0]
      return row ?? null
    },

    async lend(book, how) {
      const { data, error } = await db().rpc('create_loan', {
        p_book: book.id,
        p_kind: how.kind,
        p_borrower: how.kind === 'email' ? how.id : null,
        p_name: how.kind === 'nome' ? how.name.trim() : null,
      })
      if (error) { rpcFail(error, 'Não foi possível emprestar'); return null }
      const loan = data as Loan
      setLoans((prev) => [loan, ...prev])
      if (how.kind === 'nome') replaceBook({ ...book, loaned_to: how.name.trim(), loaned_at: today() })
      return loan
    },

    async loanInvite(token) {
      const { data, error } = await db().rpc('loan_invite', { p_token: token })
      if (error) { console.error(error); return null }
      return ((data as LoanInvite[] | null)?.[0]) ?? null
    },

    async acceptLoan(loanId, share) {
      const { data, error } = await db().rpc('accept_loan', { p_loan: loanId, p_share: share })
      if (error) { rpcFail(error, 'Não foi possível aceitar'); return null }
      await reload({ silent: true })
      return data as string
    },

    async loanAction(fn, loanId) {
      const { error } = await db().rpc(fn, { p_loan: loanId })
      if (error) { rpcFail(error, 'Não foi possível atualizar o empréstimo'); return false }
      await reload({ silent: true })
      return true
    },

    async setLoanShare(loanId, share) {
      const { error } = await db().rpc('set_loan_share', { p_loan: loanId, p_share: share })
      if (error) { rpcFail(error, 'Não foi possível salvar'); return false }
      setLoans((prev) => prev.map((l) => (l.id === loanId ? { ...l, share_progress: share } : l)))
      return true
    },

    async addBook(input) {
      const order = books.reduce((m, b) => Math.max(m, b.shelf_order ?? 0), 0) + 1
      const { data, error } = await db().from('books').insert({ ...clean(input), shelf_order: order }).select().single()
      if (error) { fail('Não foi possível adicionar o livro', error); return null }
      const b = data as Book
      setBooks((prev) => [b, ...prev])
      void fillSpineColor(b)
      void keepCover(b)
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
      if ((book.status === 'quero_ler' || book.status === 'quero_comprar' || book.status === 'abandonado') && p > 0) {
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
        if (book.pages && book.pages > book.current_page && !(since && info.end_date < since)) void recordDay(0)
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
  }), [loading, loadError, books, notes, shelves, links, goals, days, logs, loans, progress, profile, reload, updateBook, fail, rpcFail, fillSpineColor, keepCover, recordDay, toast, userId, since])

  return <DataContext.Provider value={api}>{children}</DataContext.Provider>
}

export function useData() {
  const ctx = useContext(DataContext)
  if (!ctx) throw new Error('useData fora do DataProvider')
  return ctx
}
