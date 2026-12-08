import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useData } from '../context/DataContext'
import { Cover } from '../components/Cover'
import { Icon } from '../components/Icon'
import { Empty, PageTitle, ProgressBar, SectionHead } from '../components/ui'
import { MONTH_INITIALS, MONTH_NAMES, today, yearOf } from '../lib/dates'
import { streak, yearStats } from '../lib/stats'
import { FORMAT_LABEL, type ReadingDay } from '../lib/types'

function Kpi({ value, label, extra }: { value: string; label: string; extra?: ReactNode }) {
  return (
    <div className="relative flex flex-col gap-2 rounded-lg bg-surface p-4">
      <p className="eyebrow">{label}</p>
      <p className="num text-[28px] leading-none">{value}</p>
      {extra}
    </div>
  )
}

/** The streak as a candle: lit while the sequence lasts, a wisp of smoke when it went out. */
function Candle({ lit }: { lit: boolean }) {
  return (
    <svg className="absolute bottom-3 right-4" width="26" height="40" viewBox="0 0 26 40" aria-hidden="true">
      {lit ? (
        <g className="candle-flame mv-flame">
          <path d="M13 3c3 4 4.5 6.5 4.5 9.5a4.5 4.5 0 0 1-9 0C8.5 9.5 10 7 13 3z" fill="#e8b45a" />
          <path d="M13 8c1.4 2 2.2 3.4 2.2 5a2.2 2.2 0 0 1-4.4 0c0-1.6.8-3 2.2-5z" fill="#fbe7b0" />
        </g>
      ) : (
        <g className="candle-smoke" fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round">
          <path className="mv-smoke" d="M13 17c-2-2 2-4 0-6s2-4 0-6" />
          <path className="mv-smoke" style={{ animationDelay: '1.3s' }} d="M13 17c2-2-2-4 0-6s-2-4 0-6" />
        </g>
      )}
      <path d="M13 15.5v3" stroke="#3a2d22" strokeWidth="1.2" />
      <rect x="9" y="18.5" width="8" height="18" rx="1.2" fill="var(--surface2)" stroke="var(--line-strong)" />
      <path d="M5 37.5h16" stroke="var(--wood)" strokeWidth="2" strokeLinecap="round" />
    </svg>
  )
}

function Bars({ rows }: { rows: [string, number][] }) {
  const max = Math.max(1, ...rows.map((r) => r[1]))
  return (
    <div data-rv className="grid gap-3 rounded-lg bg-surface p-4">
      {rows.map(([label, n], i) => (
        <div key={label} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1">
          <span className="truncate text-sm">{label}</span>
          <span className="num text-sm font-semibold">{n}</span>
          <div className="col-span-2 h-2 overflow-hidden rounded-full bg-surface2">
            <div className="bar-x mv-growx h-full rounded-full bg-accent" style={{ width: `${(n / max) * 100}%`, animationDelay: `${i * 60}ms` }} />
          </div>
        </div>
      ))}
    </div>
  )
}

/** The reading diary: a month of the year, each day you read marked in sealing-wax red, deeper for more pages. */
function ReadingCalendar({ days, year }: { days: ReadingDay[]; year: number }) {
  const now = new Date()
  const [month, setMonth] = useState(year === now.getFullYear() ? now.getMonth() : 11)
  const [picked, setPicked] = useState<string | null>(null)
  useEffect(() => { setMonth(year === now.getFullYear() ? now.getMonth() : 11); setPicked(null) }, [year]) // eslint-disable-line react-hooks/exhaustive-deps
  const pages = useMemo(() => new Map(days.map((d) => [d.day, d.pages])), [days])
  const key = (d: number) => `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`
  const first = new Date(year, month, 1).getDay()
  const count = new Date(year, month + 1, 0).getDate()
  const t = today()
  const inMonth = Array.from({ length: count }, (_, i) => key(i + 1)).filter((k) => pages.has(k))
  const monthPages = inMonth.reduce((s, k) => s + (pages.get(k) ?? 0), 0)
  const max = Math.max(1, ...inMonth.map((k) => pages.get(k) ?? 0))
  const lastMonth = year === now.getFullYear() ? now.getMonth() : 11
  return (
    <section id="diario" className="mt-3 scroll-mt-20 rounded-lg bg-surface p-4">
      <div className="flex items-center justify-between">
        <button type="button" aria-label="Mês anterior" disabled={month === 0} onClick={() => { setMonth(month - 1); setPicked(null) }} className="grid h-11 w-11 place-items-center rounded-full disabled:opacity-30"><Icon name="back" size={18} /></button>
        <span className="text-center"><span className="block font-serif text-[19px] first-letter:uppercase">{MONTH_NAMES[month]}</span><small className="text-xs text-muted">Diário de leitura</small></span>
        <button type="button" aria-label="Próximo mês" disabled={month >= lastMonth} onClick={() => { setMonth(month + 1); setPicked(null) }} className="grid h-11 w-11 rotate-180 place-items-center rounded-full disabled:opacity-30"><Icon name="back" size={18} /></button>
      </div>
      <div className="mt-2 grid grid-cols-7 gap-1.5 text-center">
        {['D', 'S', 'T', 'Q', 'Q', 'S', 'S'].map((d, i) => <span key={i} className="text-[11px] font-semibold text-faint">{d}</span>)}
        {Array.from({ length: first }, (_, i) => <span key={`b${i}`} />)}
        {Array.from({ length: count }, (_, i) => {
          const k = key(i + 1)
          const p = pages.get(k)
          const level = p == null ? 0 : p === 0 ? 1 : 1 + Math.ceil((p / max) * 3)
          return (
            <button key={k} type="button" disabled={k > t} onClick={() => setPicked(picked === k ? null : k)} aria-label={`${i + 1} de ${MONTH_NAMES[month]}${p != null ? `, ${p} páginas` : ', sem leitura'}`}
              className={`diary-day lv-${level} ${k === t ? 'is-today' : ''} ${picked === k ? 'is-picked' : ''}`}>
              {i + 1}
            </button>
          )
        })}
      </div>
      <p className="mt-3 text-[13px] text-muted">
        {picked
          ? `${Number(picked.slice(8))} de ${MONTH_NAMES[month]}: ${pages.has(picked) ? `${pages.get(picked)} ${pages.get(picked) === 1 ? 'página' : 'páginas'}` : 'sem leitura registrada'}`
          : inMonth.length ? `${inMonth.length} ${inMonth.length === 1 ? 'dia' : 'dias'} de leitura, ${monthPages.toLocaleString('pt-BR')} páginas. Toque num dia para ver.` : 'Nenhum dia de leitura neste mês.'}
      </p>
    </section>
  )
}

export function Stats() {
  const { books, goals, days } = useData()
  const thisYear = new Date().getFullYear()
  const years = useMemo(() => {
    const s = new Set<number>([thisYear])
    for (const b of books) {
      const y = yearOf(b.end_date)
      if (y && b.status === 'lido') s.add(y)
    }
    return [...s].sort((a, b) => b - a)
  }, [books, thisYear])
  const [year, setYear] = useState(thisYear)
  const st = useMemo(() => yearStats(books, year), [books, year])
  const goal = goals.find((g) => g.year === year)?.target ?? null
  const maxMonth = Math.max(...st.byMonth)
  const best = maxMonth > 0 ? st.byMonth.indexOf(maxMonth) : -1
  const daysInYear = days.filter((d) => d.day.startsWith(String(year))).length
  const streakNow = streak(days).count
  const formats = st.formats.filter(([, n]) => n > 0).map(([f, n]) => [FORMAT_LABEL[f], n] as [string, number])

  const idx = years.indexOf(year)

  // from the Início's streak: straight to the diary
  const [params] = useSearchParams()
  const scrolled = useRef(false)
  useEffect(() => {
    if (scrolled.current || params.get('secao') !== 'diario') return
    scrolled.current = true
    setTimeout(() => document.getElementById('diario')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 250)
  }, [params])

  return (
    <>
      <PageTitle
        title="Números"
        subtitle="Seu ano em leitura"
        right={
          <div className="flex items-center gap-1 rounded-full border border-line p-1">
            <button type="button" aria-label="Ano anterior" disabled={idx >= years.length - 1} onClick={() => setYear(years[idx + 1])} className="grid h-9 w-9 place-items-center rounded-full disabled:opacity-30">
              <Icon name="back" size={18} />
            </button>
            <b className="num min-w-12 text-center text-[17px]">{year}</b>
            <button type="button" aria-label="Próximo ano" disabled={idx <= 0} onClick={() => setYear(years[idx - 1])} className="grid h-9 w-9 rotate-180 place-items-center rounded-full disabled:opacity-30">
              <Icon name="back" size={18} />
            </button>
          </div>
        }
      />

      {goal ? (
        <section className="mt-5 rounded-lg bg-surface p-4">
          <div className="flex items-baseline justify-between">
            <span className="font-serif text-[19px]">Meta de {year}</span>
            <span className="text-sm text-muted">{st.read.length} de {goal} livros</span>
          </div>
          <ProgressBar value={Math.min(100, (st.read.length / goal) * 100)} className="mt-3 h-2.5" />
          <p className="mt-2 text-[13px] text-muted">
            {st.read.length >= goal ? 'Meta batida. Prateleira do ano completa!' : year === thisYear ? `Faltam ${goal - st.read.length} livros.` : 'Meta não alcançada.'}
          </p>
        </section>
      ) : year === thisYear ? (
        <Link to="/ajustes" className="mt-5 flex items-center justify-between rounded-lg bg-surface p-4">
          <span className="font-serif text-[18px]">Definir uma meta para {year}</span>
          <Icon name="chev" />
        </Link>
      ) : null}

      {st.read.length > 0 && (
        <Link to={`/anuario/${year}`} className="exlibris mt-3 flex items-center justify-between gap-3 px-5 py-4">
          <span>
            <span className="block font-serif text-[13px] italic text-faint">— Anuário —</span>
            <span className="mt-0.5 block font-serif text-[20px]">O ano de {year} em livros</span>
          </span>
          <Icon name="chev" />
        </Link>
      )}

      <section className="mt-3 grid grid-cols-2 gap-3">
        <Kpi value={String(st.read.length)} label={st.read.length === 1 ? 'livro lido' : 'livros lidos'} />
        <Kpi value={st.pages.toLocaleString('pt-BR')} label="páginas" />
        <Kpi value={st.avgDays !== null ? `${st.avgDays} d` : '—'} label="média por livro" />
        <Kpi value={st.avgRating !== null ? `${st.avgRating.toFixed(1).replace('.', ',')} ★` : '—'} label="nota média" />
        <Kpi value={String(daysInYear)} label="dias com leitura" />
        <Kpi value={String(streakNow)} label="sequência atual" extra={<Candle lit={streakNow > 0} />} />
      </section>

      <ReadingCalendar days={days} year={year} />

      {st.read.length === 0 ? (
        <Empty>Nenhum livro concluído em {year}. Marque um livro como “Lido” e ele aparece aqui.</Empty>
      ) : (
        <>
          <section key={year} className="mt-7">
            <SectionHead title="Livros por mês" />
            <div data-rv className="rounded-lg bg-surface p-4">
              <div className="flex h-32 items-end gap-1.5">
                {st.byMonth.map((n, i) => (
                  <div key={i} className="flex h-full flex-1 flex-col items-center justify-end gap-1">
                    {n > 0 && <span className="text-[11px] font-semibold">{n}</span>}
                    <div
                      className={`bar-y mv-grow w-full rounded-t-md ${i === best ? 'bg-seal mv-best' : 'bg-accent/70'}`}
                      style={{ height: n ? `${(n / maxMonth) * 100}%` : 3, opacity: n ? 1 : 0.25, animationDelay: i === best ? `${i * 70}ms, ${i * 70 + 900}ms` : `${i * 70}ms` }}
                    />
                  </div>
                ))}
              </div>
              <div className="mt-1.5 flex gap-1.5">
                {MONTH_INITIALS.map((m, i) => <span key={i} className="flex-1 text-center text-[11px] text-muted">{m}</span>)}
              </div>
              {best >= 0 && <p className="mt-3 text-[13px] text-muted">Seu melhor mês foi <b className="text-ink">{MONTH_NAMES[best]}</b>, com {maxMonth} {maxMonth === 1 ? 'livro' : 'livros'}.</p>}
            </div>
          </section>

          {st.categories.length > 0 && (
            <section className="mt-7">
              <SectionHead title="Categorias" />
              <Bars rows={st.categories} />
            </section>
          )}

          {st.authors.length > 0 && (
            <section className="mt-7">
              <SectionHead title="Autores mais lidos" />
              <Bars rows={st.authors} />
            </section>
          )}

          {formats.length > 0 && (
            <section className="mt-7">
              <SectionHead title="Formatos" />
              <Bars rows={formats} />
            </section>
          )}

          <section className="mt-7">
            <SectionHead title={`Lidos em ${year}`} />
            <div className="grid grid-cols-4 gap-3 sm:grid-cols-6">
              {[...st.read].sort((a, b) => (b.end_date ?? '').localeCompare(a.end_date ?? '')).map((b) => (
                <Link key={b.id} to={`/livro/${b.id}`} aria-label={b.title} className="block">
                  <Cover title={b.title} authors={b.authors} url={b.cover_url} spine={b.spine_color} width="100%" />
                </Link>
              ))}
            </div>
          </section>
        </>
      )}
    </>
  )
}
