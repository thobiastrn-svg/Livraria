import { useLayoutEffect, useRef } from 'react'
import { motionLevel } from '../lib/motion'

// once per opening of the app: going back to Home later shows the name already written
let signedThisOpen = false

/** The reader's name on Home, signed by a quill the first time Home shows after the app opens. */
export function SignedName({ name, ready }: { name: string | null; ready: boolean }) {
  const text = useRef<HTMLElement>(null)
  const quill = useRef<SVGSVGElement>(null)

  useLayoutEffect(() => {
    const t = text.current, q = quill.current
    if (!ready || !name || signedThisOpen || !t || !q) return
    signedThisOpen = true
    const lvl = motionLevel()
    if (lvl === 'off') return
    const sl = lvl === 'discreto' ? 1.4 : 1
    // starts once the heading has soaked in (main header h1, 1.5 s)
    const W = 1100, D = Math.min(2600, 700 + name.length * 140) * sl, T = W + D + 900
    const tw = t.offsetWidth, bl = t.offsetTop + t.offsetHeight * 0.8, x0 = t.offsetLeft
    const s = lvl === 'discreto' ? 0.75 : 1
    const qp = (x: number, y: number) => `translate(${x0 + x - 2}px,${y - 46 * s}px) scale(${s})`
    t.animate([{ clipPath: 'inset(0 100% 0 0)' }, { clipPath: 'inset(0 0 0 0)' }], { duration: D, delay: W, easing: 'linear', fill: 'backwards' })
    // wet ink, darker, drying into the accent colour; the glint waits until it is dry
    t.animate([{ filter: 'brightness(.45)' }, { filter: 'brightness(.45)', offset: 0.6 }, { filter: 'none' }], { duration: W + D + 1800, fill: 'backwards' })
    t.style.animation = 'none'
    const glint = setTimeout(() => { t.style.animation = '' }, W + D + 1800)
    const ks: Keyframe[] = [{ transform: qp(-40, bl - 60), opacity: 0, offset: (W - 600) / T }, { transform: qp(0, bl), opacity: 1, offset: W / T }]
    for (let i = 1; i <= 10; i++) ks.push({ transform: qp((tw * i) / 10, bl - (i % 2 ? 6 : 0)), offset: (W + (D * i) / 10) / T })
    ks.push({ transform: qp(tw + 70, bl - 90) + ' rotate(18deg)', opacity: 0, offset: 1 })
    q.animate(ks, { duration: T, easing: 'ease-in-out' })
    return () => { clearTimeout(glint); t.style.animation = '' }
  }, [ready, name])

  return (
    <>
      <i ref={text} className="text-accent" style={ready ? undefined : { visibility: 'hidden' }}>{name ?? 'leitor'}.</i>
      <svg ref={quill} className="sign-q" viewBox="0 0 40 48" aria-hidden="true">
        <path d="M2 46C8 30 20 10 38 2 34 16 22 32 6 42z" />
        <path d="M2 46 26 16" fill="none" />
      </svg>
    </>
  )
}
