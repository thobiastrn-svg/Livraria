import { useEffect, useRef } from 'react'
import { useLocation } from 'react-router-dom'
import { useData } from '../context/DataContext'
import { APARICOES, DAY, NIGHT, clearAparicoes, lampVisible, type Aparicao } from '../lib/aparicoes'
import { isDark } from '../lib/theme'

const rnd = (a: number, b: number) => a + Math.random() * (b - a)
const vivos = () => document.documentElement.dataset.vivos || 'completo'
const off = () => vivos() === 'desligado' || window.matchMedia('(prefers-reduced-motion: reduce)').matches

/** Seconds until the next one: now and then, not all the time. */
const nextDelay = (first = false) => {
  const [a, b] = first ? [10, 20] : vivos() === 'discreto' ? [120, 240] : [40, 80]
  return rnd(a, b) * 1000
}

/** Every visitor comes once before any comes again (a shuffled bag per theme). */
const bags: Record<'day' | 'night', Aparicao[]> = { day: [], night: [] }
function draw(night: boolean, ok: (k: Aparicao) => boolean, last: Aparicao | '') {
  const key = night ? 'night' : 'day'
  if (!bags[key].some(ok)) bags[key] = [...(night ? NIGHT : DAY)].sort(() => Math.random() - 0.5)
  let i = bags[key].findIndex((k) => ok(k) && k !== last)
  if (i < 0) i = bags[key].findIndex(ok)
  if (i < 0) return null
  return bags[key].splice(i, 1)[0]
}

const typing = () => {
  const a = document.activeElement
  return !!a && (a.matches('input, textarea, select') || (a as HTMLElement).isContentEditable)
}

/** Top of the bottom tab bar on phones, bottom of the screen elsewhere. */
const floorY = () => {
  const nav = document.querySelector<HTMLElement>('nav.fixed[aria-label="Navegação principal"]')
  if (nav && getComputedStyle(nav).display !== 'none') return nav.getBoundingClientRect().top + 1
  return window.innerHeight
}

/**
 * Now and then, something from the world of books passes through the screen:
 * paper birds, the bookshop cat, a runaway letter, a note with one of
 * your quotes; at night, a moth and an owl. One at a time, never while you type,
 * scroll or have a sheet open, and never with "Itens vivos" off or reduced motion.
 */
export function Aparicoes() {
  const layer = useRef<HTMLDivElement>(null)
  const { notes, books } = useData()
  const data = useRef({ notes, books })
  data.current = { notes, books }
  const { pathname } = useLocation()
  const ctl = useRef<{ gen: number; restart: () => void }>({ gen: 0, restart: () => {} })

  useEffect(() => {
    let tm = 0
    let due = 0
    let lastScroll = 0
    let last: Aparicao | '' = ''
    const onScroll = () => { lastScroll = Date.now() }
    window.addEventListener('scroll', onScroll, { passive: true, capture: true })

    const schedule = (ms: number) => {
      clearTimeout(tm)
      due = Date.now() + ms
      tm = window.setTimeout(run, ms)
    }
    const pickQuote = () => {
      const qs = data.current.notes.filter((n) => n.kind === 'citacao' && n.content.trim())
      if (!qs.length) return undefined
      const q = qs[Math.floor(Math.random() * qs.length)]
      const book = data.current.books.find((b) => b.id === q.book_id)
      let text = q.content.trim().replace(/^["“”]+|["“”]+$/g, '')
      if (text.length > 150) text = text.slice(0, 147).replace(/\s+\S*$/, '') + '…'
      const source = [book?.title, q.page ? `p. ${q.page}` : ''].filter(Boolean).join(' · ').toUpperCase()
      return { text, source }
    }
    const run = () => {
      const el = layer.current
      if (!el) return
      if (off()) return schedule(30000)
      if (document.hidden || typing() || Date.now() - lastScroll < 1500 || document.querySelector('[role="dialog"], .celebrate')) return schedule(3000)
      const night = isDark()
      el.classList.toggle('night', night)
      const quote = pickQuote()
      const k = draw(night, (x) => (x !== 'note' || !!quote) && (x !== 'letter' || !!document.querySelector('main h1')) && (x !== 'moth' || lampVisible()), last)
      if (!k) return schedule(nextDelay())
      last = k
      due = Date.now() + nextDelay() // if the screen changes mid-way, the next one still waits its turn
      const gen = ctl.current.gen
      APARICOES[k]({ layer: el, floor: floorY(), discreto: vivos() === 'discreto', quote })
        .catch(() => undefined)
        .then(() => { if (gen === ctl.current.gen) schedule(nextDelay()) })
    }
    // changing screens does not start the wait over: it only gives the new screen a few seconds to settle
    ctl.current.restart = () => schedule(due ? Math.max(4000, due - Date.now()) : nextDelay(true))
    if (import.meta.env.MODE === 'test') {
      // lets the browser tests call one on demand
      ;(window as unknown as { __lamp?: () => boolean }).__lamp = lampVisible
      ;(window as unknown as { __aparicao?: (k: Aparicao) => void }).__aparicao = (k) => {
        const el = layer.current
        if (!el) return
        el.classList.toggle('night', isDark())
        APARICOES[k]({ layer: el, floor: floorY(), discreto: vivos() === 'discreto', quote: pickQuote() })
      }
    }
    schedule(nextDelay(true))
    return () => {
      clearTimeout(tm)
      window.removeEventListener('scroll', onScroll, { capture: true })
    }
  }, [])

  // a new screen starts quiet: whatever was passing by leaves (the wait for the next one goes on)
  useEffect(() => {
    ctl.current.gen++
    if (layer.current) clearAparicoes(layer.current)
    ctl.current.restart()
  }, [pathname])

  return <div ref={layer} className="ap-layer" />
}
