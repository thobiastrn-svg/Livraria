import { useEffect, useRef, useState, type ChangeEvent } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { useData } from '../context/DataContext'
import { useToast } from '../context/ToastContext'
import { Icon } from '../components/Icon'
import { BackHeader, ProgressBar, SectionHead, Segmented } from '../components/ui'
import { booksToCsv, csvToBooks, downloadText } from '../lib/csv'
import { today } from '../lib/dates'
import { applyTheme, applyVivos, getThemeMode, getVivos, type ThemeMode, type Vivos } from '../lib/theme'
import type { Book } from '../lib/types'
import { enablePush, hasPush, needsInstall, pushSupported, testPush } from '../lib/push'

/** How friends see you when you lend them a book, and whether they can find you by e-mail. */
function ProfileSection() {
  const { session } = useAuth()
  const { profile, saveProfile } = useData()
  const toast = useToast()
  const [name, setName] = useState<string | null>(null)
  const value = name ?? profile?.display_name ?? ''
  const fallback = (session?.user.email ?? '').split('@')[0]
  const save = async () => {
    if (name === null || name.trim() === (profile?.display_name ?? '')) return
    if (await saveProfile({ display_name: name.trim() || null })) { toast('Nome salvo'); setName(null) }
  }
  return (
    <>
      <label className="mb-2 block text-[13px] font-semibold text-muted" htmlFor="perfil-nome">Seu nome</label>
      <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); void save() }}>
        <input id="perfil-nome" className="field" placeholder={fallback ? `Ex.: ${fallback}` : 'Seu nome'} value={value} onChange={(e) => setName(e.target.value)} onBlur={save} maxLength={40} />
        <button type="submit" className="h-[46px] flex-none rounded-full bg-accent px-4 font-semibold text-on-accent">Salvar</button>
      </form>
      <p className="mt-2 text-xs text-muted">Aparece na saudação do Início e quando você empresta um livro: “emprestado por {value.trim() || fallback || 'você'}”.</p>
      <div className="mt-4">
        <FindableSwitch on={profile?.findable ?? true} onChange={async (v) => { if (await saveProfile({ findable: v })) toast(v ? 'Seus amigos podem te encontrar pelo e-mail' : 'Ninguém te encontra pelo e-mail; convites só pelo link') }} />
      </div>
    </>
  )
}

function FindableSwitch({ on, onChange }: { on: boolean; onChange: (v: boolean) => void }) {
  return (
    <button type="button" role="switch" aria-checked={on} onClick={() => onChange(!on)} className="flex w-full items-center gap-3 rounded-lg border border-line bg-surface p-3 text-left">
      <span className="min-w-0 flex-1">
        <b className="block text-[14.5px]">Quem tem meu e-mail pode me encontrar</b>
        <span className="text-[13px] text-muted">Para te emprestar livros pelo app. Desligado, os convites chegam só pelo link do WhatsApp.</span>
      </span>
      <span className={`relative h-7 w-12 flex-none rounded-full transition-colors ${on ? 'bg-accent' : 'bg-line-strong'}`}>
        <span className={`absolute top-1 h-5 w-5 rounded-full bg-bg shadow transition-[left] ${on ? 'left-6' : 'left-1'}`} />
      </span>
    </button>
  )
}

const WEEK = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S']
const WEEK_NAME = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado']

/** The daily reading reminder: a notice on the phone at the time and on the days the reader picks. */
function ReminderSection() {
  const { profile, saveProfile } = useData()
  const toast = useToast()
  const on = profile?.reminder_on ?? false
  const time = (profile?.reminder_time ?? '21:30').slice(0, 5)
  const days = profile?.reminder_days ?? [0, 1, 2, 3, 4, 5, 6]
  const skip = profile?.reminder_skip_read ?? true
  const [busy, setBusy] = useState(false)
  const [device, setDevice] = useState<boolean | null>(null)
  useEffect(() => { void hasPush().then(setDevice) }, [on])
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'America/Sao_Paulo'

  const turnOn = async () => {
    setBusy(true)
    const r = await enablePush()
    setBusy(false)
    if (r === 'install') return toast('No iPhone, instale o app primeiro: toque em Compartilhar e depois em “Adicionar à Tela de Início”. Abra pelo ícone e ligue aqui.')
    if (r === 'unsupported') return toast('Este navegador não recebe avisos. Instale o app na tela inicial e tente por ele.')
    if (r === 'denied') return toast('Os avisos estão bloqueados para o app. Libere nas configurações de notificações do celular.')
    if (r === 'error') return toast('Não deu para ligar os avisos agora. Tente de novo.')
    if (await saveProfile({ reminder_on: true, reminder_tz: tz })) { setDevice(true); toast(`Lembrete ligado: ${time}`) }
  }
  const save = async (patch: Parameters<typeof saveProfile>[0]) => { await saveProfile({ ...patch, reminder_tz: tz }) }
  const toggleDay = (d: number) => {
    const next = days.includes(d) ? days.filter((x) => x !== d) : [...days, d].sort()
    if (!next.length) return toast('Escolha pelo menos um dia.')
    void save({ reminder_days: next })
  }
  const test = async () => {
    setBusy(true)
    const n = await testPush()
    setBusy(false)
    toast(n == null ? 'O aviso de teste não saiu. Tente de novo em instantes.' : n ? 'Aviso enviado. Ele chega em alguns segundos.' : 'Nenhum aparelho registrado. Desligue e ligue o lembrete de novo.')
  }

  return (
    <>
      <button type="button" role="switch" aria-checked={on} disabled={busy} onClick={() => (on ? void saveProfile({ reminder_on: false }).then((ok) => ok && toast('Lembrete desligado')) : void turnOn())} className="flex w-full items-center gap-3 rounded-lg border border-line bg-surface p-3 text-left">
        <span className="min-w-0 flex-1">
          <b className="block text-[14.5px]">Me lembrar de ler</b>
          <span className="text-[13px] text-muted">Um aviso por dia no celular, no horário que você escolher.</span>
        </span>
        <span className={`relative h-7 w-12 flex-none rounded-full transition-colors ${on ? 'bg-accent' : 'bg-line-strong'}`}>
          <span className={`absolute top-1 h-5 w-5 rounded-full bg-bg shadow transition-[left] ${on ? 'left-6' : 'left-1'}`} />
        </span>
      </button>
      {on && (
        <>
          <label className="mt-2.5 flex items-center justify-between rounded-lg bg-surface p-3">
            <span className="text-[13px] text-muted">Horário</span>
            <input type="time" value={time} onChange={(e) => e.target.value && void save({ reminder_time: e.target.value, reminder_last: null })} className="field w-[150px] text-center font-serif text-[19px]" aria-label="Horário do lembrete" />
          </label>
          <div className="mt-2.5 flex gap-1.5" role="group" aria-label="Dias do lembrete">
            {WEEK.map((w, d) => (
              <button key={d} type="button" aria-pressed={days.includes(d)} aria-label={WEEK_NAME[d]} onClick={() => toggleDay(d)} className={`h-9 flex-1 rounded-full border text-[13px] font-semibold ${days.includes(d) ? 'border-accent bg-accent text-on-accent' : 'border-line-strong text-muted'}`}>{w}</button>
            ))}
          </div>
          <button type="button" role="switch" aria-checked={skip} onClick={() => void save({ reminder_skip_read: !skip })} className="mt-2.5 flex w-full items-center gap-3 rounded-lg border border-line bg-surface p-3 text-left">
            <span className="min-w-0 flex-1">
              <b className="block text-[14.5px]">Não avisar se já li hoje</b>
              <span className="text-[13px] text-muted">Se você marcou página no dia, o aviso não vem.</span>
            </span>
            <span className={`relative h-7 w-12 flex-none rounded-full transition-colors ${skip ? 'bg-accent' : 'bg-line-strong'}`}>
              <span className={`absolute top-1 h-5 w-5 rounded-full bg-bg shadow transition-[left] ${skip ? 'left-6' : 'left-1'}`} />
            </span>
          </button>
          {device === false ? (
            <button type="button" disabled={busy} onClick={() => void turnOn()} className="mt-2.5 flex h-11 w-full items-center justify-center rounded-full border border-accent text-sm font-semibold text-accent">Receber os avisos também neste aparelho</button>
          ) : (
            <button type="button" disabled={busy} onClick={() => void test()} className="mt-2.5 flex h-11 w-full items-center justify-center rounded-full border border-line-strong text-sm font-semibold">Enviar um aviso de teste</button>
          )}
        </>
      )}
      <p className="mt-2 text-xs text-muted">
        {needsInstall()
          ? 'No iPhone, o lembrete só funciona com o app instalado na tela inicial (iOS 16.4 ou mais novo).'
          : !pushSupported()
            ? 'Este navegador não recebe avisos. Instale o app na tela inicial e ligue por ele.'
            : 'Funciona com o app instalado na tela inicial. Na primeira vez, o celular pede permissão para mostrar avisos.'}
      </p>
    </>
  )
}

function GoalStepper() {
  const { goals, setGoal } = useData()
  const year = new Date().getFullYear()
  const saved = goals.find((g) => g.year === year)?.target ?? 0
  const [value, setValue] = useState(saved || 12)
  useEffect(() => { if (saved) setValue(saved) }, [saved])
  const dirty = value !== saved

  return (
    <div className="rounded-lg bg-surface p-4">
      <p className="font-semibold">Meta de leitura de {year}</p>
      <p className="text-[13px] text-muted">Quantos livros você quer terminar no ano.</p>
      <div className="mt-3 flex items-center gap-3">
        <button type="button" aria-label="Diminuir meta" onClick={() => setValue(Math.max(1, value - 1))} className="grid h-11 w-11 place-items-center rounded-full bg-surface2 text-xl font-semibold">−</button>
        <input
          type="number"
          inputMode="numeric"
          min={1}
          aria-label="Meta de livros"
          value={value}
          onChange={(e) => setValue(Math.max(1, parseInt(e.target.value, 10) || 1))}
          className="field w-20 text-center text-lg font-bold"
        />
        <button type="button" aria-label="Aumentar meta" onClick={() => setValue(value + 1)} className="grid h-11 w-11 place-items-center rounded-full bg-surface2 text-xl font-semibold">+</button>
        <button
          type="button"
          disabled={!dirty}
          onClick={() => setGoal(year, value)}
          className="ml-auto h-11 rounded-full bg-accent px-4 font-semibold text-on-accent disabled:opacity-40"
        >
          {saved ? (dirty ? 'Salvar' : 'Salva') : 'Definir'}
        </button>
      </div>
    </div>
  )
}

function ShelvesManager() {
  const { shelves, links, createShelf, renameShelf, deleteShelf } = useData()
  const [name, setName] = useState('')
  const [editing, setEditing] = useState<string | null>(null)
  const [editName, setEditName] = useState('')

  const add = async () => {
    const n = name.trim()
    if (!n) return
    if (await createShelf(n)) setName('')
  }

  return (
    <div className="rounded-lg bg-surface p-4">
      <p className="text-[13px] text-muted">Agrupe livros do seu jeito: “Clube do livro”, “Presentes”, “Favoritos”… Na Estante, escolha “Minhas estantes” para ver por elas.</p>
      <ul className="mt-3 grid">
        {shelves.map((s) => {
          const count = links.filter((l) => l.shelf_id === s.id).length
          return (
            <li key={s.id} className="flex min-h-12 items-center gap-2 border-b border-line">
              {editing === s.id ? (
                <form
                  className="flex flex-1 gap-2 py-1.5"
                  onSubmit={async (e) => {
                    e.preventDefault()
                    if (editName.trim()) await renameShelf(s.id, editName.trim())
                    setEditing(null)
                  }}
                >
                  <input className="field flex-1" value={editName} autoFocus aria-label="Novo nome da estante" onChange={(e) => setEditName(e.target.value)} />
                  <button type="submit" className="px-2 font-semibold text-accent">OK</button>
                </form>
              ) : (
                <>
                  <span className="flex-1 truncate">{s.name}</span>
                  <span className="text-sm text-muted">{count}</span>
                  <button type="button" aria-label={`Renomear ${s.name}`} onClick={() => { setEditing(s.id); setEditName(s.name) }} className="grid h-10 w-10 place-items-center text-muted"><Icon name="edit" size={18} /></button>
                  <button
                    type="button"
                    aria-label={`Excluir ${s.name}`}
                    onClick={() => { if (window.confirm(`Excluir a estante “${s.name}”? Os livros continuam no app.`)) deleteShelf(s.id) }}
                    className="grid h-10 w-10 place-items-center text-muted"
                  >
                    <Icon name="trash" size={18} />
                  </button>
                </>
              )}
            </li>
          )
        })}
      </ul>
      <form className="mt-3 flex gap-2" onSubmit={(e) => { e.preventDefault(); add() }}>
        <input className="field flex-1" placeholder="Nova estante" aria-label="Nome da nova estante" value={name} onChange={(e) => setName(e.target.value)} />
        <button type="submit" disabled={!name.trim()} className="h-11 rounded-full bg-accent px-4 font-semibold text-on-accent disabled:opacity-40">Criar</button>
      </form>
    </div>
  )
}

function DataSection() {
  const { books, importBooks, enrichBooks } = useData()
  const toast = useToast()
  const fileRef = useRef<HTMLInputElement>(null)
  const [phase, setPhase] = useState<null | { label: string; done: number; total: number }>(null)
  const [result, setResult] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [enrich, setEnrich] = useState(true)

  const exportCsv = () => {
    downloadText(`minha-livraria-${today()}.csv`, booksToCsv(books))
    toast('Planilha exportada')
  }


  const onFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setError(null)
    setResult(null)
    try {
      const { books: inputs, skipped } = csvToBooks(await file.text())
      if (inputs.length === 0) { setError('Nenhum livro encontrado na planilha.'); return }
      if (!window.confirm(`Importar ${inputs.length} livros?`)) return
      setPhase({ label: 'Importando', done: 0, total: inputs.length })
      const added: Book[] = await importBooks(inputs, (done) => setPhase({ label: 'Importando', done, total: inputs.length }))
      let enriched = 0
      if (enrich && added.length) {
        setPhase({ label: 'Buscando capas e sinopses', done: 0, total: added.length })
        enriched = await enrichBooks(added, (done) => setPhase({ label: 'Buscando capas e sinopses', done, total: added.length }))
      }
      setResult(
        `${added.length} livros importados` +
          (enrich ? `, ${enriched} completados com dados da Google Books` : '') +
          (skipped ? `. ${skipped} linhas sem título foram ignoradas.` : '.'),
      )
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível ler a planilha.')
    } finally {
      setPhase(null)
    }
  }

  return (
    <div className="grid gap-3 rounded-lg bg-surface p-4">
      <Link to="/completar" className="flex min-h-12 items-center gap-3 rounded-full bg-surface2 px-4 py-1.5 font-semibold">
        <Icon name="case" />
        <span className="leading-tight">Completar a estante<span className="block text-[12.5px] font-normal text-muted">Capas, sinopses, páginas e datas que faltam</span></span>
      </Link>
      <button type="button" onClick={exportCsv} disabled={!books.length} className="flex h-12 items-center gap-3 rounded-full bg-surface2 px-4 font-semibold disabled:opacity-40">
        <Icon name="download" /> Exportar planilha (CSV)
      </button>
      <button type="button" onClick={() => fileRef.current?.click()} disabled={!!phase} className="flex h-12 items-center gap-3 rounded-full bg-surface2 px-4 font-semibold disabled:opacity-40">
        <Icon name="upload" /> Importar planilha (CSV)
      </button>
      <input ref={fileRef} type="file" accept=".csv,text/csv" className="hidden" onChange={onFile} />
      <label className="flex items-start gap-2.5 text-sm">
        <input type="checkbox" checked={enrich} onChange={(e) => setEnrich(e.target.checked)} className="mt-0.5 h-4 w-4 accent-[var(--accent)]" />
        <span>Completar capa, sinopse e categorias pela Google Books depois de importar</span>
      </label>
      <p className="text-[13px] text-muted">
        Aceita a exportação do Goodreads e planilhas com colunas como Título, Autor, ISBN, Status, Páginas, Nota, Início e Fim. Para começar do zero, exporte e use o arquivo como modelo.
      </p>
      {phase && (
        <div role="status">
          <p className="text-sm">{phase.label}… {phase.done} de {phase.total}</p>
          <ProgressBar value={(phase.done / Math.max(1, phase.total)) * 100} className="mt-1.5 h-2" />
        </div>
      )}
      {result && <p className="rounded-lg bg-teal-soft px-3 py-2.5 text-sm text-teal" role="status">{result}</p>}
      {error && <p className="rounded-lg bg-seal-soft px-3 py-2.5 text-sm text-seal" role="alert">{error}</p>}
    </div>
  )
}

export function Settings() {
  const { session, signOut } = useAuth()
  const [theme, setTheme] = useState<ThemeMode>(getThemeMode)
  const [vivos, setVivos] = useState<Vivos>(getVivos)
  const [params] = useSearchParams()
  const dataRef = useRef<HTMLElement>(null)
  const goalRef = useRef<HTMLElement>(null)

  useEffect(() => {
    const target = params.get('secao') === 'dados' ? dataRef.current : params.get('secao') === 'meta' ? goalRef.current : null
    target?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }, [params])

  return (
    <>
      <BackHeader title="Ajustes" />
      <section className="mt-2 flex items-center gap-3 rounded-lg bg-surface p-4">
        <span className="grid h-11 w-11 flex-none place-items-center rounded-full bg-accent text-on-accent"><Icon name="user" /></span>
        <span className="min-w-0">
          <span className="block text-[13px] text-muted">Conectado como</span>
          <span className="block truncate font-semibold">{session?.user.email}</span>
        </span>
      </section>

      <section className="mt-7">
        <SectionHead title="Perfil" />
        <ProfileSection />
      </section>

      <section className="mt-7">
        <SectionHead title="Aparência" />
        <Segmented
          value={theme}
          onChange={(m) => { applyTheme(m); setTheme(m) }}
          options={[['system', 'Automático'], ['light', 'Claro'], ['dark', 'Escuro']]}
        />
        <p className="mb-2 mt-5 text-[13px] font-semibold text-muted">Itens vivos</p>
        <Segmented
          value={vivos}
          onChange={(v) => { applyVivos(v); setVivos(v) }}
          options={[['completo', 'Completo'], ['discreto', 'Discreto'], ['desligado', 'Desligado']]}
        />
        <p className="mt-2 text-xs text-muted">
          {vivos === 'completo' ? 'Luz e poeira no papel de dia, vaga-lumes e a luminária à noite, a fita balançando, as reações aos seus gestos e, de vez em quando, uma visita: o gato da livraria, pássaros de papel, um bilhete com uma citação sua e, à noite, a coruja e a mariposa em volta da lâmpada.'
            : vivos === 'discreto' ? 'A fita balançando, as reações aos seus gestos e visitas mais raras e menores.'
            : 'Nada se mexe.'}
          {' '}Com “reduzir movimento” ligado no celular, tudo fica parado.
        </p>
      </section>

      <section className="mt-7">
        <SectionHead title="Lembrete de leitura" />
        <ReminderSection />
      </section>

      <section ref={goalRef} className="mt-7 scroll-mt-4">
        <SectionHead title="Meta" />
        <GoalStepper />
      </section>

      <section className="mt-7">
        <SectionHead title="Minhas estantes" />
        <ShelvesManager />
      </section>

      <section ref={dataRef} className="mt-7 scroll-mt-4">
        <SectionHead title="Dados" />
        <DataSection />
      </section>

      <button
        type="button"
        onClick={() => { if (window.confirm('Sair da sua conta neste aparelho?')) signOut() }}
        className="mt-8 flex h-12 w-full items-center justify-center gap-2 rounded-full border border-line font-semibold text-accent"
      >
        <Icon name="logout" /> Sair
      </button>
      <p className="mt-4 text-center text-xs text-muted">Minha Livraria · seus livros e anotações ficam guardados na sua conta</p>
    </>
  )
}
