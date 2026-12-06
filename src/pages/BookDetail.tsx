import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useData } from '../context/DataContext'
import { useToast } from '../context/ToastContext'
import { Cover } from '../components/Cover'
import { Icon } from '../components/Icon'
import { NoteItem } from '../components/NoteItem'
import { Empty, IconButton, SectionHead } from '../components/ui'
import { daysBetween, fmtDate, today } from '../lib/dates'
import { FORMAT_LABEL, STATUS_LABEL } from '../lib/types'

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
  const [loanName, setLoanName] = useState('')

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
          <p className="h-[30px] font-serif text-[20px] leading-[30px] tracking-[1px] text-gold" aria-label={book.rating ? `Nota ${book.rating} de 5` : 'Sem nota'}>
            {book.rating ? '★'.repeat(book.rating) + '☆'.repeat(5 - book.rating) : '☆☆☆☆☆'}
          </p>
          <p className="text-xs text-muted">sua nota</p>
        </div>
      </div>

      {book.status === 'lendo' && (
        <Link
          to={`/livro/${book.id}/editar?foco=progresso`}
          className="mt-[18px] flex h-12 w-full items-center justify-center gap-2 rounded-full bg-accent text-[15px] font-semibold text-on-accent"
        >
          <Icon name="bookmark" size={18} />
          Marcar página de hoje
        </Link>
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
          <p className="font-serif text-[15px] italic text-muted">Este livro ainda não tem sinopse.</p>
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

      <div className="mt-8 flex gap-5 border-b border-line" role="tablist">
        {([['nota', `Anotações ${plain.length}`], ['citacao', `Citações ${quotes.length}`], ['info', 'Detalhes']] as [Tab, string][]).map(([k, label]) => (
          <button
            key={k}
            type="button"
            role="tab"
            aria-selected={tab === k}
            onClick={() => setTab(k)}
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
              ['Início da leitura', book.start_date ? fmtDate(book.start_date) : '—'],
              ['Término', book.end_date ? fmtDate(book.end_date) : '—'],
              ...(days > 0 ? [['Tempo de leitura', `${days} ${days === 1 ? 'dia' : 'dias'}${book.pages ? ` · ~${Math.round(book.pages / days)} p./dia` : ''}`] as [string, string]] : []),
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

        </>
      ) : (
        <>
          {list.length ? (
            <div className="mt-1">
              {list.map((n) => <NoteItem key={n.id} note={n} />)}
            </div>
          ) : (
            <Empty>{tab === 'citacao' ? 'Nenhuma citação ainda. Adicione em Editar.' : 'Nenhuma anotação ainda. Adicione em Editar.'}</Empty>
          )}
        </>
      )}

      <Link to={`/livro/${book.id}/editar`} className="mt-10 flex h-12 items-center justify-center gap-2 rounded-full border border-line-strong font-semibold">
        <Icon name="edit" size={18} /> Editar livro, leitura e anotações
      </Link>
    </>
  )
}
