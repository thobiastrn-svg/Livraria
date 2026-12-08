import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useData } from '../context/DataContext'
import { LoanNotices } from '../components/Loans'
import { Cover } from '../components/Cover'
import { Icon } from '../components/Icon'
import { SignedName } from '../components/SignedName'
import { ContinueSeries } from '../components/SeriesParts'
import { NoteItem } from '../components/NoteItem'
import { Fleuron, ProgressBar, SectionHead, Skeleton } from '../components/ui'
import { FORMAT_LABEL } from '../lib/types'
import { finishedIn, pct, streak } from '../lib/stats'
import { bookColors } from '../lib/color'
import { agoPhrase } from '../lib/dates'
import { isDark, toggleTheme as switchTheme } from '../lib/theme'
import { countUp } from '../lib/motion'

const WEEKDAYS = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S']
const SPINE_H = [18, 22, 16, 20, 19, 22, 17, 21]
const MAX_SPINES = 36

export function Home() {
  const { books, notes, goals, days, profile, loading, loadError, reload } = useData()
  const firstName = profile?.display_name?.trim().split(/\s+/)[0] || null
  const [dark, setDark] = useState(isDark)
  const now = new Date()
  const year = now.getFullYear()
  const h = now.getHours()
  const greet = h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite'
  const dateStr = now.toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' })

  const reading = books.filter((b) => b.status === 'lendo').sort((a, b) => b.updated_at.localeCompare(a.updated_at))
  const queue = books.filter((b) => b.status === 'quero_ler')
  const read = finishedIn(books, year).sort((a, b) => (a.end_date ?? '').localeCompare(b.end_date ?? ''))
  const done = read.length
  const goal = goals.find((g) => g.year === year)?.target ?? null
  const st = streak(days)
  const bookById = new Map(books.map((b) => [b.id, b]))
  const quote = notes.find((n) => n.kind === 'citacao' && bookById.has(n.book_id))
  const quoteBook = quote ? bookById.get(quote.book_id) : undefined
  const recentNotes = notes.filter((n) => n.id !== quote?.id).slice(0, 3)
  // pages of the books finished this year plus where you are in the ones being read now
  const pagesYear = read.reduce((s, b) => s + (b.pages ?? b.current_page ?? 0), 0) + reading.reduce((s, b) => s + (b.current_page ?? 0), 0)
  const missingPages = read.filter((b) => !b.pages).length
  const bookYear = now.getMonth() === 11 ? year : now.getMonth() === 0 ? year - 1 : null
  const bookYearCount = bookYear === year ? done : bookYear ? finishedIn(books, bookYear).length : 0

  // the year's goal drawn as a shelf: one spine per book read, dashed slots for the ones still to come
  const filled = read.slice(0, MAX_SPINES)
  const emptySlots = goal ? Math.max(0, Math.min(goal - done, MAX_SPINES - filled.length)) : 0

  // the line under the year's shelf: the goal, and the pace you are keeping
  const dayOfYear = Math.floor((now.getTime() - new Date(year, 0, 1).getTime()) / 86400000) + 1
  const yearDays = new Date(year, 1, 29).getMonth() === 1 ? 366 : 365
  const projected = Math.round((done / dayOfYear) * yearDays)
  const monthsLeft = 12 - now.getMonth()
  const perMonth = goal ? Math.ceil((goal - done) / monthsLeft) : 0
  const goalLine = !goal
    ? 'Toque para definir uma meta de leitura'
    : done >= goal
      ? 'Prateleira do ano completa. Que ano de leituras!'
      : done > 0 && dayOfYear >= 14
        ? projected >= goal
          ? `No seu ritmo, você fecha o ano com ${projected} livros, acima da meta.`
          : `No seu ritmo, você fecha o ano com ${projected} ${projected === 1 ? 'livro' : 'livros'}. ${monthsLeft === 1 ? `${goal - done === 1 ? 'Falta 1' : `Faltam ${goal - done}`} para a meta.` : perMonth === 1 ? 'Falta 1 por mês.' : `Faltam ${perMonth} por mês.`}`
        : `Faltam ${goal - done} ${goal - done === 1 ? 'lombada' : 'lombadas'} para completar a prateleira do ano`

  // the year's number counts up once the shelf has loaded
  const [shown, setShown] = useState<number | null>(null)
  const counted = useRef(false)
  useEffect(() => {
    if (counted.current || loading || books.length === 0) return
    counted.current = true
    countUp(done, setShown)
  }, [loading, done, books.length])

  const toggleTheme = () => {
    switchTheme()
    setDark(isDark())
  }

  let chapter = 0

  return (
    <>
      <header className="safe-top flex items-start justify-between gap-3">
        <div>
          <p className="eyebrow">{dateStr}</p>
          <h1 className="relative mt-1.5 font-serif text-[34px] font-normal leading-[1.05]">
            {greet},<br /><SignedName name={firstName} ready={!loading} />
          </h1>
        </div>
        <div className="flex gap-2">
          <button type="button" onClick={toggleTheme} aria-label={dark ? 'Mudar para papel e tinta (claro)' : 'Mudar para biblioteca noturna (escuro)'} className="grid h-11 w-11 place-items-center rounded-full border border-line text-muted">
            <Icon name={dark ? 'sun' : 'moon'} size={20} />
          </button>
          <Link to="/ajustes" aria-label="Perfil e ajustes" className="grid h-11 w-11 place-items-center rounded-full border border-line text-muted lg:hidden">
            <Icon name="user" size={20} />
          </Link>
        </div>
      </header>

      <LoanNotices />

      {loadError && (
        <div className="mt-5 rounded-lg bg-seal-soft p-4 text-sm text-seal" role="alert">
          <p>{loadError}</p>
          <button type="button" onClick={() => reload()} className="mt-2 font-semibold underline">Tentar de novo</button>
        </div>
      )}

      {!loading && !loadError && books.length === 0 && (
        <section className="exlibris mt-[22px] p-6 text-center">
          <p className="font-serif text-[13px] italic text-faint">— Ex libris —</p>
          <h2 className="mt-2 font-serif text-[26px] font-normal">Comece sua estante</h2>
          <p className="mt-1 text-muted">Busque pelo título, autor ou ISBN, ou leia o código de barras do livro. Capa, sinopse e categorias vêm prontas.</p>
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            <Link to="/adicionar" className="inline-flex h-11 items-center rounded-full bg-accent px-5 font-semibold text-on-accent">Adicionar primeiro livro</Link>
            <Link to="/ajustes?secao=dados" className="inline-flex h-11 items-center rounded-full border border-line-strong px-5 font-semibold">Importar planilha</Link>
          </div>
        </section>
      )}

      {books.length > 0 && (
        <section className="exlibris relative mt-[22px] px-5 pb-3.5 pt-[18px] text-center lg:max-w-xl">
          {bookYear && bookYearCount > 0 && (
            <Link to={`/anuario/${bookYear}`} className="wax-seal" aria-label={`Abrir o anuário de ${bookYear}`}>
              <span>Anuário<b>{bookYear}</b></span>
            </Link>
          )}
          <Link to={goal ? '/numeros' : '/ajustes?secao=meta'} className="block" aria-label={goal ? `${done} de ${goal} livros lidos em ${year}` : `${done} livros lidos em ${year}`}>
            <p className="font-serif text-[13px] italic text-faint">— Ex libris · {year} —</p>
            <p className="mt-1.5 flex items-baseline justify-center gap-2">
              <span className="font-serif text-[56px] leading-none tabular-nums">{shown ?? done}</span>
              <span className="font-serif text-[20px] text-faint">{goal ? `de ${goal} livros` : done === 1 ? 'livro lido' : 'livros lidos'}</span>
            </p>
            {(filled.length > 0 || emptySlots > 0) && (
              <div className="mx-auto mt-3.5 w-fit min-w-[170px]" aria-hidden="true">
                <div className="flex h-[22px] items-end justify-center gap-[3px]">
                  {filled.map((b, i) => (
                    <i key={b.id} className="mini-spine mv-drop" style={{ height: SPINE_H[i % SPINE_H.length], background: bookColors(b.title, b.spine_color)[0], animationDelay: `${150 + i * 55}ms` }} />
                  ))}
                  {Array.from({ length: emptySlots }, (_, i) => <i key={`e${i}`} className={`mini-spine empty ${i === 0 ? 'mv-next' : ''}`} style={{ height: 20 }} />)}
                </div>
                <div className="h-[2px] rounded-[1px] bg-wood-ink" />
              </div>
            )}
            <p className="mt-2.5 text-[13px] text-muted">{goalLine}</p>
          </Link>
          <div className="exlibris-stats">
            <div>
              <Link to="/numeros" className="block">
                <span className="eyebrow block text-[10.5px]">Páginas em {year}</span>
                <span className="mt-1 block font-serif text-[24px] leading-none tabular-nums">{pagesYear.toLocaleString('pt-BR')}</span>
              </Link>
              {missingPages > 0 && (
                <Link to="/completar" className="mt-1.5 block text-[11.5px] leading-snug text-muted underline decoration-dotted underline-offset-2">
                  {missingPages} {missingPages === 1 ? 'livro sem nº de páginas' : 'livros sem nº de páginas'}
                </Link>
              )}
            </div>
            <Link to="/numeros?secao=diario" className="block" aria-label={`Sequência de ${st.count} ${st.count === 1 ? 'dia' : 'dias'}. Abrir o diário de leitura`}>
              <span className="eyebrow block text-[10.5px]">Sequência</span>
              <span className="mt-1 flex items-baseline gap-1.5 font-serif text-[24px] leading-none">
                {st.count}<span className="font-sans text-[12px] text-muted">{st.count === 1 ? 'dia' : 'dias'}</span>
              </span>
              <span className="mt-2 flex gap-[5px]">
                {st.last7.map((on, i) => {
                  const d = new Date(now)
                  d.setDate(now.getDate() - 6 + i)
                  return (
                    <span key={i} className="grid justify-items-center gap-0.5 text-[9.5px] font-semibold text-faint">
                      <i className={`block h-[9px] w-[9px] rounded-full ${on ? 'bg-seal' : 'border border-line-strong'}`} />
                      {WEEKDAYS[d.getDay()]}
                    </span>
                  )
                })}
              </span>
            </Link>
            {st.count > 0 && !st.activeToday && (
              <p className="col-span-2 mt-2.5 font-serif text-[13px] italic text-seal">Leia um pouco hoje para não perder a sequência.</p>
            )}
          </div>
        </section>
      )}

      {reading.length > 0 && (
        <section className="mt-[22px]">
          <SectionHead chapter={++chapter} title="Lendo agora" />
          <div className="grid gap-4 lg:grid-cols-2">
            {reading.map((b) => (
              <Link key={b.id} to={`/livro/${b.id}`} className="flex items-stretch gap-4">
                <span className="relative flex-none">
                  <Cover title={b.title} authors={b.authors} url={b.cover_url} spine={b.spine_color} width={84} className="lit shadow-[0_6px_14px_rgba(60,40,20,.22)]" />
                  <i className="bookmark" />
                </span>
                <span className="flex min-w-0 flex-1 flex-col justify-center gap-1.5">
                  <span className="font-serif text-[19px] leading-[1.15]">{b.title}</span>
                  <span className="truncate text-[13px] text-muted">{[b.authors, FORMAT_LABEL[b.format].toLowerCase()].filter(Boolean).join(' · ')}</span>
                  {b.pages ? (
                    <>
                      <ProgressBar value={pct(b)} className="mt-1.5 h-[3px]" />
                      <span className="text-xs text-muted tabular-nums">p. {b.current_page} de {b.pages} · <i className="font-serif">{pct(b)}%</i></span>
                    </>
                  ) : (
                    <span className="text-xs text-muted">Toque para registrar o progresso</span>
                  )}
                </span>
              </Link>
            ))}
          </div>
        </section>
      )}

      <ContinueSeries />

      {quote && quoteBook && (
        <Link to={`/livro/${quoteBook.id}`} className="lit mt-[22px] block rounded-[4px] bg-surface2 px-[18px] py-4">
          <p className="mv-reveal whitespace-pre-line font-serif text-[17px] italic leading-[1.4]">
            <span className="ink-cap mv-ink">{Array.from(quote.content)[0]}</span>{Array.from(quote.content).slice(1).join('')}
          </p>
          <p className="mt-2.5 text-xs tracking-[.04em] text-muted">
            — {quoteBook.title}{quote.page != null ? `, p. ${quote.page}` : ''} · {agoPhrase(quote.created_at)}
          </p>
        </Link>
      )}

      <div className="lg:grid lg:grid-cols-2 lg:gap-8">
        {queue.length > 0 && (
          <section className="mt-8">
            <SectionHead chapter={++chapter} title="Na fila" action={<Link to="/estante?status=quero_ler" className="py-1.5 text-[13px] font-semibold text-accent">Estante</Link>} />
            <div className="no-scrollbar -mx-6 flex snap-x gap-3 overflow-x-auto px-6 pb-2 lg:mx-0 lg:px-0">
              {queue.slice(0, 12).map((b) => (
                <Link key={b.id} to={`/livro/${b.id}`} aria-label={b.title} className="w-[84px] flex-none snap-start">
                  <Cover title={b.title} authors={b.authors} url={b.cover_url} spine={b.spine_color} width={84} />
                </Link>
              ))}
            </div>
          </section>
        )}

        {recentNotes.length > 0 && (
          <section className="mt-8">
            <SectionHead chapter={++chapter} title="Anotações" action={<Link to="/notas" className="py-1.5 text-[13px] font-semibold text-accent">Ver todas</Link>} />
            <div>
              {recentNotes.map((n) => {
                const b = bookById.get(n.book_id)
                return b ? <NoteItem key={n.id} note={n} book={b} /> : null
              })}
            </div>
          </section>
        )}
      </div>

      {books.length > 0 && <Fleuron />}
      {loading && books.length === 0 && <Skeleton />}
    </>
  )
}
