import { Link } from 'react-router-dom'
import { fmtDate } from '../lib/dates'
import type { Book, Note } from '../lib/types'
import { Icon } from './Icon'

/** A note laid out like marginalia: page number in the margin, text beside a thin rule. */
export function NoteItem({ note, book, onDelete, onEdit }: { note: Note; book?: Book; onDelete?: () => void; onEdit?: () => void }) {
  const isQuote = note.kind === 'citacao'
  const margin = (
    <div className="pt-1 text-right">
      <p className="font-serif text-[13px] text-seal">{note.page != null ? `p. ${note.page}` : '—'}</p>
      <p className="mt-0.5 text-[11px] leading-tight text-muted">{fmtDate(note.created_at)}</p>
    </div>
  )
  const text = isQuote ? (
    <p className="whitespace-pre-wrap font-serif text-[17px] italic leading-[1.45]">“{note.content}”</p>
  ) : (
    <p className="whitespace-pre-wrap text-[15px] leading-normal">{note.content}</p>
  )
  const actions = (onEdit || onDelete) && (
    <div className="-mr-2 flex flex-none items-start">
      {onEdit && (
        <button type="button" onClick={(e) => { e.preventDefault(); onEdit() }} aria-label="Editar" className="grid h-9 w-9 place-items-center rounded-full text-muted hover:text-ink">
          <Icon name="edit" size={17} />
        </button>
      )}
      {onDelete && (
        <button type="button" onClick={(e) => { e.preventDefault(); onDelete() }} aria-label="Excluir" className="grid h-9 w-9 place-items-center rounded-full text-muted hover:text-seal">
          <Icon name="trash" size={17} />
        </button>
      )}
    </div>
  )
  const body = (
    <div className="flex gap-2 border-l border-line-strong pl-3.5">
      <div className="min-w-0 flex-1">
        {text}
        <p className="mt-1.5 text-xs uppercase tracking-[.05em] text-muted">
          {book ? book.title : isQuote ? 'Citação' : 'Anotação'}
          {book && !isQuote ? <span className="normal-case tracking-normal"> · anotação</span> : null}
        </p>
      </div>
      {actions}
    </div>
  )
  const cls = 'grid grid-cols-[48px_minmax(0,1fr)] gap-3 py-3.5'
  if (book) {
    return (
      <Link to={`/livro/${book.id}`} className={cls}>
        {margin}
        {body}
      </Link>
    )
  }
  return (
    <div className={cls}>
      {margin}
      {body}
    </div>
  )
}
