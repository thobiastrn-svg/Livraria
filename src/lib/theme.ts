export type ThemeMode = 'system' | 'light' | 'dark'

const KEY = 'livraria.theme'

export function getThemeMode(): ThemeMode {
  try {
    const t = localStorage.getItem(KEY)
    return t === 'light' || t === 'dark' ? t : 'system'
  } catch {
    return 'system'
  }
}

export function isDark(): boolean {
  const t = document.documentElement.dataset.theme
  if (t) return t === 'dark'
  return window.matchMedia('(prefers-color-scheme: dark)').matches
}

export function syncThemeColor() {
  const meta = document.querySelector('meta[name="theme-color"]')
  if (meta) meta.setAttribute('content', isDark() ? '#13201a' : '#f4eee3')
}

export function applyTheme(mode: ThemeMode) {
  try {
    if (mode === 'system') localStorage.removeItem(KEY)
    else localStorage.setItem(KEY, mode)
  } catch {
    /* storage unavailable: theme still applies for this visit */
  }
  if (mode === 'system') delete document.documentElement.dataset.theme
  else document.documentElement.dataset.theme = mode
  syncThemeColor()
}

export function loadPref<T extends string>(key: string, fallback: T, allowed: readonly T[]): T {
  try {
    const v = localStorage.getItem('livraria.' + key) as T | null
    return v && allowed.includes(v) ? v : fallback
  } catch {
    return fallback
  }
}

export function savePref(key: string, value: string) {
  try {
    localStorage.setItem('livraria.' + key, value)
  } catch {
    /* storage unavailable: preference lasts for this visit only */
  }
}

/** How much the pages move: ambient light and dust (completo), only ribbons and reactions (discreto), or nothing (desligado). */
export type Vivos = 'completo' | 'discreto' | 'desligado'
export const VIVOS: readonly Vivos[] = ['completo', 'discreto', 'desligado']

export function getVivos(): Vivos {
  return loadPref<Vivos>('vivos', 'completo', VIVOS)
}

export function applyVivos(v: Vivos) {
  savePref('vivos', v)
  if (v === 'completo') delete document.documentElement.dataset.vivos
  else document.documentElement.dataset.vivos = v
}
