import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type MouseEvent } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { useData } from '../context/DataContext'
import { useToast } from '../context/ToastContext'
import { Cover } from '../components/Cover'
import { Icon, type IconName } from '../components/Icon'
import { Chip, Empty, PageTitle, ProgressBar, SearchField, Segmented, Skeleton, Stars } from '../components/ui'
import { flip, measure, motionLevel, rememberCover, type Rects } from '../lib/motion'
import { bookColors, hue, isLight } from '../lib/color'
import { pct, surname } from '../lib/stats'
import { FORMAT_LABEL, FORMATS, STATUS_LABEL, STATUS_ORDER, money, owned, type Book, type Format, type Status } from '../lib/types'
import { usePref } from '../lib/usePref'
import { agoLabel, progressLabel } from '../lib/loans'
import { arrange, numLabel, packRows, seriesKey, seriesOf, type RowItem, type Slot, type SlotSeries } from '../lib/series'
import { Sheet } from '../components/Sheet'
import { OPEN_LOAN } from '../lib/types'

type View = 'case' | 'grid' | 'list'
type CaseMode = 'spine' | 'front'
type Group = 'status' | 'cat' | 'aut' | 'cor' | 'serie' | 'custom'
type Sort = 'rec' | 'tit' | 'aut' | 'nota' | 'prog' | 'minha'

const VIEWS: View[] = ['case', 'grid', 'list']
const MODES: CaseMode[] = ['spine', 'front']
const GROUPS: Group[] = ['status', 'cat', 'aut', 'cor', 'serie', 'custom']
const SORTS: Sort[] = ['rec', 'tit', 'aut', 'nota', 'prog', 'minha']
const SORT_LABEL: Record<Sort, string> = { rec: 'Mais recentes', tit: 'Título', aut: 'Autor', nota: 'Nota', prog: 'Progresso', minha: 'Minha ordem' }
const GROUP_LABEL: Record<Group, string> = { status: 'Por status', cat: 'Categoria', aut: 'Autor A–Z', cor: 'Por cor', serie: 'Série', custom: 'Minhas estantes' }
const GROUP_NOW: Record<Group, string> = { status: 'por status', cat: 'por categoria', aut: 'por autor', cor: 'por cor', serie: 'por série', custom: 'por minhas estantes' }
const TOGETHER = ['on', 'off'] as const
const HEIGHTS = [118, 128, 108, 132, 122, 114]
/** A spine is as thick as the book is long. */
const spineWidth = (b: Book) => Math.round(17 + (Math.min(b.pages ?? 280, 700) / 700) * 28)
/** Each place on the shelf, by how the books stand: spines (with a 3px gap) or covers (8px). */
const slotWidth = (x: Slot, spine: boolean, cover: number) => (spine ? (x.kind === 'gap' ? 22 : spineWidth(x.book)) : cover)
const LOANS = 'Emprestados'
const LOANS_OUT = 'Fora de casa'
const loanedAgo = agoLabel

function seed(id: string) {
  let h = 0
  for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) | 0
  return Math.abs(h)
}

const byManual = (a: Book, b: Book) =>
  (a.shelf_order ?? Number.MAX_SAFE_INTEGER) - (b.shelf_order ?? Number.MAX_SAFE_INTEGER) || a.created_at.localeCompare(b.created_at)

export function Shelf() {
  const { books, shelves, links, saveOrder, loading, loans: allLoans, progress } = useData()
  // how far each borrower is, by your book (only when they share it)
  const lentProgress = (b: Book) => {
    const loan = allLoans.find((l) => l.owner_book_id === b.id && OPEN_LOAN.includes(l.status))
    return progressLabel(progress.find((p) => p.loan_id === loan?.id))
  }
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
  // series stand together, in order
  const [togetherPref, setTogether] = usePref<'on' | 'off'>('shelf.series', 'on', TOGETHER)
  const together = togetherPref === 'on'
  const [organizing, setOrganizing] = useState(false)
  const [arranging, setArranging] = useState(false)
  const [order, setOrder] = useState<string[]>([])
  // what is in hand while arranging: one book, or a whole series, and the shelf it belongs to
  const [lifted, setLifted] = useState<{ ids: string[]; shelf: string } | null>(null)
  const [before, setBefore] = useState<string[]>([])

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
      (!q || [b.title, b.authors ?? '', b.isbn ?? '', b.series_name ?? '', ...b.categories].join(' ').toLowerCase().includes(q)))
  }, [books, status, format, query])

  // the whole series comes to every status shelf: its other volumes match the search and format, whatever their status
  const pool = useMemo(() => {
    const q = query.trim().toLowerCase()
    return books.filter((b) =>
      (format === 'all' || b.format === format) &&
      (!q || [b.title, b.authors ?? '', b.isbn ?? '', b.series_name ?? '', ...b.categories].join(' ').toLowerCase().includes(q)))
  }, [books, format, query])

  // while arranging, the books stand in the order being made; "Minha ordem" is the one saved
  const effSort: Sort = arranging ? 'minha' : sort
  const sorted = useMemo(() => {
    const l = [...filtered]
    if (effSort === 'minha') {
      const rank = arranging ? new Map(order.map((id, i) => [id, i])) : null
      l.sort(rank ? (a, b) => (rank.get(a.id) ?? 1e9) - (rank.get(b.id) ?? 1e9) : byManual)
    }
    if (effSort === 'tit') l.sort((a, b) => a.title.localeCompare(b.title))
    if (effSort === 'aut') l.sort((a, b) => surname(a.authors).localeCompare(surname(b.authors)))
    if (effSort === 'nota') l.sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0))
    if (effSort === 'prog') l.sort((a, b) => pct(b) - pct(a))
    return l
  }, [filtered, sort, effSort, arranging, order])

  const counts = useMemo(() => {
    const c: Record<string, number> = { all: books.length }
    for (const s of STATUS_ORDER) c[s] = books.filter((b) => b.status === s).length
    return c
  }, [books])

  const groups = useMemo((): [string, Book[]][] => {
    // the loaned books, out of the house: a shelf of their own
    if (status === 'emprestados') return [[LOANS_OUT, sorted]]
    if (group === 'status') {
      const out = STATUS_ORDER.map((s) => [STATUS_LABEL[s], sorted.filter((b) => b.status === s)] as [string, Book[]])
      out.push([LOANS, sorted.filter((b) => b.loaned_to)])
      return out.filter((g) => g[1].length)
    }
    if (group === 'cat') {
      const m = new Map<string, Book[]>()
      for (const b of sorted) {
        const c = b.categories[0] ?? 'Sem categoria'
        m.set(c, [...(m.get(c) ?? []), b])
      }
      return [...m.entries()].sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0]))
    }
    if (group === 'aut') return [['Autores de A a Z', [...filtered].sort((a, b) => surname(a.authors).localeCompare(surname(b.authors)))]]
    if (group === 'cor') return [['Arco-íris', [...filtered].sort((a, b) => hue(bookColors(a.title, a.spine_color)[0]) - hue(bookColors(b.title, b.spine_color)[0]))]]
    if (group === 'serie') {
      const all = [...seriesOf(filtered).values()].sort((a, b) => a.name.localeCompare(b.name))
      const out: [string, Book[]][] = all.map((x) => [x.name, x.books])
      const loose = sorted.filter((b) => !b.series_name?.trim())
      if (loose.length) out.push(['Livros avulsos', loose])
      return out
    }
    if (group === 'custom') {
      const out: [string, Book[]][] = shelves.map((s) => {
        const ids = new Set(links.filter((l) => l.shelf_id === s.id).map((l) => l.book_id))
        return [s.name, sorted.filter((b) => ids.has(b.id))]
      })
      const inAny = new Set(links.map((l) => l.book_id))
      out.push(['Sem estante', sorted.filter((b) => !inAny.has(b.id))])
      return out.filter((g) => g[1].length)
    }
    return [['Todos', sorted]]
  }, [sorted, group, shelves, links, status])

  // each shelf laid out: series together, and in the status grouping the whole series with the others marked
  const shelvesOf = useMemo((): { name: string; slots: Slot[]; count: number; packed: boolean }[] => groups.map(([name, list]) => {
    const st = group === 'status' ? STATUS_ORDER.find((x) => STATUS_LABEL[x] === name) : undefined
    const keep = name !== LOANS && status !== 'emprestados' && (together || group === 'serie')
    // series first, whole, on their own rows (not when the shelf is the series itself)
    return { name, slots: arrange(list, { together: keep, pool: st ? pool : undefined, shelfStatus: st }), count: list.length, packed: keep && group !== 'serie' }
  }), [groups, group, status, together, pool])

  // how wide a row of the bookcase is, to know where each row ends
  const listRef = useRef<HTMLDivElement>(null)
  const [caseWidth, setCaseWidth] = useState(0)
  useEffect(() => {
    const el = listRef.current
    if (!el) return
    const ro = new ResizeObserver(() => setCaseWidth(el.clientWidth))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  // covers: six to a row on a phone, never wider than 66px
  const coverW = caseWidth ? Math.max(40, Math.min(66, Math.floor((caseWidth - 21 - 5 * 8) / 6))) : 66
  const coverRh = { '--rh': `${Math.round(coverW * 1.5) + 13}px` } as CSSProperties
  const rowsOf = useMemo(() => {
    const spine = mode === 'spine'
    const m = new Map<string, RowItem[][]>()
    if (caseWidth > 0) for (const sh of shelvesOf) {
      // the case has 10px of padding on each side
      if (sh.packed && sh.slots.some((x) => x.series)) m.set(sh.name, packRows(sh.slots, { width: caseWidth - 21, gap: spine ? 3 : 8, widthOf: (x) => slotWidth(x, spine, coverW), salt: sh.name, ordered: effSort === 'minha' }))
    }
    return m
  }, [shelvesOf, caseWidth, mode, coverW, effSort])

  /** One place on the shelf: a book (spine or cover), or the dashed place of a missing volume. */
  const slotEl = (x: Slot, name: string) => x.kind === 'gap' ? (
                  <GapSlot key={`${name}-${x.series.key}-${x.n}`} n={x.n} series={x.series} spine={mode === 'spine'} width={coverW} onTap={() => arranging ? pick(seriesIds(x.series.key, name), name) : navigate(`/serie/${encodeURIComponent(x.series.key)}`)} />
                ) : mode === 'spine' ? (
                  <SpineSlot key={x.book.id} flipId={x.other ? `${name}~${x.book.id}` : x.book.id} book={x.book} series={x.series} other={x.other} lifted={!!lifted?.ids.includes(x.book.id)} onTap={(e) => tap(x.book, e, name, x.series?.key)} />
                ) : (
                  <button key={x.book.id} data-flip={x.other ? `${name}~${x.book.id}` : x.book.id} type="button" onClick={(e) => tap(x.book, e, name, x.series?.key)} aria-label={`${x.book.title}${x.other ? `, ${STATUS_LABEL[x.other]}` : ''}`} className={`case-slot ${lifted?.ids.includes(x.book.id) ? 'lifted' : ''}`}>
                    {x.other ? <SketchCover book={x.book} status={x.other} width={coverW} /> : x.book.status === 'quero_comprar' ? <span className="wish-cover"><Cover title={x.book.title} authors={x.book.authors} url={x.book.cover_url} spine={x.book.spine_color} width={coverW} /></span> : <Cover title={x.book.title} authors={x.book.authors} url={x.book.cover_url} spine={x.book.spine_color} width={coverW} />}
                    {x.series && x.book.series_number != null && <i className="vol-num cover-num">{numLabel(x.book.series_number)}</i>}
                    {x.series && <SeriesCord s={x.series} />}
                  </button>
                )

  // the books standing on a shelf now (not the ink sketches of other shelves)
  const shelfIds = (name: string) => shelvesOf.find((g) => g.name === name)?.slots.flatMap((x) => (x.kind === 'book' && !x.other ? [x.book.id] : [])) ?? []
  // the volumes of a series that stand on this shelf: moving them leaves the other shelves as they were
  const seriesIds = (key: string, shelf: string) => {
    const mine = new Set(shelfIds(shelf))
    return books.filter((b) => mine.has(b.id) && seriesKey(b.series_name) === key).map((b) => b.id)
  }

  // Arrumar starts from what is on screen: the same shelves, rows and series, now in the reader's hands
  const startArranging = () => {
    const seen = new Set<string>()
    const visual: string[] = []
    for (const sh of shelvesOf) {
      if (sh.name === LOANS) continue
      const slots = rowsOf.get(sh.name)?.flatMap((r) => r.flatMap((it) => (it.kind === 'one' ? [it.slot] : it.slots))) ?? sh.slots
      for (const x of slots) if (x.kind === 'book' && !x.other && !seen.has(x.book.id)) { seen.add(x.book.id); visual.push(x.book.id) }
    }
    const rest = [...books].sort(byManual).map((b) => b.id).filter((id) => !seen.has(id))
    const start = [...visual, ...rest]
    setOrder(start)
    setBefore(start)
    setLifted(null)
    setArranging(true)
  }

  const finishArranging = async () => {
    setArranging(false)
    setLifted(null)
    if (order.join() === before.join()) return
    await saveOrder(order)
    setSort('minha')
    toast('Arrumação salva. A estante agora segue a sua ordem.')
  }

  const cancelArranging = () => {
    setArranging(false)
    setLifted(null)
    setOrder(before)
  }

  // pick up a book or a series; with something in hand, put it before what was tapped
  const pick = (ids: string[], shelf: string) => {
    if (!lifted) return setLifted({ ids, shelf })
    if (ids.some((id) => lifted.ids.includes(id))) return setLifted(null)
    if (shelf !== lifted.shelf) return toast('Os livros mudam de lugar só dentro da própria prateleira.')
    const moving = order.filter((id) => lifted.ids.includes(id))
    const next = order.filter((id) => !lifted.ids.includes(id))
    const at = Math.min(...ids.map((id) => next.indexOf(id)).filter((i) => i >= 0))
    next.splice(Number.isFinite(at) ? at : next.length, 0, ...moving)
    setOrder(next)
    setLifted(null)
  }

  // the end of the shelf: after its last book
  const moveToEnd = (shelf: string) => {
    if (!lifted) return
    const moving = order.filter((id) => lifted.ids.includes(id))
    const next = order.filter((id) => !lifted.ids.includes(id))
    const mine = new Set(shelfIds(shelf))
    let last = -1
    next.forEach((id, i) => { if (mine.has(id)) last = i })
    next.splice(last + 1, 0, ...moving)
    setOrder(next)
    setLifted(null)
  }

  // when the filter, grouping or order changes, the books slide to their new places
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

  const tap = (b: Book, e?: MouseEvent<HTMLElement>, shelf = '', series?: string) => {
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
    pick(series ? seriesIds(series, shelf) : [b.id], shelf)
  }

  const viewIcons: [View, IconName, string][] = [['case', 'case', 'Estante'], ['grid', 'grid', 'Grade'], ['list', 'list', 'Lista']]

  return (
    <>
      <PageTitle
        title="A estante"
        subtitle={`${books.filter(owned).length} ${books.filter(owned).length === 1 ? 'volume' : 'volumes'}${books.some((b) => !owned(b)) ? ` · ${books.filter((b) => !owned(b)).length} para comprar` : ''}${loans.length ? ` · ${loans.length} ${loans.length === 1 ? 'emprestado' : 'emprestados'}` : ''}`}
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
            {arranging && (
              <button type="button" onClick={cancelArranging} className="h-11 rounded-full border border-line px-4 text-[14px]">Cancelar</button>
            )}
            {status !== 'emprestados' && group !== 'aut' && group !== 'cor' && (
              <button
                type="button"
                onClick={arranging ? finishArranging : startArranging}
                className={`h-11 rounded-full border px-4 text-[14px] ${arranging ? 'border-ink bg-ink font-semibold text-bg' : 'border-line'}`}
              >
                {arranging ? 'Concluir' : 'Arrumar'}
              </button>
            )}
            {!arranging && (
              <button type="button" onClick={() => setOrganizing(true)} aria-label="Organizar a estante" className="relative grid h-11 w-11 flex-none place-items-center rounded-full border border-line">
                <Icon name="sliders" size={20} />
                {(group !== 'status' || !together || sort !== 'rec') && <i className="absolute right-0.5 top-0.5 h-[9px] w-[9px] rounded-full bg-gold shadow-[0_0_0_2px_var(--bg)]" aria-hidden="true" />}
              </button>
            )}
          </div>
          {!arranging && (
            <p className="mt-2 text-[12.5px] text-muted">
              Agrupado <b className="font-semibold text-ink">{GROUP_NOW[group]}</b>
              {group !== 'serie' && <> · séries {together ? 'juntas' : 'soltas'}</>}
              {sort !== 'rec' && <> · {SORT_LABEL[sort].toLowerCase()}</>}
            </p>
          )}
          <Sheet open={organizing} onClose={() => setOrganizing(false)} title="Organizar a estante">
            <p className="eyebrow mt-3">Agrupar</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {GROUPS.filter((g) => g !== 'custom' || shelves.length > 0).map((g) => (
                <Chip key={g} on={group === g} onClick={() => setGroup(g)}>{GROUP_LABEL[g]}</Chip>
              ))}
            </div>
            <p className="eyebrow mt-5">Ordenar dentro das prateleiras</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {SORTS.map((x) => (
                <Chip key={x} on={sort === x} onClick={() => setSort(x)}>{SORT_LABEL[x]}</Chip>
              ))}
            </div>
            <p className="mt-1.5 text-xs text-muted">{sort === 'minha' ? 'A ordem que você fez em Arrumar. As séries ficam onde você as colocou.' : 'As séries vêm primeiro, em ordem alfabética.'}</p>
            <div className={`mt-5 flex items-center justify-between gap-3 rounded-xl border border-line bg-surface px-3.5 py-3 ${group === 'serie' ? 'opacity-50' : ''}`}>
              <span className="text-[14px]" id="keep-series">
                Manter as séries juntas
                <small className="mt-0.5 block text-xs text-muted">Os volumes ficam lado a lado, em ordem. No agrupamento por status, a série aparece inteira em cada prateleira.</small>
              </span>
              <button type="button" role="switch" aria-checked={together} aria-labelledby="keep-series" disabled={group === 'serie'} onClick={() => setTogether(together ? 'off' : 'on')} className={`switch ${together ? 'on' : ''}`} />
            </div>
            <button type="button" onClick={() => setOrganizing(false)} className="mt-5 h-12 w-full rounded-full bg-accent font-semibold text-on-accent">Pronto</button>
          </Sheet>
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
            <option value="minha">Minha ordem</option>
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
              {lifted ? 'Agora toque no livro que deve ficar à direita, ou em Fim da prateleira.' : 'Nada saiu do lugar. Toque num livro para pegá-lo; num volume de série, a série inteira vem junto.'}
            </p>
          )}
          {shelvesOf.filter((g) => !arranging || g.name !== LOANS).map(({ name, slots, count }) => (status === 'emprestados' || (group === 'status' && name === LOANS)) ? (
            <section key={name}>
              <div className="mb-2 mt-[18px] flex items-baseline justify-between">
                <h2 className="font-serif text-[19px] italic text-wood-ink">{name}</h2>
                <span className="text-[13px] text-muted">{count} {count === 1 ? 'livro' : 'livros'}</span>
              </div>
              <div className="case case-loans">
                {slots.flatMap((x) => (x.kind === 'book' ? [x.book] : [])).map((b, i) => (
                  <button key={b.id} data-flip={`fora-${b.id}`} type="button" onClick={(e) => tap(b, e)} aria-label={`${b.title}, com ${b.loaned_to}`} className="case-slot">
                    <Cover title={b.title} authors={b.authors} url={b.cover_url} spine={b.spine_color} width={70} />
                    <i className="loan-tag" style={{ animationDelay: `${-i * 0.9}s` }} aria-hidden="true">
                      <span>com {b.loaned_to}{(lentProgress(b) ?? b.loaned_at) && <small>{lentProgress(b) ?? loanedAgo(b.loaned_at!)}</small>}</span>
                    </i>
                  </button>
                ))}
              </div>
            </section>
          ) : (
            <section key={name}>
              <div className="mb-2 mt-[18px] flex items-baseline justify-between">
                <h2 className="font-serif text-[19px] italic text-wood-ink">{name}</h2>
                <span className="text-[13px] text-muted">{count} {count === 1 ? 'livro' : 'livros'}{wishTotal(name, slots)}</span>
              </div>
              {rowsOf.get(name) ? (
                <div className={`case case-packed ${mode === 'spine' ? 'case-spines' : 'case-covers'}`} style={mode === 'spine' ? undefined : coverRh}>
                  {rowsOf.get(name)!.map((row, i) => (
                    <div key={i} className="case-row">
                      {row.map((it) => it.kind === 'one' ? slotEl(it.slot, name) : (
                        <div key={`run-${it.key}-${it.cont ? 'c' : 'a'}`} className="series-run">
                          {it.slots.map((x) => slotEl(x, name))}
                          <i className="run-cord" aria-hidden="true" />
                          <span className="run-plate" aria-hidden="true"><span>{it.name}{it.cont && <small> (continua)</small>}</span></span>
                        </div>
                      ))}
                    </div>
                  ))}
                </div>
              ) : (
              <div className={`case ${mode === 'spine' ? 'case-spines' : 'case-covers'}`} style={mode === 'spine' ? undefined : coverRh}>
                {slots.map((x) => slotEl(x, name))}
              </div>
              )}
              {arranging && lifted?.shelf === name && (
                <button type="button" onClick={() => moveToEnd(name)} className="mt-2 h-11 w-full rounded-lg border-[1.5px] border-dashed border-muted text-[13px] font-semibold text-muted">
                  Fim da prateleira
                </button>
              )}
            </section>
          ))}
          {!arranging && (
            <p className="mt-3 text-center text-xs text-muted">
              {status === 'emprestados'
                ? 'Toque num livro para ver os detalhes ou marcar como devolvido'
                : group === 'status' && together && shelvesOf.some((g) => g.slots.some((x) => x.kind === 'book' && x.other))
                  ? 'Os volumes desenhados a nanquim são da mesma série, em outra prateleira'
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
                {b.series_name && <span className="truncate font-serif text-[12.5px] italic text-wood-ink">{b.series_name}{b.series_number != null ? ` · ${numLabel(b.series_number)}` : ''}</span>}
                <span className="flex items-center gap-1.5">
                  <StatusPill status={b.status} />
                  {b.loaned_to
                    ? <span className="loan-pill truncate rounded-full px-2 py-px text-xs">com {b.loaned_to}{lentProgress(b) ? ` · ${lentProgress(b)}` : b.loaned_at ? ` · ${loanedAgo(b.loaned_at)}` : ''}</span>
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

function SpineSlot({ book, lifted, onTap, series, other, flipId }: { flipId?: string; book: Book; lifted: boolean; onTap: (e: MouseEvent<HTMLElement>) => void; series?: SlotSeries; other?: Status }) {
  const [c1, c2] = bookColors(book.title, book.spine_color)
  const width = spineWidth(book)
  const height = HEIGHTS[seed(book.id) % HEIGHTS.length]
  const style = { width, '--c1': c1, '--c2': c2 } as CSSProperties
  return (
    <button type="button" data-flip={flipId ?? book.id} onClick={onTap} aria-label={`${book.title}, ${book.authors ?? ''}${other ? `, ${STATUS_LABEL[other]}` : ''}`} className={`case-slot ${lifted ? 'lifted' : ''}`} style={style}>
      {book.status === 'lendo' && !other && <i className="ribbon" style={{ bottom: height - 16 }} />}
      {book.loaned_to && !other && <i className="spine-tag" style={{ top: `calc(var(--rh) - ${height - 4}px)` }} aria-hidden="true" />}
      <span className={`book-spine ${isLight(c1) ? 'light' : ''} ${other ? `sketch st-${other}` : book.status === 'quero_comprar' ? 'wish' : ''}`} style={{ height }}>
        <b>{book.title}</b>
        {other && <em className="sketch-word">{STATUS_LABEL[other].toLowerCase()}</em>}
        {series && book.series_number != null && <i className="vol-num">{numLabel(book.series_number)}</i>}
      </span>
      {series && <SeriesCord s={series} />}
    </button>
  )
}

/** On the Quero comprar shelf: the sum of the prices you noted. */
function wishTotal(name: string, slots: Slot[]) {
  if (name !== STATUS_LABEL.quero_comprar) return ''
  const prices = slots.flatMap((x) => (x.kind === 'book' && !x.other && x.book.wish_price != null ? [x.book.wish_price] : []))
  return prices.length ? ` · ${money(prices.reduce((a, b) => a + b, 0))}` : ''
}

/** A volume of the series that lives on another shelf: drawn in ink on hatched paper, its status written at the foot. */
function SketchCover({ book, status, width }: { book: Book; status: Status; width: number }) {
  return (
    <span className={`sketch sketch-cover st-${status}`} style={{ width }} aria-hidden="true">
      <b>{book.title}</b>
      <em className="sketch-word">{STATUS_LABEL[status].toLowerCase()}</em>
    </span>
  )
}

/** The gold cord under the books of a series, with its name under the first one. */
function SeriesCord({ s }: { s: SlotSeries }) {
  return <i className={`series-cord ${s.first ? 'first' : ''} ${s.last ? 'last' : ''}`} data-name={s.first ? s.name : undefined} aria-hidden="true" />
}

/** A missing volume: an empty, dashed place in the row. */
function GapSlot({ n, series, spine, width, onTap }: { n: number; series: SlotSeries; spine: boolean; width: number; onTap: () => void }) {
  return (
    <button type="button" onClick={onTap} aria-label={`Falta o livro ${n} de ${series.name}`} className="case-slot" style={{ width: spine ? 22 : width }}>
      <span className={`vol-gap ${spine ? '' : 'vol-gap-cover'}`}>
        <span className="vol-gap-word">falta</span>
        <i>{n}</i>
      </span>
      <SeriesCord s={series} />
    </button>
  )
}

export function StatusPill({ status }: { status: Status }) {
  const look = status === 'lendo' ? 'bg-seal-soft text-seal' : status === 'lido' ? 'bg-accent-soft text-accent' : status === 'quero_comprar' ? 'border border-dashed border-amber text-amber' : 'bg-surface2 text-ink'
  return <span className={`rounded-full px-2 py-px text-xs font-semibold ${look}`}>{STATUS_LABEL[status]}</span>
}
