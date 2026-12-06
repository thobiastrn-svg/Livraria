import { useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { useData } from '../context/DataContext'
import { useToast } from '../context/ToastContext'
import { Cover } from '../components/Cover'
import { BackHeader, Fleuron, SectionHead } from '../components/ui'
import { today } from '../lib/dates'
import { STATUS_LABEL, type Book, type Status } from '../lib/types'

const RANK: Record<Status, number> = { lido: 0, lendo: 1, abandonado: 2, quero_ler: 3 }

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

/** Fill in the gaps that keep the year's numbers from adding up: page counts and end dates. */
export function Complete() {
  const { books, enrichBooks } = useData()
  const toast = useToast()
  const [busy, setBusy] = useState<null | { done: number; total: number }>(null)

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

  const done = !noPages.length && !noEnd.length

  return (
    <>
      <BackHeader title="Completar a estante" />
      <p className="font-serif text-[16px] italic leading-normal text-muted">
        Livros sem número de páginas ou sem data de término ficam de fora das contas do ano. Preencha aqui, sem abrir um por um.
      </p>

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
    </>
  )
}
