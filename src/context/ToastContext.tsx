import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from 'react'

type ToastFn = (message: string) => void

const ToastContext = createContext<ToastFn>(() => {})

export function ToastProvider({ children }: { children: ReactNode }) {
  const [message, setMessage] = useState<{ text: string; id: number } | null>(null)
  const timer = useRef<number | undefined>(undefined)

  const show = useCallback<ToastFn>((text) => {
    window.clearTimeout(timer.current)
    setMessage({ text, id: Date.now() })
    timer.current = window.setTimeout(() => setMessage(null), 2800)
  }, [])

  return (
    <ToastContext.Provider value={show}>
      {children}
      {message && (
        <div
          key={message.id}
          role="status"
          className="toast-enter fixed left-1/2 z-50 w-max max-w-[calc(100%-32px)] -translate-x-1/2 rounded-2xl bg-ink px-4 py-2.5 text-center text-sm font-medium text-bg shadow-lg"
          style={{ bottom: 'calc(92px + env(safe-area-inset-bottom))' }}
        >
          {message.text}
        </div>
      )}
    </ToastContext.Provider>
  )
}

export function useToast() {
  return useContext(ToastContext)
}
