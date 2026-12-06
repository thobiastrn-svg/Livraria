import { useState } from 'react'
import { useData } from '../context/DataContext'
import { useToast } from '../context/ToastContext'
import type { Book } from '../lib/types'
import { Sheet } from './Sheet'

/** "Marcar página de hoje" without leaving the book: move the ribbon and save. */
export function ProgressSheet({ book, open, onClose, onReachedEnd }: {
  book: Book
  open: boolean
  onClose: () => void
  onReachedEnd: (b: Book) => void
}) {
  const { setProgress } = useData()
  const toast = useToast()
  const [value, setValue] = useState(String(book.current_page || ''))
  const [saving, setSaving] = useState(false)
  const total = book.pages
  const page = Math.max(0, parseInt(value, 10) || 0)
  const clamp = (n: number) => Math.max(0, total ? Math.min(total, n) : n)
  const read = Math.max(0, page - book.current_page)

  const bump = (n: number) => setValue(String(clamp((parseInt(value, 10) || book.current_page) + n)))

  const save = async () => {
    const p = clamp(page)
    if (p === book.current_page) return onClose()
    setSaving(true)
    const saved = await setProgress(book, p)
    setSaving(false)
    if (!saved) return
    onClose()
    if (total && p >= total) onReachedEnd(saved)
    else toast(p > book.current_page ? `Fita na página ${p}. ${p - book.current_page} ${p - book.current_page === 1 ? 'página lida' : 'páginas lidas'} hoje.` : `Fita na página ${p}.`)
  }

  return (
    <Sheet open={open} onClose={onClose} eyebrow="Marcar página de hoje" title={<>Onde está a <i className="text-seal">fita</i>?</>}>
      <p className="mt-1 text-sm text-muted">{book.title}{book.current_page ? ` · você estava na página ${book.current_page}` : ''}</p>
      <form className="mt-5" onSubmit={(e) => { e.preventDefault(); void save() }}>
        <label className="flex items-baseline justify-center gap-2 font-serif">
          <span className="text-[22px] text-muted">p.</span>
          <input
            data-autofocus
            type="number"
            inputMode="numeric"
            min={0}
            max={total ?? undefined}
            value={value}
            onChange={(e) => setValue(e.target.value)}
            aria-label="Página em que você parou"
            className="w-[150px] border-b-2 border-seal bg-transparent text-center text-[52px] leading-tight outline-none"
          />
          {total ? <span className="text-[22px] text-muted">de {total}</span> : null}
        </label>
        <p className="mt-2 h-5 text-center text-sm text-muted" aria-live="polite">
          {read > 0 ? `${read} ${read === 1 ? 'página' : 'páginas'} hoje` : ''}
        </p>
        <div className="mt-4 flex justify-center gap-2">
          {[10, 25, 50].map((n) => (
            <button key={n} type="button" onClick={() => bump(n)} className="h-11 rounded-full border border-line-strong px-4 text-sm font-semibold">+{n}</button>
          ))}
          {total ? (
            <button type="button" onClick={() => setValue(String(total))} className="h-11 rounded-full border border-dashed border-gold px-4 text-sm font-semibold text-wood-ink">Cheguei ao fim</button>
          ) : null}
        </div>
        <button type="submit" disabled={saving} className="mt-6 flex h-12 w-full items-center justify-center rounded-full bg-accent text-[15px] font-semibold text-on-accent disabled:opacity-60">
          {saving ? 'Guardando…' : 'Guardar a página'}
        </button>
      </form>
    </Sheet>
  )
}
