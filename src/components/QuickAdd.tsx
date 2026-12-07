import { useEffect, useState, type CSSProperties } from 'react'
import { createPortal } from 'react-dom'
import { useLocation, useNavigate } from 'react-router-dom'
import { useData } from '../context/DataContext'
import { useToast } from '../context/ToastContext'
import type { Book } from '../lib/types'
import { Cover } from './Cover'
import { Icon, type IconName } from './Icon'
import { ProgressSheet } from './ProgressSheet'
import { ColophonSheet } from './ColophonSheet'
import { Sheet } from './Sheet'
import { NoteSheet } from './NoteSheet'

type Kind = 'livro' | 'nota' | 'pagina'
const ITEMS: [Kind, string, IconName, number, number][] = [
  ['livro', 'Livro', 'plus', -84, -50],
  ['nota', 'Nota', 'note', 0, -96],
  ['pagina', 'Página lida', 'bookmark', 84, -50],
]

/** The "+" of the bottom bar: turns into × and fans out a book, a note or the page read today. */
export function QuickAdd() {
  const { books } = useData()
  const toast = useToast()
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const [open, setOpen] = useState(false)
  const [pick, setPick] = useState<'nota' | 'pagina' | null>(null)
  const [progress, setProgress] = useState<Book | null>(null)
  const [colophon, setColophon] = useState<Book | null>(null)
  const [noteFor, setNoteFor] = useState<Book | null>(null)

  useEffect(() => { setOpen(false) }, [pathname])
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false) }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [open])

  const reading = books.filter((b) => b.status === 'lendo').sort((a, b) => b.updated_at.localeCompare(a.updated_at))
  const others = books.filter((b) => b.status !== 'lendo').sort((a, b) => b.updated_at.localeCompare(a.updated_at))

  const act = (kind: 'nota' | 'pagina', b: Book) => {
    setPick(null)
    if (kind === 'pagina') setProgress(b)
    else setNoteFor(b)
  }

  const choose = (kind: Kind) => {
    setOpen(false)
    if (kind === 'livro') return navigate('/adicionar')
    if (kind === 'pagina') {
      if (reading.length === 0) return toast('Nenhum livro em leitura agora.')
      if (reading.length === 1) return act('pagina', reading[0])
      return setPick('pagina')
    }
    if (books.length === 0) return toast('Adicione um livro antes de anotar.')
    if (books.length === 1) return act('nota', books[0])
    setPick('nota')
  }

  const row = (b: Book, kind: 'nota' | 'pagina') => (
    <button key={b.id} type="button" onClick={() => act(kind, b)} className="flex w-full items-center gap-3 border-b border-line py-2.5 text-left">
      <Cover title={b.title} authors={b.authors} url={b.cover_url} spine={b.spine_color} width={34} />
      <span className="min-w-0 flex-1">
        <b className="block truncate text-sm">{b.title}</b>
        <span className="block truncate text-[13px] text-muted">
          {b.status === 'lendo' && b.pages ? `p. ${b.current_page} de ${b.pages}` : b.authors}
        </span>
      </span>
    </button>
  )

  return (
    <>
      {open && createPortal(<div className="qa-scrim fixed inset-0 z-[39] bg-ink/25 lg:hidden" onClick={() => setOpen(false)} />, document.body)}
      <div className="relative grid place-items-center">
        {open && ITEMS.map(([k, label, icon, x, y], i) => (
          <button
            key={k}
            type="button"
            onClick={() => choose(k)}
            className="qa-item mv-fan absolute left-1/2 top-0 grid w-[76px] justify-items-center gap-1 text-[12px] font-semibold text-ink"
            style={{ '--x': `${x}px`, '--y': `${y}px`, animationDelay: `${i * 45}ms` } as CSSProperties}
          >
            <span className="grid h-12 w-12 place-items-center rounded-full border border-line bg-surface text-accent shadow-[0_6px_16px_rgba(60,40,20,.18)]">
              <Icon name={icon} size={20} />
            </span>
            <span className="rounded-full bg-surface/90 px-1.5">{label}</span>
          </button>
        ))}
        <button
          type="button"
          aria-label={open ? 'Fechar menu' : 'Adicionar'}
          aria-expanded={open}
          onClick={() => setOpen(!open)}
          className="grid place-items-center"
        >
          <span className="-mt-[26px] grid h-14 w-14 place-items-center rounded-full bg-accent text-on-accent shadow-[0_0_0_5px_var(--bg)]">
            <span className={`qa-plus ${open ? 'open' : ''}`}><Icon name="plus" size={24} /></span>
          </span>
        </button>
      </div>

      {createPortal(<>
      {pick && (
        <Sheet open onClose={() => setPick(null)} eyebrow={pick === 'pagina' ? 'Página lida' : 'Nova nota'} title={pick === 'pagina' ? 'Qual livro?' : <>Anotar em qual <i className="text-seal">livro</i>?</>}>
          <div className="mt-2 max-h-[55vh] overflow-y-auto">
            {reading.map((b) => row(b, pick))}
            {pick === 'nota' && others.length > 0 && (
              <>
                {reading.length > 0 && <p className="eyebrow mt-4">Outros livros</p>}
                {others.map((b) => row(b, pick))}
              </>
            )}
          </div>
        </Sheet>
      )}
      {progress && (
        <ProgressSheet book={progress} open onClose={() => setProgress(null)} onReachedEnd={(b) => { setProgress(null); setColophon(b) }} />
      )}
      {noteFor && <NoteSheet book={noteFor} open onClose={() => setNoteFor(null)} />}
      {colophon && <ColophonSheet book={colophon} open onClose={() => setColophon(null)} />}
      </>, document.body)}
    </>
  )
}
