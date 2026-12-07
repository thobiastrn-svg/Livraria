import { Link } from 'react-router-dom'
import { ago } from '../lib/dates'
import type { Book, Note } from '../lib/types'
import { Icon } from './Icon'

/** A note laid out like marginalia: page number in the margin, text beside a thin rule. */
export function NoteItem({ note, book, onDelete, onEdit }: { note: Note; book?: Book; onDelete?: () => void; onEdit?: () => void }) {
  const isQuote = note.kind === 'citacao'
  const margin = (
    <div className="pt-1 text-right">
      <p className="font-serif text-[13px] text-seal">{note.page != null ? `p. ${note.page}` : '—'}</p>
      <p className="mt-0.5 text-[11px] leading-tight text-muted">{ago(note.created_at)}</p>
    </div>
  )
  const text = isQuote ? (
    <p className="whitespace-pre-wrap font-serif text-[17px] italic leading-[1.45]">“{note.content}”</p>
  ) : (
    <p className="whitespace-pre-wrap text-[15px] leading-normal text-ink/90">{note.content}</p>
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
    <div className="note-margin mv-margin relative flex gap-2 pl-3.5">
      <div className="min-w-0 flex-1">
        {text}
        <p className="mt-2 text-xs tracking-[.03em] text-muted">
          <span className="uppercase">{book ? book.title : isQuote ? 'Citação' : 'Pensamento'}</span>
          {book && !isQuote ? ' · pensamento' : null}
        </p>
      </div>
      {actions}
    </div>
  )
  // a note written a moment ago slides into the margin
  const fresh = Date.now() - Date.parse(note.created_at) < 20000
  const cls = `grid grid-cols-[52px_minmax(0,1fr)] gap-3.5 py-[9px] ${fresh ? 'mv-new' : ''}`
  if (book) {
    return (
      <Link to={`/livro/${book.id}`} data-rv className={cls}>
        {margin}
        {body}
      </Link>
    )
  }
  return (
    <div data-rv className={cls}>
      {margin}
      {body}
    </div>
  )
}
