import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { onCelebrate, type Celebration } from '../lib/celebrate'

const DURATION: Record<Celebration['kind'], number> = { page: 1500, close: 2300, goal: 3400 }
const SCRAPS = ['#F4EEE3', '#EAE1D1', '#B08A3E', '#8C2F2B', '#1F4D3A']

function PageTurn({ c }: { c: Extract<Celebration, { kind: 'page' }> }) {
  return (
    <div className="celebrate-card">
      <div className="pt-book" aria-hidden="true">
        <div className="pt-leaf pt-left" />
        <div className="pt-leaf pt-right" />
        <div className="pt-turning"><div className="pt-front" /><div className="pt-back" /></div>
        <i className="pt-ribbon" />
      </div>
      <p className="mt-3 text-center font-serif text-[17px]">
        p. {c.page}{c.total ? <span className="text-muted"> de {c.total}</span> : null}
      </p>
    </div>
  )
}

/** The book is closed: a "LIDO" stamp comes down on the card and scraps of paper fly. */
function Stamp({ c }: { c: Extract<Celebration, { kind: 'close' }> }) {
  const bits = useRef(Array.from({ length: 16 }, (_, i) => ({
    dx: Math.round(Math.cos(i * 2.1) * (80 + (i * 41) % 70)),
    dy: Math.round(Math.sin(i * 2.1) * (60 + (i * 29) % 70)),
    rot: ((i * 131) % 540) - 270,
    w: 5 + (i % 3) * 2,
    h: 7 + (i % 4) * 2,
    bg: i % 4 === 0 ? c.color : SCRAPS[i % SCRAPS.length],
  }))).current
  const d = new Date()
  const date = `${String(d.getDate()).padStart(2, '0')}.${String(d.getMonth() + 1).padStart(2, '0')}.${d.getFullYear()}`
  return (
    <div className="celebrate-card stamp-card relative text-center">
      {bits.map((b, i) => (
        <i key={i} className="gl-bit stamp-bit" style={{ width: b.w, height: b.h, background: b.bg, '--dx': `${b.dx}px`, '--dy': `${b.dy}px`, '--rot': `${b.rot}deg` } as CSSProperties} />
      ))}
      <p className="mx-auto max-w-[220px] truncate font-serif text-[16px] italic">{c.title}</p>
      <div className="stamp mx-auto mt-3" aria-hidden="true">
        <b>Lido</b>
        <small>{date}</small>
      </div>
      <p className="mt-3 font-serif text-[15px] italic text-muted">Mais um na prateleira do ano</p>
    </div>
  )
}

function Goal({ c }: { c: Extract<Celebration, { kind: 'goal' }> }) {
  const bits = useRef(Array.from({ length: 28 }, (_, i) => ({
    dx: Math.round(Math.cos(i * 2.4) * (90 + (i * 37) % 80)),
    dy: Math.round(Math.sin(i * 2.4) * (70 + (i * 53) % 90)),
    rot: ((i * 97) % 720) - 360,
    w: 5 + (i % 4),
    h: 8 + (i % 5),
    bg: SCRAPS[i % SCRAPS.length],
  }))).current
  return (
    <div className="celebrate-card relative">
      {bits.map((b, i) => (
        <i key={i} className="gl-bit" style={{ width: b.w, height: b.h, background: b.bg, '--dx': `${b.dx}px`, '--dy': `${b.dy}px`, '--rot': `${b.rot}deg` } as CSSProperties} />
      ))}
      {[[-120, -60, -30], [125, -50, 40], [-70, 80, 20], [90, 85, -25]].map(([dx, dy, r], i) => (
        <span key={i} className="gl-bit gl-fleuron text-gold" style={{ '--dx': `${dx}px`, '--dy': `${dy}px`, '--rot': `${r}deg` } as CSSProperties}>❦</span>
      ))}
      <div className="gl-seal text-center">
        <p className="font-serif text-[13px] italic text-faint">— Ex libris · {c.year} —</p>
        <p className="mt-1 font-serif text-[52px] leading-none">{c.done}<span className="text-[20px] text-faint"> de {c.goal}</span></p>
        <p className="mt-2 font-serif text-[15px] italic text-muted">Prateleira do ano completa.</p>
      </div>
    </div>
  )
}

/** Plays the celebrations one after another, above everything, without blocking taps. */
export function Celebrations() {
  const [queue, setQueue] = useState<(Celebration & { id: number })[]>([])
  const seq = useRef(0)

  useEffect(() => onCelebrate((c) => setQueue((q) => [...q, { ...c, id: ++seq.current }])), [])

  const current = queue[0]
  useEffect(() => {
    if (!current) return
    const t = setTimeout(() => setQueue((q) => q.slice(1)), DURATION[current.kind])
    return () => clearTimeout(t)
  }, [current])

  if (!current) return null
  return (
    <div key={current.id} className={`celebrate celebrate-${current.kind}`} role="status" aria-live="polite">
      {current.kind === 'page' && <PageTurn c={current} />}
      {current.kind === 'close' && <Stamp c={current} />}
      {current.kind === 'goal' && <Goal c={current} />}
    </div>
  )
}
