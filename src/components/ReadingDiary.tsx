import { useData } from '../context/DataContext'
import { daysBetween, fmtDate } from '../lib/dates'
import type { Book } from '../lib/types'
import { Empty } from './ui'

interface Entry { key: string; day: string; order: number; title: string; sub?: string; line?: string }

const shortDate = (d: string) => {
  const s = fmtDate(d)
  return d.startsWith(String(new Date().getFullYear())) ? s.replace(/ \d{4}$/, '') : s
}

/** The book's reading diary: one entry per day the ribbon moved, opened and closed like a journal. */
export function ReadingDiary({ book }: { book: Book }) {
  const { logs } = useData()
  const byDay = new Map<string, { from: number; to: number }>()
  for (const l of logs) {
    if (l.book_id !== book.id) continue
    const cur = byDay.get(l.day)
    byDay.set(l.day, cur ? { from: Math.min(cur.from, l.from_page), to: Math.max(cur.to, l.to_page) } : { from: l.from_page, to: l.to_page })
  }

  const entries: Entry[] = []
  if (book.start_date) entries.push({ key: 'start', day: book.start_date, order: 0, title: 'Abriu o livro', sub: book.pages ? `${book.pages.toLocaleString('pt-BR')} páginas pela frente` : undefined })
  for (const [day, r] of byDay) {
    const n = r.to - r.from
    entries.push({ key: day, day, order: 1, title: `p. ${r.from + 1} → ${r.to}`, sub: `${n} ${n === 1 ? 'página' : 'páginas'}${book.pages && r.to >= book.pages ? ' · a última delas' : ''}` })
  }
  if (book.status === 'lido' && book.end_date) {
    const d = book.start_date && book.end_date >= book.start_date ? daysBetween(book.start_date, book.end_date) : 0
    entries.push({ key: 'end', day: book.end_date, order: 2, title: 'Fechou o livro', sub: d ? `${d} ${d === 1 ? 'dia' : 'dias'} de leitura` : undefined, line: book.colophon ?? undefined })
  }
  entries.sort((a, b) => a.day.localeCompare(b.day) || a.order - b.order)

  if (!entries.length) {
    return <Empty>O diário começa quando você marcar a primeira página.</Empty>
  }

  return (
    <div className="mt-1">
      <ol>
        {entries.map((e) => (
          <li key={e.key} className="grid grid-cols-[52px_minmax(0,1fr)] gap-3.5 py-[9px]">
            <p className="pt-1 text-right font-serif text-[13px] leading-tight text-seal">{shortDate(e.day)}</p>
            <div className="border-l border-line-strong pl-3.5">
              <p className={`font-serif text-[17px] leading-snug ${e.order !== 1 ? 'italic' : ''}`}>{e.title}</p>
              {e.sub && <p className="mt-0.5 text-xs tracking-[.03em] text-muted">{e.sub}</p>}
              {e.line && <p className="mt-2 font-serif text-[16px] italic leading-[1.45]">“{e.line}”</p>}
            </div>
          </li>
        ))}
      </ol>
      {byDay.size === 0 && (
        <p className="mt-3 text-center font-serif text-sm italic text-muted">As páginas que você marcar a partir de agora entram aqui, dia a dia.</p>
      )}
    </div>
  )
}
