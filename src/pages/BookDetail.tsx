import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useData } from '../context/DataContext'
import { Cover } from '../components/Cover'
import { Icon } from '../components/Icon'
import { NoteItem } from '../components/NoteItem'
import { NoteSheet } from '../components/NoteSheet'
import { ColophonSheet } from '../components/ColophonSheet'
import { ProgressSheet } from '../components/ProgressSheet'
import { ReadingDiary } from '../components/ReadingDiary'
import { BorrowedRibbon, LendPanel, OwnerLoanCard } from '../components/Loans'
import { NextVolumeSheet, SeriesCard, SeriesLink, useSeriesOf } from '../components/SeriesParts'
import { abandonedIn, numLabel } from '../lib/series'
import { Empty, Fleuron, IconButton, SectionHead, Skeleton } from '../components/ui'
import { flyCover, motionLevel } from '../lib/motion'
import { borrowedLoanOf } from '../lib/loans'
import { daysBetween, fmtDate, today } from '../lib/dates'
import { FORMAT_LABEL, STATUS_LABEL, money } from '../lib/types'
import { useToast } from '../context/ToastContext'
import type { Book, Note } from '../lib/types'

/** Where the reader is in the story, named like the parts of a book. */
function phase(p: number, done: boolean) {
  if (done) return 'Fim.'
  if (p <= 10) return 'Prólogo'
  if (p <= 35) return 'Primeiros capítulos'
  if (p <= 65) return 'No meio da trama'
  if (p <= 90) return 'Rumo ao clímax'
  return 'Últimas páginas'
}

function eta(days: number) {
  if (days <= 1) return 'amanhã'
  if (days < 7) return `cerca de ${days} dias`
  if (days < 60) { const w = Math.round(days / 7); return `cerca de ${w} ${w === 1 ? 'semana' : 'semanas'}` }
  const m = Math.round(days / 30)
  return `cerca de ${m} meses`
}

/** "Onde você parou": the page block of the book, aged where it was read, with the ribbon at today's page. */
function ReadingProgress({ book, onClose }: { book: Book; onClose: () => void }) {
  const total = book.pages ?? 0
  const done = book.status === 'lido'
  const page = done ? total : Math.min(book.current_page ?? 0, total)
  const p = total ? Math.round((page / total) * 100) : 0

  // the ribbon runs along the page block to where you stopped
  const readRef = useRef<HTMLDivElement>(null)
  const ribbonRef = useRef<HTMLElement>(null)
  const prevP = useRef<number | null>(null)
  useLayoutEffect(() => {
    const from = prevP.current ?? 0
    prevP.current = p
    if (from === p || motionLevel() === 'off') return
    const o = { duration: from === 0 ? 1100 : 800, delay: from === 0 ? 250 : 0, easing: 'cubic-bezier(.3, .9, .3, 1)', fill: 'backwards' as const }
    readRef.current?.animate([{ width: `${from}%` }, { width: `${p}%` }], o)
    ribbonRef.current?.animate([{ left: `${Math.max(from, 1)}%` }, { left: `${Math.min(Math.max(p, 1), 99)}%` }], o)
  }, [p])

  // a marker falls on the new page with how many pages were read
  const prevPage = useRef<number | null>(null)
  const [gain, setGain] = useState<{ n: number; k: number } | null>(null)
  useEffect(() => {
    const before = prevPage.current
    prevPage.current = page
    if (before == null || page <= before || done || motionLevel() === 'off') return
    setGain({ n: page - before, k: Date.now() })
  }, [page, done])
  useEffect(() => {
    if (!gain) return
    const t = window.setTimeout(() => setGain(null), 2600)
    return () => window.clearTimeout(t)
  }, [gain])

  if (!total || (book.status === 'quero_ler' && page === 0)) return null
  const left = total - page
  const n = (v: number) => v.toLocaleString('pt-BR')
  const until = done ? book.end_date ?? today() : today()
  const elapsed = book.start_date && until >= book.start_date ? daysBetween(book.start_date, until) : 0
  const pace = elapsed > 0 && page > 0 ? Math.max(1, Math.round(page / elapsed)) : 0

  let caption: ReactNode
  if (done) {
    caption = elapsed > 0
      ? <>Você atravessou as <b className="font-semibold">{n(total)} páginas</b> em {elapsed} {elapsed === 1 ? 'dia' : 'dias'}, cerca de {Math.round(total / elapsed)} por dia.</>
      : <>Você atravessou as <b className="font-semibold">{n(total)} páginas</b>.</>
  } else if (left === 0) {
    caption = <>Você chegou à última página. Falta só marcar o livro como lido.</>
  } else if (book.status === 'abandonado') {
    caption = <>Faltam <b className="font-semibold">{n(left)} {left === 1 ? 'página' : 'páginas'}</b>. A fita espera por você na página {page}.</>
  } else if (pace && book.status === 'lendo') {
    caption = <>Faltam <b className="font-semibold">{n(left)} {left === 1 ? 'página' : 'páginas'}</b>. No seu ritmo de {pace} {pace === 1 ? 'página' : 'páginas'} por dia, você chega ao fim em <i>{eta(Math.ceil(left / pace))}</i>.</>
  } else {
    caption = <>Faltam <b className="font-semibold">{n(left)} {left === 1 ? 'página' : 'páginas'}</b>.</>
  }

  return (
    <section className="mt-[18px]" aria-label="Progresso da leitura">
      <SectionHead title="Onde você parou" size={20} />
      <p className="flex items-baseline justify-between gap-3 font-serif text-[26px] leading-tight">
        <i className="text-seal">{phase(p, done)}</i>
        <span className="tabular-nums">{p}<span className="text-base text-muted">%</span></span>
      </p>
      <div className="miolo mt-3" role="img" aria-label={`Miolo do livro: ${p}% das páginas lidas`}>
        <div className="miolo-block" />
        {p > 0 && <div ref={readRef} className="miolo-read" style={{ width: `${p}%` }} />}
        <i ref={ribbonRef} className="miolo-ribbon" style={{ left: `clamp(5px, ${p}%, calc(100% - 5px))` }} />
        {gain && <span key={gain.k} className="miolo-mark mv-mark" style={{ left: `clamp(24px, ${p}%, calc(100% - 24px))` }} aria-hidden="true">+{gain.n} p.</span>}
      </div>
      <div className="mt-3.5 flex justify-between text-xs text-muted" aria-hidden="true">
        <span>Prólogo</span><span>Meio da trama</span><span>Fim</span>
      </div>
      <p className="mt-3 font-serif text-[15px] leading-normal">{caption}</p>
      {done && book.colophon && (
        <blockquote className="mt-4 border-l-2 border-seal pl-3.5">
          <p className="eyebrow">A frase que fica</p>
          <p className="mt-1 whitespace-pre-line font-serif text-[17px] italic leading-[1.45]">“{book.colophon}”</p>
        </blockquote>
      )}
      {done && !book.colophon && (
        <button type="button" onClick={onClose} className="mt-2 py-1.5 text-sm font-semibold text-accent">Escrever a frase que fica</button>
      )}
      {!done && left === 0 && (
        <button type="button" onClick={onClose} className="mt-4 flex h-12 w-full items-center justify-center rounded-full bg-accent text-[15px] font-semibold text-on-accent">Fechar o livro</button>
      )}
      {done && <Fleuron />}
    </section>
  )
}

type Tab = 'nota' | 'citacao' | 'diario' | 'info'

/** A book still to buy: what it cost when you saw it, where to find it, and "Comprei" when it arrives. */
function WishCard({ book }: { book: Book }) {
  const { updateBook } = useData()
  const toast = useToast()
  const [busy, setBusy] = useState(false)
  const store = book.wish_store?.trim()
  const link = store && /^https?:\/\//i.test(store) ? store : null
  const arrive = async (reading: boolean) => {
    setBusy(true)
    const patch: Partial<Book> = { status: reading ? 'lendo' : 'quero_ler', purchase_place: book.purchase_place?.trim() || (link ? null : store) || null }
    if (reading) patch.start_date = book.start_date ?? today()
    const ok = await updateBook(book.id, patch)
    setBusy(false)
    if (ok) toast(reading ? 'Boa leitura!' : 'Chegou! Agora está na sua fila de leitura.')
  }
  return (
    <section className="mt-[18px] rounded-[14px] border border-dashed border-amber bg-amber-soft/40 p-3.5" aria-label="Quero comprar">
      {(book.wish_price != null || store) ? (
        <dl className="grid gap-2.5">
          {book.wish_price != null && (
            <div><dt className="text-[13px] text-muted">Preço que você viu</dt><dd className="font-serif text-[20px]">{money(book.wish_price)}{book.wish_price_at && <small className="ml-1.5 font-sans text-xs text-muted">em {fmtDate(book.wish_price_at).replace(` ${new Date().getFullYear()}`, '')}</small>}</dd></div>
          )}
          {store && (
            <div><dt className="text-[13px] text-muted">Onde comprar</dt><dd className="truncate text-[15px]">{link ? <a href={link} target="_blank" rel="noreferrer" className="text-accent underline">{new URL(link).hostname.replace(/^www\./, '')}</a> : store}</dd></div>
          )}
        </dl>
      ) : (
        <p className="font-serif text-[15px] italic text-muted">Um livro que ainda não chegou. Anote preço e loja em Editar, se quiser.</p>
      )}
      <button type="button" disabled={busy} onClick={() => void arrive(false)} className="mt-3.5 flex h-12 w-full items-center justify-center rounded-full bg-amber text-[15px] font-semibold text-white disabled:opacity-60">Comprei</button>
      <p className="mt-1.5 text-center text-xs text-muted">O livro vai para Quero ler{store && !link ? ', e a loja fica em “Onde comprei”' : ''}.</p>
      <button type="button" disabled={busy} onClick={() => void arrive(true)} className="mt-2 flex h-11 w-full items-center justify-center rounded-full border border-line-strong text-sm font-semibold">Já comecei a ler</button>
    </section>
  )
}

export function BookDetail() {
  const { id } = useParams()
  const navigate = useNavigate()
  const data = useData()
  const { books, notes, shelves, links, loading } = data
  const book = books.find((b) => b.id === id)
  const [tab, setTab] = useState<Tab>('nota')
  const [openSyn, setOpenSyn] = useState(false)
  const [sheet, setSheet] = useState<'progress' | 'colophon' | null>(null)
  const [writing, setWriting] = useState<false | { note: Note | null }>(false)
  const heroRef = useRef<HTMLSpanElement>(null)
  useLayoutEffect(() => { if (heroRef.current) flyCover(heroRef.current) }, [book?.id])
  const series = useSeriesOf(book)
  // closing a book of a series here: once the stamp has come down, the next volume
  const [nextOpen, setNextOpen] = useState(false)
  const wasStatus = useRef(book?.status)
  useEffect(() => {
    const before = wasStatus.current
    wasStatus.current = book?.status
    if (!series || abandonedIn(series) || book?.status !== 'lido' || !before || before === 'lido') return
    const t = window.setTimeout(() => setNextOpen(true), 2500)
    return () => window.clearTimeout(t)
  }, [book?.status, series])
  useEffect(() => { wasStatus.current = book?.status; setNextOpen(false) }, [book?.id]) // eslint-disable-line react-hooks/exhaustive-deps

  if (!book) {
    return (
      <div className="safe-top">
        <IconButton icon="back" label="Voltar" onClick={() => navigate('/estante')} />
        {loading ? <Skeleton variant="book" /> : <Empty>Este livro não está mais na sua estante.</Empty>}
      </div>
    )
  }

  const bookNotes = notes.filter((n) => n.book_id === book.id)
  const lender = borrowedLoanOf(data.loans, book)?.owner_name?.split(' ')[0]
  const plain = bookNotes.filter((n) => n.kind === 'nota')
  const quotes = bookNotes.filter((n) => n.kind === 'citacao')
  const bookShelfIds = new Set(links.filter((l) => l.book_id === book.id).map((l) => l.shelf_id))
  const days = book.start_date && book.end_date && book.end_date >= book.start_date ? daysBetween(book.start_date, book.end_date) : 0

  const list = tab === 'citacao' ? quotes : plain
  const meta = [book.authors, book.publisher, book.published_year].filter(Boolean).join(' · ')
  const shelfNames = shelves.filter((s) => bookShelfIds.has(s.id)).map((s) => s.name)
  const short = (d: string) => fmtDate(d).replace(` ${new Date().getFullYear()}`, '')
  const statusSub =
    book.status === 'lendo' ? (book.start_date ? `desde ${short(book.start_date)}` : 'agora')
    : book.status === 'lido' ? (book.end_date ? `em ${short(book.end_date)}` : 'concluído')
    : book.status === 'quero_ler' ? 'na fila' : book.status === 'quero_comprar' ? 'ainda não chegou' : 'pausado'

  return (
    <>
      <div className="safe-top -mx-6 grid justify-items-center gap-4 bg-surface2 px-5 pb-[26px] lg:mx-0 lg:rounded-lg">
        <div className="flex w-full justify-between">
          <button type="button" aria-label="Voltar" onClick={() => (window.history.length > 1 ? navigate(-1) : navigate('/estante'))} className="grid h-11 w-11 place-items-center rounded-full bg-bg text-ink">
            <Icon name="back" size={20} />
          </button>
          <Link to={`/livro/${book.id}/editar`} className="flex h-11 items-center rounded-full bg-bg px-4 text-sm font-semibold">Editar</Link>
        </div>
        <span ref={heroRef} data-cover-hero className="relative">
          <Cover title={book.title} authors={book.authors} url={book.cover_url} spine={book.spine_color} width={132} className="lit shadow-[0_14px_28px_rgba(60,40,20,.3)]" />
          {book.status === 'lendo' && <i className="bookmark" />}
        </span>
        <div className="text-center">
          <h1 className="font-serif text-[26px] font-normal leading-[1.15]">{book.title}</h1>
          {meta && <p className="mt-1 text-sm text-muted">{meta}</p>}
          {series && <SeriesLink book={book} series={series} />}
        </div>
      </div>

      <div className="mt-5 grid grid-cols-3 border-y border-line py-3 text-center">
        <div>
          <p className="font-serif text-[20px]">{book.pages ? `p. ${book.current_page}` : '—'}</p>
          <p className="text-xs text-muted">{book.pages ? `de ${book.pages}` : 'sem nº de páginas'}</p>
        </div>
        <div className="border-x border-line">
          <p className={`font-serif text-[20px] ${book.status === 'lendo' ? 'text-accent' : ''}`}>{STATUS_LABEL[book.status]}</p>
          <p className="text-xs text-muted">{statusSub}</p>
        </div>
        <div>
          <p className="h-[30px] font-serif text-[20px] leading-[30px] tracking-[1px] text-gold" aria-label={book.rating ? `Nota ${book.rating} de 5` : 'Sem nota'}>
            {book.rating ? '★'.repeat(book.rating) + '☆'.repeat(5 - book.rating) : '☆☆☆☆☆'}
          </p>
          <p className="text-xs text-muted">sua nota</p>
        </div>
      </div>

      <BorrowedRibbon book={book} />
      <OwnerLoanCard book={book} />

      {book.status === 'quero_comprar' && <WishCard book={book} />}
      <ReadingProgress book={book} onClose={() => setSheet('colophon')} />

      {series && <SeriesCard book={book} series={series} />}
      {series && nextOpen && <NextVolumeSheet book={book} series={series} onClose={() => setNextOpen(false)} />}

      {(book.status === 'lendo' || book.status === 'abandonado' || book.status === 'quero_ler') && !(book.pages && book.current_page >= book.pages) && (
        <button
          type="button"
          onClick={() => setSheet('progress')}
          className="mt-[18px] flex h-12 w-full items-center justify-center gap-2 rounded-full bg-accent text-[15px] font-semibold text-on-accent"
        >
          <Icon name="bookmark" size={18} />
          {book.status === 'quero_ler' ? 'Abrir o livro' : book.status === 'abandonado' ? 'Retomar a leitura' : 'Marcar página de hoje'}
        </button>
      )}
      {sheet === 'progress' && (
        <ProgressSheet book={book} open onClose={() => setSheet(null)} onReachedEnd={() => setSheet('colophon')} />
      )}
      {sheet === 'colophon' && <ColophonSheet book={book} open onClose={() => setSheet(null)} />}

      <section className="mt-[18px]">
        <SectionHead title="Sinopse" size={20} />
        {book.synopsis ? (
          <>
            <p className={`dropcap dropcap-lg whitespace-pre-line font-serif text-[15px] leading-[1.55] ${openSyn ? '' : 'line-clamp-4'}`}>{book.synopsis}</p>
            <button type="button" onClick={() => setOpenSyn(!openSyn)} className="py-1.5 text-sm font-semibold text-accent">
              {openSyn ? 'Ler menos' : 'Ler mais'}
            </button>
          </>
        ) : (
          <p className="font-serif text-[15px] italic text-muted">Este livro ainda não tem sinopse.</p>
        )}
      </section>

      {(book.categories.length > 0 || shelfNames.length > 0) && (
        <div className="mt-[18px] flex flex-wrap gap-2">
          {book.categories.map((c) => (
            <span key={c} className="inline-flex h-[30px] items-center rounded-full bg-surface2 px-3 text-[13px]">{c}</span>
          ))}
          {shelfNames.map((n) => (
            <span key={n} className="inline-flex h-[30px] items-center rounded-full border border-dashed border-gold px-3 text-[13px] text-wood-ink">Prateleira: {n}</span>
          ))}
        </div>
      )}

      <div className="no-scrollbar mt-8 flex gap-4 overflow-x-auto border-b border-line" role="tablist">
        {([['nota', `Anotações ${plain.length}`], ['citacao', `Citações ${quotes.length}`], ['diario', 'Diário'], ['info', 'Detalhes']] as [Tab, string][]).map(([k, label]) => (
          <button
            key={k}
            type="button"
            role="tab"
            aria-selected={tab === k}
            onClick={() => setTab(k)}
            className={`-mb-px flex-none whitespace-nowrap border-b-2 py-2.5 text-[15px] font-semibold ${tab === k ? 'border-seal text-ink' : 'border-transparent text-muted'}`}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === 'diario' ? (
        <ReadingDiary book={book} />
      ) : tab === 'info' ? (
        <>
          <dl className="mt-2">
            {([
              ['Formato', FORMAT_LABEL[book.format]],
              ...(series ? [['Série', `${series.name}${book.series_number != null ? `, livro ${numLabel(book.series_number)}${series.total ? ` de ${series.total}` : ''}` : ''}`] as [string, string]] : []),
              ['Páginas', book.pages ?? '—'],
              ['Início da leitura', book.start_date ? fmtDate(book.start_date) : '—'],
              ['Término', book.end_date ? fmtDate(book.end_date) : '—'],
              ...(days > 0 ? [['Tempo de leitura', `${days} ${days === 1 ? 'dia' : 'dias'}${book.pages ? ` · ~${Math.round(book.pages / days)} p./dia` : ''}`] as [string, string]] : []),
              ['ISBN', book.isbn || '—'],
              ['Editora', [book.publisher, book.published_year].filter(Boolean).join(', ') || '—'],
              // a borrowed copy shows where its owner bought it (or who gave it to them)
              book.status === 'quero_comprar' ? ['Onde comprar', book.wish_store || '—'] : [book.loan_id ? `Origem${lender ? ` (livro de ${lender})` : ''}` : 'Onde comprei', book.purchase_place || '—'],
              ['Adicionado em', fmtDate(book.created_at)],
              ...(book.loan_id || book.status === 'quero_comprar' ? [] : [['Emprestado para', book.loaned_to ? `${book.loaned_to}${book.loaned_at ? ` desde ${fmtDate(book.loaned_at)}` : ''}` : 'Ninguém'] as [string, string]]),
            ] as [string, string | number][]).map(([k, v]) => (
              <div key={k} className="flex justify-between gap-3 border-b border-line py-3 text-[15px]">
                <dt className="text-muted">{k}</dt>
                <dd className="text-right font-medium">{v}</dd>
              </div>
            ))}
          </dl>
          {book.status !== 'quero_comprar' && <LendPanel book={book} />}

        </>
      ) : (
        <>
          <button type="button" onClick={() => setWriting({ note: null })} className="mt-3.5 flex h-11 w-full items-center justify-center gap-2 rounded-full border border-dashed border-seal text-[15px] font-semibold text-seal">
            <Icon name="plus" size={18} /> {tab === 'citacao' ? 'Nova citação' : 'Nova anotação'}
          </button>
          {list.length ? (
            <div className="mt-1">
              {list.map((n) => (
                <NoteItem
                  key={n.id}
                  note={n}
                  onEdit={() => setWriting({ note: n })}
                  onDelete={() => { if (window.confirm(n.kind === 'citacao' ? 'Excluir esta citação?' : 'Excluir esta anotação?')) void data.deleteNote(n.id) }}
                />
              ))}
            </div>
          ) : (
            <Empty>{tab === 'citacao' ? 'Nenhuma citação ainda. Guarde aqui os trechos que marcaram você.' : 'Nenhuma anotação ainda. Registre o que você pensou durante a leitura.'}</Empty>
          )}
          <NoteSheet book={book} open={!!writing} note={writing ? writing.note : null} kind={tab === 'citacao' ? 'citacao' : 'nota'} onClose={() => setWriting(false)} />
        </>
      )}

      <Link to={`/livro/${book.id}/editar`} className="mt-10 flex h-12 items-center justify-center gap-2 rounded-full border border-line-strong font-semibold">
        <Icon name="edit" size={18} /> Editar livro e leitura
      </Link>
    </>
  )
}
