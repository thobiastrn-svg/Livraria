// "Aparições": small things from the world of books that show up out of nowhere,
// cross the screen and leave. Plain DOM + Web Animations, drawn into a fixed layer
// that never takes taps (only the note does).

export type Aparicao = 'birds' | 'cat' | 'letter' | 'note' | 'moth' | 'owl'

export interface Ctx {
  layer: HTMLElement
  /** y (px from the top of the viewport) of the "floor": the top of the bottom bar, or the bottom of the screen */
  floor: number
  /** smaller and slower when "Itens vivos" is "Discreto" */
  discreto: boolean
  /** a quote of the reader's, for the note */
  quote?: { text: string; source: string }
}

export const DAY: Aparicao[] = ['birds', 'cat', 'letter', 'note']
export const NIGHT: Aparicao[] = ['moth', 'cat', 'owl', 'letter', 'note']

const rnd = (a: number, b: number) => a + Math.random() * (b - a)

function mk(c: Ctx, html: string, cls = ''): HTMLDivElement {
  const e = document.createElement('div')
  e.className = 'ap-x ' + cls
  if (cls !== 'ap-ntw') e.setAttribute('aria-hidden', 'true')
  e.innerHTML = html
  c.layer.appendChild(e)
  return e
}

const done = (a: Animation) => a.finished.then(() => undefined, () => undefined)

const CAT =
  '<path d="M64 52c11-2.4 12.6 7.4-1 7.2-6.4-.1-12.4.2-18.6-.3" fill="none" stroke="currentColor" stroke-width="4.4" stroke-linecap="round"/>' +
  '<g class="st"><path d="M44.4 58.9c-3.2-.2-5.4-1.6-5.8-3.8" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round"/></g>' +
  '<path d="M38.6 57.6c-6.4-.6-7.8-9.4-4.2-17.4 2.8-6.6 7.4-10.4 15.6-10.4s12.8 3.8 15.6 10.4c3.6 8 2.2 16.8-4.2 17.4z"/>' +
  '<ellipse cx="45.4" cy="57.6" rx="4.2" ry="2.2"/><ellipse cx="54.6" cy="57.6" rx="4.2" ry="2.2"/>' +
  '<g class="hh"><path d="M38 20.4C38 13.4 43.2 9 50 9s12 4.4 12 11.4S56.8 31.6 50 31.6 38 27.4 38 20.4z"/>' +
  '<path d="M38.8 16 38.6 3.4 47.4 10.2z"/><g class="ea"><path d="M61.2 16l.2-12.6-8.8 6.8z"/></g>' +
  '<ellipse class="ey" cx="45.2" cy="19.6" rx="2.1" ry="1.9"/><ellipse class="ey" cx="54.8" cy="19.6" rx="2.1" ry="1.9"/></g>'

/** The bookshop cat rises from behind the floor, already sitting, blinks slowly, tilts its head and hides again. */
function cat(c: Ctx) {
  const W = innerWidth, s = c.discreto ? 0.75 : 0.95, sl = c.discreto ? 1.35 : 1
  const x = rnd(0.12, 0.72) * W - 60 * s, y = c.floor - 67.5 * s
  const flip = Math.random() < 0.5 ? ' transform="translate(100 0) scale(-1 1)"' : ''
  const e = mk(c, `<div class="cf"><svg viewBox="-10 -7.5 120 70"><g${flip}>${CAT}</g></svg></div>`, 'ap-cat')
  e.style.transform = `translate(${x}px,${y}px) scale(${s})`
  e.style.setProperty('--sl', String(sl))
  const a = e.querySelector('svg')!.animate(
    [{ transform: 'translateY(72px)' }, { transform: 'translateY(-2px)', offset: 0.11 }, { transform: 'none', offset: 0.14 }, { transform: 'none', offset: 0.88 }, { transform: 'translateY(72px)' }],
    { duration: 7000 * sl, easing: 'ease-in-out' },
  )
  return done(a).then(() => e.remove())
}

/** An open book shows up on the floor, riffles, and three pages fly off as paper birds. */
function birds(c: Ctx) {
  const W = innerWidth, s = c.discreto ? 0.75 : 1, sl = c.discreto ? 1.35 : 1, n = c.discreto ? 2 : 3
  const bx = rnd(0.1, 0.4) * W, by = c.floor - 40
  const b = mk(c, '<svg class="ap-bk" viewBox="0 0 62 30"><path d="M31 7C21 1 9 1 2 5v23c7-4 19-4 29 0z"/><path d="M31 7c10-6 22-6 29-2v23c-7-4-19-4-29 0z"/><path class="pf" d="M31 7c4-5 12-7 18-6v23c-6-1-14 1-18 4z"/></svg>')
  b.style.transform = `translate(${bx}px,${by}px) scale(${s})`
  const ba = b.animate(
    [{ opacity: 0, transform: `translate(${bx}px,${by + 10}px) scale(${s})` }, { opacity: 1, transform: `translate(${bx}px,${by}px) scale(${s})`, offset: 0.12 }, { opacity: 1, offset: 0.8 }, { opacity: 0 }],
    { duration: 3600 * sl },
  )
  done(ba).then(() => b.remove())
  const pf = b.querySelector<SVGPathElement>('.pf')!
  pf.style.transformOrigin = '31px 16px'
  pf.animate([{ transform: 'none' }, { transform: 'scaleX(-1)' }], { duration: 260, iterations: 5, delay: 300 })
  const flights: Promise<void>[] = []
  for (let k = 0; k < n; k++) {
    const e = mk(c, '<svg class="ap-bd" viewBox="0 0 40 24"><path d="M20 15 2 3 15 17Z"/><path d="M20 15 38 3 25 17Z"/><path d="M15 17 20 14 25 17 20 22Z"/></svg>')
    const x0 = bx + 18, y0 = by, x1 = W + 40, y1 = -40 - k * 26, cx = W * rnd(0.35, 0.65), cy = c.floor * rnd(0.25, 0.55)
    const ks: Keyframe[] = []
    for (let i = 0; i <= 12; i++) {
      const t = i / 12, u = 1 - t, x = u * u * x0 + 2 * u * t * cx + t * t * x1, y = u * u * y0 + 2 * u * t * cy + t * t * y1
      ks.push({ transform: `translate(${x}px,${y}px) rotate(${-14 + Math.sin(t * 6 + k) * 10}deg) scale(${s * Math.min(1, 0.3 + t * 3) * (0.85 + k * 0.1)})`, opacity: t < 0.04 ? 0 : 1 })
    }
    flights.push(done(e.animate(ks, { duration: 5200 * sl, delay: (900 + k * 450) * sl, easing: 'cubic-bezier(.4,0,.7,1)', fill: 'backwards' })).then(() => e.remove()))
  }
  return Promise.all(flights).then(() => undefined)
}

/** A letter slips out of the page title, loops in the air and goes back to its place. */
function letter(c: Ctx) {
  const h = document.querySelector('main h1')
  const reg = (window.CSS as unknown as { highlights?: Map<string, unknown> }).highlights
  const HL = (window as unknown as { Highlight?: new (...r: Range[]) => unknown }).Highlight
  if (!h || !reg || !HL) return Promise.resolve()
  const spots: { node: Text; i: number }[] = []
  const tw = document.createTreeWalker(h, NodeFilter.SHOW_TEXT)
  for (let n = tw.nextNode() as Text | null; n; n = tw.nextNode() as Text | null) {
    for (let i = 0; i < n.data.length; i++) if (/\p{L}/u.test(n.data[i])) spots.push({ node: n, i })
  }
  if (!spots.length) return Promise.resolve()
  const { node, i } = spots[Math.floor(Math.random() * spots.length)]
  const r = document.createRange()
  r.setStart(node, i)
  r.setEnd(node, i + 1)
  const box = r.getBoundingClientRect()
  if (box.bottom < 0 || box.top > c.floor || !box.width) return Promise.resolve()
  const cs = getComputedStyle(node.parentElement!)
  const e = mk(c, '', 'ap-lt')
  e.textContent = node.data[i]
  Object.assign(e.style, { font: cs.font, color: cs.color, left: box.left + 'px', top: box.top + 'px', width: box.width + 'px', height: box.height + 'px', lineHeight: box.height + 'px', letterSpacing: cs.letterSpacing })
  reg.set('ap-letter', new HL(r))
  const s = c.discreto ? 0.75 : 1
  const a = e.animate(
    [{ transform: 'none' }, { transform: `translate(${4 * s}px,${-22 * s}px) rotate(-20deg)`, offset: 0.18 }, { transform: `translate(${36 * s}px,${-50 * s}px) rotate(170deg) scale(1.15)`, offset: 0.48 }, { transform: `translate(${12 * s}px,${-28 * s}px) rotate(320deg)`, offset: 0.78 }, { transform: 'translate(0,-4px) rotate(360deg)', offset: 0.92 }, { transform: 'rotate(360deg)' }],
    { duration: 4200 * (c.discreto ? 1.35 : 1), easing: 'ease-in-out' },
  )
  return done(a).then(() => {
    reg.delete('ap-letter')
    e.remove()
  })
}

/** A folded note with a wax seal slides in from the corner; tapped, it unfolds with one of the reader's quotes. */
function note(c: Ctx) {
  if (!c.quote) return Promise.resolve()
  const e = mk(c, '<button type="button" class="ap-nt" aria-label="Um bilhete. Toque para abrir."><span class="ap-nf"></span><span class="ap-nq"><span class="qt"></span><small></small></span></button>', 'ap-ntw')
  e.style.bottom = innerHeight - c.floor + 16 + 'px'
  e.querySelector('.qt')!.textContent = `“${c.quote.text}”`
  e.querySelector('small')!.textContent = c.quote.source
  const b = e.firstElementChild as HTMLButtonElement
  return new Promise<void>((res) => {
    let gone = false
    const leave = () => {
      if (gone) return
      gone = true
      clearTimeout(tm)
      done(e.animate([{ transform: 'rotate(-5deg)' }, { transform: 'translateX(140%) rotate(10deg)' }], { duration: 700, easing: 'cubic-bezier(.5,0,.8,.4)', fill: 'forwards' })).then(() => {
        e.remove()
        res()
      })
    }
    e.animate([{ transform: 'translateX(160%) rotate(14deg)' }, { transform: 'rotate(-5deg)' }], { duration: 900, easing: 'cubic-bezier(.2,.8,.2,1)', fill: 'forwards' })
    let tm = window.setTimeout(leave, 9000)
    b.onclick = () => {
      if (b.classList.contains('open')) return leave()
      b.classList.add('open')
      b.style.height = (e.querySelector('.ap-nq') as HTMLElement).scrollHeight + 'px'
      b.setAttribute('aria-label', 'Toque para guardar o bilhete')
      clearTimeout(tm)
      tm = window.setTimeout(leave, 15000)
    }
  })
}

/**
 * Whether the hanging lamp can be seen on this screen right now: lit (night, Itens vivos completo), inside the screen,
 * and not hidden under a page's own band or card. The moth is only drawn when it can fly to it.
 */
export function lampVisible(): boolean {
  const bulb = document.querySelector('.amb-bulb')
  const r = bulb?.getBoundingClientRect()
  if (!r || r.width === 0 || r.bottom <= 0 || r.top >= window.innerHeight || r.right <= 0 || r.left >= window.innerWidth) return false
  const x = r.left + r.width / 2
  const y = Math.max(1, r.top + r.height / 2)
  for (const el of document.elementsFromPoint(x, y)) {
    if (el === document.documentElement || el === document.body || el.closest('.ambient')) continue
    const cs = getComputedStyle(el)
    if (cs.visibility === 'hidden' || Number(cs.opacity) < 0.5) continue
    if (/^(IMG|CANVAS|VIDEO)$/.test(el.tagName) || cs.backgroundImage !== 'none') return false
    const m = cs.backgroundColor.match(/rgba?\(([^)]+)\)/)
    const alpha = m ? (m[1].split(',')[3] ?? '1').trim() : '0'
    if (Number(alpha) >= 0.5) return false
  }
  return true
}

/** A moth comes in from the dark, drawn to the hanging lamp: it circles the bulb, bumps into it, rests on the shade and leaves. */
function moth(c: Ctx) {
  const W = innerWidth, s = c.discreto ? 0.75 : 1, sl = c.discreto ? 1.35 : 1
  const bulb = document.querySelector('.amb-bulb')?.getBoundingClientRect()
  if (!bulb || !bulb.width) return Promise.resolve()
  // the moth's centre on a point
  const bx = bulb.left + bulb.width / 2, by = bulb.top + bulb.height / 2
  const at = (x: number, y: number, r = 0) => `translate(${x - 15 * s}px,${y - 10 * s}px) rotate(${r}deg) scale(${s})`
  const e = mk(c, '<svg class="ap-mt" viewBox="0 0 30 20"><g class="wl"><path d="M15 10C10 0 1 1 2 7c1 5 8 5 13 3z"/><path d="M15 10c-4 3-10 8-8 9 3 1 7-4 8-9z"/></g><g class="wr"><path d="M15 10c5-10 14-9 13-3-1 5-8 5-13 3z"/><path d="M15 10c4 3 10 8 8 9-3 1-7-4-8-9z"/></g><ellipse cx="15" cy="11" rx="1.4" ry="5"/></svg>')
  const fromLeft = bx > W / 2
  const ks: Keyframe[] = [
    { transform: at(fromLeft ? -40 : W + 40, c.floor * 0.45, fromLeft ? 30 : -30), offset: 0 },
    { transform: at(bx + (fromLeft ? -90 : 90), by + 70, rnd(-20, 20)), offset: 0.14 },
  ]
  // loops around the bulb, closer each time, with a bump into the light now and then
  const loops = 14
  for (let i = 0; i < loops; i++) {
    const p = 0.18 + (i / loops) * 0.5
    if (i % 4 === 3) { ks.push({ transform: at(bx + rnd(-3, 3), by + 4, rnd(-50, 50)), offset: p }); continue }
    const a = i * 1.7 + rnd(-0.4, 0.4), r = (40 - i * 1.6) * s
    ks.push({ transform: at(bx + Math.cos(a) * r * 1.4, by + 6 + Math.sin(a) * r, rnd(-40, 40)), offset: p })
  }
  // rests on the shade for a moment, then flutters off into the dark
  ks.push({ transform: at(bx + 14, by - 21, 8), offset: 0.72 }, { transform: at(bx + 14, by - 21, 8), offset: 0.84 })
  ks.push({ transform: at(fromLeft ? -50 : W + 50, by + 160, fromLeft ? -25 : 25), offset: 1 })
  const fly = e.animate(ks, { duration: 9500 * sl, easing: 'ease-in-out' })
  return done(fly).then(() => e.remove())
}

/** Perched on top of a card, an owl appears in silence, blinks twice, looks around and fades. */
function owl(c: Ctx) {
  const s = c.discreto ? 0.75 : 1
  let x = innerWidth - 80, y = c.floor - 43 * s + 1
  const cards = [...document.querySelectorAll<HTMLElement>('main [class*="rounded"]')]
  for (const k of cards) {
    const r = k.getBoundingClientRect()
    if (r.width >= 180 && r.height >= 60 && r.top > 120 && r.top < c.floor - 160) {
      x = r.right - 62
      y = r.top - 43 * s + 1
      break
    }
  }
  const e = mk(c, '<svg viewBox="0 0 40 44"><path d="M6 43C1 28 3 11 9 7l2-7 5 6c3-1 5-1 8 0l5-6 2 7c6 4 8 21 3 36z"/><circle class="eye" cx="14.5" cy="16" r="5.2"/><circle class="eye" cx="25.5" cy="16" r="5.2"/><circle class="pu" cx="14.5" cy="16" r="2.2"/><circle class="pu" cx="25.5" cy="16" r="2.2"/><rect class="ld" x="9" y="10.5" width="11" height="11"/><rect class="ld" x="20" y="10.5" width="11" height="11"/><path d="M18.5 21 20 24.5 21.5 21z" class="eye"/></svg>', 'ap-ow')
  e.style.transform = `translate(${x}px,${y}px) scale(${s})`
  const D = 5800 * (c.discreto ? 1.35 : 1)
  e.querySelectorAll('.ld').forEach((l) =>
    l.animate(
      [{ transform: 'scaleY(1)' }, { transform: 'scaleY(1)', offset: 0.1 }, { transform: 'scaleY(0)', offset: 0.16 }, { transform: 'scaleY(0)', offset: 0.34 }, { transform: 'scaleY(1)', offset: 0.37 }, { transform: 'scaleY(0)', offset: 0.41 }, { transform: 'scaleY(0)', offset: 0.68 }, { transform: 'scaleY(1)', offset: 0.71 }, { transform: 'scaleY(0)', offset: 0.75 }, { transform: 'scaleY(0)', offset: 0.9 }, { transform: 'scaleY(1)' }],
      { duration: D },
    ),
  )
  e.querySelectorAll('.pu').forEach((p) =>
    p.animate(
      [{ transform: 'none' }, { transform: 'none', offset: 0.42 }, { transform: 'translateX(2.4px)', offset: 0.5 }, { transform: 'translateX(2.4px)', offset: 0.56 }, { transform: 'translateX(-2.4px)', offset: 0.62 }, { transform: 'translateX(-2.4px)', offset: 0.66 }, { transform: 'none', offset: 0.7 }, { transform: 'none' }],
      { duration: D },
    ),
  )
  return done(e.firstElementChild!.animate([{ opacity: 0 }, { opacity: 1, offset: 0.1 }, { opacity: 1, offset: 0.9 }, { opacity: 0 }], { duration: D })).then(() => e.remove())
}

export const APARICOES: Record<Aparicao, (c: Ctx) => Promise<void>> = { birds, cat, letter, note, moth, owl }

/** Ends whatever is on screen right away (route change, settings change). */
export function clearAparicoes(layer: HTMLElement) {
  layer.querySelectorAll<HTMLElement>('.ap-x').forEach((e) => {
    e.getAnimations({ subtree: true }).forEach((a) => a.cancel())
    e.remove()
  })
  ;(window.CSS as unknown as { highlights?: Map<string, unknown> }).highlights?.delete('ap-letter')
}
