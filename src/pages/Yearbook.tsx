import { useRef, useState, type CSSProperties } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useData } from '../context/DataContext'
import { useToast } from '../context/ToastContext'
import { BackHeader, Empty, Fleuron } from '../components/ui'
import { Icon } from '../components/Icon'
import { bookColors, isLight } from '../lib/color'
import { daysBetween, MONTH_NAMES } from '../lib/dates'
import { yearStats } from '../lib/stats'
import { YearbookExport } from '../components/YearbookExport'

/** The app's web fonts as inline CSS, so the saved image is set in Fraunces and Instrument Sans too. */
let fontCss: Promise<string> | null = null
function embeddedFonts(): Promise<string> {
  if (fontCss) return fontCss
  const toData = (url: string) => fetch(url).then((r) => r.blob()).then((b) => new Promise<string>((ok) => {
    const fr = new FileReader()
    fr.onload = () => ok(String(fr.result))
    fr.readAsDataURL(b)
  }))
  fontCss = (async () => {
    const link = document.querySelector<HTMLLinkElement>('link[href*="fonts.googleapis.com/css"]')
    if (!link) return ''
    const css = await (await fetch(link.href)).text()
    // keep only the latin subsets: the rest would make the image slow to build
    const blocks = css.split(/(?=\/\* )/).filter((b) => /^\/\* latin(-ext)? \*\//.test(b))
    const out = await Promise.all(blocks.map(async (b) => {
      const m = b.match(/url\((https:[^)]+)\)/)
      return m ? b.replace(m[1], await toData(m[1])) : b
    }))
    return out.join('\n')
  })().catch(() => { fontCss = null; return '' })
  return fontCss
}

const HEIGHTS = [118, 128, 108, 132, 122, 114]
const seed = (id: string) => [...id].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7)

/** One line of the year's table of contents: label, dotted leader, value. */
function Line({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <li className="py-2">
      <div className="flex items-baseline gap-2">
        <span className="whitespace-nowrap text-[13px] text-muted">{label}</span>
        <span className="flex-1 translate-y-[-4px] border-b border-dotted border-line-strong" />
        <span className="max-w-[62%] text-right font-serif text-[17px] leading-tight">{value}</span>
      </div>
      {sub && <p className="mt-0.5 text-right text-xs text-muted">{sub}</p>}
    </li>
  )
}

/** The yearbook: the year's reading gathered on one page, ready to keep or share as an image. */
export function Yearbook() {
  const params = useParams()
  const year = Number(params.year) || new Date().getFullYear()
  const { books, notes, days, profile } = useData()
  const toast = useToast()
  const story = useRef<HTMLDivElement>(null)
  const [saving, setSaving] = useState(false)

  const st = yearStats(books, year)
  const read = [...st.read].sort((a, b) => (a.end_date ?? '').localeCompare(b.end_date ?? ''))
  const readIds = new Set(read.map((b) => b.id))
  const readingDays = days.filter((d) => d.day.startsWith(String(year))).length
  const maxMonth = Math.max(...st.byMonth)
  const bestMonth = maxMonth > 0 ? st.byMonth.indexOf(maxMonth) : -1
  const timed = read
    .filter((b) => b.start_date && b.end_date && b.end_date >= b.start_date)
    .map((b) => ({ b, d: daysBetween(b.start_date!, b.end_date!) }))
    .sort((a, b) => a.d - b.d)
  const fastest = timed[0]
  const longest = [...read].filter((b) => b.pages).sort((a, b) => (b.pages ?? 0) - (a.pages ?? 0))[0]
  const favorites = read.filter((b) => b.rating === 5)
  const topCategory = st.categories[0]
  const topAuthor = st.authors[0]
  const quotes = notes.filter((n) => n.kind === 'citacao' && n.created_at.startsWith(String(year)))
  const quote = quotes.find((n) => readIds.has(n.book_id)) ?? quotes[0]
  const quoteBook = quote ? books.find((b) => b.id === quote.book_id) : undefined
  const lines = read.filter((b) => b.colophon)

  // the saved image is the story (YearbookExport), in the colours of the theme in use
  const bgRgb = typeof document !== 'undefined' ? getComputedStyle(document.documentElement).backgroundColor.match(/\d+/g)?.map(Number) ?? [0, 0, 0] : [0, 0, 0]
  const light = 0.299 * bgRgb[0] + 0.587 * bgRgb[1] + 0.114 * bgRgb[2] > 128

  const save = async () => {
    if (!story.current) return
    setSaving(true)
    try {
      const { toBlob } = await import('html-to-image')
      const bg = getComputedStyle(story.current).backgroundColor
      const fontEmbedCSS = await embeddedFonts()
      const opts = { pixelRatio: 3, width: 360, height: 640, backgroundColor: bg, cacheBust: true, style: { margin: '0' }, ...(fontEmbedCSS ? { fontEmbedCSS } : {}) }
      const node = story.current
      const blob = (await toBlob(node, opts).catch(() => null)) ?? (await toBlob(node, { ...opts, skipFonts: true }))
      if (!blob) throw new Error('sem imagem')
      const file = new File([blob], `anuario-${year}.png`, { type: 'image/png' })
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title: `Anuário de leitura ${year}` }).catch(() => {})
      } else {
        const url = URL.createObjectURL(blob)
        const a = document.createElement('a')
        a.href = url
        a.download = file.name
        a.click()
        setTimeout(() => URL.revokeObjectURL(url), 2000)
        toast('Imagem salva')
      }
    } catch (e) {
      console.error(e)
      toast('Não foi possível gerar a imagem.')
    } finally {
      setSaving(false)
    }
  }

  if (!read.length) {
    return (
      <>
        <BackHeader title={`Anuário de ${year}`} />
        <Empty>Nenhum livro fechado em {year} ainda. O anuário se escreve conforme você lê.</Empty>
      </>
    )
  }

  return (
    <>
      <BackHeader
        right={
          <button type="button" onClick={save} disabled={saving} className="flex h-11 items-center gap-2 rounded-full bg-accent px-4 text-sm font-semibold text-on-accent disabled:opacity-60">
            <Icon name="download" size={17} /> {saving ? 'Gerando…' : 'Salvar imagem'}
          </button>
        }
      />

      <div className="-mx-4 bg-bg px-4 pb-4 pt-2 sm:mx-auto sm:max-w-xl">
        <header className="text-center">
          <p className="eyebrow">Anuário · Ex libris</p>
          <h1 className="mt-2 font-serif text-[40px] font-normal leading-[1.02]">O ano de <i className="text-accent">{year}</i><br />em livros</h1>
        </header>

        <div className="case case-spines mt-6 justify-center" aria-label={`Os ${read.length} livros lidos em ${year}`}>
          {read.map((b) => {
            const [c1, c2] = bookColors(b.title, b.spine_color)
            const width = Math.round(17 + (Math.min(b.pages ?? 280, 700) / 700) * 28)
            return (
              <Link key={b.id} to={`/livro/${b.id}`} aria-label={b.title} className="case-slot" style={{ width, '--c1': c1, '--c2': c2 } as CSSProperties}>
                <span className={`book-spine ${isLight(c1) ? 'light' : ''}`} style={{ height: HEIGHTS[seed(b.id) % HEIGHTS.length] }}><b>{b.title}</b></span>
              </Link>
            )
          })}
        </div>

        <section className="exlibris mt-6 grid grid-cols-3 px-2 py-4 text-center">
          <div><p className="font-serif text-[34px] leading-none">{read.length}</p><p className="mt-1 text-xs text-muted">{read.length === 1 ? 'livro' : 'livros'}</p></div>
          <div className="border-x border-line"><p className="font-serif text-[34px] leading-none">{st.pages.toLocaleString('pt-BR')}</p><p className="mt-1 text-xs text-muted">páginas</p></div>
          <div><p className="font-serif text-[34px] leading-none">{readingDays || '—'}</p><p className="mt-1 text-xs text-muted">{readingDays === 1 ? 'dia de leitura' : 'dias de leitura'}</p></div>
        </section>

        <section className="mt-6">
          <p className="eyebrow text-center">Sumário do ano</p>
          <ul className="mt-2">
            {bestMonth >= 0 && <Line label="O mês mais lido" value={MONTH_NAMES[bestMonth]} sub={`${maxMonth} ${maxMonth === 1 ? 'livro' : 'livros'}`} />}
            {topAuthor && topAuthor[1] > 1 && <Line label="Autor da casa" value={topAuthor[0]} sub={`${topAuthor[1]} livros`} />}
            {topCategory && <Line label="Gênero do ano" value={topCategory[0]} sub={`${topCategory[1]} ${topCategory[1] === 1 ? 'livro' : 'livros'}`} />}
            {fastest && <Line label="Leitura mais rápida" value={fastest.b.title} sub={`${fastest.d} ${fastest.d === 1 ? 'dia' : 'dias'}`} />}
            {longest && <Line label="O mais longo" value={longest.title} sub={`${(longest.pages ?? 0).toLocaleString('pt-BR')} páginas`} />}
            {st.avgRating !== null && <Line label="Nota média" value={`${st.avgRating.toFixed(1).replace('.', ',')} ★`} sub={favorites.length ? `${favorites.length} com cinco estrelas` : undefined} />}
          </ul>
        </section>

        {quote && quoteBook && (
          <section className="mt-6 rounded-[4px] bg-surface2 px-[18px] py-4">
            <p className="eyebrow">A citação do ano</p>
            <p className="dropcap mt-2 whitespace-pre-line font-serif text-[17px] italic leading-[1.4]">{quote.content}</p>
            <p className="mt-2.5 text-xs tracking-[.04em] text-muted">— {quoteBook.title}{quote.page != null ? `, p. ${quote.page}` : ''}</p>
          </section>
        )}

        {lines.length > 0 && (
          <section className="mt-6">
            <p className="eyebrow text-center">Frases que ficaram</p>
            <ul className="mt-2">
              {lines.slice(0, 5).map((b) => (
                <li key={b.id} className="border-b border-line py-3">
                  <p className="font-serif text-[16px] italic leading-[1.45]">“{b.colophon}”</p>
                  <p className="mt-1 text-xs uppercase tracking-[.04em] text-muted">{b.title}</p>
                </li>
              ))}
            </ul>
          </section>
        )}

        <Fleuron />
        <p className="text-center font-serif text-[13px] italic text-faint">Minha Livraria</p>
      </div>

      {/* the image that "Salvar imagem" saves, kept out of sight */}
      <div aria-hidden="true" style={{ position: 'fixed', left: -10000, top: 0, pointerEvents: 'none' }}>
        <YearbookExport
          ref={story}
          d={{
            year,
            name: profile?.display_name?.trim().split(/\s+/)[0] || null,
            read,
            pages: st.pages,
            readingDays,
            byMonth: st.byMonth,
            bestMonth,
            topAuthor,
            topCategory,
            longest,
            light,
          }}
        />
      </div>
    </>
  )
}
