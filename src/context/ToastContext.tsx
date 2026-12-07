import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from 'react'

type ToastFn = (message: string) => void

const ToastContext = createContext<ToastFn>(() => {})

export function ToastProvider({ children }: { children: ReactNode }) {
  const [message, setMessage] = useState<{ text: string; id: number; out?: boolean } | null>(null)
  const timer = useRef<number | undefined>(undefined)

  // a ribbon drops from the top, sways while it hangs there and goes back up
  const show = useCallback<ToastFn>((text) => {
    window.clearTimeout(timer.current)
    const id = Date.now()
    setMessage({ text, id })
    timer.current = window.setTimeout(() => {
      setMessage((m) => (m && m.id === id ? { ...m, out: true } : m))
      timer.current = window.setTimeout(() => setMessage(null), 420)
    }, 3000)
  }, [])

  return (
    <ToastContext.Provider value={show}>
      {children}
      {message && (
        <div
          key={message.id}
          role="status"
          className={`toast-ribbon mv-ribbon ${message.out ? 'out' : ''}`}
        >
          <span>{message.text}</span>
        </div>
      )}
    </ToastContext.Provider>
  )
}

export function useToast() {
  return useContext(ToastContext)
}
