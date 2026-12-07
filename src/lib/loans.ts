import { appUrl } from './supabase'
import { OPEN_LOAN, type Book, type Loan, type LoanProgress } from './types'

/** "há 3 dias", "há 2 sem.", "há 1 mês" since a date. */
export function agoLabel(date: string) {
  const days = Math.max(0, Math.round((Date.now() - new Date(`${date.slice(0, 10)}T12:00:00`).getTime()) / 86400000))
  if (days === 0) return 'desde hoje'
  if (days === 1) return 'desde ontem'
  if (days < 14) return `há ${days} dias`
  if (days < 60) return `há ${Math.round(days / 7)} sem.`
  const m = Math.round(days / 30)
  return m < 12 ? `há ${m} ${m === 1 ? 'mês' : 'meses'}` : `há ${Math.floor(days / 365)} ${days < 730 ? 'ano' : 'anos'}`
}

/** Days between two moments, at least 1. */
export function spanDays(from: string, to: string) {
  return Math.max(1, Math.round((new Date(to).getTime() - new Date(from).getTime()) / 86400000))
}

/** The open loan of one of your books (invitation, lent or being returned). */
export function openLoanOf(loans: Loan[], book: Book, me: string | undefined) {
  return loans.find((l) => l.owner_book_id === book.id && l.owner_id === me && OPEN_LOAN.includes(l.status))
}

/** The loan a copy in your account came from. */
export function borrowedLoanOf(loans: Loan[], book: Book) {
  return book.loan_id ? loans.find((l) => l.id === book.loan_id) : undefined
}

/** "p. 120 de 336" or "terminou de ler", when the borrower shares it. */
export function progressLabel(p: LoanProgress | undefined) {
  if (!p) return null
  if (p.status === 'lido') return 'terminou de ler'
  if (p.status === 'abandonado') return 'parou de ler'
  if (!p.current_page) return 'ainda não começou'
  return p.pages ? `p. ${p.current_page} de ${p.pages}` : `p. ${p.current_page}`
}

export const inviteUrl = (token: string) => `${appUrl()}#/convite/${token}`

export function whatsappUrl(loan: Loan) {
  const text = `Te emprestei "${loan.book_title}"! Abre aqui pra ele aparecer na tua estante do Minha Livraria: ${inviteUrl(loan.token ?? '')}`
  return `https://wa.me/?text=${encodeURIComponent(text)}`
}
