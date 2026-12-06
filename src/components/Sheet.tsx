import { useEffect, useRef, type ReactNode } from 'react'
import { Icon } from './Icon'

/** A sheet of paper that slides up from the bottom (a centred card on wide screens). */
export function Sheet({ open, onClose, title, eyebrow, children }: {
  open: boolean
  onClose: () => void
  title: ReactNode
  eyebrow?: string
  children: ReactNode
}) {
  const panel = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const prev = document.activeElement as HTMLElement | null
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    document.addEventListener('keydown', onKey)
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    requestAnimationFrame(() => {
      const first = panel.current?.querySelector<HTMLElement>('[data-autofocus]') ?? panel.current
      first?.focus()
    })
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = overflow
      prev?.focus?.()
    }
  }, [open, onClose])

  if (!open) return null
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center lg:items-center" role="presentation">
      <button type="button" aria-label="Fechar" tabIndex={-1} onClick={onClose} className="sheet-scrim absolute inset-0 bg-black/40" />
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-label={typeof title === 'string' ? title : undefined}
        tabIndex={-1}
        className="sheet-panel safe-bottom relative max-h-[92dvh] w-full max-w-lg overflow-y-auto rounded-t-[22px] bg-bg px-6 pt-3 shadow-lg outline-none lg:rounded-[22px] lg:pb-6"
      >
        <div className="mx-auto h-1 w-10 rounded-full bg-line-strong lg:hidden" aria-hidden="true" />
        <div className="mt-3 flex items-start justify-between gap-3">
          <div>
            {eyebrow && <p className="eyebrow">{eyebrow}</p>}
            <h2 className="mt-1 font-serif text-[26px] font-normal leading-[1.1]">{title}</h2>
          </div>
          <button type="button" onClick={onClose} aria-label="Fechar" className="grid h-11 w-11 flex-none place-items-center rounded-full border border-line text-muted">
            <Icon name="x" size={20} />
          </button>
        </div>
        <div className="pb-4">{children}</div>
      </div>
    </div>
  )
}
