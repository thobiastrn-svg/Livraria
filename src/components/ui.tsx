import type { ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { Icon } from './Icon'

export function ProgressBar({ value, className = 'h-1.5' }: { value: number; className?: string }) {
  return (
    <div className={`overflow-hidden rounded-full bg-surface2 ${className}`} role="progressbar" aria-valuenow={value} aria-valuemin={0} aria-valuemax={100}>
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
      <text x={size / 2} y={size / 2 + 5} textAnchor="middle" fontSize="13" fontWeight="600" fill="currentColor" fontFamily="JetBrains Mono, monospace">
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
    <div className={`grid auto-cols-fr grid-flow-col rounded-[12px] bg-surface2 p-1 ${className}`}>
      {options.map(([k, label]) => (
        <button
          key={k}
          type="button"
          aria-pressed={value === k}
          onClick={() => onChange(k)}
          className={`flex h-[38px] items-center justify-center rounded-[9px] px-1 text-[13px] font-semibold transition-colors ${value === k ? 'bg-surface text-ink' : 'text-muted'}`}
        >
          {label}
        </button>
      ))}
    </div>
  )
}

export function Chip({ on, onClick, children, subtle }: { on?: boolean; onClick?: () => void; children: ReactNode; subtle?: boolean }) {
  const base = 'flex-none whitespace-nowrap rounded-[10px] border font-medium transition-colors'
  const size = subtle ? 'h-8 px-3 text-[13px]' : 'h-9 px-3.5 text-sm'
  const look = on
    ? 'border-transparent bg-accent-soft font-semibold text-accent-600'
    : subtle ? 'border-line text-muted' : 'border-line bg-surface text-ink'
  if (!onClick) return <span className={`${base} ${size} ${look} inline-flex items-center`}>{children}</span>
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
      className={`grid h-11 w-11 flex-none place-items-center rounded-[10px] ${solid ? 'bg-accent text-on-accent shadow-[var(--shadow-md)]' : 'bg-surface text-muted hover:text-ink'}`}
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
      {title && <h1 className="flex-1 text-[22px] font-semibold leading-tight tracking-[-0.01em]">{title}</h1>}
      {right}
    </header>
  )
}

export function PageTitle({ title, subtitle, right }: { title: string; subtitle?: ReactNode; right?: ReactNode }) {
  return (
    <header className="safe-top flex items-end justify-between gap-3 pb-1">
      <div>
        <h1 className="text-[28px] font-semibold leading-[1.15] tracking-[-0.015em]">{title}</h1>
        {subtitle && <p className="mt-0.5 text-sm text-muted">{subtitle}</p>}
      </div>
      {right}
    </header>
  )
}

export function SectionHead({ title, action }: { title: string; action?: ReactNode }) {
  return (
    <div className="mb-3 flex items-baseline justify-between">
      <h2 className="text-[17px] font-bold tracking-[-0.01em]">{title}</h2>
      {action}
    </div>
  )
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="px-3 py-12 text-center text-muted">{children}</div>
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
    <label className="flex h-11 flex-1 items-center gap-2 rounded-[10px] bg-surface2 px-3.5 text-faint focus-within:ring-2 focus-within:ring-accent/40">
      <Icon name="search" size={18} />
      <input
        type="search"
        value={value}
        autoFocus={autoFocus}
        aria-label={label}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => { if (e.key === 'Enter' && onEnter) { e.preventDefault(); onEnter() } }}
        className="h-full flex-1 bg-transparent text-[15px] text-ink outline-none placeholder:text-faint"
      />
    </label>
  )
}
