import { forwardRef, type CSSProperties } from 'react'
import type { Book } from '../lib/types'
import { bookColors } from '../lib/color'
import { MONTH_NAMES } from '../lib/dates'

/** The yearbook as a 1080 × 1920 story image: an ex libris with the year's shelf, months, favourites and cards. */
export interface YearbookExportData {
  year: number
  name: string | null
  read: Book[] // in reading order
  pages: number
  readingDays: number
  byMonth: number[]
  bestMonth: number
  topAuthor?: [string, number]
  topCategory?: [string, number]
  longest?: Book
  light: boolean
}

const H = [64, 72, 60, 74, 68, 62, 70, 61, 75, 66, 71, 63]
const SHELF = 292 // the shelf's inner width in the 360 px image
const UNITS = ['', 'uma', 'duas', 'três', 'quatro', 'cinco', 'seis', 'sete', 'oito', 'nove']
const TEENS = ['dez', 'onze', 'doze', 'treze', 'catorze', 'quinze', 'dezesseis', 'dezessete', 'dezoito', 'dezenove']
const TENS = ['', '', 'vinte', 'trinta', 'quarenta', 'cinquenta', 'sessenta', 'setenta', 'oitenta', 'noventa']

/** "doze lombadas", "vinte e uma lombadas"; numerals past 100. */
function spinesInWords(n: number) {
  if (n === 1) return 'uma lombada'
  let w: string
  if (n < 10) w = UNITS[n]
  else if (n < 20) w = TEENS[n - 10]
  else if (n < 100) w = TENS[Math.floor(n / 10)] + (n % 10 ? ` e ${UNITS[n % 10]}` : '')
  else if (n === 100) w = 'cem'
  else w = n.toLocaleString('pt-BR')
  return `${w} lombadas`
}

const plural = (n: number, one: string, many: string) => `${n.toLocaleString('pt-BR')} ${n === 1 ? one : many}`

const Orn = ({ at }: { at: string }) => (
  <span className={`yx-orn ${at}`}>
    <svg viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1"><path d="M1 17V6a5 5 0 0 1 5-5h11" /><path d="M4 17V8a4 4 0 0 1 4-4h9" /><circle cx="8" cy="8" r="1.6" fill="currentColor" /></svg>
  </span>
)

export const YearbookExport = forwardRef<HTMLDivElement, { d: YearbookExportData }>(function YearbookExport({ d }, ref) {
  // the shelf holds as many spines as fit; narrower spines when the year was long
  const natural = d.read.map((_, i) => 17 + ((i * 7) % 9))
  const fits = natural.reduce((s, w) => s + w + 2, 0) <= SHELF
  const thin = Math.max(5, Math.floor(SHELF / Math.max(1, d.read.length)) - 2)
  const shelf = fits ? d.read : d.read.slice(0, Math.floor(SHELF / (thin + 2)))
  const seed = (id: string) => [...id].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7)

  // the line of the year: each month's books stacked
  const months = Array.from({ length: 12 }, () => [] as Book[])
  for (const b of d.read) if (b.end_date) months[Number(b.end_date.slice(5, 7)) - 1]?.push(b)
  const most = Math.max(1, ...months.map((m) => m.length))
  const blockH = Math.max(2, Math.min(6, Math.floor(24 / most) - 1))

  const favs = d.read.filter((b) => b.rating === 5).sort((a, b) => (b.end_date ?? '').localeCompare(a.end_date ?? '')).slice(0, 3)

  const cards: [string, string, string][] = []
  if (d.bestMonth >= 0) cards.push(['Mês mais lido', MONTH_NAMES[d.bestMonth], plural(d.byMonth[d.bestMonth], 'livro', 'livros')])
  if (d.topAuthor && d.topAuthor[1] > 1) cards.push(['Autor da casa', d.topAuthor[0], plural(d.topAuthor[1], 'livro', 'livros')])
  if (d.topCategory) cards.push(['Gênero do ano', d.topCategory[0], plural(d.topCategory[1], 'livro', 'livros')])
  if (d.longest?.pages) cards.push(['O mais longo', d.longest.title, plural(d.longest.pages, 'página', 'páginas')])

  return (
    <div ref={ref} className={`yx ${d.light ? 'light' : ''}`}>
      <div className="yx-frame">
        <Orn at="a" /><Orn at="b" /><Orn at="c" /><Orn at="d" />
        <p className="yx-eb">Ex libris{d.name ? ` · ${d.name}` : ''}</p>
        <h2 className="yx-ttl">O ano de <i>{d.year}</i><br />em livros</h2>
        <div className="yx-shelf">
          {shelf.map((b, i) => (
            <span key={b.id} className="yx-sp" style={{ '--c': bookColors(b.title, b.spine_color)[0], '--w': `${fits ? natural[i] : thin}px`, '--h': `${H[seed(b.id) % H.length]}px` } as CSSProperties}>
              {(fits || thin >= 10) && <b>{b.title}</b>}
            </span>
          ))}
          <span className="yx-seal"><span>Anuário<b>{d.year}</b></span></span>
          <span className="yx-plate">{spinesInWords(d.read.length)}</span>
        </div>
        <div className="yx-nums">
          <div><strong>{d.read.length.toLocaleString('pt-BR')}</strong><small>{d.read.length === 1 ? 'livro' : 'livros'}</small></div>
          <div><strong>{d.pages.toLocaleString('pt-BR')}</strong><small>páginas</small></div>
          <div><strong>{d.readingDays ? d.readingDays.toLocaleString('pt-BR') : '—'}</strong><small>{d.readingDays === 1 ? 'dia de leitura' : 'dias de leitura'}</small></div>
        </div>
        <p className="yx-sec">a linha do ano</p>
        <div className="yx-year" style={{ '--bh': `${blockH}px` } as CSSProperties}>
          {months.map((m, i) => (
            <div key={i} className={i === d.bestMonth ? 'top' : ''}>
              <span>{'JFMAMJJASOND'[i]}</span>
              {m.length ? m.map((b) => <i key={b.id} style={{ '--c': bookColors(b.title, b.spine_color)[0] } as CSSProperties} />) : <i className="no" />}
            </div>
          ))}
        </div>
        {favs.length > 0 && (
          <>
            <p className="yx-sec">os favoritos</p>
            <div className="yx-favs">
              {favs.map((b) => (
                <div key={b.id} className="yx-fav">
                  <div className="yx-cv" style={{ '--c': bookColors(b.title, b.spine_color)[0] } as CSSProperties}>{b.title}</div>
                  <small>★★★★★</small>
                </div>
              ))}
            </div>
          </>
        )}
        {cards.length > 0 && (
          <>
            <p className="yx-sec">fichas do ano</p>
            <div className="yx-cards">
              {cards.map(([p, b, s]) => (
                <div key={p} className="yx-card"><p>{p}</p><hr /><b>{b}</b><small>{s}</small></div>
              ))}
            </div>
          </>
        )}
        <p className="yx-foot"><b>❦</b>Minha Livraria</p>
      </div>
    </div>
  )
})
