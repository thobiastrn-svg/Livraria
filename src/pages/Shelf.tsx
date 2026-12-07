import { useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type MouseEvent } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { useData } from '../context/DataContext'
import { useToast } from '../context/ToastContext'
import { Cover } from '../components/Cover'
import { Icon, type IconName } from '../components/Icon'
import { Chip, Empty, PageTitle, ProgressBar, SearchField, Segmented, Skeleton, Stars } from '../components/ui'
import { flip, measure, motionLevel, rememberCover, type Rects } from '../lib/motion'
import { bookColors, hue, isLight } from '../lib/color'
import { pct, surname } from '../lib/stats'
import { FORMAT_LABEL, FORMATS, STATUS_LABEL, STATUS_ORDER, type Book, type Format, type Status } from '../lib/types'
import { usePref } from '../lib/usePref'

type View = 'case' | 'grid' | 'list'
type CaseMode = 'spine' | 'front'
type Group = 'status' | 'cat' | 'aut' | 'cor' | 'custom' | 'manual'
type Sort = 'rec' | 'tit' | 'aut' | 'nota' | 'prog'

const VIEWS: View[] = ['case', 'grid', 'list']
const MODES: CaseMode[] = ['spine', 'front']
const GROUPS: Group[] = ['status', 'cat', 'aut', 'cor', 'custom', 'manual']
const SORTS: Sort[] = ['rec', 'tit', 'aut', 'nota', 'prog']
const GROUP_LABEL: Record<Group, string> = { status: 'Por status', cat: 'Categoria', aut: 'Autor A–Z', cor: 'Por cor', custom: 'Minhas estantes', manual: 'Minha ordem' }
const HEIGHTS = [118, 128, 108, 132, 122, 114]
const LOANS = 'Emprestados'
const LOANS_OUT = 'Fora de casa'

/** "há 3 dias", "há 2 sem.", "há 1 mês" since the book was lent. */
function loanedAgo(date: string) {
  const days = Math.max(0, Math.round((Date.now() - new Date(`${date.slice(0, 10)}T12:00:00`).getTime()) / 86400000))
  if (days === 0) return 'desde hoje'
  if (days === 1) return 'desde ontem'
  if (days < 14) return `há ${days} dias`
  if (days < 60) return `há ${Math.round(days / 7)} sem.`
  const m = Math.round(days / 30)
  return m < 12 ? `há ${m} ${m === 1 ? 'mês' : 'meses'}` : `há ${Math.floor(days / 365)} ${days < 730 ? 'ano' : 'anos'}`
}

function seed(id: string) {
  let h = 0
  for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) | 0
  return Math.abs(h)
}

const byManual = (a: Book, b: Book) =>
  (a.shelf_order ?? Number.MAX_SAFE_INTEGER) - (b.shelf_order ?? Number.MAX_SAFE_INTEGER) || a.created_at.localeCompare(b.created_at)

export function Shelf() {
  const { books, shelves, links, saveOrder, loading } = useData()
  const toast = useToast()
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const status = (params.get('status') as Status | 'emprestados' | null) ?? 'all'
  const loans = useMemo(() => books.filter((b) => b.loaned_to), [books])
  const [query, setQuery] = useState('')
  const [format, setFormat] = useState<'all' | Format>('all')
  const [view, setView] = usePref<View>('shelf.view', 'case', VIEWS)
  const [mode, setMode] = usePref<CaseMode>('shelf.mode', 'spine', MODES)
  const [group, setGroup] = usePref<Group>('shelf.group', 'status', GROUPS)
  const [sort, setSort] = usePref<Sort>('shelf.sort', 'rec', SORTS)
  const [arranging, setArranging] = useState(false)
  const [order, setOrder] = useState<string[]>([])
  const [lifted, setLifted] = useState<string | null>(null)

  const setStatus = (s: Status | 'all' | 'emprestados') => {
    const next = new URLSearchParams(params)
    if (s === 'all') next.delete('status')
    else next.set('status', s)
    setParams(next, { replace: true })
  }

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return books.filter((b) =>
      (status === 'all' || (status === 'emprestados' ? !!b.loaned_to : b.status === status)) &&
      (format === 'all' || b.format === format) &&
      (!q || [b.title, b.authors ?? '', b.isbn ?? '', ...b.categories].join(' ').toLowerCase().includes(q)))
  }, [books, status, format, query])

  const sorted = useMemo(() => {
    const l = [...filtered]
    if (sort === 'tit') l.sort((a, b) => a.title.localeCompare(b.title))
    if (sort === 'aut') l.sort((a, b) => surname(a.authors).localeCompare(surname(b.authors)))
    if (sort === 'nota') l.sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0))
    if (sort === 'prog') l.sort((a, b) => pct(b) - pct(a))
    return l
  }, [filtered, sort])

  const counts = useMemo(() => {
    const c: Record<string, number> = { all: books.length }
    for (const s of STATUS_ORDER) c[s] = books.filter((b) => b.status === s).length
    return c
  }, [books])

  const groups = useMemo((): [string, Book[]][] => {
    if (arranging) {
      const byId = new Map(books.map((b) => [b.id, b]))
      return [['Minha ordem', order.map((id) => byId.get(id)!).filter((b) => b && filtered.includes(b))]]
    }
    // the loaned books, out of the house: a shelf of their own
    if (status === 'emprestados') return [[LOANS_OUT, filtered]]
    if (group === 'status') {
      const out = STATUS_ORDER.map((s) => [STATUS_LABEL[s], filtered.filter((b) => b.status === s)] as [string, Book[]])
      out.push([LOANS, filtered.filter((b) => b.loaned_to)])
      return out.filter((g) => g[1].length)
    }
    if (group === 'cat') {
      const m = new Map<string, Book[]>()
      for (const b of filtered) {
        const c = b.categories[0] ?? 'Sem categoria'
        m.set(c, [...(m.get(c) ?? []), b])
      }
      return [...m.entries()].sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0]))
    }
    if (group === 'aut') return [['Autores de A a Z', [...filtered].sort((a, b) => surname(a.authors).localeCompare(surname(b.authors)))]]
    if (group === 'cor') return [['Arco-íris', [...filtered].sort((a, b) => hue(bookColors(a.title, a.spine_color)[0]) - hue(bookColors(b.title, b.spine_color)[0]))]]
    if (group === 'custom') {
      const out: [string, Book[]][] = shelves.map((s) => {
        const ids = new Set(links.filter((l) => l.shelf_id === s.id).map((l) => l.book_id))
        return [s.name, filtered.filter((b) => ids.has(b.id))]
      })
      const inAny = new Set(links.map((l) => l.book_id))
      out.push(['Sem estante', filtered.filter((b) => !inAny.has(b.id))])
      return out.filter((g) => g[1].length)
    }
    return [['Minha ordem', [...filtered].sort(byManual)]]
  }, [arranging, order, books, filtered, group, shelves, links, status])

  const startArranging = () => {
    setGroup('manual')
    setOrder([...books].sort(byManual).map((b) => b.id))
    setLifted(null)
    setArranging(true)
  }

  const finishArranging = async () => {
    setArranging(false)
    setLifted(null)
    await saveOrder(order)
    toast('Ordem da estante salva')
  }

  // when the filter, grouping or order changes, the books slide to their new places
  const listRef = useRef<HTMLDivElement>(null)
  const rects = useRef<Rects>(new Map())
  const flipKey = `${view}|${mode}|${status}|${format}|${group}|${sort}|${query}|${arranging}|${order.join()}`
  const lastKey = useRef(flipKey)
  useLayoutEffect(() => {
    if (lastKey.current !== flipKey) {
      lastKey.current = flipKey
      flip(listRef.current, rects.current)
    }
    rects.current = measure(listRef.current)
  })

  const tap = (b: Book, e?: MouseEvent<HTMLElement>) => {
    if (!arranging) {
      const el = e?.currentTarget
      const cover = el?.querySelector('.cover-shell')
      if (cover) rememberCover(cover.getBoundingClientRect())
      const spine = el?.querySelector<HTMLElement>('.book-spine')
      // the spine is pulled from the shelf before the book opens
      if (spine && motionLevel() !== 'off') {
        const a = spine.animate(
          [{ transform: 'none' }, { transform: 'translateY(-16px) rotate(-5deg)' }],
          { duration: 240, easing: 'cubic-bezier(.3, 1.3, .5, 1)', fill: 'forwards' },
        )
        a.onfinish = () => { navigate(`/livro/${b.id}`); a.cancel() }
        return
      }
      return navigate(`/livro/${b.id}`)
    }
    if (!lifted) return setLifted(b.id)
    if (lifted === b.id) return setLifted(null)
    const next = order.filter((id) => id !== lifted)
    next.splice(next.indexOf(b.id), 0, lifted)
    setOrder(next)
    setLifted(null)
  }

  const moveToEnd = () => {
    if (!lifted) return
    setOrder([...order.filter((id) => id !== lifted), lifted])
    setLifted(null)
  }

  const viewIcons: [View, IconName, string][] = [['case', 'case', 'Estante'], ['grid', 'grid', 'Grade'], ['list', 'list', 'Lista']]

  return (
    <>
      <PageTitle
        title="A estante"
        subtitle={`${books.length} ${books.length === 1 ? 'volume' : 'volumes'}${loans.length ? ` · ${loans.length} ${loans.length === 1 ? 'emprestado' : 'emprestados'}` : ''}`}
        right={
          <div className="flex gap-0.5 rounded-full border border-line p-[3px]">
            {viewIcons.map(([v, icon, label]) => (
              <button
                key={v}
                type="button"
                aria-label={label}
                aria-pressed={view === v}
                onClick={() => { setView(v); setArranging(false); setLifted(null) }}
                className={`grid h-[38px] w-[38px] place-items-center rounded-full ${view === v ? 'bg-accent text-on-accent' : 'text-muted'}`}
              >
                <Icon name={icon} size={18} />
              </button>
            ))}
          </div>
        }
      />

      <div className="mt-4 flex">
        <SearchField value={query} onChange={setQuery} placeholder="Procurar título, autor…" label="Buscar na estante" />
      </div>

      <div className="no-scrollbar -mx-6 mt-3.5 flex gap-2 overflow-x-auto px-6">
        {(['all', ...STATUS_ORDER] as const).map((s) => (
          <Chip key={s} on={status === s} onClick={() => setStatus(s)}>
            {s === 'all' ? 'Todos' : `${STATUS_LABEL[s]} · ${counts[s]}`}
          </Chip>
        ))}
        {loans.length > 0 && (
          <button
            type="button"
            aria-pressed={status === 'emprestados'}
            onClick={() => setStatus('emprestados')}
            className={`chip-loan flex h-[34px] flex-none items-center gap-1.5 whitespace-nowrap rounded-full border px-3.5 text-[13px] ${status === 'emprestados' ? 'on font-semibold' : ''}`}
          >
            <i className="chip-tag" aria-hidden="true" />Emprestados · {loans.length}
          </button>
        )}
      </div>

      {view === 'case' ? (
        <>
          <div className="mt-3 flex gap-2">
            <Segmented className="flex-1" value={mode} onChange={setMode} options={[['spine', 'Lombadas'], ['front', 'Capas']]} />
            <button
              type="button"
              onClick={arranging ? finishArranging : startArranging}
              className={`h-11 rounded-full border px-4 text-[14px] ${arranging ? 'border-ink bg-ink font-semibold text-bg' : 'border-line'}`}
            >
              {arranging ? 'Concluir' : 'Arrumar'}
            </button>
          </div>
          {!arranging && (
            <div className="no-scrollbar -mx-6 mt-2.5 flex gap-2 overflow-x-auto px-6">
              {GROUPS.filter((g) => g !== 'custom' || shelves.length > 0).map((g) => (
                <Chip key={g} subtle on={group === g} onClick={() => setGroup(g)}>{GROUP_LABEL[g]}</Chip>
              ))}
            </div>
          )}
        </>
      ) : (
        <div className="mt-3 flex justify-between gap-2">
          <select aria-label="Formato" value={format} onChange={(e) => setFormat(e.target.value as 'all' | Format)} className="h-[38px] rounded-lg border border-line bg-bg px-2.5 text-sm">
            <option value="all">Todos os formatos</option>
            {FORMATS.map((f) => <option key={f} value={f}>{FORMAT_LABEL[f]}</option>)}
          </select>
          <select aria-label="Ordenar" value={sort} onChange={(e) => setSort(e.target.value as Sort)} className="h-[38px] rounded-lg border border-line bg-bg px-2.5 text-sm">
            <option value="rec">Mais recentes</option>
            <option value="tit">Título</option>
            <option value="aut">Autor</option>
            <option value="nota">Nota</option>
            <option value="prog">Progresso</option>
          </select>
        </div>
      )}

      <div ref={listRef}>
      {books.length === 0 && loading ? (
        <Skeleton variant="shelf" />
      ) : books.length === 0 ? (
        <Empty>
          Sua estante está vazia.
          <br />
          <Link to="/adicionar" className="mt-3 inline-block font-semibold text-accent">Adicionar um livro</Link>
        </Empty>
      ) : filtered.length === 0 ? (
        <Empty>Nenhum livro encontrado com essa busca ou filtro.</Empty>
      ) : view === 'case' ? (
        <>
          {arranging && (
            <p className="mt-3.5 rounded-lg bg-accent-soft px-3 py-2.5 text-sm">
              Toque num livro para pegá-lo. Depois toque no livro que deve ficar à direita dele, ou em Fim.
            </p>
          )}
          {groups.map(([name, list]) => !arranging && (status === 'emprestados' || (group === 'status' && name === LOANS)) ? (
            <section key={name}>
              <div className="mb-2 mt-[18px] flex items-baseline justify-between">
                <h2 className="font-serif text-[19px] italic text-wood-ink">{name}</h2>
                <span className="text-[13px] text-muted">{list.length} {list.length === 1 ? 'livro' : 'livros'}</span>
              </div>
              <div className="case case-loans">
                {list.map((b, i) => (
                  <button key={b.id} data-flip={`fora-${b.id}`} type="button" onClick={(e) => tap(b, e)} aria-label={`${b.title}, com ${b.loaned_to}`} className="case-slot">
                    <Cover title={b.title} authors={b.authors} url={b.cover_url} spine={b.spine_color} width={70} />
                    <i className="loan-tag" style={{ animationDelay: `${-i * 0.9}s` }} aria-hidden="true">
                      <span>com {b.loaned_to}{b.loaned_at && <small>{loanedAgo(b.loaned_at)}</small>}</span>
                    </i>
                  </button>
                ))}
              </div>
            </section>
          ) : (
            <section key={name}>
              <div className="mb-2 mt-[18px] flex items-baseline justify-between">
                <h2 className="font-serif text-[19px] italic text-wood-ink">{name}</h2>
                <span className="text-[13px] text-muted">{list.length} {list.length === 1 ? 'livro' : 'livros'}</span>
              </div>
              <div className={`case ${mode === 'spine' ? 'case-spines' : 'case-covers'}`}>
                {list.map((b) => (mode === 'spine' ? (
                  <SpineSlot key={b.id} book={b} lifted={lifted === b.id} onTap={(e) => tap(b, e)} />
                ) : (
                  <button key={b.id} data-flip={b.id} type="button" onClick={(e) => tap(b, e)} aria-label={b.title} className={`case-slot ${lifted === b.id ? 'lifted' : ''}`}>
                    <Cover title={b.title} authors={b.authors} url={b.cover_url} spine={b.spine_color} width={66} />
                  </button>
                )))}
                {arranging && (
                  <button type="button" onClick={moveToEnd} className="case-slot w-10 items-center justify-center rounded-md border-[1.5px] border-dashed border-muted text-[11px] text-muted">
                    Fim
                  </button>
                )}
              </div>
            </section>
          ))}
          {!arranging && (
            <p className="mt-3 text-center text-xs text-muted">
              {status === 'emprestados'
                ? 'Toque num livro para ver os detalhes ou marcar como devolvido'
                : mode === 'spine' ? 'A fita vermelha marca o livro que você está lendo' : 'Toque numa capa para abrir o livro'}
            </p>
          )}
        </>
      ) : view === 'grid' ? (
        <div className="mt-4 grid grid-cols-3 gap-x-3 gap-y-[18px] sm:grid-cols-4">
          {sorted.map((b) => (
            <Link key={b.id} data-flip={b.id} to={`/livro/${b.id}`} className="flex flex-col gap-1.5">
              <Cover title={b.title} authors={b.authors} url={b.cover_url} spine={b.spine_color} width="100%" />
              {b.status === 'lendo' && b.pages ? <ProgressBar value={pct(b)} className="h-1" /> : null}
              <span className="line-clamp-2 text-[13px] font-semibold leading-tight">{b.title}</span>
              <span className="truncate text-[13px] text-muted">{b.authors}</span>
            </Link>
          ))}
        </div>
      ) : (
        <div className="mt-2.5">
          {sorted.map((b) => (
            <Link key={b.id} data-flip={b.id} to={`/livro/${b.id}`} className="flex items-center gap-3 border-b border-line py-3">
              <Cover title={b.title} authors={b.authors} url={b.cover_url} spine={b.spine_color} width={40} />
              <span className="flex flex-1 flex-col gap-0.5">
                <b className="text-sm">{b.title}</b>
                <span className="truncate text-[13px] text-muted">{b.authors}</span>
                <span className="flex items-center gap-1.5">
                  <StatusPill status={b.status} />
                  {b.loaned_to
                    ? <span className="loan-pill truncate rounded-full px-2 py-px text-xs">com {b.loaned_to}{b.loaned_at ? ` · ${loanedAgo(b.loaned_at)}` : ''}</span>
                    : <span className="text-[13px] text-muted">{FORMAT_LABEL[b.format]}</span>}
                </span>
              </span>
              {b.rating ? <span className="text-[13px]"><Stars value={b.rating} /></span> : null}
            </Link>
          ))}
        </div>
      )}
      </div>
    </>
  )
}

function SpineSlot({ book, lifted, onTap }: { book: Book; lifted: boolean; onTap: (e: MouseEvent<HTMLElement>) => void }) {
  const [c1, c2] = bookColors(book.title, book.spine_color)
  const width = Math.round(17 + (Math.min(book.pages ?? 280, 700) / 700) * 28)
  const height = HEIGHTS[seed(book.id) % HEIGHTS.length]
  const style = { width, '--c1': c1, '--c2': c2 } as CSSProperties
  return (
    <button type="button" data-flip={book.id} onClick={onTap} aria-label={`${book.title}, ${book.authors ?? ''}`} className={`case-slot ${lifted ? 'lifted' : ''}`} style={style}>
      {book.status === 'lendo' && <i className="ribbon" style={{ bottom: height - 16 }} />}
      {book.loaned_to && <i className="spine-tag" style={{ top: `calc(var(--rh) - ${height - 4}px)` }} aria-hidden="true" />}
      <span className={`book-spine ${isLight(c1) ? 'light' : ''}`} style={{ height }}>
        <b>{book.title}</b>
      </span>
    </button>
  )
}

export function StatusPill({ status }: { status: Status }) {
  const look = status === 'lendo' ? 'bg-seal-soft text-seal' : status === 'lido' ? 'bg-accent-soft text-accent' : 'bg-surface2 text-ink'
  return <span className={`rounded-full px-2 py-px text-xs font-semibold ${look}`}>{STATUS_LABEL[status]}</span>
}
