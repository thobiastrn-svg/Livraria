const MONTHS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']
export const MONTH_INITIALS = ['J', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D']
export const MONTH_NAMES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']

const pad = (n: number) => String(n).padStart(2, '0')

export function toISODate(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

export function today(): string {
  return toISODate(new Date())
}

export function addDays(iso: string, n: number): string {
  const [y, m, d] = iso.split('-').map(Number)
  return toISODate(new Date(y, m - 1, d + n))
}

export function dayNumber(iso: string): number {
  const [y, m, d] = iso.split('-').map(Number)
  return Date.UTC(y, m - 1, d) / 86400000
}

export function daysBetween(start: string, end: string): number {
  return dayNumber(end) - dayNumber(start) + 1
}

export function fmtDate(iso: string | null | undefined): string {
  if (!iso) return '—'
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number)
  return `${d} ${MONTHS[m - 1]} ${y}`
}

export function yearOf(iso: string | null | undefined): number | null {
  return iso ? Number(iso.slice(0, 4)) : null
}

export function monthOf(iso: string): number {
  return Number(iso.slice(5, 7)) - 1
}

/** Short relative age: "hoje", "ontem", "2 dias", "3 sem.", "2 meses", "1 ano". */
export function ago(iso: string): string {
  const n = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 86400000))
  if (n === 0) return 'hoje'
  if (n === 1) return 'ontem'
  if (n < 7) return `${n} dias`
  if (n < 30) return `${Math.floor(n / 7)} sem.`
  if (n < 365) { const m = Math.floor(n / 30); return m === 1 ? '1 mês' : `${m} meses` }
  const y = Math.floor(n / 365)
  return y === 1 ? '1 ano' : `${y} anos`
}

/** "há 2 dias", "hoje", "ontem". */
export function agoPhrase(iso: string): string {
  const a = ago(iso)
  return a === 'hoje' || a === 'ontem' ? a : `há ${a}`
}
