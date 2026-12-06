import type { ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { Icon } from './Icon'

export function ProgressBar({ value, className = 'h-1.5' }: { value: number; className?: string }) {
  return (
    <div className={`overflow-hidden rounded-full bg-line ${className}`} role="progressbar" aria-valuenow={value} aria-valuemin={0} aria-valuemax={100}>
      <div className="h-full rounded-full bg-accent transition-[width]" style={{ width: `${value}%` }} />
    </div>
  )
}

export function Ring({ done, goal, size = 68 }: { done: number; goal: number; size?: number }) {
  const r = size / 2 - 7
  const c = 2 * Math.PI * r
  const f = goal > 0 ? Math.min(done / goal, 1) : 0
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="flex-none" aria-hidden="true">
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth={8} className="stroke-surface2" />
      <circle
        cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth={8} strokeLinecap="round"
        className="stroke-accent" strokeDasharray={c} strokeDashoffset={c * (1 - f)} transform={`rotate(-90 ${size / 2} ${size / 2})`}
      />
      <text x={size / 2} y={size / 2 + 5} textAnchor="middle" fontSize="13" fontWeight="600" fill="currentColor" fontFamily="Fraunces, Georgia, serif">
        {Math.round(f * 100)}%
      </text>
    </svg>
  )
}

export function Stars({ value, onChange, size = 'text-[26px]' }: { value: number | null; onChange?: (v: number | null) => void; size?: string }) {
  const v = value ?? 0
  if (!onChange) {
    return (
      <span className="whitespace-nowrap tracking-[1px] text-amber" aria-label={`Nota ${v} de 5`}>
        {'★'.repeat(v)}<span className="opacity-25">{'★'.repeat(5 - v)}</span>
      </span>
    )
  }
  return (
    <div className="flex gap-0.5" role="radiogroup" aria-label="Sua nota">
      {[1, 2, 3, 4, 5].map((i) => (
        <button
          key={i}
          type="button"
          role="radio"
          aria-checked={i === v}
          aria-label={`${i} ${i > 1 ? 'estrelas' : 'estrela'}`}
          onClick={() => onChange(i === v ? null : i)}
          className={`h-10 w-9 ${size} ${i <= v ? 'text-amber' : 'text-surface2'}`}
        >
          ★
        </button>
      ))}
    </div>
  )
}

export function Segmented<T extends string>({ value, options, onChange, className = '' }: {
  value: T
  options: [T, ReactNode][]
  onChange: (v: T) => void
  className?: string
}) {
  return (
    <div className={`grid auto-cols-fr grid-flow-col rounded-full border border-line p-[3px] ${className}`}>
      {options.map(([k, label]) => (
        <button
          key={k}
          type="button"
          aria-pressed={value === k}
          onClick={() => onChange(k)}
          className={`flex h-[36px] items-center justify-center rounded-full px-1 text-[13px] font-semibold transition-colors ${value === k ? 'bg-ink text-bg' : 'text-muted hover:text-ink'}`}
        >
          {label}
        </button>
      ))}
    </div>
  )
}

export function Chip({ on, onClick, children, subtle }: { on?: boolean; onClick?: () => void; children: ReactNode; subtle?: boolean }) {
  const base = 'flex-none whitespace-nowrap rounded-full border transition-colors'
  const size = subtle ? 'h-8 px-3 text-[13px]' : 'h-[34px] px-3.5 text-[13px]'
  const look = on
    ? 'border-ink bg-ink font-semibold text-bg'
    : subtle ? 'border-line text-muted' : 'border-line-strong text-ink'
  if (!onClick) return <span className={`${base} ${size} ${on ? look : 'border-transparent bg-surface2 text-ink'} inline-flex items-center`}>{children}</span>
  return (
    <button type="button" aria-pressed={!!on} onClick={onClick} className={`${base} ${size} ${look}`}>
      {children}
    </button>
  )
}

export function IconButton({ icon, label, onClick, solid }: { icon: Parameters<typeof Icon>[0]['name']; label: string; onClick: () => void; solid?: boolean }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      className={`grid h-11 w-11 flex-none place-items-center rounded-full ${solid ? 'bg-accent text-on-accent' : 'border border-line bg-surface text-muted hover:text-ink'}`}
    >
      <Icon name={icon} />
    </button>
  )
}

export function BackHeader({ title, right }: { title?: string; right?: ReactNode }) {
  const navigate = useNavigate()
  return (
    <header className="safe-top flex items-center gap-3 pb-2">
      <IconButton icon="back" label="Voltar" onClick={() => (window.history.length > 1 ? navigate(-1) : navigate('/'))} />
      {title && <h1 className="flex-1 font-serif text-[24px] font-normal leading-tight">{title}</h1>}
      {right}
    </header>
  )
}

/** Page title: small letter-spaced line on top, serif title below. */
export function PageTitle({ title, subtitle, right }: { title: string; subtitle?: ReactNode; right?: ReactNode }) {
  return (
    <header className="safe-top flex items-end justify-between gap-3 pb-1">
      <div>
        {subtitle && <p className="eyebrow">{subtitle}</p>}
        <h1 className="mt-1 font-serif text-[34px] font-normal leading-[1.05]">{title}</h1>
      </div>
      {right}
    </header>
  )
}

const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X']

/** Section heading styled as a book chapter: "Cap. II  Title ......" */
export function SectionHead({ title, action, chapter, size = 22 }: { title: string; action?: ReactNode; chapter?: number; size?: number }) {
  return (
    <div className="mb-3 flex items-baseline gap-2.5">
      {chapter ? <span className="font-serif text-[13px] tracking-[.08em] text-seal">CAP. {ROMAN[chapter - 1] ?? chapter}</span> : null}
      <h2 className="font-serif font-normal leading-tight" style={{ fontSize: size }}>{title}</h2>
      <span className="chapter-rule" aria-hidden="true" />
      {action}
    </div>
  )
}

export function Fleuron() {
  return <p className="fleuron my-6" aria-hidden="true">❦</p>
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="px-3 py-12 text-center font-serif text-[17px] italic text-muted">{children}</div>
}

export function SearchField({ value, onChange, placeholder, label, autoFocus, onEnter }: {
  value: string
  onChange: (v: string) => void
  placeholder: string
  label: string
  autoFocus?: boolean
  onEnter?: () => void
}) {
  return (
    <label className="flex h-11 flex-1 items-center gap-2.5 border-b border-line-strong px-0.5 text-muted focus-within:border-accent">
      <Icon name="search" size={18} />
      <input
        type="search"
        value={value}
        autoFocus={autoFocus}
        aria-label={label}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => { if (e.key === 'Enter' && onEnter) { e.preventDefault(); onEnter() } }}
        className="h-full flex-1 bg-transparent text-[16px] text-ink outline-none placeholder:text-faint"
      />
    </label>
  )
}
