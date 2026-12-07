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
      <label className="mb-2 block text-[13px] font-semibold text-muted" htmlFor="perfil-nome">Seu nome para os amigos</label>
      <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); void save() }}>
        <input id="perfil-nome" className="field" placeholder={fallback ? `Ex.: ${fallback}` : 'Seu nome'} value={value} onChange={(e) => setName(e.target.value)} onBlur={save} maxLength={40} />
        <button type="submit" className="h-[46px] flex-none rounded-full bg-accent px-4 font-semibold text-on-accent">Salvar</button>
      </form>
      <p className="mt-2 text-xs text-muted">Aparece quando você empresta um livro: “emprestado por {value.trim() || fallback || 'você'}”.</p>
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

  const incomplete = books.filter((b) => !b.cover_url || !b.synopsis)

  const completeAll = async () => {
    setError(null)
    setResult(null)
    const list = [...incomplete]
    setPhase({ label: 'Buscando capas e sinopses', done: 0, total: list.length })
    try {
      const n = await enrichBooks(list, (done) => setPhase({ label: 'Buscando capas e sinopses', done, total: list.length }))
      const missing = list.length - n
      setResult(`${n} ${n === 1 ? 'livro completado' : 'livros completados'}.` + (missing ? ` ${missing} ${missing === 1 ? 'não foi encontrado' : 'não foram encontrados'} com segurança; complete em Editar.` : ''))
    } catch (err) {
      setError(
        err instanceof Error && err.name === 'RateLimitError'
          ? 'A Google Books pediu uma pausa. Espere um minuto e toque de novo: o app continua de onde parou.'
          : 'A busca parou no meio. Toque de novo para continuar.',
      )
    } finally {
      setPhase(null)
    }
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
      <button type="button" onClick={completeAll} disabled={!!phase || !incomplete.length} className="flex min-h-12 items-center gap-3 rounded-lg bg-accent px-4 py-2 text-left font-semibold text-on-accent disabled:opacity-40">
        <Icon name="search" />
        <span>
          Completar dados dos livros
          <span className="block text-[13px] font-normal opacity-85">
            {incomplete.length ? `${incomplete.length} sem capa ou sinopse · busca na Google Books e Open Library` : 'Todos os livros estão completos'}
          </span>
        </span>
      </button>
      <Link to="/completar" className="flex h-12 items-center gap-3 rounded-full bg-surface2 px-4 font-semibold">
        <Icon name="case" /> Completar a estante: páginas, datas e capas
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

  useEffect(() => {
    if (params.get('secao') === 'dados') dataRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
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
        <SectionHead title="Perfil e empréstimos" />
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
          {vivos === 'completo' ? 'Luz e poeira no papel de dia, vaga-lumes à noite, a fita balançando, as reações aos seus gestos e, de vez em quando, uma visita: o gato da livraria, pássaros de papel, uma pena, um bilhete com uma citação sua.'
            : vivos === 'discreto' ? 'A fita balançando, as reações aos seus gestos e visitas mais raras e menores.'
            : 'Nada se mexe.'}
          {' '}Com “reduzir movimento” ligado no celular, tudo fica parado.
        </p>
      </section>

      <section className="mt-7">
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
      <p className="mt-4 text-center text-xs text-muted">Minha Livraria · seus dados ficam na sua conta do Supabase</p>
    </>
  )
}
