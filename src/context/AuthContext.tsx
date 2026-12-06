import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import { appUrl, supabase } from '../lib/supabase'

interface AuthApi {
  session: Session | null
  recovering: boolean
  linkError: string | null
  signIn: (email: string, password: string) => Promise<void>
  signUp: (email: string, password: string) => Promise<'signed_in' | 'confirm_email'>
  signOut: () => Promise<void>
  resetPassword: (email: string) => Promise<void>
  updatePassword: (password: string) => Promise<void>
}

const AuthContext = createContext<AuthApi | null>(null)

const MESSAGES: Record<string, string> = {
  'Invalid login credentials': 'E-mail ou senha incorretos.',
  'Email not confirmed': 'Confirme seu e-mail pelo link que enviamos antes de entrar.',
  'User already registered': 'Já existe uma conta com este e-mail. Use "Entrar".',
  'Password should be at least 6 characters.': 'A senha precisa ter pelo menos 6 caracteres.',
}

function translate(message: string): string {
  if (MESSAGES[message]) return MESSAGES[message]
  if (/rate limit/i.test(message)) return 'Muitas tentativas seguidas. Espere alguns minutos e tente de novo.'
  if (/fetch/i.test(message)) return 'Sem conexão com o servidor. Verifique sua internet.'
  return message
}

function readLinkError(): string | null {
  const hash = window.location.hash
  if (!hash.includes('error_description=')) return null
  const params = new URLSearchParams(hash.replace(/^#\/?/, ''))
  const code = params.get('error_code')
  if (code === 'otp_expired') return 'O link do e-mail expirou ou já foi usado. Peça um novo.'
  return params.get('error_description')?.replace(/\+/g, ' ') ?? 'O link do e-mail não funcionou.'
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [ready, setReady] = useState(false)
  const [recovering, setRecovering] = useState(false)
  const [linkError] = useState(readLinkError)

  useEffect(() => {
    if (!supabase) return
    const { data: sub } = supabase.auth.onAuthStateChange((event, s) => {
      setSession(s)
      if (event === 'PASSWORD_RECOVERY') setRecovering(true)
    })
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session)
      const h = window.location.hash
      if (h.includes('access_token=') || h.includes('error_description=') || h.includes('type=recovery')) {
        window.history.replaceState(null, '', window.location.pathname + window.location.search + '#/')
      }
      setReady(true)
    })
    return () => sub.subscription.unsubscribe()
  }, [])

  const api: AuthApi = {
    session,
    recovering,
    linkError,
    async signIn(email, password) {
      const { error } = await supabase!.auth.signInWithPassword({ email, password })
      if (error) throw new Error(translate(error.message))
    },
    async signUp(email, password) {
      const { data, error } = await supabase!.auth.signUp({ email, password, options: { emailRedirectTo: appUrl() } })
      if (error) throw new Error(translate(error.message))
      return data.session ? 'signed_in' : 'confirm_email'
    },
    async signOut() {
      await supabase!.auth.signOut()
    },
    async resetPassword(email) {
      const { error } = await supabase!.auth.resetPasswordForEmail(email, { redirectTo: appUrl() })
      if (error) throw new Error(translate(error.message))
    },
    async updatePassword(password) {
      const { error } = await supabase!.auth.updateUser({ password })
      if (error) throw new Error(translate(error.message))
      setRecovering(false)
    },
  }

  if (!ready) {
    return (
      <div className="grid min-h-dvh place-items-center text-muted">
        <p>Abrindo sua estante…</p>
      </div>
    )
  }

  return <AuthContext.Provider value={api}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth fora do AuthProvider')
  return ctx
}
