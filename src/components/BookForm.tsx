import { useState, type FormEvent, type ReactNode } from 'react'
import { useData } from '../context/DataContext'
import { FORMAT_LABEL, FORMATS, STATUS_LABEL, STATUS_ORDER, type BookInput } from '../lib/types'
import { today } from '../lib/dates'
import { Cover } from './Cover'
import { CoverPicker, coverPatch, editSources } from './CoverPicker'
import { Chip, Stars } from './ui'

interface Props {
  initial: BookInput
  initialShelves?: string[]
  submitLabel: string
  onSubmit: (input: BookInput, shelfIds: string[]) => Promise<void>
}

function Field({ label, children, wide }: { label: string; children: ReactNode; wide?: boolean }) {
  return (
    <label className={`grid gap-1 text-[13px] font-medium text-muted ${wide ? 'col-span-2' : ''}`}>
      {label}
      {children}
    </label>
  )
}

export function BookForm({ initial, initialShelves = [], submitLabel, onSubmit }: Props) {
  const { shelves } = useData()
  const [b, setB] = useState<BookInput>(initial)
  const [cats, setCats] = useState(initial.categories.join(', '))
  const [shelfIds, setShelfIds] = useState<string[]>(initialShelves)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [picker, setPicker] = useState<false | 'choose' | 'adjust'>(false)

  const set = <K extends keyof BookInput>(k: K, v: BookInput[K]) => setB((prev) => ({ ...prev, [k]: v }))
  const num = (v: string) => (v === '' ? null : Math.max(0, parseInt(v, 10) || 0))

  const pickStatus = (s: BookInput['status']) => {
    setB((prev) => {
      const next = { ...prev, status: s }
      if (s === 'lendo' && !prev.start_date) next.start_date = today()
      if (s === 'lido') {
        if (!prev.end_date) next.end_date = today()
        if (prev.pages) next.current_page = prev.pages
      }
      return next
    })
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    if (!b.title.trim()) return setError('Informe o título do livro.')
    if (b.start_date && b.end_date && b.end_date < b.start_date) return setError('A data de término está antes da data de início.')
    if (b.pages && b.current_page > b.pages) return setError('A página atual passa do total de páginas.')
    setSaving(true)
    try {
      await onSubmit({ ...b, categories: cats.split(',').map((c) => c.trim()).filter(Boolean) }, shelfIds)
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

      <p className="mt-5 text-[13px] font-medium text-muted">Status</p>
      <div className="mt-2 flex flex-wrap gap-2">
        {STATUS_ORDER.map((s) => <Chip key={s} on={b.status === s} onClick={() => pickStatus(s)}>{STATUS_LABEL[s]}</Chip>)}
      </div>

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
        {b.status !== 'quero_ler' && (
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

      {b.status !== 'quero_ler' && (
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
          <Field label="Onde comprei" wide>
            <input className="field bg-bg" value={b.purchase_place ?? ''} onChange={(e) => set('purchase_place', e.target.value)} placeholder="Livraria, sebo, presente…" />
          </Field>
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
