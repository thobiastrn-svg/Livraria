import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { useData } from '../context/DataContext'
import { useToast } from '../context/ToastContext'
import { Cover } from './Cover'
import { Segmented } from './ui'
import { fmtDate } from '../lib/dates'
import { agoLabel, borrowedLoanOf, inviteUrl, openLoanOf, progressLabel, spanDays, whatsappUrl } from '../lib/loans'
import type { Book, Loan } from '../lib/types'

const btn = 'flex h-11 flex-1 items-center justify-center rounded-full px-4 text-[14.5px] font-semibold'
const primary = `${btn} bg-accent text-on-accent`
const outline = `${btn} border border-line-strong`

function Tag() {
  return <i aria-hidden="true" className="h-4 w-3 flex-none bg-gold [clip-path:polygon(0_25%,50%_0,100%_25%,100%_100%,0_100%)]" />
}

/** The share switch: whether the owner sees which page you are on. */
export function ShareSwitch({ on, onChange }: { on: boolean; onChange: (v: boolean) => void }) {
  return (
    <button type="button" role="switch" aria-checked={on} onClick={() => onChange(!on)} className="flex w-full items-center gap-3 rounded-lg border border-line bg-surface p-3 text-left">
      <span className="min-w-0 flex-1">
        <b className="block text-[14.5px]">Mostrar meu avanço</b>
        <span className="text-[13px] text-muted">Quem emprestou vê só a página em que você está</span>
      </span>
      <span className={`relative h-7 w-12 flex-none rounded-full transition-colors ${on ? 'bg-accent' : 'bg-line-strong'}`}>
        <span className={`absolute top-1 h-5 w-5 rounded-full bg-bg shadow transition-[left] ${on ? 'left-6' : 'left-1'}`} />
      </span>
    </button>
  )
}

/** Notices on the home page: invitations for you and returns waiting for your confirmation. */
export function LoanNotices() {
  const { session } = useAuth()
  const me = session?.user.id
  const { loans, loanAction } = useData()
  const toast = useToast()
  const invites = loans.filter((l) => l.status === 'convite' && l.borrower_id === me)
  const returns = loans.filter((l) => l.status === 'devolvendo' && l.owner_id === me)
  if (!invites.length && !returns.length) return null
  return (
    <section className="mt-5 grid gap-2.5" aria-label="Empréstimos">
      {invites.map((l) => (
        <div key={l.id} className="mv-new rounded-lg border border-amber/40 bg-amber-soft p-3.5">
          <p className="flex items-start gap-2.5 text-[14.5px] leading-snug">
            <Tag />
            <span><b>Convite de empréstimo</b><br />{l.owner_name} quer te emprestar <i className="font-serif">{l.book_title}</i></span>
          </p>
          <Link to={`/convite/${l.id}`} className={`${primary} mt-3`}>Ver convite</Link>
        </div>
      ))}
      {returns.map((l) => (
        <div key={l.id} className="mv-new rounded-lg border border-amber/40 bg-amber-soft p-3.5">
          <p className="flex items-start gap-2.5 text-[14.5px] leading-snug">
            <Tag />
            <span><b>{l.borrower_name} devolveu <i className="font-serif font-normal">{l.book_title}</i></b><br />O livro já está com você?</span>
          </p>
          <div className="mt-3 flex gap-2">
            <button type="button" className={outline} onClick={() => loanAction('deny_return', l.id)}>Ainda não</button>
            <button type="button" className={primary} onClick={async () => { if (await loanAction('confirm_return', l.id)) toast('Livro de volta à estante') }}>Recebi de volta</button>
          </div>
        </div>
      ))}
    </section>
  )
}

/** On a copy that came from a loan: who lent it, and the way back. */
export function BorrowedRibbon({ book }: { book: Book }) {
  const { loans, loanAction, setLoanShare } = useData()
  const toast = useToast()
  const loan = borrowedLoanOf(loans, book)
  if (!book.loan_id) return null
  const who = loan?.owner_name ?? 'um amigo'
  return (
    <section className="mt-[18px] rounded-lg border border-amber/40 bg-amber-soft p-3.5 text-[14.5px] leading-snug text-ink" aria-label="Empréstimo">
      <p className="flex items-start gap-2.5">
        <Tag />
        {!loan || loan.status === 'devolvido' ? (
          <span>Emprestado por <b>{who}</b>{loan?.returned_at ? ` · devolvido em ${fmtDate(loan.returned_at)}` : ' · devolvido'}. A sua leitura continua registrada aqui.</span>
        ) : loan.status === 'devolvendo' ? (
          <span>Você avisou que devolveu. Falta <b>{who}</b> confirmar que recebeu.</span>
        ) : (
          <span>Emprestado por <b>{who}</b>{loan.accepted_at ? ` · ${agoLabel(loan.accepted_at)}` : ''}</span>
        )}
      </p>
      {loan?.status === 'ativo' && (
        <>
          <div className="mt-3"><ShareSwitch on={loan.share_progress} onChange={(v) => setLoanShare(loan.id, v)} /></div>
          <button
            type="button"
            className={`${btn} mt-2.5 w-full bg-wood-ink text-bg`}
            onClick={async () => {
              if (!window.confirm(`Avisar ${who} que você devolveu o livro? A sua leitura, notas e citações continuam com você.`)) return
              if (await loanAction('return_loan', loan.id)) toast(`Avisamos ${who}`)
            }}
          >
            Devolvi o livro
          </button>
        </>
      )}
    </section>
  )
}

/** On your own book with an open loan: waiting for the invite, with someone (and how far), or coming back. */
export function OwnerLoanCard({ book }: { book: Book }) {
  const { session } = useAuth()
  const { loans, progress, loanAction } = useData()
  const toast = useToast()
  const loan = openLoanOf(loans, book, session?.user.id)
  if (!loan) return null
  const prog = progressLabel(progress.find((p) => p.loan_id === loan.id))
  return (
    <section className="mt-[18px] rounded-lg border border-amber/40 bg-amber-soft p-3.5 text-[14.5px] leading-snug text-ink" aria-label="Empréstimo">
      {loan.status === 'convite' ? (
        <>
          <p className="flex items-start gap-2.5"><Tag /><span>
            {loan.kind === 'email' ? <>Aguardando <b>{loan.borrower_name}</b> aceitar o empréstimo.</> : <>Convite enviado. Assim que alguém aceitar pelo link, o livro vai para a estante da pessoa.</>}
          </span></p>
          {loan.kind === 'link' && loan.token && <InviteLink loan={loan} />}
          <button type="button" className={`${outline} mt-2.5 w-full`} onClick={async () => { if (await loanAction('cancel_loan', loan.id)) toast('Convite cancelado') }}>Cancelar convite</button>
        </>
      ) : loan.status === 'devolvendo' ? (
        <>
          <p className="flex items-start gap-2.5"><Tag /><span><b>{loan.borrower_name}</b> diz que devolveu. O livro já está com você?</span></p>
          <div className="mt-3 flex gap-2">
            <button type="button" className={outline} onClick={() => loanAction('deny_return', loan.id)}>Ainda não</button>
            <button type="button" className={primary} onClick={async () => { if (await loanAction('confirm_return', loan.id)) toast('Livro de volta à estante') }}>Recebi de volta</button>
          </div>
        </>
      ) : (
        <>
          <p className="flex items-start gap-2.5"><Tag /><span>
            Com <b>{loan.borrower_name}</b>{loan.accepted_at ? ` · ${agoLabel(loan.accepted_at)}` : ''}{prog ? <> · <i className="font-serif">{prog}</i></> : ''}
          </span></p>
          <button
            type="button"
            className={`${outline} mt-3 w-full`}
            onClick={async () => { if (await loanAction('confirm_return', loan.id)) toast('Livro de volta à estante') }}
          >
            Marcar como devolvido
          </button>
        </>
      )}
    </section>
  )
}

function InviteLink({ loan }: { loan: Loan }) {
  const toast = useToast()
  const url = inviteUrl(loan.token ?? '')
  return (
    <>
      <p className="mt-3 truncate rounded-md bg-surface px-3 py-2 font-mono text-[12.5px] text-wood-ink">{url}</p>
      <div className="mt-2 flex gap-2">
        <button type="button" className={outline} onClick={async () => { try { await navigator.clipboard.writeText(url); toast('Link copiado') } catch { toast('Não foi possível copiar') } }}>Copiar link</button>
        <a href={whatsappUrl(loan)} target="_blank" rel="noreferrer" className={primary}>WhatsApp</a>
      </div>
      {loan.expires_at && <p className="mt-2 text-xs text-muted">O link vale até {fmtDate(loan.expires_at)}, para uma pessoa só.</p>}
    </>
  )
}

type How = 'email' | 'link' | 'nome'

/** Lending one of your books: find someone by e-mail, send a WhatsApp invite, or just write the name. */
export function LendPanel({ book }: { book: Book }) {
  const { session } = useAuth()
  const { loans, lend, findReader, updateBook } = useData()
  const toast = useToast()
  const [how, setHow] = useState<How>('email')
  const [email, setEmail] = useState('')
  const [found, setFound] = useState<{ id: string; name: string } | null | 'none'>(null)
  const [name, setName] = useState('')
  const [busy, setBusy] = useState(false)
  const me = session?.user.id
  const open = openLoanOf(loans, book, me)
  const past = loans.filter((l) => l.owner_book_id === book.id && l.owner_id === me && l.status === 'devolvido')

  if (book.loan_id) return null

  const run = async (fn: () => Promise<unknown>) => { setBusy(true); try { await fn() } finally { setBusy(false) } }

  return (
    <section className="mt-6" aria-label="Emprestar">
      {!open && !book.loaned_to && (
        <>
          <p className="eyebrow mb-2.5">Emprestar</p>
          <Segmented value={how} onChange={(v) => { setHow(v); setFound(null) }} options={[['email', 'Pelo e-mail'], ['link', 'WhatsApp'], ['nome', 'Só o nome']]} />
          {how === 'email' && (
            <>
              <form className="mt-3 flex gap-2" onSubmit={(e) => { e.preventDefault(); if (email.includes('@')) void run(async () => setFound((await findReader(email)) ?? 'none')) }}>
                <input className="field" type="email" inputMode="email" autoComplete="off" placeholder="E-mail de quem usa o app" aria-label="E-mail de quem vai pegar emprestado" value={email} onChange={(e) => { setEmail(e.target.value); setFound(null) }} />
                <button type="submit" disabled={busy || !email.includes('@')} className="h-[46px] flex-none rounded-full bg-accent px-4 font-semibold text-on-accent disabled:opacity-50">Procurar</button>
              </form>
              {found === 'none' && (
                <p className="mt-2.5 rounded-lg bg-surface2 px-3 py-2.5 text-sm text-muted" role="status">
                  Ninguém com esse e-mail no app, ou a pessoa preferiu não ser encontrada. Mande um convite pelo <button type="button" className="font-semibold text-accent" onClick={() => setHow('link')}>WhatsApp</button>.
                </p>
              )}
              {found && found !== 'none' && (
                <div className="mt-2.5 rounded-lg border border-line bg-surface p-3">
                  <p className="flex items-center gap-2.5">
                    <span className="grid h-9 w-9 flex-none place-items-center rounded-full bg-accent font-semibold text-on-accent">{found.name.slice(0, 1).toUpperCase()}</span>
                    <span><b className="block">{found.name}</b><span className="text-[13px] text-muted">Usa o Minha Livraria</span></span>
                  </p>
                  <button type="button" disabled={busy} className={`${primary} mt-3 w-full`} onClick={() => run(async () => {
                    if (await lend(book, { kind: 'email', id: found.id })) { toast(`Convite enviado para ${found.name}`); setEmail(''); setFound(null) }
                  })}>Emprestar para {found.name}</button>
                </div>
              )}
            </>
          )}
          {how === 'link' && (
            <>
              <p className="mt-3 text-sm text-muted">Gera um link que você manda pelo WhatsApp. Quem abrir e aceitar recebe o livro na estante dele.</p>
              <button type="button" disabled={busy} className={`${primary} mt-3 w-full`} onClick={() => run(async () => {
                const l = await lend(book, { kind: 'link' })
                if (l?.token) window.open(whatsappUrl(l), '_blank', 'noopener')
              })}>Criar convite e abrir o WhatsApp</button>
            </>
          )}
          {how === 'nome' && (
            <form className="mt-3 flex gap-2" onSubmit={(e) => { e.preventDefault(); if (name.trim()) void run(async () => { if (await lend(book, { kind: 'nome', name })) { toast(`Emprestado para ${name.trim()}`); setName('') } }) }}>
              <input className="field" placeholder="Emprestar para…" aria-label="Nome de quem pegou emprestado" value={name} onChange={(e) => setName(e.target.value)} />
              <button type="submit" disabled={busy || !name.trim()} className="h-[46px] flex-none rounded-full bg-accent px-4 font-semibold text-on-accent disabled:opacity-50">Registrar</button>
            </form>
          )}
        </>
      )}
      {!open && book.loaned_to && (
        // lent before loans were recorded: just the name on the book
        <button type="button" onClick={async () => { if (await updateBook(book.id, { loaned_to: null, loaned_at: null })) toast('Livro de volta à estante') }} className="h-12 w-full rounded-full bg-accent font-semibold text-on-accent">
          Marcar como devolvido
        </button>
      )}
      {past.length > 0 && (
        <>
          <p className="eyebrow mb-1 mt-6">Histórico de empréstimos</p>
          {past.map((l) => (
            <div key={l.id} className="flex gap-2.5 border-b border-line py-2.5 text-[14.5px]">
              <i className="mt-1.5 h-2 w-2 flex-none rounded-full bg-gold" aria-hidden="true" />
              <p>
                {l.borrower_name}{l.accepted_at && l.closed_at ? ` · ${spanDays(l.accepted_at, l.closed_at)} ${spanDays(l.accepted_at, l.closed_at) === 1 ? 'dia' : 'dias'}` : ''}
                <br /><span className="text-[13px] text-muted">{l.accepted_at ? `${fmtDate(l.accepted_at)} a ${fmtDate(l.closed_at ?? l.accepted_at)}` : ''}{l.kind === 'nome' ? ' · só anotado' : ''}</span>
              </p>
            </div>
          ))}
        </>
      )}
    </section>
  )
}

/** The cover of a loan, from what was saved with it. */
export function LoanCover({ loan, width }: { loan: { book_title: string; book_authors: string | null; book_cover: string | null }; width: number }) {
  return <Cover title={loan.book_title} authors={loan.book_authors} url={loan.book_cover} width={width} />
}
