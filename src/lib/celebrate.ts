/** Small theatrical moments after the reader's gestures (turning a page, closing a book, reaching the goal). */
export type Celebration =
  | { kind: 'page'; page: number; total: number | null }
  | { kind: 'close'; title: string; color: string }
  | { kind: 'goal'; done: number; goal: number; year: number }

const EVENT = 'livraria:celebrate'

export function celebrate(c: Celebration) {
  if (typeof window === 'undefined') return
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return
  if (document.documentElement.dataset.vivos === 'desligado') return
  window.dispatchEvent(new CustomEvent<Celebration>(EVENT, { detail: c }))
}

export function onCelebrate(fn: (c: Celebration) => void) {
  const h = (e: Event) => fn((e as CustomEvent<Celebration>).detail)
  window.addEventListener(EVENT, h)
  return () => window.removeEventListener(EVENT, h)
}
