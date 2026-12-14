import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { useData } from '../context/DataContext'
import { FORMAT_LABEL, FORMATS, STATUS_LABEL, STATUS_ORDER, type BookInput } from '../lib/types'
import { today } from '../lib/dates'
import { guessFromShelf, guessFromTitle, numLabel, parseNum, seriesKey, seriesOf, type SeriesGuess } from '../lib/series'
import { seriesFromSources } from '../lib/googleBooks'
import { Cover } from './Cover'
import { CoverPicker, coverPatch, editSources } from './CoverPicker'
import { Chip, Stars } from './ui'

interface Props {
  initial: BookInput
  initialShelves?: string[]
  submitLabel: string
  onSubmit: (input: BookInput, shelfIds: string[]) => Promise<void>
  /** Adding a new book: suggest its series (from the title, the book sources or your shelf), for you to confirm. */
  suggestSeries?: boolean
}

function Field({ label, children, wide }: { label: string; children: ReactNode; wide?: boolean }) {
  return (
    <label className={`grid gap-1 text-[13px] font-medium text-muted ${wide ? 'col-span-2' : ''}`}>
      {label}
      {children}
    </label>
  )
}

export function BookForm({ initial, initialShelves = [], submitLabel, onSubmit, suggestSeries }: Props) {
  const { shelves, books } = useData()
  const [b, setB] = useState<BookInput>(initial)
  const [cats, setCats] = useState(initial.categories.join(', '))
  const [shelfIds, setShelfIds] = useState<string[]>(initialShelves)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [picker, setPicker] = useState<false | 'choose' | 'adjust'>(false)
  const [numText, setNumText] = useState(numLabel(initial.series_number))
  const series = useMemo(() => seriesOf(books), [books])
  const [guess, setGuess] = useState<SeriesGuess | null>(null)
  const [noGuess, setNoGuess] = useState(false)

  // a new book: where might it belong? the title first, then your shelf, then the book sources
  useEffect(() => {
    if (!suggestSeries || initial.series_name) return
    const local = guessFromTitle(initial.title) ?? guessFromShelf(initial, books)
    if (local) { setGuess(local); return }
    if (!initial.isbn) return
    let alive = true
    void seriesFromSources(initial.isbn).then((g) => {
      if (!alive || !g) return
      // a series you already have keeps the name as you wrote it
      const mine = series.get(seriesKey(g.name))
      setGuess({ name: mine?.name ?? g.name, number: g.number, why: mine ? 'Pela fonte de dados do livro, e a série já está na sua estante' : 'Pela fonte de dados do livro' })
    })
    return () => { alive = false }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  const takeGuess = () => {
    if (!guess) return
    setB((prev) => ({ ...prev, series_name: guess.name, series_number: guess.number }))
    setNumText(numLabel(guess.number))
    setGuess(null)
  }

  const set = <K extends keyof BookInput>(k: K, v: BookInput[K]) => setB((prev) => ({ ...prev, [k]: v }))
  const num = (v: string) => (v === '' ? null : Math.max(0, parseInt(v, 10) || 0))
  const [priceText, setPriceText] = useState(initial.wish_price != null ? String(initial.wish_price).replace('.', ',') : '')
  const wish = b.status === 'quero_comprar'
  const notYet = b.status === 'quero_ler' || wish

  // what a status filled in by itself, so it can be taken back if the status changes again before saving
  const auto = useRef<{ start?: string; end?: string; page?: { was: number; set: number } }>({})
  const pickStatus = (s: BookInput['status']) => {
    const prev = b
    const next = { ...prev, status: s }
    const a = auto.current
    // leaving a status gives back what it filled in, unless it was changed by hand since
    if (prev.status === 'lido' && s !== 'lido') {
      if (a.end && prev.end_date === a.end) next.end_date = initial.end_date ?? null
      if (a.page && prev.current_page === a.page.set) next.current_page = a.page.was
      a.end = undefined
      a.page = undefined
    }
    if (prev.status === 'lendo' && s !== 'lendo' && s !== 'lido' && s !== 'abandonado' && a.start && prev.start_date === a.start) {
      next.start_date = initial.start_date ?? null
      a.start = undefined
    }
    if (s === 'lendo' && !next.start_date) next.start_date = a.start = today()
    if (s === 'lido') {
      if (!next.end_date) next.end_date = a.end = today()
      if (next.pages && next.current_page !== next.pages) {
        a.page = { was: next.current_page, set: next.pages }
        next.current_page = next.pages
      }
    }
    setB(next)
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    if (!b.title.trim()) return setError('Informe o título do livro.')
    if (b.start_date && b.end_date && b.end_date < b.start_date) return setError('A data de término está antes da data de início.')
    if (b.pages && b.current_page > b.pages) return setError('A página atual passa do total de páginas.')
    if (b.series_name?.trim() && numText.trim() && parseNum(numText) == null) return setError('O número na série deve ser como 1, 2 ou 0,5.')
    const price = priceText.trim() ? Number(priceText.replace(/[^\d,.]/g, '').replace(/\.(?=\d{3}(\D|$))/g, '').replace(',', '.')) : null
    if (price != null && (!Number.isFinite(price) || price < 0 || price > 99999)) return setError('O preço deve ser como 59,90.')
    setSaving(true)
    try {
      // a book joining a series takes the series' number of volumes
      const s = series.get(seriesKey(b.series_name))
      const sname = b.series_name?.trim() || null
      await onSubmit({
        ...b,
        series_name: sname,
        series_number: sname ? parseNum(numText) : null,
        series_total: sname ? b.series_total ?? s?.total ?? null : null,
        categories: cats.split(',').map((c) => c.trim()).filter(Boolean),
        wish_price: price,
        wish_price_at: price == null ? null : price === initial.wish_price ? initial.wish_price_at ?? today() : today(),
        wish_store: b.wish_store?.trim() || null,
      }, shelfIds)
    } finally {
      setSaving(false)
    }
  }

  const showProgress = b.status === 'lendo' || b.status === 'abandonado'
  const showEnd = b.status === 'lido' || b.status === 'abandonado'

  return (
    <>
    <form onSubmit={submit} className="mt-3" noValidate>
      <div className="flex gap-3.5">
        <div className="flex-none self-start text-center">
          <button type="button" onClick={() => setPicker('choose')} aria-label="Escolher capa" className="block text-center">
            <Cover title={b.title || 'Sem título'} authors={b.authors} url={b.cover_url} spine={b.spine_color} width={88} />
            <span className="mt-1.5 block text-[12px] font-semibold text-accent">Trocar capa</span>
          </button>
          {b.cover_url && (
            <button type="button" onClick={() => setPicker('adjust')} className="mt-0.5 h-8 text-[12px] font-semibold text-accent">Ajustar foto</button>
          )}
        </div>
        <div className="grid flex-1 content-start gap-2.5">
          <Field label="Título *">
            <input className="field" value={b.title} onChange={(e) => set('title', e.target.value)} required autoComplete="off" />
          </Field>
          <Field label="Autor(es)">
            <input className="field" value={b.authors ?? ''} onChange={(e) => set('authors', e.target.value)} autoComplete="off" />
          </Field>
        </div>
      </div>

      {guess && !noGuess && !b.series_name && (
        <div className="mt-4 rounded-[14px] border border-gold bg-[color-mix(in_srgb,var(--gold)_12%,var(--surface))] px-3.5 py-3">
          <p className="text-[14px] leading-snug">
            Este parece ser {guess.number != null ? <>o <b className="font-serif font-normal">livro {numLabel(guess.number)}</b> de </> : <>da série </>}
            <b className="font-serif text-[15px] font-normal">{guess.name}</b>.
          </p>
          <p className="mt-1 text-xs text-muted">{guess.why}</p>
          <div className="mt-2.5 flex gap-2">
            <button type="button" onClick={takeGuess} className="h-9 rounded-full bg-accent px-3.5 text-[13px] font-semibold text-on-accent">Sim, juntar à série</button>
            <button type="button" onClick={() => setNoGuess(true)} className="h-9 rounded-full border border-line-strong px-3.5 text-[13px] font-semibold">Não é</button>
          </div>
        </div>
      )}

      <div className="mt-4 grid grid-cols-[1fr_84px] gap-2.5">
        <Field label="Série ou saga">
          <input className="field" list="series-names" value={b.series_name ?? ''} onChange={(e) => set('series_name', e.target.value)} placeholder="Sem série" autoComplete="off" />
          <datalist id="series-names">
            {[...series.values()].map((x) => <option key={x.key} value={x.name}>{`${x.books.length} ${x.books.length === 1 ? 'livro' : 'livros'}`}</option>)}
          </datalist>
        </Field>
        <Field label="Nº">
          <input className="field" inputMode="decimal" value={numText} onChange={(e) => setNumText(e.target.value)} placeholder="1" disabled={!b.series_name?.trim()} aria-label="Número na série" />
        </Field>
      </div>
      {b.series_name?.trim() && (
        <p className="mt-1.5 text-xs text-muted">
          {series.get(seriesKey(b.series_name)) ? `Junto de ${series.get(seriesKey(b.series_name))!.books.filter((x) => x.title !== b.title).length} da série na sua estante. ` : 'Uma série nova. '}
          Use frações para contos e prelúdios: 0,5 vem antes do 1.
        </p>
      )}

      <p className="mt-5 text-[13px] font-medium text-muted">Status</p>
      <div className="mt-2 flex flex-wrap gap-2">
        {STATUS_ORDER.map((s) => <Chip key={s} on={b.status === s} onClick={() => pickStatus(s)}>{STATUS_LABEL[s]}</Chip>)}
      </div>

      {wish && (
        <div className="mt-3 grid grid-cols-2 gap-2.5">
          <Field label="Preço que você viu (opcional)">
            <input className="field" inputMode="decimal" value={priceText} onChange={(e) => setPriceText(e.target.value)} placeholder="R$ 59,90" aria-label="Preço que você viu" />
          </Field>
          <Field label="Onde comprar (opcional)">
            <input className="field" value={b.wish_store ?? ''} onChange={(e) => set('wish_store', e.target.value)} placeholder="Loja, sebo ou site" aria-label="Onde comprar" />
          </Field>
        </div>
      )}

      <p className="mt-4 text-[13px] font-medium text-muted">Formato</p>
      <div className="mt-2 flex flex-wrap gap-2">
        {FORMATS.map((f) => <Chip key={f} on={b.format === f} onClick={() => set('format', f)}>{FORMAT_LABEL[f]}</Chip>)}
      </div>

      <div className="mt-4 grid grid-cols-2 gap-2.5">
        <Field label="Total de páginas">
          <input className="field" type="number" inputMode="numeric" min={0} value={b.pages ?? ''} onChange={(e) => set('pages', num(e.target.value))} />
        </Field>
        {showProgress ? (
          <Field label="Página atual">
            <input id="pagina-atual" className="field" type="number" inputMode="numeric" min={0} value={b.current_page || ''} onChange={(e) => set('current_page', num(e.target.value) ?? 0)} />
          </Field>
        ) : <div />}
        {!notYet && (
          <Field label="Início da leitura">
            <input className="field" type="date" value={b.start_date ?? ''} onChange={(e) => set('start_date', e.target.value || null)} />
          </Field>
        )}
        {showEnd && (
          <Field label={b.status === 'abandonado' ? 'Parei em' : 'Término'}>
            <input className="field" type="date" value={b.end_date ?? ''} onChange={(e) => set('end_date', e.target.value || null)} />
          </Field>
        )}
      </div>

      {!notYet && (
        <>
          <p className="mt-4 text-[13px] font-medium text-muted">Sua nota</p>
          <Stars value={b.rating} onChange={(v) => set('rating', v)} />
        </>
      )}

      {b.status === 'lido' && (
        <label className="mt-4 grid gap-1 text-[13px] font-medium text-muted">
          A frase que fica
          <textarea
            className="field h-auto py-2.5 font-serif text-[17px] italic text-ink"
            rows={3}
            value={b.colophon ?? ''}
            placeholder="O que este livro deixou em você?"
            onChange={(e) => set('colophon', e.target.value)}
          />
        </label>
      )}

      <div className="mt-4 grid grid-cols-2 gap-2.5">
        <Field label="Categorias (separe por vírgula)" wide>
          <input className="field" value={cats} onChange={(e) => setCats(e.target.value)} placeholder="Romance, Literatura brasileira" />
        </Field>
        <Field label="Sinopse" wide>
          <textarea
            className="field h-auto min-h-28 py-2.5"
            rows={5}
            value={b.synopsis ?? ''}
            onChange={(e) => set('synopsis', e.target.value)}
          />
        </Field>
      </div>

      {shelves.length > 0 && (
        <>
          <p className="mt-4 text-[13px] font-medium text-muted">Estantes personalizadas</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {shelves.map((s) => (
              <Chip
                key={s.id}
                subtle
                on={shelfIds.includes(s.id)}
                onClick={() => setShelfIds((prev) => (prev.includes(s.id) ? prev.filter((x) => x !== s.id) : [...prev, s.id]))}
              >
                {s.name}
              </Chip>
            ))}
          </div>
        </>
      )}

      <details className="mt-5 rounded-lg bg-surface p-4" open={Boolean(initial.purchase_place || initial.publisher)}>
        <summary className="cursor-pointer font-semibold">Mais detalhes</summary>
        <div className="mt-3 grid grid-cols-2 gap-2.5">
          <Field label="ISBN">
            <input className="field bg-bg" inputMode="numeric" value={b.isbn ?? ''} onChange={(e) => set('isbn', e.target.value)} />
          </Field>
          <Field label="Ano">
            <input className="field bg-bg" inputMode="numeric" value={b.published_year ?? ''} onChange={(e) => set('published_year', e.target.value)} />
          </Field>
          <Field label="Editora" wide>
            <input className="field bg-bg" value={b.publisher ?? ''} onChange={(e) => set('publisher', e.target.value)} />
          </Field>
          {!wish && (
            <Field label="Onde comprei" wide>
              <input className="field bg-bg" value={b.purchase_place ?? ''} onChange={(e) => set('purchase_place', e.target.value)} placeholder="Livraria, sebo, presente…" />
            </Field>
          )}
          <Field label="Endereço da imagem da capa" wide>
            <input className="field bg-bg" inputMode="url" value={b.cover_url ?? ''} onChange={(e) => set('cover_url', e.target.value)} placeholder="https://…" />
          </Field>
        </div>
      </details>

      {error && <p className="mt-4 rounded-lg bg-seal-soft px-3 py-2.5 text-sm text-seal" role="alert">{error}</p>}

      <button
        type="submit"
        disabled={saving}
        className="mt-5 h-[52px] w-full rounded-full bg-accent text-[15px] font-semibold text-on-accent disabled:opacity-60"
      >
        {saving ? 'Salvando…' : submitLabel}
      </button>
    
    </form>
      <CoverPicker
        book={b}
        open={!!picker}
        editFrom={picker === 'adjust' ? editSources(b) : undefined}
        onClose={() => setPicker(false)}
        onPick={(c) => setB((prev) => ({ ...prev, ...coverPatch(c, prev.cover_original) }))}
      />
    </>
  )
}
