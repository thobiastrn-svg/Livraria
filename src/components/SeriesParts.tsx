import { useMemo } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useData } from '../context/DataContext'
import { Cover } from './Cover'
import { Sheet } from './Sheet'
import { ProgressBar } from './ui'
import { abandonedIn, nextIn, numLabel, progressOf, seriesKey, seriesOf, type Series } from '../lib/series'
import { STATUS_LABEL, type Book } from '../lib/types'

export const seriesPath = (key: string) => `/serie/${encodeURIComponent(key)}`
export const addVolumePath = (s: Series, n: number | null) =>
  `/adicionar?serie=${encodeURIComponent(s.name)}${n != null ? `&n=${encodeURIComponent(numLabel(n))}` : ''}&busca=${encodeURIComponent(s.name)}`

/** The series a book belongs to, built from the whole shelf. */
export function useSeriesOf(book: Book | undefined): Series | null {
  const { books } = useData()
  return useMemo(() => {
    const k = seriesKey(book?.series_name)
    return k ? seriesOf(books).get(k) ?? null : null
  }, [books, book?.series_name])
}

/** "O Povo do Ar · nº 2", under the author on the book page. */
export function SeriesLink({ book, series }: { book: Book; series: Series }) {
  return (
    <Link to={seriesPath(series.key)} className="mt-2 inline-flex items-center gap-1.5 border-b border-gold pb-px font-serif text-[14px] italic text-wood-ink">
      {series.name}
      {book.series_number != null && <b className="rounded-full bg-gold px-1.5 font-sans text-[11px] font-semibold not-italic text-white">nº {numLabel(book.series_number)}</b>}
    </Link>
  )
}

function StatusDot({ b }: { b: Book }) {
  if (b.status === 'lido') return <span className="absolute -bottom-1 -right-1 grid h-[18px] w-[18px] place-items-center rounded-full bg-accent text-[10px] text-on-accent shadow-[0_0_0_2px_var(--surface)]">✓</span>
  if (b.status === 'lendo') return <span className="absolute -bottom-1 -right-1 grid h-[18px] w-[18px] place-items-center rounded-full bg-seal text-[9px] text-white shadow-[0_0_0_2px_var(--surface)]">❙</span>
  return null
}

/** The next step in a series: a button that fits where that volume is. */
function useNextAction(series: Series, next: ReturnType<typeof nextIn>) {
  const { changeStatus } = useData()
  const navigate = useNavigate()
  if (!next) return null
  if (next.missing != null) return { label: `Adicionar o livro ${numLabel(next.missing)}`, go: () => navigate(addVolumePath(series, next.missing!)) }
  const b = next.book!
  if (b.status === 'quero_ler') return { label: 'Começar a ler', go: async () => { await changeStatus(b, 'lendo'); navigate(`/livro/${b.id}`) } }
  return { label: b.status === 'lendo' ? 'Continuar' : 'Abrir', go: () => navigate(`/livro/${b.id}`) }
}

/** On the book page: the whole series, how far you are in it and what comes next. */
export function SeriesCard({ book, series }: { book: Book; series: Series }) {
  const navigate = useNavigate()
  const { read, total } = progressOf(series)
  const gaveUp = abandonedIn(series)
  const next = gaveUp ? null : nextIn(series, book)
  const action = useNextAction(series, next)
  // books and missing places in order
  const strip: ({ b: Book } | { n: number })[] = []
  const gaps = [...series.missing]
  for (const b of series.books) {
    while (gaps.length && b.series_number != null && gaps[0] < b.series_number) strip.push({ n: gaps.shift()! })
    strip.push({ b })
  }
  for (const n of gaps) strip.push({ n })

  return (
    <section className="mt-[18px] rounded-[14px] border border-line bg-surface p-3.5" aria-label={`Série ${series.name}`}>
      <Link to={seriesPath(series.key)} className="flex items-baseline justify-between gap-2">
        <h2 className="font-serif text-[17px] italic text-wood-ink">{series.name}</h2>
        <span className="text-[12.5px] text-muted">{read} de {total} {read === 1 ? 'lido' : 'lidos'}</span>
      </Link>
      <ProgressBar value={total ? (read / total) * 100 : 0} className="mt-2.5 h-1.5" />
      <div className="no-scrollbar -mx-3.5 mt-3 flex gap-2.5 overflow-x-auto px-3.5 pb-1.5 pt-1">
        {strip.map((x) => 'b' in x ? (
          <button key={x.b.id} type="button" onClick={() => x.b.id !== book.id && navigate(`/livro/${x.b.id}`)} className="w-[52px] flex-none text-center" aria-label={`${x.b.title}, ${STATUS_LABEL[x.b.status]}`}>
            <span className={`relative block ${x.b.id === book.id ? 'rounded-[3px] outline outline-2 outline-offset-2 outline-gold' : ''}`}>
              <Cover title={x.b.title} authors={x.b.authors} url={x.b.cover_url} spine={x.b.spine_color} width={52} />
              <StatusDot b={x.b} />
            </span>
            <small className={`mt-1.5 block text-[11px] ${x.b.id === book.id ? 'font-semibold text-ink' : 'text-muted'}`}>
              {x.b.id === book.id ? 'este' : x.b.series_number != null ? `livro ${numLabel(x.b.series_number)}` : 'sem nº'}
            </small>
          </button>
        ) : (
          <button key={`gap-${x.n}`} type="button" onClick={() => navigate(addVolumePath(series, x.n))} className="w-[52px] flex-none text-center" aria-label={`Adicionar o livro ${x.n}`}>
            <span className="grid aspect-[2/3] w-[52px] place-items-center rounded-[3px] border-[1.5px] border-dashed border-line-strong text-lg text-muted">+</span>
            <small className="mt-1.5 block text-[11px] text-muted">falta o {x.n}</small>
          </button>
        ))}
      </div>
      {gaveUp ? (
        <p className="mt-2.5 rounded-xl bg-surface2 p-2.5 text-[13px] text-muted"><b className="block font-serif text-[15px] font-normal text-ink">Série pausada</b>Você abandonou {gaveUp.id === book.id ? 'este livro' : gaveUp.series_number != null ? `o livro ${numLabel(gaveUp.series_number)}` : gaveUp.title}, então o app não sugere o próximo volume.</p>
      ) : next ? (
        <div className="mt-2.5 flex items-center gap-2.5 rounded-xl bg-accent-soft p-2.5">
          {next.book
            ? <Cover title={next.book.title} authors={next.book.authors} url={next.book.cover_url} spine={next.book.spine_color} width={34} />
            : <span className="grid aspect-[2/3] w-[34px] flex-none place-items-center rounded-[3px] border-[1.5px] border-dashed border-line-strong text-muted">+</span>}
          <span className="min-w-0 flex-1 text-[13px] leading-snug">
            <small className="block text-muted">Próximo · livro {numLabel(next.book?.series_number ?? next.missing ?? null) || '?'}</small>
            <b className="block truncate font-serif text-[15px] font-normal">{next.book ? next.book.title : 'Ainda não está na estante'}</b>
            {next.book && STATUS_LABEL[next.book.status]}
          </span>
          {action && <button type="button" onClick={() => void action.go()} className="h-9 flex-none rounded-full bg-accent px-3.5 text-[13px] font-semibold text-on-accent">{action.label.replace(/^Adicionar o livro .*/, 'Adicionar')}</button>}
        </div>
      ) : (
        <p className="mt-2.5 rounded-xl bg-accent-soft p-2.5 text-[13px]"><b className="block font-serif text-[15px] font-normal">Último livro da série</b>Você chegou ao fim de {series.name}.</p>
      )}
    </section>
  )
}

/** Right after closing a book of a series: the next volume, to start or to add. */
export function NextVolumeSheet({ book, series, onClose }: { book: Book; series: Series; onClose: () => void }) {
  const next = nextIn(series, book)
  const action = useNextAction(series, next)
  const n = book.series_number != null ? `livro ${numLabel(book.series_number)}` : 'livro'
  return (
    <Sheet open onClose={onClose} eyebrow={`Ao terminar ${book.title}`} title={next ? `Fim do ${n} de ${series.name}` : `Fim de ${series.name}`}>
      <div className="mt-2 text-center">
        {next?.book ? (
          <>
            <div className="mx-auto mt-2 w-fit"><Cover title={next.book.title} authors={next.book.authors} url={next.book.cover_url} spine={next.book.spine_color} width={84} /></div>
            <p className="mt-3 text-[14.5px] text-muted">O próximo é <b className="font-serif text-[16px] font-normal text-ink">{next.book.title}</b>{next.book.status === 'quero_ler' ? ', e ele já está na sua estante.' : next.book.status === 'quero_comprar' ? ', e ele está na sua lista de compras.' : `, ${STATUS_LABEL[next.book.status].toLowerCase()}.`}</p>
          </>
        ) : next ? (
          <p className="mt-2 text-[14.5px] text-muted">O próximo é o <b className="text-ink">livro {numLabel(next.missing!)}</b>. Ele não está na sua estante.</p>
        ) : (
          <p className="mt-2 font-serif text-[16px] italic text-muted">Você leu a série até o último volume que está na estante.</p>
        )}
        <div className="mt-4 flex gap-2">
          <button type="button" onClick={onClose} className="h-12 flex-1 rounded-full border border-line-strong font-semibold">Agora não</button>
          {action && <button type="button" onClick={() => { onClose(); void action.go() }} className="h-12 flex-1 rounded-full bg-accent font-semibold text-on-accent">{action.label}</button>}
        </div>
      </div>
    </Sheet>
  )
}

/**
 * Home: a series left halfway. Series where you have read something and the next volume is still ahead,
 * with nothing of it being read right now (that one is already under "Lendo agora"); the most recently read first.
 */
export function ContinueSeries() {
  const { books } = useData()
  const pick = useMemo(() => {
    const out: { s: Series; next: NonNullable<ReturnType<typeof nextIn>>; read: number; last: string }[] = []
    for (const s of seriesOf(books).values()) {
      const read = s.books.filter((b) => b.status === 'lido')
      if (!read.length || s.books.some((b) => b.status === 'lendo') || abandonedIn(s)) continue
      const lastRead = read[read.length - 1]
      const next = nextIn(s, lastRead)
      if (!next || next.book?.status === 'lido') continue
      out.push({ s, next, read: progressOf(s).read, last: lastRead.end_date ?? lastRead.updated_at })
    }
    return out.sort((a, b) => b.last.localeCompare(a.last))[0] ?? null
  }, [books])
  const action = useNextAction(pick?.s ?? ({} as Series), pick?.next ?? null)
  if (!pick || !action) return null
  const { s, next, read } = pick
  const { total } = progressOf(s)
  return (
    <section className="mt-[22px] overflow-hidden rounded-2xl bg-[linear-gradient(135deg,#2b3d33,#1f4d3a)] p-4 text-[#f4eee3]">
      <Link to={seriesPath(s.key)} className="block">
        <p className="text-[12px] font-medium uppercase tracking-[.14em] text-[#f4eee3]/70">Continue a série</p>
        <h2 className="mt-1.5 font-serif text-[21px] font-normal leading-tight">{s.name}</h2>
        <p className="mt-1 text-[13px] opacity-85">Você leu {read} de {total}. {next.book ? 'O próximo já está na sua estante.' : 'O próximo ainda não está na estante.'}</p>
        <span className="mt-2.5 flex gap-1" aria-hidden="true">
          {Array.from({ length: Math.min(total, 14) }, (_, i) => (
            <i key={i} className={`h-1 w-[22px] rounded-full ${i < read ? 'bg-[#f4eee3]' : i === read ? 'bg-gold' : 'bg-[#f4eee3]/25'}`} />
          ))}
        </span>
      </Link>
      <div className="mt-3 flex items-center gap-3">
        {next.book
          ? <Cover title={next.book.title} authors={next.book.authors} url={next.book.cover_url} spine={next.book.spine_color} width={46} />
          : <span className="grid aspect-[2/3] w-[46px] flex-none place-items-center rounded-[3px] border-[1.5px] border-dashed border-[#f4eee3]/50 text-lg">+</span>}
        <span className="min-w-0 flex-1 font-serif text-[16px] leading-tight">
          <span className="block truncate">{next.book ? next.book.title : `Livro ${numLabel(next.missing!)}`}</span>
          <small className="font-sans text-xs opacity-75">{next.book ? `livro ${numLabel(next.book.series_number) || '?'} · ${STATUS_LABEL[next.book.status]}` : 'ainda não está na estante'}</small>
        </span>
        <button type="button" onClick={() => void action.go()} className="h-10 flex-none rounded-full bg-[#f4eee3] px-4 text-[13.5px] font-semibold text-[#1f4d3a]">{next.book ? action.label : 'Adicionar'}</button>
      </div>
    </section>
  )
}
