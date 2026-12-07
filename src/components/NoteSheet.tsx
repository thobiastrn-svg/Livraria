import { useEffect, useState } from 'react'
import { useData } from '../context/DataContext'
import { useToast } from '../context/ToastContext'
import type { Book, Note, NoteKind } from '../lib/types'
import { Sheet } from './Sheet'

/** Write a new note or quote for a book, or change one, right where you are reading. */
export function NoteSheet({ book, open, onClose, kind: initialKind = 'nota', note }: {
  book: Book
  open: boolean
  onClose: () => void
  kind?: NoteKind
  note?: Note | null
}) {
  const data = useData()
  const toast = useToast()
  const [kind, setKind] = useState<NoteKind>(initialKind)
  const [draft, setDraft] = useState('')
  const [page, setPage] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!open) return
    setKind(note?.kind ?? initialKind)
    setDraft(note?.content ?? '')
    setPage(note?.page != null ? String(note.page) : '')
  }, [open, note, initialKind])

  const save = async () => {
    const text = draft.trim()
    if (!text) return toast('Escreva algo antes de salvar.')
    const p = page === '' ? null : parseInt(page, 10) || null
    setBusy(true)
    const ok = note ? await data.updateNote(note.id, text, p) : await data.addNote(book.id, kind, text, p)
    setBusy(false)
    if (!ok) return
    toast(note ? 'Alterações salvas' : kind === 'citacao' ? 'Citação salva' : 'Anotação salva')
    onClose()
  }

  const quote = kind === 'citacao'
  return (
    <Sheet open={open} onClose={onClose} eyebrow={book.title} title={note ? (quote ? 'Editar citação' : 'Editar anotação') : quote ? <>Nova <i className="text-seal">citação</i></> : <>Nova <i className="text-seal">anotação</i></>}>
      {!note && (
        <div className="mt-1 flex gap-5 border-b border-line" role="tablist">
          {([['nota', 'Anotação'], ['citacao', 'Citação']] as [NoteKind, string][]).map(([k, label]) => (
            <button key={k} type="button" role="tab" aria-selected={kind === k} onClick={() => setKind(k)} className={`-mb-px border-b-2 py-2 text-[15px] font-semibold ${kind === k ? 'border-seal text-ink' : 'border-transparent text-muted'}`}>
              {label}
            </button>
          ))}
        </div>
      )}
      <textarea
        rows={5}
        autoFocus
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        aria-label={quote ? 'Texto da citação' : 'Texto da anotação'}
        placeholder={quote ? 'Copie o trecho que marcou você' : 'O que você pensou nesta parte?'}
        className={`mt-3 w-full resize-none rounded-lg bg-surface p-3 outline-none placeholder:text-muted ${quote ? 'font-serif text-[17px] italic' : 'text-[15px]'}`}
      />
      <div className="mt-3 flex items-center justify-between gap-2">
        <label className="flex items-center gap-1.5 text-[13px] text-muted">
          Página
          <input
            type="number"
            inputMode="numeric"
            value={page}
            placeholder={book.current_page ? String(book.current_page) : ''}
            onChange={(e) => setPage(e.target.value)}
            className="h-10 w-[72px] rounded-lg border border-line bg-bg text-center text-ink"
          />
        </label>
        <button type="button" disabled={busy} onClick={() => void save()} className="h-12 rounded-full bg-accent px-6 font-semibold text-on-accent disabled:opacity-60">
          {note ? 'Salvar' : quote ? 'Salvar citação' : 'Salvar anotação'}
        </button>
      </div>
    </Sheet>
  )
}
