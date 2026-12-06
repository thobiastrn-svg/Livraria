import { useMemo, useState } from 'react'
import { useData } from '../context/DataContext'
import { NoteItem } from '../components/NoteItem'
import { Empty, PageTitle, SearchField, Segmented } from '../components/ui'
import { usePref } from '../lib/usePref'

type Filter = 'all' | 'nota' | 'citacao'
const FILTERS = ['all', 'nota', 'citacao'] as const

const fold = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')

export function Notes() {
  const { notes, books, deleteNote, loading } = useData()
  const [filter, setFilter] = usePref<Filter>('notas.filtro', 'all', FILTERS)
  const [q, setQ] = useState('')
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

  const quotes = notes.filter((n) => n.kind === 'citacao').length

  return (
    <>
      <PageTitle title="Notas" subtitle={`${notes.length - quotes} anotações · ${quotes} citações`} />
      <div className="mt-4">
        <SearchField value={q} onChange={setQ} placeholder="Buscar no texto, livro ou autor" label="Buscar anotações" />
      </div>
      <Segmented
        className="mt-3"
        value={filter}
        onChange={setFilter}
        options={[['all', 'Tudo'], ['nota', 'Anotações'], ['citacao', 'Citações']]}
      />
      <div className="mt-2">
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
      </div>
    </>
  )
}
