import { useState, type FormEvent } from 'react'
import { useAuth } from '../context/AuthContext'
import { Segmented } from '../components/ui'

type Mode = 'login' | 'signup' | 'reset'

export function Login() {
  const { signIn, signUp, resetPassword, linkError } = useAuth()
  const [mode, setMode] = useState<Mode>('login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(linkError)
  const [info, setInfo] = useState<string | null>(null)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    setInfo(null)
    setBusy(true)
    try {
      if (mode === 'login') await signIn(email.trim(), password)
      else if (mode === 'signup') {
        const r = await signUp(email.trim(), password)
        if (r === 'confirm_email') setInfo('Conta criada! Enviamos um link para o seu e-mail. Abra o link para confirmar e depois entre aqui.')
      } else {
        await resetPassword(email.trim())
        setInfo('Se houver uma conta com este e-mail, você vai receber um link para criar uma nova senha.')
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Algo deu errado. Tente de novo.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center px-5 py-10">
      <img src="icon.svg" alt="" className="h-16 w-16" />
      <h1 className="mt-5 font-serif text-[36px] font-normal leading-tight">Minha <i className="text-accent">Livraria</i></h1>
      <p className="mt-1 text-muted">Seus livros, leituras e anotações num só lugar.</p>

      {mode !== 'reset' && (
        <Segmented
          className="mt-8"
          value={mode}
          onChange={(m) => { setMode(m); setError(null); setInfo(null) }}
          options={[['login', 'Entrar'], ['signup', 'Criar conta']]}
        />
      )}
      {mode === 'reset' && <h2 className="mt-8 font-serif text-[22px] font-normal">Recuperar senha</h2>}

      <form onSubmit={submit} className="mt-5 grid gap-3">
        <label className="grid gap-1 text-[13px] font-medium text-muted">
          E-mail
          <input className="field" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        {mode !== 'reset' && (
          <label className="grid gap-1 text-[13px] font-medium text-muted">
            Senha
            <input
              className="field"
              type="password"
              autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
              minLength={6}
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </label>
        )}
        {error && <p className="rounded-lg bg-seal-soft px-3 py-2.5 text-sm text-seal" role="alert">{error}</p>}
        {info && <p className="rounded-lg bg-teal-soft px-3 py-2.5 text-sm text-teal" role="status">{info}</p>}
        <button type="submit" disabled={busy} className="mt-1 h-12 rounded-full bg-accent font-semibold text-on-accent disabled:opacity-60">
          {busy ? 'Aguarde…' : mode === 'login' ? 'Entrar' : mode === 'signup' ? 'Criar conta' : 'Enviar link'}
        </button>
      </form>

      <button
        type="button"
        className="mt-4 self-center py-2 text-sm font-semibold text-accent"
        onClick={() => { setMode(mode === 'reset' ? 'login' : 'reset'); setError(null); setInfo(null) }}
      >
        {mode === 'reset' ? 'Voltar para entrar' : 'Esqueci minha senha'}
      </button>
    </div>
  )
}

export function NewPassword() {
  const { updatePassword } = useAuth()
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      await updatePassword(password)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível salvar a senha.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center px-5">
      <h1 className="font-serif text-[30px] font-normal">Crie uma nova senha</h1>
      <form onSubmit={submit} className="mt-6 grid gap-3">
        <label className="grid gap-1 text-[13px] font-medium text-muted">
          Nova senha
          <input className="field" type="password" autoComplete="new-password" minLength={6} required value={password} onChange={(e) => setPassword(e.target.value)} />
        </label>
        {error && <p className="rounded-lg bg-seal-soft px-3 py-2.5 text-sm text-seal" role="alert">{error}</p>}
        <button type="submit" disabled={busy} className="h-12 rounded-full bg-accent font-semibold text-on-accent disabled:opacity-60">
          {busy ? 'Salvando…' : 'Salvar senha'}
        </button>
      </form>
    </div>
  )
}

export function SetupNeeded() {
  return (
    <div className="mx-auto max-w-xl px-5 py-12">
      <img src="icon.svg" alt="" className="h-14 w-14" />
      <h1 className="mt-5 font-serif text-[30px] font-normal leading-tight">Falta conectar o banco de dados</h1>
      <p className="mt-3 text-muted">
        O app foi publicado, mas ainda não sabe qual projeto do Supabase usar. Siga os passos do arquivo README.md do repositório:
      </p>
      <ol className="mt-5 grid list-decimal gap-3 pl-5">
        <li>Crie um projeto gratuito em supabase.com.</li>
        <li>No SQL Editor do Supabase, rode o script <code className="rounded bg-surface px-1.5">supabase/schema.sql</code>.</li>
        <li>
          Preencha <code className="rounded bg-surface px-1.5">VITE_SUPABASE_URL</code> e
          <code className="rounded bg-surface px-1.5">VITE_SUPABASE_ANON_KEY</code> no arquivo <code className="rounded bg-surface px-1.5">.env.production</code>.
        </li>
        <li>Em Actions, rode de novo o fluxo "Publicar no GitHub Pages".</li>
      </ol>
    </div>
  )
}
