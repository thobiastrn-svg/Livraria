import { useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useData } from '../context/DataContext'
import { useToast } from '../context/ToastContext'
import { Cover } from '../components/Cover'
import { Sheet } from '../components/Sheet'
import { addVolumePath } from '../components/SeriesParts'
import { BackHeader, Empty, ProgressBar, SearchField } from '../components/ui'
import { numLabel, progressOf, seriesKey, seriesOf } from '../lib/series'
import { fmtDate, daysBetween } from '../lib/dates'
import { STATUS_LABEL, type Book } from '../lib/types'

const PILL: Record<Book['status'], string> = {
  lido: 'bg-accent-soft text-accent',
  lendo: 'bg-seal-soft text-seal',
  quero_ler: 'bg-surface2 text-wood-ink',
  quero_comprar: 'bg-amber-soft text-amber',
  abandonado: 'bg-surface2 text-muted',
}
const DOT: Record<Book['status'], string> = {
  lido: 'border-accent bg-accent text-on-accent',
  lendo: 'border-seal bg-seal text-white',
  quero_ler: 'border-line-strong bg-bg text-muted',
  quero_comprar: 'border-dashed border-amber bg-bg text-amber',
  abandonado: 'border-line-strong bg-bg text-muted',
}
const monthYear = (d: string) => fmtDate(d).replace(/^\d+ /, '')

/** A series: every volume on a timeline, what was read and what is missing. */
export function SeriesPage() {
  const { key = '' } = useParams()
  const { books, updateBooks, loading } = useData()
  const toast = useToast()
  const navigate = useNavigate()
  const s = useMemo(() => seriesOf(books).get(seriesKey(decodeURIComponent(key))), [books, key])
  const [editTotal, setEditTotal] = useState<string | null>(null)
  const [editName, setEditName] = useState<string | null>(null)
  const [adding, setAdding] = useState(false)
  const [q, setQ] = useState('')

  if (!s) return (<><BackHeader title="Série" />{!loading && <Empty>Esta série não tem mais livros na sua estante.</Empty>}</>)

  const read = s.books.filter((b) => b.status === 'lido')
  const reading = s.books.filter((b) => b.status === 'lendo')
  const { read: readCount, total } = progressOf(s)
  const authors = [...new Set(s.books.map((b) => (b.authors ?? '').split(',')[0].trim()).filter(Boolean))].join(', ')
  const started = s.books.map((b) => b.start_date).filter((d): d is string => !!d).sort()[0]
  const pages = read.reduce((t, b) => t + (b.pages ?? 0), 0) + reading.reduce((t, b) => t + (b.current_page ?? 0), 0)
  const ends = read.map((b) => b.end_date).filter((d): d is string => !!d).sort()

  // the timeline: books in order, with the missing numbers in their places
  const rows: ({ b: Book } | { n: number })[] = []
  const gaps = [...s.missing]
  for (const b of s.books) {
    while (gaps.length && b.series_number != null && gaps[0] < b.series_number) rows.push({ n: gaps.shift()! })
    rows.push({ b })
  }
  for (const n of gaps) rows.push({ n })

  const detail = (b: Book) => {
    if (b.status === 'lido') {
      const d = b.start_date && b.end_date && b.end_date >= b.start_date ? daysBetween(b.start_date, b.end_date) : 0
      return b.end_date ? `em ${monthYear(b.end_date)}${d ? ` · ${d} ${d === 1 ? 'dia' : 'dias'}` : ''}` : ''
    }
    if (b.status === 'lendo') return b.pages ? `p. ${b.current_page} de ${b.pages}` : 'agora'
    return 'na estante'
  }

  const saveTotal = async () => {
    const n = editTotal?.trim() ? Math.round(Number(editTotal)) : null
    if (n != null && (!Number.isFinite(n) || n < 1 || n > 500)) return toast('O total deve ser um número de 1 a 500.')
    if (await updateBooks(s.books.map((b) => b.id), { series_total: n })) { setEditTotal(null); toast(n ? `${s.name}: ${n} volumes` : 'Total de volumes apagado') }
  }

  // a new name for the whole series, on every volume at once
  const saveName = async () => {
    const name = editName?.replace(/\s+/g, ' ').trim() ?? ''
    if (!name) return toast('Escreva o nome da série.')
    if (name.length > 120) return toast('O nome da série pode ter até 120 letras.')
    if (name === s.name) return setEditName(null)
    const other = seriesOf(books).get(seriesKey(name))
    const joins = other && other.key !== s.key
    if (await updateBooks(s.books.map((b) => b.id), { series_name: name })) {
      setEditName(null)
      toast(joins ? `Os livros se juntaram à série ${other!.name}, que já estava na estante.` : `A série agora se chama ${name}`)
      navigate(`/serie/${encodeURIComponent(seriesKey(name))}`, { replace: true })
    }
  }

  // books of the shelf that could join: same author first
  const au = seriesKey(s.books[0].authors?.split(',')[0])
  const candidates = books
    .filter((b) => !b.series_name?.trim())
    .filter((b) => !q.trim() || `${b.title} ${b.authors ?? ''}`.toLowerCase().includes(q.trim().toLowerCase()))
    .sort((a, b) => Number(seriesKey(b.authors?.split(',')[0]) === au) - Number(seriesKey(a.authors?.split(',')[0]) === au) || a.title.localeCompare(b.title))
    .slice(0, 40)
  const join = async (b: Book) => {
    const n = s.missing[0] ?? Math.floor(Math.max(0, ...s.books.map((x) => x.series_number ?? 0))) + 1
    // past the total the reader set: the series grows by one, instead of reading "4 de 3"
    const grows = s.total != null && n > s.total
    if (grows && !(await updateBooks(s.books.map((x) => x.id), { series_total: n }))) return
    if (await updateBooks([b.id], { series_name: s.name, series_number: n, series_total: grows ? n : s.total })) {
      toast(`${b.title} entrou na série como livro ${n}${grows ? `, e a série passou a ter ${n} volumes` : ''}. Dá para mudar o número em Editar.`)
    }
  }

  return (
    <>
      <BackHeader />
      <p className="eyebrow mt-2">Série{authors ? ` · ${authors}` : ''}</p>
      <h1 className="mt-1 font-serif text-[30px] font-normal leading-[1.1]">{s.name}</h1>

      <div className="mt-4 grid grid-cols-3 gap-2.5">
        <div className="rounded-xl border border-line bg-surface p-2.5"><b className="block font-serif text-[24px] font-normal">{readCount}<span className="text-[15px] text-muted"> de {total}</span></b><small className="text-xs text-muted">lidos</small></div>
        <div className="rounded-xl border border-line bg-surface p-2.5"><b className="block font-serif text-[24px] font-normal">{reading.length}</b><small className="text-xs text-muted">lendo agora</small></div>
        <div className="rounded-xl border border-line bg-surface p-2.5"><b className="block font-serif text-[24px] font-normal">{s.missing.length}</b><small className="text-xs text-muted">faltam na estante</small></div>
      </div>
      <ProgressBar value={total ? (readCount / total) * 100 : 0} className="mt-3.5 h-1.5" />
      {(started || pages > 0) && (
        <p className="mt-2 text-xs text-muted">
          {[started && (ends.length === s.books.length && ends.length ? `Lida de ${monthYear(started)} a ${monthYear(ends[ends.length - 1])}` : `Lendo desde ${monthYear(started)}`), pages > 0 && `${pages.toLocaleString('pt-BR')} páginas lidas na série`].filter(Boolean).join(' · ')}
        </p>
      )}

      <ol className="relative mt-4 before:absolute before:bottom-3.5 before:left-[13px] before:top-3.5 before:w-0.5 before:bg-line-strong">
        {rows.map((r) => 'b' in r ? (
          <li key={r.b.id}>
            <Link to={`/livro/${r.b.id}`} className="relative flex items-center gap-3 py-2">
              <span className={`relative z-[1] grid h-7 w-7 flex-none place-items-center rounded-full border-2 text-[11.5px] font-semibold ${DOT[r.b.status]}`}>{numLabel(r.b.series_number) || '·'}</span>
              <Cover title={r.b.title} authors={r.b.authors} url={r.b.cover_url} spine={r.b.spine_color} width={36} />
              <span className="min-w-0 flex-1">
                <b className="block truncate font-serif text-[15.5px] font-normal leading-tight">{r.b.title}</b>
                <small className="text-[12.5px] text-muted"><span className={`rounded-full px-2 py-px text-[11.5px] font-semibold ${PILL[r.b.status]}`}>{STATUS_LABEL[r.b.status]}</span> {detail(r.b)}</small>
              </span>
            </Link>
          </li>
        ) : (
          <li key={`gap-${r.n}`} className="relative flex items-center gap-3 py-2">
            <span className="relative z-[1] grid h-7 w-7 flex-none place-items-center rounded-full border-2 border-dashed border-line-strong bg-bg text-[11.5px] font-semibold text-muted">{r.n}</span>
            <span className="aspect-[2/3] w-9 flex-none rounded-[3px] border-[1.5px] border-dashed border-line-strong" />
            <span className="min-w-0 flex-1"><b className="block font-serif text-[15.5px] font-normal italic text-muted">Livro {r.n}</b><small className="text-[12.5px] text-muted">não está na estante</small></span>
            <button type="button" onClick={() => navigate(addVolumePath(s, r.n))} className="h-8 rounded-full border border-accent px-3 text-[12.5px] font-semibold text-accent">Adicionar</button>
          </li>
        ))}
      </ol>

      <div className="mt-4 rounded-xl border border-line bg-surface px-3.5 py-3">
        {editName === null ? (
          <div className="flex items-center justify-between gap-3">
            <span className="min-w-0 text-[14px]">Nome da série<small className="mt-0.5 block truncate text-xs text-muted">{s.name}</small></span>
            <button type="button" onClick={() => setEditName(s.name)} className="text-[15px] font-semibold text-accent">Renomear</button>
          </div>
        ) : (
          <form onSubmit={(e) => { e.preventDefault(); void saveName() }}>
            <label className="text-[14px]" htmlFor="series-name">Nome da série</label>
            <input id="series-name" className="field mt-1.5" value={editName} onChange={(e) => setEditName(e.target.value)} autoFocus autoComplete="off" />
            <small className="mt-1.5 block text-xs text-muted">Muda o nome em todos os {s.books.length} {s.books.length === 1 ? 'livro' : 'livros'} da série.</small>
            <div className="mt-2.5 flex justify-end gap-2">
              <button type="button" onClick={() => setEditName(null)} className="h-10 rounded-full px-3.5 text-sm font-semibold text-muted">Cancelar</button>
              <button type="submit" className="h-10 rounded-full bg-accent px-3.5 text-sm font-semibold text-on-accent">Salvar</button>
            </div>
          </form>
        )}
      </div>

      <div className="mt-2.5 flex items-center justify-between gap-3 rounded-xl border border-line bg-surface px-3.5 py-3">
        <span className="text-[14px]">Volumes da série<small className="mt-0.5 block text-xs text-muted">{s.total ? `Você definiu: ${s.total}` : 'Sem total: só os buracos na numeração aparecem como faltando'}</small></span>
        {editTotal === null ? (
          <button type="button" onClick={() => setEditTotal(s.total ? String(s.total) : '')} className="text-[15px] font-semibold text-accent">{s.total ? 'Editar' : 'Definir'}</button>
        ) : (
          <span className="flex items-center gap-2">
            <input className="field w-[70px]" inputMode="numeric" value={editTotal} onChange={(e) => setEditTotal(e.target.value.replace(/\D/g, ''))} aria-label="Total de volumes" autoFocus />
            <button type="button" onClick={() => void saveTotal()} className="h-10 rounded-full bg-accent px-3.5 text-sm font-semibold text-on-accent">Salvar</button>
          </span>
        )}
      </div>
      <button type="button" onClick={() => setAdding(true)} className="mt-3 flex h-12 w-full items-center justify-center rounded-full border border-line-strong font-semibold">Adicionar livros da estante a esta série</button>
      <button type="button" onClick={() => navigate(addVolumePath(s, s.missing[0] ?? null))} className="mt-2 flex h-12 w-full items-center justify-center rounded-full font-semibold text-accent">Buscar um livro novo da série</button>

      <Sheet open={adding} onClose={() => setAdding(false)} eyebrow={s.name} title="Livros da sua estante">
        <p className="mt-1 text-sm text-muted">Toque num livro para juntá-lo à série. Ele entra com o próximo número, e dá para mudar em Editar.</p>
        <div className="mt-3"><SearchField value={q} onChange={setQ} placeholder="Procurar título ou autor" label="Procurar na estante" /></div>
        <ul className="mt-2">
          {candidates.map((b) => (
            <li key={b.id}>
              <button type="button" onClick={() => void join(b)} className="flex w-full items-center gap-3 border-b border-line py-2.5 text-left">
                <Cover title={b.title} authors={b.authors} url={b.cover_url} spine={b.spine_color} width={34} />
                <span className="min-w-0 flex-1"><b className="block truncate text-sm">{b.title}</b><small className="block truncate text-[12.5px] text-muted">{b.authors}</small></span>
                <span className="text-sm font-semibold text-accent">Juntar</span>
              </button>
            </li>
          ))}
          {!candidates.length && <li className="py-4 text-center text-sm text-muted">Nenhum livro sem série encontrado.</li>}
        </ul>
      </Sheet>
    </>
  )
}
