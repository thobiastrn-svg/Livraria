import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { useData } from '../context/DataContext'
import { useToast } from '../context/ToastContext'
import { BarcodeScanner } from '../components/BarcodeScanner'
import { BookForm } from '../components/BookForm'
import { Cover } from '../components/Cover'
import { Icon } from '../components/Icon'
import { NotesEditor } from '../components/NotesEditor'
import { BackHeader, Empty, IconButton, PageTitle, SearchField } from '../components/ui'
import { looksLikeIsbn, searchBooks, type FoundBook } from '../lib/googleBooks'
import { emptyBook, type Book, type BookInput } from '../lib/types'
import { numLabel, parseNum } from '../lib/series'

function fromFound(f: FoundBook): BookInput {
  return {
    ...emptyBook(),
    title: f.title,
    authors: f.authors,
    isbn: f.isbn,
    cover_url: f.cover_url,
    synopsis: f.synopsis,
    categories: f.categories,
    pages: f.pages,
    publisher: f.publisher,
    published_year: f.published_year,
  }
}

const norm = (s: string | null) => (s ?? '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').trim()

export function AddBook() {
  const { books, addBook, toggleShelf } = useData()
  const navigate = useNavigate()
  const toast = useToast()
  // coming from a series ("Adicionar o livro 4"): the book joins it, and the search starts with its name
  const [params] = useSearchParams()
  const joining = params.get('serie') ? { series_name: params.get('serie'), series_number: parseNum(params.get('n') ?? '') } : null
  const [query, setQuery] = useState(params.get('busca') ?? '')
  const [results, setResults] = useState<FoundBook[]>([])
  const [searching, setSearching] = useState(false)
  const [searchError, setSearchError] = useState<string | null>(null)
  const [searched, setSearched] = useState('')
  const [picked, setPicked] = useState<BookInput | null>(null)
  const [scanning, setScanning] = useState(false)
  const abort = useRef<AbortController | null>(null)

  const run = useCallback(async (q: string) => {
    const term = q.trim()
    if (term.length < 2) { setResults([]); setSearched(''); return }
    abort.current?.abort()
    const ctrl = new AbortController()
    abort.current = ctrl
    setSearching(true)
    setSearchError(null)
    try {
      const r = await searchBooks(term, ctrl.signal)
      if (ctrl.signal.aborted) return
      setResults(r)
      setSearched(term)
      // an ISBN nobody knows: open the form with the ISBN filled in, instead of a dead end
      if (!r.length && looksLikeIsbn(term)) {
        setPicked({ ...emptyBook(), isbn: term.replace(/[-\s]/g, '') })
        toast('Não achamos os dados deste ISBN. Preencha o título e o resto.')
      }
    } catch (e) {
      if ((e as Error).name !== 'AbortError') setSearchError(e instanceof Error ? e.message : 'A busca falhou.')
    } finally {
      if (abort.current === ctrl) setSearching(false)
    }
  }, [toast])

  useEffect(() => {
    if (looksLikeIsbn(query)) { run(query); return }
    const t = setTimeout(() => run(query), 450)
    return () => clearTimeout(t)
  }, [query, run])

  const onScan = useCallback((isbn: string) => {
    setScanning(false)
    setQuery(isbn)
    toast('Código lido. Buscando o livro…')
  }, [toast])

  const findExisting = (f: FoundBook): Book | undefined =>
    books.find((b) => (f.isbn && b.isbn === f.isbn) || (norm(b.title) === norm(f.title) && norm(b.authors) === norm(f.authors)))

  const save = async (input: BookInput, shelfIds: string[]) => {
    const b = await addBook(input)
    if (!b) return
    await Promise.all(shelfIds.map((id) => toggleShelf(b.id, id)))
    toast('Livro adicionado à estante')
    navigate(`/livro/${b.id}`, { replace: true })
  }

  if (picked) {
    return (
      <>
        <BackHeader title={picked.title ? 'Confirmar livro' : 'Novo livro'} right={null} />
        <button type="button" onClick={() => setPicked(null)} className="text-sm font-semibold text-accent">Trocar livro</button>
        <BookForm initial={joining ? { ...picked, ...joining } : picked} submitLabel="Adicionar à estante" onSubmit={save} suggestSeries={!joining} />
      </>
    )
  }

  return (
    <>
      <PageTitle title="Adicionar livro" subtitle={joining ? `Livro ${joining.series_number != null ? numLabel(joining.series_number) + ' ' : ''}de ${joining.series_name}` : 'Busque e os dados vêm prontos'} />
      <div className="mt-4 flex gap-2">
        <SearchField value={query} onChange={setQuery} placeholder="Título, autor ou ISBN" label="Buscar livro" autoFocus onEnter={() => run(query)} />
        <IconButton icon="scan" label="Ler código de barras com a câmera" solid onClick={() => setScanning(true)} />
      </div>

      {searchError && <p className="mt-4 rounded-lg bg-seal-soft px-3 py-2.5 text-sm text-seal" role="alert">{searchError}</p>}

      <div className="mt-2" aria-live="polite">
        {searching && <p className="py-3 text-sm text-muted">Buscando…</p>}
        {!searching && searched && results.length === 0 && !searchError && (
          <Empty>Nenhum livro encontrado para “{searched}”. Tente outro termo ou cadastre manualmente.</Empty>
        )}
        {results.map((f) => {
          const existing = findExisting(f)
          return (
            <button
              key={f.key}
              type="button"
              onClick={() => (existing ? navigate(`/livro/${existing.id}`) : setPicked(fromFound(f)))}
              className="flex w-full items-center gap-3 border-b border-line py-3 text-left"
            >
              <Cover title={f.title} authors={f.authors} url={f.cover_url} width={44} />
              <span className="grid flex-1 gap-0.5">
                <b className="text-sm leading-snug">{f.title}</b>
                <span className="truncate text-[13px] text-muted">
                  {[f.authors, f.published_year, f.pages ? `${f.pages} p.` : ''].filter(Boolean).join(' · ')}
                </span>
                {existing && <span className="text-xs font-semibold text-teal">Já está na sua estante</span>}
              </span>
              <span className="text-muted"><Icon name={existing ? 'chev' : 'plus'} size={20} /></span>
            </button>
          )
        })}
      </div>

      <button type="button" onClick={() => setPicked({ ...emptyBook(), title: looksLikeIsbn(query) ? '' : query.trim(), isbn: looksLikeIsbn(query) ? query.trim() : '' })} className="mt-4 py-2 text-sm font-semibold text-accent">
        Cadastrar manualmente
      </button>

      {!query && (
        <p className="mt-6 text-[13px] text-muted">
          Os dados vêm da Google Books, da Open Library e, para ISBNs brasileiros, da BrasilAPI. Se a capa ou a sinopse vierem erradas, dá para corrigir antes de salvar ou depois, em Editar.
        </p>
      )}

      {scanning && <BarcodeScanner onResult={onScan} onClose={() => setScanning(false)} />}
    </>
  )
}

export function EditBook() {
  const { id } = useParams()
  const [params] = useSearchParams()
  const { books, links, updateBook, toggleShelf, setProgress, deleteBook } = useData()
  const navigate = useNavigate()
  const toast = useToast()
  const book = books.find((b) => b.id === id)
  const focus = params.get('foco')

  useEffect(() => {
    if (!book) return
    const target = focus === 'progresso' ? document.getElementById('pagina-atual') : focus === 'anotacoes' ? document.getElementById('anotacoes') : null
    if (!target) return
    target.scrollIntoView({ block: 'center' })
    if (target instanceof HTMLInputElement) target.focus()
  }, [focus, book?.id]) // eslint-disable-line react-hooks/exhaustive-deps

  if (!book) return <Empty>Livro não encontrado.</Empty>
  const current = links.filter((l) => l.book_id === book.id).map((l) => l.shelf_id)

  const save = async (input: BookInput, shelfIds: string[]) => {
    // moving the current page forward counts as reading today (keeps the streak and pages per day)
    if (input.current_page > book.current_page) await setProgress(book, input.current_page)
    const saved = await updateBook(book.id, input)
    if (!saved) return
    const toggles = [...shelfIds.filter((s) => !current.includes(s)), ...current.filter((s) => !shelfIds.includes(s))]
    await Promise.all(toggles.map((s) => toggleShelf(book.id, s)))
    toast('Alterações salvas')
    navigate(-1)
  }

  const remove = async () => {
    if (!window.confirm(`Excluir "${book.title}" e todas as anotações dele? Isso não pode ser desfeito.`)) return
    if (await deleteBook(book.id)) {
      toast('Livro excluído')
      navigate('/estante', { replace: true })
    }
  }

  const { id: _id, user_id: _u, created_at: _c, updated_at: _up, ...input } = book
  return (
    <>
      <BackHeader title="Editar livro" />
      <BookForm initial={input} initialShelves={current} submitLabel="Salvar alterações" onSubmit={save} />
      <NotesEditor book={book} />
      <button type="button" onClick={remove} className="mt-8 flex h-12 w-full items-center justify-center gap-2 rounded-full font-semibold text-seal">
        <Icon name="trash" size={18} /> Excluir livro
      </button>
    </>
  )
}
