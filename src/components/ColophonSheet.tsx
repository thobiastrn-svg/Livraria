import { useState } from 'react'
import { useData } from '../context/DataContext'
import { today } from '../lib/dates'
import type { Book } from '../lib/types'
import { Sheet } from './Sheet'
import { Stars } from './ui'

/** The colophon: the closing ceremony of a book (stars, end date and a line that stays). */
export function ColophonSheet({ book, open, onClose }: { book: Book; open: boolean; onClose: () => void }) {
  const { closeBook } = useData()
  const [rating, setRating] = useState<number | null>(book.rating)
  const [end, setEnd] = useState(book.end_date ?? today())
  const [line, setLine] = useState(book.colophon ?? '')
  const [saving, setSaving] = useState(false)

  const save = async () => {
    setSaving(true)
    const saved = await closeBook(book, { rating, end_date: end || today(), colophon: line })
    setSaving(false)
    if (saved) onClose()
  }

  return (
    <Sheet open={open} onClose={onClose} eyebrow="Colofão" title={<>Fim de <i className="text-accent">{book.title}</i></>}>
      <p className="mt-2 font-serif text-[15px] italic text-muted">
        {book.pages ? `Você atravessou as ${book.pages.toLocaleString('pt-BR')} páginas. ` : ''}Antes de fechar o livro, deixe registrado como foi.
      </p>
      <form className="mt-5 grid gap-5" onSubmit={(e) => { e.preventDefault(); void save() }}>
        <div>
          <p className="text-[13px] font-medium text-muted">Sua nota</p>
          <Stars value={rating} onChange={setRating} size="text-[32px]" />
        </div>
        <label className="grid gap-1 text-[13px] font-medium text-muted">
          Terminei em
          <input className="field" type="date" value={end} max={today()} onChange={(e) => setEnd(e.target.value)} />
        </label>
        <label className="grid gap-1 text-[13px] font-medium text-muted">
          Uma frase que fica
          <textarea
            data-autofocus
            rows={3}
            value={line}
            onChange={(e) => setLine(e.target.value)}
            placeholder="O que este livro deixou em você?"
            className="field h-auto py-2.5 font-serif text-[17px] italic text-ink"
          />
        </label>
        <button type="submit" disabled={saving} className="flex h-12 w-full items-center justify-center rounded-full bg-accent text-[15px] font-semibold text-on-accent disabled:opacity-60">
          {saving ? 'Fechando…' : 'Fechar o livro'}
        </button>
      </form>
      <p className="fleuron mt-5" aria-hidden="true">❦</p>
    </Sheet>
  )
}
