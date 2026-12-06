import { Link } from 'react-router-dom'
import { fmtDate } from '../lib/dates'
import type { Book, Note } from '../lib/types'
import { Cover } from './Cover'
import { Icon } from './Icon'

export function NoteItem({ note, book, onDelete, onEdit }: { note: Note; book?: Book; onDelete?: () => void; onEdit?: () => void }) {
  const isQuote = note.kind === 'citacao'
  const meta = (
    <p className="text-[13px] text-muted">
      {note.page != null ? `p. ${note.page} · ` : ''}
      {fmtDate(note.created_at)}
    </p>
  )
  const tag = (
    <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${isQuote ? 'bg-accent/15 text-accent' : 'bg-surface2 text-muted'}`}>
      {isQuote ? 'Citação' : 'Anotação'}
    </span>
  )
  const text = (
    <p
      className={`mt-2 whitespace-pre-wrap ${isQuote ? 'border-l-[3px] border-accent pl-3 font-serif text-[17px] italic leading-snug' : 'text-[15px]'}`}
    >
      {note.content}
    </p>
  )
  if (book) {
    return (
      <Link to={`/livro/${book.id}`} className="block border-t border-line py-3.5 first:border-t-0">
        <div className="flex items-center gap-2.5">
          <Cover title={book.title} authors={book.authors} url={book.cover_url} spine={book.spine_color} width={36} />
          <div className="flex-1">
            <p className="text-sm font-semibold">{book.title}</p>
            {meta}
          </div>
          {tag}
        </div>
        {text}
      </Link>
    )
  }
  return (
    <div className="border-t border-line py-3.5 first:border-t-0">
      <div className="flex items-center gap-2">
        <div className="flex-1">{meta}</div>
        {onEdit && (
          <button type="button" onClick={onEdit} aria-label="Editar" className="grid h-9 w-9 place-items-center rounded-xl text-muted">
            <Icon name="edit" size={18} />
          </button>
        )}
        {onDelete && (
          <button type="button" onClick={onDelete} aria-label="Excluir" className="grid h-9 w-9 place-items-center rounded-xl text-muted">
            <Icon name="trash" size={18} />
          </button>
        )}
      </div>
      {text}
    </div>
  )
}
