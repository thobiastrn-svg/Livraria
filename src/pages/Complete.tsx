import { useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { useData } from '../context/DataContext'
import { useToast } from '../context/ToastContext'
import { Cover } from '../components/Cover'
import { CoverPicker, coverPatch, editSources } from '../components/CoverPicker'
import { SMALL_COVER, isStored, isThumbnailHost } from '../lib/coverStore'
import { BackHeader, Fleuron, SectionHead } from '../components/ui'
import { today } from '../lib/dates'
import { STATUS_LABEL, type Book, type Status } from '../lib/types'

const RANK: Record<Status, number> = { lido: 0, lendo: 1, abandonado: 2, quero_ler: 3, quero_comprar: 4 }

function Row({ book, children }: { book: Book; children: ReactNode }) {
  return (
    <li className="flex items-center gap-3 border-b border-line py-3">
      <Link to={`/livro/${book.id}`} className="flex-none" aria-label={book.title}>
        <Cover title={book.title} authors={book.authors} url={book.cover_url} spine={book.spine_color} width={44} />
      </Link>
      <div className="min-w-0 flex-1">
        <p className="truncate font-serif text-[16px] leading-tight">{book.title}</p>
        <p className="truncate text-xs text-muted">{[book.authors, STATUS_LABEL[book.status]].filter(Boolean).join(' · ')}</p>
      </div>
      {children}
    </li>
  )
}

function PagesRow({ book }: { book: Book }) {
  const { updateBook } = useData()
  const [v, setV] = useState('')
  const save = async () => {
    const n = parseInt(v, 10)
    if (!n || n < 1) return
    const patch = book.status === 'lido' ? { pages: n, current_page: n } : { pages: n }
    await updateBook(book.id, patch)
  }
  return (
    <Row book={book}>
      <form className="flex flex-none items-center gap-1.5" onSubmit={(e) => { e.preventDefault(); void save() }}>
        <input
          type="number"
          inputMode="numeric"
          min={1}
          value={v}
          onChange={(e) => setV(e.target.value)}
          placeholder="págs."
          aria-label={`Número de páginas de ${book.title}`}
          className="h-10 w-[72px] rounded-lg border border-line bg-surface text-center"
        />
        <button type="submit" disabled={!v} className="h-10 rounded-full bg-accent px-3.5 text-sm font-semibold text-on-accent disabled:opacity-40">Ok</button>
      </form>
    </Row>
  )
}

function EndRow({ book }: { book: Book }) {
  const { updateBook } = useData()
  const [v, setV] = useState('')
  return (
    <Row book={book}>
      <form className="flex flex-none items-center gap-1.5" onSubmit={(e) => { e.preventDefault(); if (v) void updateBook(book.id, { end_date: v }) }}>
        <input
          type="date"
          value={v}
          max={today()}
          onChange={(e) => setV(e.target.value)}
          aria-label={`Data em que terminou ${book.title}`}
          className="h-10 w-[132px] rounded-lg border border-line bg-surface px-1.5 text-sm"
        />
        <button type="submit" disabled={!v} className="h-10 rounded-full bg-accent px-3.5 text-sm font-semibold text-on-accent disabled:opacity-40">Ok</button>
      </form>
    </Row>
  )
}

/** Why a cover needs a better picture, or null when it is fine. */
function coverIssue(b: Book): { why: string; strong: boolean } | null {
  if (!b.cover_url) return { why: 'Sem capa', strong: false }
  if (isThumbnailHost(b.cover_url) || isThumbnailHost(b.cover_original)) return { why: `Pequena${b.cover_w ? ` · ${b.cover_w} px` : ''} (Google Imagens)`, strong: true }
  if (b.cover_w && b.cover_w < SMALL_COVER) return { why: `Pequena · ${b.cover_w} px`, strong: true }
  if (b.cover_fail_at && !isStored(b.cover_url)) return { why: 'A imagem não pôde ser copiada (pode ter saído do ar)', strong: true }
  // far from a book's 2:3 shape (a box set, a photo with room around it): the frame cuts part of it
  if (b.cover_w && b.cover_h && Math.abs(b.cover_w / b.cover_h / (2 / 3) - 1) > 0.12) return { why: 'Fora do formato de livro', strong: false }
  return null
}

function CoverRow({ book, why, strong }: { book: Book; why: string; strong: boolean }) {
  const { updateBook } = useData()
  const toast = useToast()
  const [open, setOpen] = useState<false | 'choose' | 'adjust'>(false)
  const canAdjust = !!book.cover_url && !isThumbnailHost(book.cover_url)
  return (
    <li className="flex items-center gap-3 border-b border-line py-3">
      <Link to={`/livro/${book.id}`} className="flex-none" aria-label={book.title}>
        <Cover title={book.title} authors={book.authors} url={book.cover_url} spine={book.spine_color} width={44} />
      </Link>
      <div className="min-w-0 flex-1">
        <p className="truncate font-serif text-[16px] leading-tight">{book.title}</p>
        <p className={`truncate text-xs ${strong ? 'text-seal' : 'text-muted'}`}>{why}</p>
      </div>
      {canAdjust && <button type="button" onClick={() => setOpen('adjust')} className="h-10 flex-none rounded-full border border-line-strong px-3 text-sm font-semibold">Ajustar</button>}
      <button type="button" onClick={() => setOpen('choose')} className="h-10 flex-none rounded-full bg-accent px-3.5 text-sm font-semibold text-on-accent">Trocar</button>
      <CoverPicker
        book={book}
        open={!!open}
        editFrom={open === 'adjust' ? editSources(book) : undefined}
        onClose={() => setOpen(false)}
        onPick={async (c) => {
          const saved = await updateBook(book.id, coverPatch(c, book.cover_original))
          if (saved) toast(`Capa de ${book.title} ${open === 'adjust' ? 'ajustada' : 'trocada'}`)
        }}
      />
    </li>
  )
}

/** Fill in the gaps that keep the year's numbers from adding up: page counts and end dates. */
export function Complete() {
  const { books, enrichBooks } = useData()
  const toast = useToast()
  const [busy, setBusy] = useState<null | { done: number; total: number }>(null)
  const [fetching, setFetching] = useState<null | { done: number; total: number }>(null)
  const [fetchNote, setFetchNote] = useState<string | null>(null)
  const incomplete = books.filter((b) => !b.cover_url || !b.synopsis)

  const fetchDetails = async () => {
    const list = [...incomplete]
    setFetchNote(null)
    setFetching({ done: 0, total: list.length })
    try {
      const n = await enrichBooks(list, (done) => setFetching({ done, total: list.length }))
      const missing = list.length - n
      setFetchNote(`${n} ${n === 1 ? 'livro completado' : 'livros completados'}.` + (missing ? ` ${missing} ${missing === 1 ? 'não foi encontrado' : 'não foram encontrados'} com segurança; complete em Editar ou troque a capa abaixo.` : ''))
    } catch (e) {
      setFetchNote(e instanceof Error && e.name === 'RateLimitError' ? 'A busca pediu uma pausa. Espere um minuto e toque de novo: o app continua de onde parou.' : 'A busca parou no meio. Toque de novo para continuar.')
    } finally {
      setFetching(null)
    }
  }

  const noPages = books.filter((b) => !b.pages).sort((a, b) => RANK[a.status] - RANK[b.status] || a.title.localeCompare(b.title))
  const counted = noPages.filter((b) => b.status === 'lido' || b.status === 'lendo')
  const others = noPages.filter((b) => b.status !== 'lido' && b.status !== 'lendo')
  const noEnd = books.filter((b) => b.status === 'lido' && !b.end_date).sort((a, b) => a.title.localeCompare(b.title))

  const search = async () => {
    const list = [...counted, ...others]
    setBusy({ done: 0, total: list.length })
    try {
      const n = await enrichBooks(list, (done) => setBusy({ done, total: list.length }))
      toast(n ? `${n} ${n === 1 ? 'livro completado' : 'livros completados'} pela busca.` : 'A busca não encontrou páginas com segurança. Complete à mão.')
    } catch (e) {
      toast(e instanceof Error && e.name === 'RateLimitError' ? 'A busca pediu uma pausa. Tente de novo em um minuto.' : 'A busca parou no meio. Tente de novo.')
    } finally {
      setBusy(null)
    }
  }

  const covers = books
    .map((b) => ({ b, issue: coverIssue(b) }))
    .filter((x): x is { b: Book; issue: { why: string; strong: boolean } } => !!x.issue)
    .sort((x, y) => Number(y.issue.strong) - Number(x.issue.strong) || x.b.title.localeCompare(y.b.title))
  const done = !noPages.length && !noEnd.length && !covers.length && !incomplete.length

  return (
    <>
      <BackHeader title="Completar a estante" />
      <p className="font-serif text-[16px] italic leading-normal text-muted">
        Livros sem número de páginas ou sem data de término ficam de fora das contas do ano, e capas ruins enfeiam a estante. Arrume aqui, sem abrir um por um.
      </p>

      {(incomplete.length > 0 || fetchNote) && (
        <section className="mt-7">
          <SectionHead title="Sem capa ou sinopse" size={20} action={<span className="text-[13px] text-muted">{incomplete.length}</span>} />
          <button
            type="button"
            disabled={!!fetching || !incomplete.length}
            onClick={() => void fetchDetails()}
            className="flex h-11 w-full items-center justify-center rounded-full bg-accent text-sm font-semibold text-on-accent disabled:opacity-60"
          >
            {fetching ? `Procurando… ${fetching.done} de ${fetching.total}` : 'Buscar capas e sinopses online'}
          </button>
          <p className="mt-2 text-[13px] text-muted">Procura na Google Books e na Open Library, só nos campos vazios.</p>
          {fetchNote && <p className="mt-2 rounded-lg bg-teal-soft px-3 py-2.5 text-sm text-teal" role="status">{fetchNote}</p>}
        </section>
      )}

      {done && (
        <div className="mt-10 text-center">
          <p className="font-serif text-[22px]">Tudo catalogado.</p>
          <p className="mt-1 font-serif italic text-muted">Sua estante está completa.</p>
          <Fleuron />
        </div>
      )}

      {noPages.length > 0 && (
        <section className="mt-7">
          <SectionHead title="Sem número de páginas" size={20} action={<span className="text-[13px] text-muted">{noPages.length}</span>} />
          <button
            type="button"
            disabled={!!busy}
            onClick={search}
            className="mb-2 flex h-11 w-full items-center justify-center rounded-full border border-line-strong text-sm font-semibold disabled:opacity-60"
          >
            {busy ? `Procurando… ${busy.done} de ${busy.total}` : 'Procurar páginas online'}
          </button>
          <ul>
            {counted.map((b) => <PagesRow key={b.id} book={b} />)}
          </ul>
          {others.length > 0 && (
            <>
              <p className="eyebrow mt-6">Na fila ou pausados</p>
              <ul>
                {others.map((b) => <PagesRow key={b.id} book={b} />)}
              </ul>
            </>
          )}
        </section>
      )}

      {noEnd.length > 0 && (
        <section className="mt-9">
          <SectionHead title="Lidos sem data de término" size={20} action={<span className="text-[13px] text-muted">{noEnd.length}</span>} />
          <ul>
            {noEnd.map((b) => <EndRow key={b.id} book={b} />)}
          </ul>
        </section>
      )}
      {covers.length > 0 && (
        <section className="mt-9">
          <SectionHead title="Capas para melhorar" size={20} action={<span className="text-[13px] text-muted">{covers.length}</span>} />
          <p className="-mt-1 mb-1 text-[13px] text-muted">Capas pequenas, que não carregam ou que faltam. Toque em Trocar para escolher outra ou fotografar a sua edição.</p>
          <ul>
            {covers.map(({ b, issue }) => <CoverRow key={b.id} book={b} why={issue.why} strong={issue.strong} />)}
          </ul>
        </section>
      )}
    </>
  )
}
