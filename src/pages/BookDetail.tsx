import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useData } from '../context/DataContext'
import { useToast } from '../context/ToastContext'
import { Cover } from '../components/Cover'
import { Icon } from '../components/Icon'
import { NoteItem } from '../components/NoteItem'
import { Chip, Empty, IconButton, ProgressBar, SectionHead, Segmented } from '../components/ui'
import { daysBetween, fmtDate, today } from '../lib/dates'
import { pct } from '../lib/stats'
import { FORMAT_LABEL, STATUS_LABEL, STATUS_ORDER, type Note, type NoteKind } from '../lib/types'

type Tab = 'nota' | 'citacao' | 'info'

export function BookDetail() {
  const { id } = useParams()
  const navigate = useNavigate()
  const toast = useToast()
  const data = useData()
  const { books, notes, shelves, links, loading } = data
  const book = books.find((b) => b.id === id)
  const [tab, setTab] = useState<Tab>('nota')
  const [openSyn, setOpenSyn] = useState(false)
  const [draft, setDraft] = useState('')
  const [draftPage, setDraftPage] = useState('')
  const [editing, setEditing] = useState<Note | null>(null)
  const [loanName, setLoanName] = useState('')
  const [pageInput, setPageInput] = useState<string | null>(null)
  const [findingSyn, setFindingSyn] = useState(false)
  const [showProgress, setShowProgress] = useState(false)

  if (!book) {
    return (
      <div className="safe-top">
        <IconButton icon="back" label="Voltar" onClick={() => navigate('/estante')} />
        <Empty>{loading ? 'Carregando…' : 'Este livro não está mais na sua estante.'}</Empty>
      </div>
    )
  }

  const bookNotes = notes.filter((n) => n.book_id === book.id)
  const plain = bookNotes.filter((n) => n.kind === 'nota')
  const quotes = bookNotes.filter((n) => n.kind === 'citacao')
  const bookShelfIds = new Set(links.filter((l) => l.book_id === book.id).map((l) => l.shelf_id))
  const days = book.start_date && book.end_date && book.end_date >= book.start_date ? daysBetween(book.start_date, book.end_date) : 0

  const step = async (delta: number) => data.setProgress(book, book.current_page + delta)

  const commitPage = async () => {
    if (pageInput == null) return
    const v = parseInt(pageInput, 10)
    setPageInput(null)
    if (Number.isFinite(v)) await data.setProgress(book, v)
  }

  const saveNote = async () => {
    const text = draft.trim()
    if (!text) return toast('Escreva algo antes de salvar.')
    const page = draftPage === '' ? null : parseInt(draftPage, 10) || null
    const ok = editing
      ? await data.updateNote(editing.id, text, page)
      : await data.addNote(book.id, tab as NoteKind, text, page)
    if (ok) {
      toast(editing ? 'Alterações salvas' : tab === 'citacao' ? 'Citação salva' : 'Anotação salva')
      setDraft('')
      setDraftPage('')
      setEditing(null)
    }
  }

  const startEdit = (n: Note) => {
    setEditing(n)
    setDraft(n.content)
    setDraftPage(n.page != null ? String(n.page) : '')
  }

  const removeNote = async (n: Note) => {
    if (!window.confirm(n.kind === 'citacao' ? 'Excluir esta citação?' : 'Excluir esta anotação?')) return
    await data.deleteNote(n.id)
    if (editing?.id === n.id) { setEditing(null); setDraft(''); setDraftPage('') }
  }

  const removeBook = async () => {
    if (!window.confirm(`Excluir "${book.title}" e todas as anotações dele? Isso não pode ser desfeito.`)) return
    if (await data.deleteBook(book.id)) {
      toast('Livro excluído')
      navigate('/estante', { replace: true })
    }
  }

  const lend = async () => {
    const name = loanName.trim()
    if (!name) return toast('Digite para quem você emprestou.')
    if (await data.updateBook(book.id, { loaned_to: name, loaned_at: today() })) {
      setLoanName('')
      toast(`Emprestado para ${name}`)
    }
  }

  const list = tab === 'citacao' ? quotes : plain
  const meta = [book.authors, book.publisher, book.published_year].filter(Boolean).join(' · ')
  const shelfNames = shelves.filter((s) => bookShelfIds.has(s.id)).map((s) => s.name)
  const short = (d: string) => fmtDate(d).replace(` ${new Date().getFullYear()}`, '')
  const statusSub =
    book.status === 'lendo' ? (book.start_date ? `desde ${short(book.start_date)}` : 'agora')
    : book.status === 'lido' ? (book.end_date ? `em ${short(book.end_date)}` : 'concluído')
    : book.status === 'quero_ler' ? 'na fila' : 'pausado'

  return (
    <>
      <div className="safe-top -mx-6 grid justify-items-center gap-4 bg-surface2 px-5 pb-[26px] lg:mx-0 lg:rounded-lg">
        <div className="flex w-full justify-between">
          <button type="button" aria-label="Voltar" onClick={() => (window.history.length > 1 ? navigate(-1) : navigate('/estante'))} className="grid h-11 w-11 place-items-center rounded-full bg-bg text-ink">
            <Icon name="back" size={20} />
          </button>
          <Link to={`/livro/${book.id}/editar`} className="flex h-11 items-center rounded-full bg-bg px-4 text-sm font-semibold">Editar</Link>
        </div>
        <span className="relative">
          <Cover title={book.title} authors={book.authors} url={book.cover_url} spine={book.spine_color} width={132} className="shadow-[0_14px_28px_rgba(60,40,20,.3)]" />
          {book.status === 'lendo' && <i className="bookmark" />}
        </span>
        <div className="text-center">
          <h1 className="font-serif text-[26px] font-normal leading-[1.15]">{book.title}</h1>
          {meta && <p className="mt-1 text-sm text-muted">{meta}</p>}
        </div>
      </div>

      <div className="mt-5 grid grid-cols-3 border-y border-line py-3 text-center">
        <div>
          <p className="font-serif text-[20px]">{book.pages ? `p. ${book.current_page}` : '—'}</p>
          <p className="text-xs text-muted">{book.pages ? `de ${book.pages}` : 'sem nº de páginas'}</p>
        </div>
        <div className="border-x border-line">
          <p className={`font-serif text-[20px] ${book.status === 'lendo' ? 'text-accent' : ''}`}>{STATUS_LABEL[book.status]}</p>
          <p className="text-xs text-muted">{statusSub}</p>
        </div>
        <div>
          <div role="radiogroup" aria-label="Sua nota" className="flex justify-center">
            {[1, 2, 3, 4, 5].map((i) => (
              <button
                key={i}
                type="button"
                role="radio"
                aria-checked={i === (book.rating ?? 0)}
                aria-label={`${i} ${i > 1 ? 'estrelas' : 'estrela'}`}
                onClick={() => data.updateBook(book.id, { rating: i === book.rating ? null : i })}
                className="h-[30px] w-[19px] font-serif text-[20px] leading-none text-gold"
              >
                {i <= (book.rating ?? 0) ? '★' : '☆'}
              </button>
            ))}
          </div>
          <p className="text-xs text-muted">sua nota</p>
        </div>
      </div>

      {book.status !== 'lido' && (
        <button
          type="button"
          onClick={async () => {
            if (book.status === 'quero_ler') {
              await data.changeStatus(book, 'lendo')
              setShowProgress(true)
            } else setShowProgress((v) => !v)
          }}
          aria-expanded={showProgress}
          className="mt-[18px] flex h-12 w-full items-center justify-center gap-2 rounded-full bg-accent text-[15px] font-semibold text-on-accent"
        >
          <Icon name="bookmark" size={18} />
          {book.status === 'quero_ler' ? 'Começar a ler' : 'Marcar página de hoje'}
        </button>
      )}

      {showProgress && book.status !== 'quero_ler' && (
        <div className="mt-3 rounded-lg bg-surface p-4">
          {book.pages ? (
            <>
              <div className="flex justify-between text-sm">
                <span className="text-muted">Progresso</span>
                <b>{pct(book)}%</b>
              </div>
              <ProgressBar value={pct(book)} className="my-3 h-1.5" />
              <div className="flex items-center gap-2">
                <button type="button" onClick={() => step(-10)} className="h-11 w-12 flex-none rounded-full border border-line bg-bg font-semibold" aria-label="Voltar 10 páginas">−10</button>
                <label className="flex flex-1 items-center justify-center gap-1.5 whitespace-nowrap text-sm text-muted">
                  Página
                  <input
                    type="number"
                    inputMode="numeric"
                    min={0}
                    max={book.pages}
                    value={pageInput ?? String(book.current_page)}
                    onChange={(e) => setPageInput(e.target.value)}
                    onBlur={commitPage}
                    onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur() }}
                    className="h-11 w-16 rounded-lg border border-line bg-bg text-center font-serif text-[17px] text-ink"
                  />
                  de {book.pages}
                </label>
                <button type="button" onClick={() => step(10)} className="h-11 w-12 flex-none rounded-full border border-line bg-bg font-semibold" aria-label="Avançar 10 páginas">+10</button>
              </div>
            </>
          ) : (
            <p className="text-sm text-muted">
              Informe o total de páginas em <Link className="font-semibold text-accent" to={`/livro/${book.id}/editar`}>Editar</Link> para acompanhar o progresso.
            </p>
          )}
        </div>
      )}

      <section className="mt-[18px]">
        <SectionHead title="Sinopse" size={20} />
        {book.synopsis ? (
          <>
            <p className={`dropcap dropcap-lg whitespace-pre-line font-serif text-[15px] leading-[1.55] ${openSyn ? '' : 'line-clamp-4'}`}>{book.synopsis}</p>
            <button type="button" onClick={() => setOpenSyn(!openSyn)} className="py-1.5 text-sm font-semibold text-accent">
              {openSyn ? 'Ler menos' : 'Ler mais'}
            </button>
          </>
        ) : (
          <div className="rounded-lg bg-surface p-4">
            <p className="font-serif text-[15px] italic text-muted">Este livro ainda não tem sinopse.</p>
            <div className="mt-3 flex flex-wrap gap-2">
              <button
                type="button"
                disabled={findingSyn}
                onClick={async () => {
                  setFindingSyn(true)
                  try {
                    const n = await data.enrichBooks([book], () => {})
                    toast(n ? 'Dados do livro atualizados' : 'Não encontrei a sinopse deste livro. Você pode escrever uma em Editar.')
                  } catch {
                    toast('A busca está indisponível agora. Tente de novo em alguns minutos.')
                  } finally {
                    setFindingSyn(false)
                  }
                }}
                className="inline-flex h-10 items-center gap-2 rounded-full bg-accent px-3.5 text-sm font-semibold text-on-accent disabled:opacity-60"
              >
                <Icon name="search" size={16} /> {findingSyn ? 'Buscando…' : 'Buscar sinopse'}
              </button>
              <Link to={`/livro/${book.id}/editar`} className="inline-flex h-10 items-center gap-2 rounded-full border border-line-strong px-3.5 text-sm font-semibold">
                <Icon name="edit" size={16} /> Escrever
              </Link>
            </div>
          </div>
        )}
      </section>

      {(book.categories.length > 0 || shelfNames.length > 0) && (
        <div className="mt-[18px] flex flex-wrap gap-2">
          {book.categories.map((c) => (
            <span key={c} className="inline-flex h-[30px] items-center rounded-full bg-surface2 px-3 text-[13px]">{c}</span>
          ))}
          {shelfNames.map((n) => (
            <span key={n} className="inline-flex h-[30px] items-center rounded-full border border-dashed border-gold px-3 text-[13px] text-wood-ink">Prateleira: {n}</span>
          ))}
        </div>
      )}

      <section className="mt-8">
        <SectionHead title="Leitura" size={20} />
        <Segmented
          value={book.status}
          onChange={(s) => data.changeStatus(book, s)}
          options={STATUS_ORDER.map((s) => [s, STATUS_LABEL[s]])}
        />
        <div className="mt-3 grid grid-cols-2 gap-2.5">
          <label className="grid gap-1 text-[13px] font-medium text-muted">
            Início
            <input className="field" type="date" value={book.start_date ?? ''} onChange={(e) => data.updateBook(book.id, { start_date: e.target.value || null })} />
          </label>
          <label className="grid gap-1 text-[13px] font-medium text-muted">
            Término
            <input className="field" type="date" value={book.end_date ?? ''} onChange={(e) => data.updateBook(book.id, { end_date: e.target.value || null })} />
          </label>
        </div>
        <p className="mt-2 text-[13px] text-muted">
          {FORMAT_LABEL[book.format]}
          {days > 0 && ` · lido em ${days} ${days === 1 ? 'dia' : 'dias'}${book.pages ? `, cerca de ${Math.round(book.pages / days)} páginas por dia` : ''}`}
        </p>
      </section>

      <div className="mt-8 flex gap-5 border-b border-line" role="tablist">
        {([['nota', `Anotações ${plain.length}`], ['citacao', `Citações ${quotes.length}`], ['info', 'Detalhes']] as [Tab, string][]).map(([k, label]) => (
          <button
            key={k}
            type="button"
            role="tab"
            aria-selected={tab === k}
            onClick={() => { setTab(k); setEditing(null); setDraft(''); setDraftPage('') }}
            className={`-mb-px border-b-2 py-2.5 text-[15px] font-semibold ${tab === k ? 'border-seal text-ink' : 'border-transparent text-muted'}`}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === 'info' ? (
        <>
          <dl className="mt-2">
            {([
              ['Formato', FORMAT_LABEL[book.format]],
              ['Páginas', book.pages ?? '—'],
              ['ISBN', book.isbn || '—'],
              ['Editora', [book.publisher, book.published_year].filter(Boolean).join(', ') || '—'],
              ['Onde comprei', book.purchase_place || '—'],
              ['Adicionado em', fmtDate(book.created_at)],
              ['Emprestado para', book.loaned_to ? `${book.loaned_to}${book.loaned_at ? ` desde ${fmtDate(book.loaned_at)}` : ''}` : 'Ninguém'],
            ] as [string, string | number][]).map(([k, v]) => (
              <div key={k} className="flex justify-between gap-3 border-b border-line py-3 text-[15px]">
                <dt className="text-muted">{k}</dt>
                <dd className="text-right font-medium">{v}</dd>
              </div>
            ))}
          </dl>
          {book.loaned_to ? (
            <button
              type="button"
              onClick={async () => { if (await data.updateBook(book.id, { loaned_to: null, loaned_at: null })) toast('Livro de volta à estante') }}
              className="mt-4 h-12 w-full rounded-full bg-accent font-semibold text-on-accent"
            >
              Marcar como devolvido
            </button>
          ) : (
            <div className="mt-4 flex gap-2">
              <input className="field" placeholder="Emprestar para…" aria-label="Nome de quem pegou emprestado" value={loanName} onChange={(e) => setLoanName(e.target.value)} />
              <button type="button" onClick={lend} className="h-[46px] flex-none rounded-full bg-accent px-4 font-semibold text-on-accent">Registrar</button>
            </div>
          )}

          {shelves.length > 0 && (
            <>
              <p className="mt-6 text-[13px] font-medium text-muted">Estantes personalizadas</p>
              <div className="mt-2 flex flex-wrap gap-2">
                {shelves.map((s) => (
                  <Chip key={s.id} subtle on={bookShelfIds.has(s.id)} onClick={() => data.toggleShelf(book.id, s.id)}>{s.name}</Chip>
                ))}
              </div>
            </>
          )}

          <div className="mt-8 grid gap-2">
            <Link to={`/livro/${book.id}/editar`} className="flex h-12 items-center justify-center gap-2 rounded-full border border-line-strong font-semibold">
              <Icon name="edit" size={18} /> Editar informações
            </Link>
            <button type="button" onClick={removeBook} className="flex h-12 items-center justify-center gap-2 rounded-full font-semibold text-seal">
              <Icon name="trash" size={18} /> Excluir livro
            </button>
          </div>
        </>
      ) : (
        <>
          <div className="mt-3.5 rounded-lg bg-surface p-3">
            <textarea
              rows={3}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              aria-label={tab === 'citacao' ? 'Texto da citação' : 'Texto da anotação'}
              placeholder={tab === 'citacao' ? 'Copie o trecho que marcou você' : 'O que você pensou nesta parte?'}
              className={`w-full resize-none bg-transparent outline-none placeholder:text-muted ${tab === 'citacao' ? 'font-serif text-[17px] italic' : ''}`}
            />
            <div className="flex items-center justify-between gap-2">
              <label className="flex items-center gap-1.5 text-[13px] text-muted">
                Página
                <input
                  type="number"
                  inputMode="numeric"
                  value={draftPage}
                  placeholder={book.current_page ? String(book.current_page) : ''}
                  onChange={(e) => setDraftPage(e.target.value)}
                  className="h-9 w-16 rounded-lg border border-line bg-bg text-center text-ink"
                />
              </label>
              <div className="flex gap-2">
                {editing && (
                  <button type="button" onClick={() => { setEditing(null); setDraft(''); setDraftPage('') }} className="h-11 rounded-lg px-3 font-semibold text-muted">
                    Cancelar
                  </button>
                )}
                <button type="button" onClick={saveNote} className="h-11 rounded-full bg-accent px-5 font-semibold text-on-accent">
                  {editing ? 'Salvar alteração' : 'Salvar'}
                </button>
              </div>
            </div>
          </div>
          {list.length ? (
            <div className="mt-1">
              {list.map((n) => <NoteItem key={n.id} note={n} onEdit={() => startEdit(n)} onDelete={() => removeNote(n)} />)}
            </div>
          ) : (
            <Empty>{tab === 'citacao' ? 'Nenhuma citação ainda.' : 'Nenhuma anotação ainda.'}</Empty>
          )}
        </>
      )}
    </>
  )
}
