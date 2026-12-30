import { useEffect, useState } from 'react'
import type { Book } from '../lib/types'
import { useData } from '../context/DataContext'
import { useToast } from '../context/ToastContext'
import { Sheet } from './Sheet'
import { Cover } from './Cover'

/** The three five-star books finished last: the yearbook's favourites when none are chosen. */
export const fiveStarFavorites = (books: Book[]) =>
  books.filter((b) => b.rating === 5).sort((a, b) => (b.end_date ?? '').localeCompare(a.end_date ?? '')).slice(0, 3)

/** Choosing the year's favourites by hand: up to three of the books read that year, in the order they are tapped. */
export function FavoritesSheet({ open, onClose, year, books, chosen }: {
  open: boolean
  onClose: () => void
  year: number
  books: Book[] // the books finished in the year, in reading order
  chosen: Book[] // the ones chosen before, in their order
}) {
  const { updateBook, updateBooks } = useData()
  const toast = useToast()
  const [sel, setSel] = useState<string[]>([])
  const [busy, setBusy] = useState(false)

  // each time the sheet opens it starts from what the yearbook shows
  useEffect(() => {
    if (open) setSel((chosen.length ? chosen : fiveStarFavorites(books)).map((b) => b.id))
  }, [open]) // eslint-disable-line react-hooks/exhaustive-deps

  const toggle = (id: string) => {
    if (sel.includes(id)) setSel(sel.filter((x) => x !== id))
    else if (sel.length < 3) setSel([...sel, id])
    else toast('Já são três: toque num escolhido para trocar.')
  }

  const save = async (ids: string[]) => {
    setBusy(true)
    const clear = books.filter((b) => b.favorite_rank && !ids.includes(b.id)).map((b) => b.id)
    let ok = await updateBooks(clear, { favorite_rank: null })
    for (const [i, id] of ids.entries()) {
      if (!ok) break
      if (books.find((b) => b.id === id)?.favorite_rank !== i + 1) ok = !!(await updateBook(id, { favorite_rank: i + 1 }))
    }
    setBusy(false)
    if (!ok) return
    toast(ids.length ? 'Favoritos guardados.' : 'De volta aos de cinco estrelas.')
    onClose()
  }

  return (
    <Sheet open={open} onClose={onClose} eyebrow={`Anuário ${year}`} title="Os favoritos do ano">
      <p className="mt-2.5 text-sm leading-[1.45] text-muted">Toque em até três livros lidos em {year}. O primeiro que você tocar fica à esquerda no anuário.</p>
      <div className="fav-grid">
        {books.map((b) => {
          const k = sel.indexOf(b.id)
          return (
            <button key={b.id} type="button" onClick={() => toggle(b.id)} aria-pressed={k >= 0} className={`fav-bk ${k >= 0 ? 'on' : sel.length === 3 ? 'dim' : ''}`}>
              <span className="fav-cv"><Cover title={b.title} authors={b.authors} url={b.cover_url} spine={b.spine_color} width="100%" /></span>
              <span className="fav-num">{k >= 0 ? k + 1 : ''}</span>
              <span className="fav-bt">{b.title}</span>
              <span className="fav-st">{'★'.repeat(b.rating ?? 0)}<i>{'★'.repeat(5 - (b.rating ?? 0))}</i></span>
            </button>
          )
        })}
      </div>
      <div className="fav-foot">
        <p className="fav-count">{sel.length ? `${sel.length} de 3 escolhidos` : 'Nenhum escolhido: valem os de cinco estrelas'}</p>
        <button type="button" disabled={busy} onClick={() => save(sel)} className="fav-btn">Guardar favoritos</button>
        <button type="button" disabled={busy} onClick={() => save([])} className="fav-link">Voltar para os de cinco estrelas</button>
      </div>
    </Sheet>
  )
}
