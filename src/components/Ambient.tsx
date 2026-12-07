import { memo, useEffect, useRef, useState } from 'react'
import { isDark, THEME_EVENT } from '../lib/theme'
import { motionLevel } from '../lib/motion'

// fixed pseudo-random layout so the scene is the same on every visit
const rand = (i: number, salt: number) => {
  const x = Math.sin(i * 12.9898 + salt * 78.233) * 43758.5453
  return x - Math.floor(x)
}

type Shift = { dark: boolean; k: number } | null

/** The hanging lamp of the night library. */
function Lamp() {
  return (
    <div className="amb-hang">
      <div className="amb-cord" />
      <svg width="70" height="48" viewBox="0 0 70 48">
        <path d="M10 30 Q35 -6 60 30 Z" fill="#2f4a3a" stroke="#1d2e25" strokeWidth="1.5" />
        <rect x="31" y="2" width="8" height="6" rx="1" fill="#3a2d22" />
        <ellipse className="amb-bulb" cx="35" cy="32" rx="8" ry="6" />
      </svg>
    </div>
  )
}

/**
 * The room around the pages. By day a beam of sunlight with dust that flees from your finger; by night a hanging
 * lamp whose light follows your finger like a lantern, and fireflies that come close while you hold the screen.
 * Changing the theme is an event of its own: the sun sets and the lamp comes down, or the lamp goes up and the sun rises.
 */
export const Ambient = memo(function Ambient() {
  const [shift, setShift] = useState<Shift>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const beam = useRef<HTMLDivElement>(null)
  const glow = useRef<HTMLDivElement>(null)

  // the theme changing: sky, sun and lamp for a couple of seconds
  useEffect(() => {
    let t = 0
    const on = (e: Event) => {
      if (motionLevel() === 'off') return
      const dark = (e as CustomEvent<boolean>).detail
      setShift({ dark, k: Date.now() })
      clearTimeout(t)
      t = window.setTimeout(() => setShift(null), 2800)
      // the page title soaks in again, like fresh ink
      document.querySelector('main header h1')?.animate(
        [{ filter: 'blur(6px)', opacity: 0 }, { opacity: 0.8, offset: 0.4 }, { filter: 'none', opacity: 1 }],
        { duration: 1500, delay: dark ? 900 : 600, easing: 'ease-out', fill: 'backwards' },
      )
    }
    window.addEventListener(THEME_EVENT, on)
    return () => { window.removeEventListener(THEME_EVENT, on); clearTimeout(t) }
  }, [])

  // dust and fireflies that answer the touch
  useEffect(() => {
    const cv = canvas.current!
    const ctx = cv.getContext('2d')
    if (!ctx) return
    let W = 0, H = 0, raf = 0, idle = 0, t = 0
    const fit = () => {
      W = window.innerWidth; H = window.innerHeight
      const d = Math.min(2, window.devicePixelRatio || 1)
      cv.width = W * d; cv.height = H * d
      ctx.setTransform(d, 0, 0, d, 0, 0)
    }
    fit()
    const P = { x: -999, y: -999, down: false, active: false }
    const dust = Array.from({ length: 38 }, (_, i) => ({ x: W * (0.25 + rand(i, 1) * 0.72), y: H * rand(i, 2), vx: 0, vy: 0, r: 1 + rand(i, 3) * 1.4, ph: rand(i, 4) * 6.28 }))
    const bugs = Array.from({ length: 9 }, (_, i) => {
      const hx = W * (0.05 + rand(i, 5) * 0.9), hy = H * (0.15 + rand(i, 6) * 0.75)
      return { x: hx, y: hy, hx, hy, vx: 0, vy: 0, ph: rand(i, 7) * 6.28 }
    })
    const lantern = { x: 0, y: 0 }

    const at = (x: number, y: number) => { P.x = x; P.y = y; P.active = true }
    const onMove = (e: PointerEvent) => { if (e.pointerType === 'mouse' || P.down) at(e.clientX, e.clientY) }
    const onDown = (e: PointerEvent) => { P.down = true; at(e.clientX, e.clientY) }
    const onUp = (e: PointerEvent) => { P.down = false; if (e.pointerType !== 'mouse') P.active = false }
    const onTouch = (e: TouchEvent) => { const p = e.touches[0]; if (p) at(p.clientX, p.clientY) }
    const onTouchEnd = () => { P.down = false; P.active = false }
    const onLeave = () => { P.active = false; P.down = false }
    window.addEventListener('pointermove', onMove, { passive: true })
    window.addEventListener('pointerdown', onDown, { passive: true })
    window.addEventListener('pointerup', onUp, { passive: true })
    window.addEventListener('pointercancel', onUp, { passive: true })
    window.addEventListener('touchmove', onTouch, { passive: true })
    window.addEventListener('touchend', onTouchEnd, { passive: true })
    document.documentElement.addEventListener('mouseleave', onLeave)
    window.addEventListener('resize', fit)

    const rest = () => {
      ctx.clearRect(0, 0, W, H)
      if (beam.current) beam.current.style.transform = ''
      if (glow.current) glow.current.style.transform = ''
    }
    const frame = () => {
      raf = 0
      if (motionLevel() !== 'full' || document.hidden) { rest(); idle = window.setTimeout(frame, 1000); return }
      t += 1 / 60
      ctx.clearRect(0, 0, W, H)
      if (!isDark()) {
        // the beam leans a little toward the pointer; the dust flees from it
        if (beam.current) beam.current.style.transform = `rotate(${-28 + (P.active ? (P.x / W - 0.5) * 12 : 0)}deg)`
        for (const d of dust) {
          d.vx += Math.sin(t * 0.4 + d.ph) * 0.004
          d.vy += Math.cos(t * 0.3 + d.ph) * 0.004 - 0.0015
          if (P.active) {
            const dx = d.x - P.x, dy = d.y - P.y, dd = dx * dx + dy * dy
            if (dd < 9000) { const f = ((9000 - dd) / 9000) * 0.35, n = Math.sqrt(dd + 1); d.vx += (dx / n) * f; d.vy += (dy / n) * f }
          }
          d.vx *= 0.96; d.vy *= 0.96; d.x += d.vx; d.y += d.vy
          if (d.y < -10) d.y = H + 10
          if (d.y > H + 10) d.y = -10
          if (d.x < -10) d.x = W + 10
          if (d.x > W + 10) d.x = -10
          ctx.fillStyle = `rgba(201,168,106,${0.4 + 0.28 * Math.sin(t + d.ph)})`
          ctx.beginPath(); ctx.arc(d.x, d.y, d.r, 0, 7); ctx.fill()
        }
      } else {
        // the lamp light follows the finger like a lantern; the fireflies come close while you hold
        const g = glow.current
        if (g) {
          const r = g.getBoundingClientRect()
          const cx = r.left + r.width / 2 - lantern.x, cy = r.top + r.height / 2 - lantern.y
          const tx = P.active ? P.x - cx : 0, ty = P.active ? P.y - cy : 0
          lantern.x += (tx - lantern.x) * 0.06; lantern.y += (ty - lantern.y) * 0.06
          g.style.transform = `translate(${lantern.x}px, ${lantern.y}px)`
        }
        for (const b of bugs) {
          const gx = P.down ? P.x + Math.cos(t * 1.3 + b.ph) * 34 : b.hx + Math.cos(t * 0.5 + b.ph) * 22
          const gy = P.down ? P.y + Math.sin(t * 1.7 + b.ph) * 26 : b.hy + Math.sin(t * 0.7 + b.ph) * 18
          const k = P.down ? 0.0028 : 0.0012
          b.vx = (b.vx + (gx - b.x) * k) * 0.94; b.vy = (b.vy + (gy - b.y) * k) * 0.94
          b.x += b.vx; b.y += b.vy
          const a = 0.15 + 0.85 * Math.max(0, Math.sin(t * 2 + b.ph))
          const gr = ctx.createRadialGradient(b.x, b.y, 0, b.x, b.y, 12)
          gr.addColorStop(0, `rgba(255,226,140,${a})`); gr.addColorStop(0.25, `rgba(232,200,119,${a * 0.55})`); gr.addColorStop(1, 'rgba(232,200,119,0)')
          ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(b.x, b.y, 12, 0, 7); ctx.fill()
        }
      }
      raf = requestAnimationFrame(frame)
    }
    raf = requestAnimationFrame(frame)
    return () => {
      cancelAnimationFrame(raf); clearTimeout(idle)
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerdown', onDown)
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('pointercancel', onUp)
      window.removeEventListener('touchmove', onTouch)
      window.removeEventListener('touchend', onTouchEnd)
      document.documentElement.removeEventListener('mouseleave', onLeave)
      window.removeEventListener('resize', fit)
    }
  }, [])

  const cls = shift ? (shift.dark ? 'to-dark' : 'to-light') : ''
  return (
    <>
      <div className={`ambient ${cls}`} aria-hidden="true">
        <div className="amb-grain" />
        <div className="amb-day">
          <div ref={beam} className="amb-beam" />
        </div>
        <div className="amb-night">
          <div ref={glow} className="amb-lamp" />
          <Lamp />
        </div>
      </div>
      <canvas ref={canvas} className="amb-touch" aria-hidden="true" />
      {shift && (
        <div key={shift.k} className={`amb-shift ${cls}`} aria-hidden="true">
          <div className="amb-sky" />
          <div className="amb-sun" />
        </div>
      )}
    </>
  )
})
