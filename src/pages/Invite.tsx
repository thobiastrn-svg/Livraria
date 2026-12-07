import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { useData } from '../context/DataContext'
import { useToast } from '../context/ToastContext'
import { LoanCover, ShareSwitch } from '../components/Loans'
import { BackHeader, Empty, Skeleton } from '../components/ui'
import { STATUS_LABEL, type LoanInvite } from '../lib/types'

const key = (s: string | null | undefined) => (s ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]/g, '')

/**
 * An invitation to borrow a book: opened from the home notice (by the loan id) or from a WhatsApp link (by the token).
 * Accepting puts a copy of the book on your shelf.
 */
export function Invite() {
  const { key: param = '' } = useParams()
  const navigate = useNavigate()
  const toast = useToast()
  const { session } = useAuth()
  const { books, loans, loading, loanInvite, acceptLoan, loanAction } = useData()
  const [invite, setInvite] = useState<LoanInvite | null | undefined>(undefined)
  const [share, setShare] = useState(true)
  const [busy, setBusy] = useState(false)
  const me = session?.user.id

  // an invitation by e-mail is already in your loans; a link is looked up by its token
  const known = loans.find((l) => l.id === param)
  useEffect(() => {
    if (known) {
      setInvite({
        id: known.id, owner_name: known.owner_name, book_title: known.book_title, book_authors: known.book_authors, book_cover: known.book_cover,
        pages: null, status: known.status, expired: false, own: known.owner_id === me, accepted_by_me: known.borrower_id === me && known.status !== 'convite',
        borrower_book_id: known.borrower_id === me ? known.borrower_book_id : null,
      })
      return
    }
    if (loading) return
    let alive = true
    void loanInvite(param).then((i) => { if (alive) setInvite(i) })
    return () => { alive = false }
  }, [param, known, loading, loanInvite, me])

  const accept = async () => {
    if (!invite) return
    setBusy(true)
    const id = await acceptLoan(invite.id, share)
    setBusy(false)
    if (id) {
      toast(already ? `Empréstimo ligado ao seu ${invite.book_title}` : `${invite.book_title} está na sua estante`)
      navigate(`/livro/${id}`, { replace: true })
    }
  }

  const decline = async () => {
    if (!invite || !window.confirm('Recusar este empréstimo?')) return
    setBusy(true)
    if (await loanAction('decline_loan', invite.id)) { toast('Convite recusado'); navigate('/', { replace: true }) }
    setBusy(false)
  }

  // the same book already on your shelf: the loan joins it (the database checks the ISBN too)
  const already = invite ? books.find((b) => !b.loan_id && key(b.title) === key(invite.book_title)
    && (!key(b.authors) || !key(invite.book_authors) || key(b.authors?.split(',')[0]) === key(invite.book_authors?.split(',')[0]))) : undefined

  if (invite === undefined) return <><BackHeader /><Skeleton variant="book" /></>
  if (!invite) return <><BackHeader /><Empty>Este convite não existe. Confira o link com quem te mandou.</Empty></>

  let closed: string | null = null
  if (invite.own) closed = 'Este convite é seu. Mande o link para quem vai pegar o livro emprestado.'
  else if (invite.accepted_by_me) closed = 'Você já aceitou este empréstimo.'
  else if (invite.status !== 'convite') closed = invite.status === 'cancelado' ? 'Quem emprestou cancelou este convite.' : 'Este convite não está mais aberto.'
  else if (invite.expired) closed = 'Este convite expirou. Peça um novo link para quem te emprestou.'

  return (
    <>
      <BackHeader title="Convite" />
      <section className="exlibris mt-4 px-5 pb-5 pt-7 text-center">
        <span className="inline-block"><LoanCover loan={invite} width={110} /></span>
        <h1 className="mt-4 font-serif text-[24px] font-normal leading-tight">
          {closed ? invite.book_title : 'Você recebeu um livro emprestado'}
        </h1>
        <p className="mt-1.5 text-[14.5px] text-muted">
          {!closed && <><b className="text-ink">{invite.book_title}</b>{invite.book_authors ? `, de ${invite.book_authors}` : ''}<br /></>}
          emprestado por <b className="text-ink">{invite.owner_name ?? 'um amigo'}</b>
        </p>
        {closed ? (
          <>
            <p className="mt-5 rounded-lg bg-surface2 px-3 py-2.5 text-sm">{closed}</p>
            {invite.accepted_by_me && invite.borrower_book_id
              ? <Link to={`/livro/${invite.borrower_book_id}`} className="mt-4 flex h-12 items-center justify-center rounded-full bg-accent font-semibold text-on-accent">Abrir o livro</Link>
              : <Link to="/" className="mt-4 flex h-12 items-center justify-center rounded-full border border-line-strong font-semibold">Ir para o início</Link>}
          </>
        ) : (
          <>
            {already ? (
              <p className="mt-4 rounded-lg bg-surface2 px-3 py-2.5 text-left text-[13.5px] leading-relaxed">
                Você já tem este livro na estante, em <b>{STATUS_LABEL[already.status]}</b>. O empréstimo vai para ele: o seu avanço, as suas notas e as suas citações continuam como estão.
              </p>
            ) : (
              <p className="mt-4 text-left text-[13.5px] leading-relaxed text-muted">
                O livro entra na sua estante com capa, sinopse e páginas. O avanço, as notas e as citações são seus e continuam com você depois de devolver.
              </p>
            )}
            <div className="mt-4"><ShareSwitch on={share} onChange={setShare} /></div>
            <div className="mt-3 flex gap-2">
              <button type="button" disabled={busy} onClick={decline} className="flex h-12 flex-1 items-center justify-center rounded-full border border-line-strong font-semibold">Recusar</button>
              <button type="button" disabled={busy} onClick={accept} className="flex h-12 flex-1 items-center justify-center rounded-full bg-accent font-semibold text-on-accent">Aceitar</button>
            </div>
          </>
        )}
      </section>
    </>
  )
}
