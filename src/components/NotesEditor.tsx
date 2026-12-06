import { useState } from 'react'
import { useData } from '../context/DataContext'
import { useToast } from '../context/ToastContext'
import type { Book, Note, NoteKind } from '../lib/types'
import { NoteItem } from './NoteItem'
import { Empty, SectionHead } from './ui'

/** Write, edit and delete a book's notes and quotes. Used only on the edit screen. */
export function NotesEditor({ book }: { book: Book }) {
  const data = useData()
  const toast = useToast()
  const [kind, setKind] = useState<NoteKind>('nota')
  const [draft, setDraft] = useState('')
  const [draftPage, setDraftPage] = useState('')
  const [editing, setEditing] = useState<Note | null>(null)

  const bookNotes = data.notes.filter((n) => n.book_id === book.id)
  const plain = bookNotes.filter((n) => n.kind === 'nota')
  const quotes = bookNotes.filter((n) => n.kind === 'citacao')
  const list = kind === 'citacao' ? quotes : plain

  const reset = () => { setEditing(null); setDraft(''); setDraftPage('') }

  const save = async () => {
    const text = draft.trim()
    if (!text) return toast('Escreva algo antes de salvar.')
    const page = draftPage === '' ? null : parseInt(draftPage, 10) || null
    const ok = editing ? await data.updateNote(editing.id, text, page) : await data.addNote(book.id, kind, text, page)
    if (ok) {
      toast(editing ? 'Alterações salvas' : kind === 'citacao' ? 'Citação salva' : 'Anotação salva')
      reset()
    }
  }

  const startEdit = (n: Note) => {
    setEditing(n)
    setDraft(n.content)
    setDraftPage(n.page != null ? String(n.page) : '')
  }

  const remove = async (n: Note) => {
    if (!window.confirm(n.kind === 'citacao' ? 'Excluir esta citação?' : 'Excluir esta anotação?')) return
    await data.deleteNote(n.id)
    if (editing?.id === n.id) reset()
  }

  return (
    <section className="mt-10" id="anotacoes">
      <SectionHead title="Anotações e citações" size={20} />
      <div className="flex gap-5 border-b border-line" role="tablist">
        {([['nota', `Anotações ${plain.length}`], ['citacao', `Citações ${quotes.length}`]] as [NoteKind, string][]).map(([k, label]) => (
          <button
            key={k}
            type="button"
            role="tab"
            aria-selected={kind === k}
            onClick={() => { setKind(k); reset() }}
            className={`-mb-px border-b-2 py-2.5 text-[15px] font-semibold ${kind === k ? 'border-seal text-ink' : 'border-transparent text-muted'}`}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="mt-3.5 rounded-lg bg-surface p-3">
        <textarea
          rows={3}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          aria-label={kind === 'citacao' ? 'Texto da citação' : 'Texto da anotação'}
          placeholder={kind === 'citacao' ? 'Copie o trecho que marcou você' : 'O que você pensou nesta parte?'}
          className={`w-full resize-none bg-transparent outline-none placeholder:text-muted ${kind === 'citacao' ? 'font-serif text-[17px] italic' : ''}`}
        />
        <div className="flex items-center justify-between gap-2">
          <label className="flex items-center gap-1.5 text-[13px] text-muted">
            Página
            <input
              type="number"
              inputMode="numeric"
              value={draftPage}
              placeholder={book.current_page ? String(book.current_page) : ''}
              onChange={(e) => setDraftPage(e.target.value)}
              className="h-9 w-16 rounded-lg border border-line bg-bg text-center text-ink"
            />
          </label>
          <div className="flex gap-2">
            {editing && (
              <button type="button" onClick={reset} className="h-11 rounded-full px-3 font-semibold text-muted">Cancelar</button>
            )}
            <button type="button" onClick={save} className="h-11 rounded-full bg-accent px-5 font-semibold text-on-accent">
              {editing ? 'Salvar alteração' : kind === 'citacao' ? 'Salvar citação' : 'Salvar anotação'}
            </button>
          </div>
        </div>
      </div>
      <p className="mt-2 text-xs text-muted">Anotações e citações são salvas na hora, sem precisar do botão Salvar alterações.</p>

      {list.length ? (
        <div className="mt-1">
          {list.map((n) => <NoteItem key={n.id} note={n} onEdit={() => startEdit(n)} onDelete={() => remove(n)} />)}
        </div>
      ) : (
        <Empty>{kind === 'citacao' ? 'Nenhuma citação ainda.' : 'Nenhuma anotação ainda.'}</Empty>
      )}
    </section>
  )
}
