import { useState } from 'react'
import { loadPref, savePref } from './theme'

export function usePref<T extends string>(key: string, fallback: T, allowed: readonly T[]): [T, (v: T) => void] {
  const [value, setValue] = useState<T>(() => loadPref(key, fallback, allowed))
  return [value, (v: T) => {
    savePref(key, v)
    setValue(v)
  }]
}
