import { useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { useData } from '../context/DataContext'
import { Cover } from '../components/Cover'
import { Icon } from '../components/Icon'
import { NoteItem } from '../components/NoteItem'
import { Empty, ProgressBar, SectionHead } from '../components/ui'
import { FORMAT_LABEL } from '../lib/types'
import { finishedIn, pct, streak } from '../lib/stats'
import { monthOf } from '../lib/dates'
import { applyTheme, isDark } from '../lib/theme'

const WEEKDAYS = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S']

/** Small trend line, Contiq style: area + line + dot on the last point. */
function Spark({ values, height = 64, color = 'var(--accent)' }: { values: number[]; height?: number; color?: string }) {
  const max = Math.max(1, ...values)
  const step = 400 / Math.max(1, values.length - 1)
  const pts = values.map((v, i) => [i * step, height - 6 - (v / max) * (height - 14)] as const)
  const line = pts.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ')
  const last = pts[pts.length - 1]
  return (
    <svg viewBox={`0 0 400 ${height}`} width="100%" height={height} preserveAspectRatio="none" aria-hidden="true" className="block">
      <defs>
        <linearGradient id="spark-fill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity=".2" />
          <stop offset="100%" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <polygon points={`0,${height} ${line} 400,${height}`} fill="url(#spark-fill)" />
      <polyline points={line} fill="none" stroke={color} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
      {last && <circle cx={last[0]} cy={last[1]} r="4" fill={color} />}
    </svg>
  )
}

function Badge({ tone = 'accent', children }: { tone?: 'accent' | 'teal' | 'amber'; children: ReactNode }) {
  const look = tone === 'teal' ? 'bg-teal-soft text-teal' : tone === 'amber' ? 'bg-amber-soft text-amber' : 'bg-accent-soft text-accent-600'
  return <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${look}`}><i className="h-1.5 w-1.5 rounded-full bg-current" />{children}</span>
}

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
  const read = finishedIn(books, year)
  const done = read.length
  const goal = goals.find((g) => g.year === year)?.target ?? null
  const st = streak(days)
  const recentNotes = notes.slice(0, 3)
  const bookById = new Map(books.map((b) => [b.id, b]))

  // cumulative books finished per month, up to the current month
  const perMonth = Array(12).fill(0) as number[]
  for (const b of read) perMonth[monthOf(b.end_date!)]++
  const cumulative = perMonth.slice(0, now.getMonth() + 1).reduce<number[]>((acc, n) => [...acc, (acc[acc.length - 1] ?? 0) + n], [0])
  const pagesYear = days.filter((d) => d.day.startsWith(String(year))).reduce((s, d) => s + (d.pages ?? 0), 0)
  const pagesByWeek = Array.from({ length: 8 }, (_, i) => {
    const end = new Date(now)
    end.setDate(now.getDate() - (7 - i) * 7)
    const start = new Date(end)
    start.setDate(end.getDate() - 7)
    const s = start.toISOString().slice(0, 10)
    const e = end.toISOString().slice(0, 10)
    return days.filter((d) => d.day > s && d.day <= e).reduce((sum, d) => sum + (d.pages ?? 0), 0)
  })

  const toggleTheme = () => {
    applyTheme(dark ? 'light' : 'dark')
    setDark(!dark)
  }

  return (
    <>
      <header className="safe-top flex items-end justify-between gap-3">
        <div>
          <p className="text-sm text-muted">{dateStr.charAt(0).toUpperCase() + dateStr.slice(1)}</p>
          <h1 className="text-[28px] font-semibold leading-[1.15] tracking-[-0.015em]">{greet}</h1>
        </div>
        <div className="flex gap-2">
          <button type="button" onClick={toggleTheme} aria-label="Alternar tema claro e escuro" className="grid h-11 w-11 place-items-center rounded-[10px] bg-surface text-muted">
            <Icon name={dark ? 'sun' : 'moon'} size={20} />
          </button>
          <Link to="/ajustes" aria-label="Perfil e ajustes" className="grid h-11 w-11 place-items-center rounded-full bg-accent-soft text-accent-600 lg:hidden">
            <Icon name="user" size={20} />
          </Link>
        </div>
      </header>

      {loadError && (
        <div className="mt-5 rounded-2xl bg-accent-soft p-4 text-sm text-accent-600" role="alert">
          <p>{loadError}</p>
          <button type="button" onClick={() => reload()} className="mt-2 font-semibold underline">Tentar de novo</button>
        </div>
      )}

      {!loading && !loadError && books.length === 0 && (
        <section className="mt-6 rounded-[22px] bg-surface p-6">
          <span className="grid h-11 w-11 place-items-center rounded-xl bg-accent-soft text-accent-600"><Icon name="shelf" /></span>
          <h2 className="mt-4 text-[22px] font-semibold tracking-[-0.01em]">Comece sua estante</h2>
          <p className="mt-1 text-muted">Busque pelo título, autor ou ISBN, ou leia o código de barras do livro. Capa, sinopse e categorias vêm prontas.</p>
          <div className="mt-5 flex flex-wrap gap-2">
            <Link to="/adicionar" className="inline-flex h-11 items-center rounded-[10px] bg-accent px-4 font-semibold text-on-accent">Adicionar primeiro livro</Link>
            <Link to="/ajustes?secao=dados" className="inline-flex h-11 items-center rounded-[10px] border border-line px-4 font-semibold">Importar planilha</Link>
          </div>
        </section>
      )}

      {books.length > 0 && (
        <section className="mt-6 grid gap-3 lg:grid-cols-[1.5fr_1fr_1fr] lg:gap-5">
          <Link to={goal ? '/numeros' : '/ajustes'} className="flex flex-col gap-3 rounded-[16px] bg-surface p-5 sm:col-span-2 lg:col-span-1">
            <div className="flex items-center justify-between gap-2">
              <span className="eyebrow">Lidos em {year}</span>
              {goal ? (
                <Badge tone={done >= goal ? 'teal' : 'accent'}>{done >= goal ? 'Meta batida' : `${Math.round((done / goal) * 100)}% da meta`}</Badge>
              ) : (
                <Badge tone="amber">Sem meta</Badge>
              )}
            </div>
            <p className="num text-[40px] font-semibold leading-none">
              {done}
              {goal ? <span className="text-[22px] text-faint">/{goal}</span> : null}
            </p>
            <Spark values={cumulative} />
            <span className="text-xs text-faint">
              {goal ? (done >= goal ? 'Você bateu a meta do ano!' : `Faltam ${goal - done} livros para a meta`) : 'Toque para definir uma meta de leitura'}
            </span>
          </Link>

          <div className="grid grid-cols-2 gap-3 lg:contents">
            <div className="flex flex-col gap-2.5 rounded-[16px] bg-surface p-4 lg:p-5">
              <span className="eyebrow">Páginas</span>
              <p className="num text-2xl font-semibold leading-none text-teal">{pagesYear.toLocaleString('pt-BR')}</p>
              <Spark values={pagesByWeek} height={40} color="var(--teal)" />
              <span className="text-xs text-faint">registradas em {year}</span>
            </div>

            <div className="flex flex-col gap-2.5 rounded-[16px] bg-surface p-4 lg:p-5">
              <span className="eyebrow">Sequência</span>
              <p className="num flex items-center gap-1.5 text-2xl font-semibold leading-none">
                <span className="text-amber"><Icon name="flame" size={22} /></span>
                {st.count}
              </p>
              <div className="mt-1 flex justify-between">
                {st.last7.map((on, i) => {
                  const d = new Date(now)
                  d.setDate(now.getDate() - 6 + i)
                  return (
                    <span key={i} className="grid justify-items-center gap-1 text-[10px] font-semibold text-faint">
                      <i className={`block h-3 w-3 rounded-full ${on ? 'bg-amber' : 'bg-surface2'}`} />
                      {WEEKDAYS[d.getDay()]}
                    </span>
                  )
                })}
              </div>
              <span className="text-xs text-faint">{st.count === 1 ? 'dia seguido lendo' : 'dias seguidos lendo'}</span>
            </div>
          </div>
        </section>
      )}

      {reading.length > 0 && (
        <section className="mt-7">
          <SectionHead title="Lendo agora" action={<span className="text-sm text-muted">{reading.length} {reading.length > 1 ? 'livros' : 'livro'}</span>} />
          <div className="overflow-hidden rounded-[16px] bg-surface">
            {reading.map((b, i) => (
              <Link key={b.id} to={`/livro/${b.id}`} className={`flex items-center gap-3.5 px-4 py-3.5 transition-colors hover:bg-surface2 ${i ? 'border-t border-line' : ''}`}>
                <Cover title={b.title} authors={b.authors} url={b.cover_url} spine={b.spine_color} width={46} />
                <span className="flex min-w-0 flex-1 flex-col gap-1.5">
                  <span className="truncate text-[15px] font-semibold leading-tight">{b.title}</span>
                  <span className="truncate text-xs text-faint">{b.authors} · {FORMAT_LABEL[b.format]}</span>
                  {b.pages ? <ProgressBar value={pct(b)} /> : <span className="text-xs text-muted">Toque para registrar o progresso</span>}
                </span>
                {b.pages ? (
                  <span className="w-14 flex-none text-right">
                    <span className="num block text-sm font-semibold">{pct(b)}%</span>
                    <span className="num block text-[11px] text-faint">p. {b.current_page}</span>
                  </span>
                ) : null}
              </Link>
            ))}
          </div>
        </section>
      )}

      <div className="lg:grid lg:grid-cols-2 lg:gap-6">
        {recentNotes.length > 0 && (
          <section className="mt-7">
            <SectionHead title="Últimas anotações" action={<Link to="/notas" className="py-1.5 text-sm font-semibold text-accent">Ver todas</Link>} />
            <div className="rounded-[16px] bg-surface px-4">
              {recentNotes.map((n) => {
                const b = bookById.get(n.book_id)
                return b ? <NoteItem key={n.id} note={n} book={b} /> : null
              })}
            </div>
          </section>
        )}

        {queue.length > 0 && (
          <section className="mt-7">
            <SectionHead title="Próximas leituras" action={<Link to="/estante?status=quero_ler" className="py-1.5 text-sm font-semibold text-accent">Ver lista</Link>} />
            <div className="no-scrollbar -mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-2 lg:mx-0 lg:px-0">
              {queue.slice(0, 12).map((b) => (
                <Link key={b.id} to={`/livro/${b.id}`} aria-label={b.title} className="w-[88px] flex-none snap-start">
                  <Cover title={b.title} authors={b.authors} url={b.cover_url} spine={b.spine_color} width={88} />
                </Link>
              ))}
            </div>
          </section>
        )}
      </div>

      {loading && books.length === 0 && <Empty>Carregando sua estante…</Empty>}
    </>
  )
}
