import { useEffect, useRef } from 'react'
import { useLocation } from 'react-router-dom'
import { useData } from '../context/DataContext'
import { APARICOES, DAY, NIGHT, clearAparicoes, type Aparicao } from '../lib/aparicoes'
import { isDark } from '../lib/theme'

const rnd = (a: number, b: number) => a + Math.random() * (b - a)
const vivos = () => document.documentElement.dataset.vivos || 'completo'
const off = () => vivos() === 'desligado' || window.matchMedia('(prefers-reduced-motion: reduce)').matches

/** Seconds until the next one: rare on purpose. */
const nextDelay = (first = false) => {
  const [a, b] = first ? [20, 35] : vivos() === 'discreto' ? [180, 360] : [60, 120]
  return rnd(a, b) * 1000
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
 * paper birds, the bookshop cat, a quill, a runaway letter, a note with one of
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
    let lastScroll = 0
    let last: Aparicao | '' = ''
    const onScroll = () => { lastScroll = Date.now() }
    window.addEventListener('scroll', onScroll, { passive: true, capture: true })

    const schedule = (ms: number) => {
      clearTimeout(tm)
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
      if (document.hidden || typing() || Date.now() - lastScroll < 1500 || document.querySelector('[role="dialog"], .celebrate')) return schedule(6000)
      const night = isDark()
      el.classList.toggle('night', night)
      const quote = pickQuote()
      const pool = (night ? NIGHT : DAY).filter((k) => k !== last && (k !== 'note' || quote) && (k !== 'letter' || document.querySelector('main h1')))
      const k = pool[Math.floor(Math.random() * pool.length)]
      last = k
      const gen = ctl.current.gen
      APARICOES[k]({ layer: el, floor: floorY(), discreto: vivos() === 'discreto', quote })
        .catch(() => undefined)
        .then(() => { if (gen === ctl.current.gen) schedule(nextDelay()) })
    }
    ctl.current.restart = () => schedule(nextDelay(true))
    if (import.meta.env.MODE === 'test') {
      // lets the browser tests call one on demand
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

  // a new screen starts quiet: whatever was passing by leaves, and the wait starts over
  useEffect(() => {
    ctl.current.gen++
    if (layer.current) clearAparicoes(layer.current)
    ctl.current.restart()
  }, [pathname])

  return <div ref={layer} className="ap-layer" />
}
