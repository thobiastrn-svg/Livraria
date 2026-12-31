import { useEffect, useRef, useState } from 'react'
import { useParams } from 'react-router-dom'
import { useData } from '../context/DataContext'
import { useToast } from '../context/ToastContext'
import { BackHeader, Empty } from '../components/ui'
import { Icon } from '../components/Icon'
import { daysBetween } from '../lib/dates'
import { yearStats } from '../lib/stats'
import { FavoritesSheet, fiveStarFavorites } from '../components/FavoritesSheet'
import { YearbookExport, type YearbookExportData } from '../components/YearbookExport'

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


/** The page is light when the colour painted on <html> is light. */
function isLightPage() {
  const [r, g, b] = getComputedStyle(document.documentElement).backgroundColor.match(/\d+/g)?.map(Number) ?? [0, 0, 0]
  return 0.299 * r + 0.587 * g + 0.114 * b > 128
}

/** The story drawn at the width it is given (it is made at 360 × 640). */
function ScaledStory({ d, onPick }: { d: YearbookExportData; onPick: () => void }) {
  const box = useRef<HTMLDivElement>(null)
  const [k, setK] = useState(1)
  useEffect(() => {
    const el = box.current
    if (!el) return
    const ro = new ResizeObserver(() => setK(el.clientWidth / 360))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  return (
    <div ref={box} className="relative w-full overflow-hidden rounded-[6px] shadow-[0_10px_28px_rgba(0,0,0,.22)]" style={{ height: 640 * k }}>
      <div style={{ transform: `scale(${k})`, transformOrigin: '0 0', position: 'absolute', left: 0, top: 0 }}><YearbookExport d={d} onPick={onPick} /></div>
    </div>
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
  // the month most read is the one with the most pages in the reading calendar;
  // a year with no calendar falls back to the books finished in each month
  const monthPages = Array(12).fill(0) as number[]
  for (const d of days) if (d.day.startsWith(String(year))) monthPages[Number(d.day.slice(5, 7)) - 1] += d.pages
  const byPages = Math.max(...monthPages) > 0
  const weight = byPages ? monthPages : st.byMonth
  const maxMonth = Math.max(...weight)
  const bestMonth = maxMonth > 0 ? weight.indexOf(maxMonth) : -1
  const timed = read
    .filter((b) => b.start_date && b.end_date && b.end_date >= b.start_date)
    .map((b) => ({ b, d: daysBetween(b.start_date!, b.end_date!) }))
    .sort((a, b) => a.d - b.d)
  const fastest = timed[0]
  const longest = [...read].filter((b) => b.pages).sort((a, b) => (b.pages ?? 0) - (a.pages ?? 0))[0]
  const favorites = read.filter((b) => b.rating === 5)
  // the favourites shown: the ones chosen by hand, else the three five-star books finished last
  const chosen = read.filter((b) => b.favorite_rank).sort((a, b) => (a.favorite_rank ?? 0) - (b.favorite_rank ?? 0)).slice(0, 3)
  const shown = chosen.length ? chosen : fiveStarFavorites(read)
  const [picking, setPicking] = useState(false)
  const topCategory = st.categories[0]
  // the author of the house: the most books read in the year (at least two); pages read break a tie
  const byAuthor = new Map<string, { books: number; pages: number }>()
  for (const b of read) for (const a of (b.authors ?? '').split(',').map((x) => x.trim()).filter(Boolean)) {
    const t = byAuthor.get(a) ?? { books: 0, pages: 0 }
    byAuthor.set(a, { books: t.books + 1, pages: t.pages + (b.pages ?? 0) })
  }
  const best = [...byAuthor.entries()].sort((x, y) => y[1].books - x[1].books || y[1].pages - x[1].pages || x[0].localeCompare(y[0]))[0]
  const topAuthor: [string, number, number] | undefined = best && best[1].books > 1 ? [best[0], best[1].books, best[1].pages] : undefined
  const quotes = notes.filter((n) => n.kind === 'citacao' && n.created_at.startsWith(String(year)))
  const quote = quotes.find((n) => readIds.has(n.book_id)) ?? quotes[0]
  const quoteBook = quote ? books.find((b) => b.id === quote.book_id) : undefined
  const lines = read.filter((b) => b.colophon)

  // the saved image is the story (YearbookExport), in the colours of the theme in use
  const [light, setLight] = useState(isLightPage)
  useEffect(() => {
    // follow the theme if it changes while the yearbook is open
    const sync = () => setLight(isLightPage())
    const mo = new MutationObserver(sync)
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'class', 'style'] })
    const mq = matchMedia('(prefers-color-scheme: dark)')
    mq.addEventListener('change', sync)
    return () => { mo.disconnect(); mq.removeEventListener('change', sync) }
  }, [])

  const storyData = {
      year,
      name: profile?.display_name?.trim().split(/\s+/)[0] || null,
      read,
      pages: st.pages,
      readingDays,
      byMonth: st.byMonth,
      bestMonth,
      bestMonthPages: byPages ? maxMonth : null,
      topAuthor,
      topCategory,
      longest,
      fastest,
      avgRating: st.avgRating,
      fives: favorites.length,
      favorites: shown,
      light,
    }

  const save = async () => {
    if (!story.current) return
    setSaving(true)
    try {
      const { toBlob } = await import('html-to-image')
      const bg = getComputedStyle(story.current).backgroundColor
      const fontEmbedCSS = await embeddedFonts()
      const opts = { pixelRatio: 3, imagePlaceholder: 'data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==', width: 360, height: 640, backgroundColor: bg, cacheBust: true, style: { margin: '0' }, ...(fontEmbedCSS ? { fontEmbedCSS } : {}) }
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

      <div className="mx-auto max-w-[480px] pb-4 pt-2">
        {/* the same story the image saves, at the width of the screen */}
        <ScaledStory d={storyData} onPick={() => setPicking(true)} />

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

      </div>

      <FavoritesSheet open={picking} onClose={() => setPicking(false)} year={year} books={read} chosen={chosen} />

      {/* the image that "Salvar imagem" saves, kept out of sight */}
      <div aria-hidden="true" style={{ position: 'fixed', left: -10000, top: 0, pointerEvents: 'none' }}>
        <YearbookExport
          ref={story}
          d={storyData}
        />
      </div>
    </>
  )
}
