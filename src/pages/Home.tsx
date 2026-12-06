import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useData } from '../context/DataContext'
import { Cover } from '../components/Cover'
import { Icon } from '../components/Icon'
import { NoteItem } from '../components/NoteItem'
import { Empty, ProgressBar, Ring, SectionHead } from '../components/ui'
import { FORMAT_LABEL } from '../lib/types'
import { finishedIn, pct, streak } from '../lib/stats'
import { applyTheme, isDark } from '../lib/theme'

const WEEKDAYS = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S']

export function Home() {
  const { books, notes, goals, days, loading, loadError, reload } = useData()
  const [dark, setDark] = useState(isDark)
  const now = new Date()
  const year = now.getFullYear()
  const h = now.getHours()
  const greet = h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite'
  const dateStr = now.toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' })

  const reading = books.filter((b) => b.status === 'lendo').sort((a, b) => b.updated_at.localeCompare(a.updated_at))
  const queue = books.filter((b) => b.status === 'quero_ler')
  const done = finishedIn(books, year).length
  const goal = goals.find((g) => g.year === year)?.target ?? null
  const st = streak(days)
  const recentNotes = notes.slice(0, 3)
  const bookById = new Map(books.map((b) => [b.id, b]))

  const toggleTheme = () => {
    applyTheme(dark ? 'light' : 'dark')
    setDark(!dark)
  }

  return (
    <>
      <header className="safe-top flex items-end justify-between gap-3">
        <div>
          <p className="text-sm text-muted">{dateStr.charAt(0).toUpperCase() + dateStr.slice(1)}</p>
          <h1 className="text-[30px] font-bold leading-[1.1]">{greet}</h1>
        </div>
        <div className="flex gap-2">
          <button type="button" onClick={toggleTheme} aria-label="Alternar tema claro e escuro" className="grid h-11 w-11 place-items-center rounded-[14px] bg-surface">
            <Icon name={dark ? 'sun' : 'moon'} />
          </button>
          <Link to="/ajustes" aria-label="Perfil e ajustes" className="grid h-11 w-11 place-items-center rounded-full bg-accent text-on-accent">
            <Icon name="user" />
          </Link>
        </div>
      </header>

      {loadError && (
        <div className="mt-5 rounded-2xl bg-accent/12 p-4 text-sm text-accent" role="alert">
          <p>{loadError}</p>
          <button type="button" onClick={() => reload()} className="mt-2 font-semibold underline">Tentar de novo</button>
        </div>
      )}

      {!loading && !loadError && books.length === 0 && (
        <section className="mt-6 rounded-3xl bg-surface p-5">
          <h2 className="text-xl font-semibold">Comece sua estante</h2>
          <p className="mt-1 text-muted">Busque pelo título, autor ou ISBN, ou leia o código de barras do livro. Capa, sinopse e categorias vêm prontas.</p>
          <div className="mt-4 flex flex-wrap gap-2">
            <Link to="/adicionar" className="inline-flex h-11 items-center rounded-2xl bg-accent px-4 font-semibold text-on-accent">Adicionar primeiro livro</Link>
            <Link to="/ajustes?secao=dados" className="inline-flex h-11 items-center rounded-2xl border border-line px-4 font-semibold">Importar planilha</Link>
          </div>
        </section>
      )}

      {reading.length > 0 && (
        <section className="mt-7">
          <SectionHead title="Lendo agora" action={<span className="text-sm text-muted">{reading.length} {reading.length > 1 ? 'livros' : 'livro'}</span>} />
          <div className="no-scrollbar -mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-1">
            {reading.map((b) => (
              <Link key={b.id} to={`/livro/${b.id}`} className="flex w-[300px] flex-none snap-start gap-3 rounded-[18px] bg-surface p-3">
                <Cover title={b.title} authors={b.authors} url={b.cover_url} spine={b.spine_color} width={76} />
                <span className="flex flex-1 flex-col justify-center gap-1.5">
                  <span className="line-clamp-2 text-[15px] font-semibold leading-tight">{b.title}</span>
                  <span className="truncate text-sm text-muted">{b.authors} · {FORMAT_LABEL[b.format]}</span>
                  {b.pages ? (
                    <>
                      <ProgressBar value={pct(b)} />
                      <span className="text-sm"><b>{pct(b)}%</b> <span className="text-muted">· p. {b.current_page} de {b.pages}</span></span>
                    </>
                  ) : (
                    <span className="text-sm text-muted">Toque para registrar o progresso</span>
                  )}
                </span>
              </Link>
            ))}
          </div>
        </section>
      )}

      {books.length > 0 && (
        <section className="mt-7 grid grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] gap-3">
          <Link to={goal ? '/numeros' : '/ajustes'} className="flex items-center gap-3 rounded-[18px] bg-surface p-4">
            {goal ? <Ring done={done} goal={goal} /> : <span className="grid h-[68px] w-[68px] flex-none place-items-center rounded-full border-[8px] border-surface2 text-muted"><Icon name="plus" /></span>}
            <span>
              <span className="text-sm text-muted">Meta {year}</span>
              {goal ? (
                <>
                  <p className="text-[28px] font-bold leading-tight">{done}<span className="text-lg text-muted">/{goal}</span></p>
                  <span className="text-[13px] text-muted">{done >= goal ? 'Meta batida!' : `Faltam ${goal - done}`}</span>
                </>
              ) : (
                <p className="font-semibold leading-tight">Definir meta de leitura</p>
              )}
            </span>
          </Link>
          <div className="rounded-[18px] bg-surface p-4">
            <div className="flex items-center gap-1.5 text-amber">
              <Icon name="flame" size={24} />
              <p className="text-[28px] font-bold leading-tight text-ink">{st.count}</p>
            </div>
            <p className="text-[13px] text-muted">{st.count === 1 ? 'dia seguido lendo' : 'dias seguidos lendo'}</p>
            <div className="mt-2.5 flex justify-between">
              {st.last7.map((on, i) => {
                const d = new Date(now)
                d.setDate(now.getDate() - 6 + i)
                return (
                  <span key={i} className="grid justify-items-center gap-0.5 text-[11px] text-muted">
                    <i className={`block h-3.5 w-3.5 rounded-full ${on ? 'bg-amber' : 'bg-surface2'}`} />
                    {WEEKDAYS[d.getDay()]}
                  </span>
                )
              })}
            </div>
          </div>
        </section>
      )}

      {recentNotes.length > 0 && (
        <section className="mt-7">
          <SectionHead title="Últimas anotações" action={<Link to="/notas" className="py-1.5 text-sm font-semibold text-accent">Ver todas</Link>} />
          {recentNotes.map((n) => {
            const b = bookById.get(n.book_id)
            return b ? <NoteItem key={n.id} note={n} book={b} /> : null
          })}
        </section>
      )}

      {queue.length > 0 && (
        <section className="mt-7">
          <SectionHead title="Próximas leituras" action={<Link to="/estante?status=quero_ler" className="py-1.5 text-sm font-semibold text-accent">Ver lista</Link>} />
          <div className="no-scrollbar -mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-1">
            {queue.slice(0, 12).map((b) => (
              <Link key={b.id} to={`/livro/${b.id}`} aria-label={b.title} className="w-[88px] flex-none snap-start">
                <Cover title={b.title} authors={b.authors} url={b.cover_url} spine={b.spine_color} width={88} />
              </Link>
            ))}
          </div>
        </section>
      )}

      {loading && books.length === 0 && <Empty>Carregando sua estante…</Empty>}
    </>
  )
}
