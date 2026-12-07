/** How much the screen may move: everything, a little (data-vivos="discreto"), or nothing. */
export type MotionLevel = 'full' | 'discreto' | 'off'

export function motionLevel(): MotionLevel {
  if (typeof window === 'undefined') return 'off'
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return 'off'
  const v = document.documentElement.dataset.vivos
  return v === 'desligado' ? 'off' : v === 'discreto' ? 'discreto' : 'full'
}

const EASE = 'cubic-bezier(.2, .8, .2, 1)'

/** The blocks of a screen come in one after the other, like lines being set on a page. */
export function cascade(root: HTMLElement) {
  const lvl = motionLevel()
  if (lvl === 'off') return
  const items = [...root.children].filter((el): el is HTMLElement =>
    el instanceof HTMLElement && !el.classList.contains('celebrate') && !el.querySelector('[data-cover-hero]') && el.getBoundingClientRect().top < window.innerHeight)
  const step = lvl === 'full' ? 55 : 30
  const dy = lvl === 'full' ? 12 : 5
  items.slice(0, 10).forEach((el, i) => {
    el.animate(
      [{ opacity: 0, transform: `translateY(${dy}px)` }, { opacity: 1, transform: 'none' }],
      { duration: lvl === 'full' ? 420 : 260, delay: i * step, easing: EASE, fill: 'backwards' },
    )
  })
}

/** Bottom bar: going to a tab on the right turns the old page away; to the left, the new page turns in. */
export function turnPage(main: HTMLElement, forward: boolean) {
  if (motionLevel() !== 'full') return
  if (forward) {
    const rect = main.getBoundingClientRect()
    const leaf = document.createElement('div')
    leaf.className = 'leaf-turn'
    leaf.setAttribute('aria-hidden', 'true')
    const copy = main.cloneNode(true) as HTMLElement
    copy.querySelectorAll('[id]').forEach((el) => el.removeAttribute('id'))
    copy.querySelector('.celebrate')?.remove()
    Object.assign(copy.style, { position: 'absolute', left: `${rect.left}px`, top: `${rect.top}px`, width: `${rect.width}px`, margin: '0' })
    leaf.appendChild(copy)
    document.body.appendChild(leaf)
    const a = leaf.animate(
      [
        { transform: 'perspective(1600px) rotateY(0)', boxShadow: '0 0 0 rgba(0,0,0,0)', opacity: 1 },
        { transform: 'perspective(1600px) rotateY(-28deg)', boxShadow: '18px 0 40px rgba(60,40,20,.25)', opacity: 1, offset: 0.45 },
        { transform: 'perspective(1600px) rotateY(-92deg)', boxShadow: '30px 0 60px rgba(60,40,20,.1)', opacity: 0.6 },
      ],
      { duration: 560, easing: 'cubic-bezier(.45, .05, .55, .95)', fill: 'forwards' },
    )
    a.onfinish = a.oncancel = () => leaf.remove()
  } else {
    main.animate(
      [
        { transform: 'perspective(1600px) rotateY(-70deg)', opacity: 0.3 },
        { transform: 'perspective(1600px) rotateY(0)', opacity: 1 },
      ],
      { duration: 520, easing: EASE, fill: 'backwards' },
    )
  }
}

/* ---------- the cover grows from where it was tapped into the book's page ---------- */
let hero: { rect: DOMRect; at: number } | null = null

/** Remember where a cover was tapped (called for every click on a link to a book). */
export function rememberCover(rect: DOMRect) {
  hero = { rect, at: performance.now() }
}

export function flyCover(target: HTMLElement) {
  const h = hero
  hero = null
  if (!h || performance.now() - h.at > 1500 || motionLevel() === 'off') return
  const to = target.getBoundingClientRect()
  if (!to.width) return
  const s = h.rect.width / to.width
  const dx = h.rect.left - to.left
  const dy = h.rect.top - to.top
  target.animate(
    [
      { transformOrigin: '0 0', transform: `translate(${dx}px, ${dy}px) scale(${s})` },
      { transformOrigin: '0 0', transform: 'none' },
    ],
    { duration: 480, easing: EASE },
  )
}

/** Count from 0 to n (the ex libris number); calls show(null) at the end. */
export function countUp(n: number, show: (v: number | null) => void) {
  if (motionLevel() !== 'full' || n <= 1) return
  const t0 = performance.now()
  const dur = Math.min(1100, 300 + n * 60)
  const tick = (t: number) => {
    const k = Math.min(1, (t - t0) / dur)
    show(k < 1 ? Math.round(n * (1 - (1 - k) ** 3)) : null)
    if (k < 1) requestAnimationFrame(tick)
  }
  show(0)
  requestAnimationFrame(tick)
}

/* ---------- the shelf rearranges itself: books slide to their new places ---------- */
export type Rects = Map<string, DOMRect>

export function measure(root: HTMLElement | null): Rects {
  const m: Rects = new Map()
  root?.querySelectorAll<HTMLElement>('[data-flip]').forEach((el) => {
    const r = el.getBoundingClientRect()
    m.set(el.dataset.flip!, new DOMRect(r.left + window.scrollX, r.top + window.scrollY, r.width, r.height))
  })
  return m
}

export function flip(root: HTMLElement | null, before: Rects) {
  if (!root || motionLevel() === 'off') return
  const els = [...root.querySelectorAll<HTMLElement>('[data-flip]')]
  if (els.length > 160) return
  let fresh = 0
  for (const el of els) {
    const old = before.get(el.dataset.flip!)
    const now = el.getBoundingClientRect()
    if (now.bottom < 0 || now.top > window.innerHeight) continue
    if (old) {
      const dx = old.left - (now.left + window.scrollX)
      const dy = old.top - (now.top + window.scrollY)
      if (Math.abs(dx) < 1 && Math.abs(dy) < 1) continue
      el.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'none' }], { duration: 420, easing: EASE })
    } else {
      el.animate(
        [{ opacity: 0, transform: 'translateY(-14px) scale(.96)' }, { opacity: 1, transform: 'none' }],
        { duration: 340, delay: Math.min(fresh++, 12) * 22, easing: EASE, fill: 'backwards' },
      )
    }
  }
}
