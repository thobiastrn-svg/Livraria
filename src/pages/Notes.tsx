import { useMemo, useState } from 'react'
import { useData } from '../context/DataContext'
import { Icon } from '../components/Icon'
import { NoteItem } from '../components/NoteItem'
import { Empty, Fleuron, SearchField } from '../components/ui'
import { usePref } from '../lib/usePref'

type Filter = 'all' | 'nota' | 'citacao'
const FILTERS = ['all', 'nota', 'citacao'] as const
const TABS: [Filter, string][] = [['all', 'Todas'], ['citacao', 'Citações'], ['nota', 'Pensamentos']]

const fold = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')

export function Notes() {
  const { notes, books, deleteNote, loading } = useData()
  const [filter, setFilter] = usePref<Filter>('notas.filtro', 'all', FILTERS)
  const [q, setQ] = useState('')
  const [searching, setSearching] = useState(false)
  const bookById = useMemo(() => new Map(books.map((b) => [b.id, b])), [books])

  const list = useMemo(() => {
    const term = fold(q.trim())
    return notes.filter((n) => {
      if (filter !== 'all' && n.kind !== filter) return false
      if (!term) return true
      const b = bookById.get(n.book_id)
      return fold(`${n.content} ${b?.title ?? ''} ${b?.authors ?? ''}`).includes(term)
    })
  }, [notes, filter, q, bookById])

  return (
    <>
      <header className="safe-top flex items-end justify-between gap-3">
        <div>
          <p className="eyebrow">Marginália</p>
          <h1 className="mt-1 font-serif text-[34px] font-normal leading-[1.05]">Suas <i className="text-accent">anotações</i></h1>
        </div>
        <button
          type="button"
          aria-label={searching ? 'Fechar busca' : 'Buscar nas anotações'}
          aria-expanded={searching}
          onClick={() => { if (searching) setQ(''); setSearching(!searching) }}
          className="grid h-11 w-11 flex-none place-items-center rounded-full border border-line text-muted"
        >
          <Icon name={searching ? 'x' : 'search'} size={20} />
        </button>
      </header>

      {searching && (
        <div className="mt-3 flex">
          <SearchField value={q} onChange={setQ} placeholder="Buscar no texto, livro ou autor" label="Buscar anotações" autoFocus />
        </div>
      )}

      <div role="tablist" aria-label="Filtrar" className="mt-[18px] flex gap-5 border-b border-line">
        {TABS.map(([k, label]) => (
          <button
            key={k}
            type="button"
            role="tab"
            aria-selected={filter === k}
            onClick={() => setFilter(k)}
            className={`-mb-px h-10 border-b-2 px-1 text-sm ${filter === k ? 'border-seal font-semibold text-ink' : 'border-transparent text-muted'}`}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="mt-[9px]">
        {list.map((n) => {
          const b = bookById.get(n.book_id)
          return b ? (
            <NoteItem
              key={n.id}
              note={n}
              book={b}
              onDelete={() => { if (window.confirm('Excluir esta anotação?')) deleteNote(n.id) }}
            />
          ) : null
        })}
        {!loading && list.length === 0 && (
          <Empty>
            {notes.length === 0
              ? 'Você ainda não tem anotações. Abra um livro e registre ideias ou trechos favoritos.'
              : 'Nada encontrado com esse filtro.'}
          </Empty>
        )}
        {list.length > 0 && <Fleuron />}
      </div>
    </>
  )
}
