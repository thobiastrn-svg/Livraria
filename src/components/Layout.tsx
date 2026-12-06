import { Link, NavLink, Outlet, useLocation } from 'react-router-dom'
import { Icon, type IconName } from './Icon'
import { Celebrations } from './Celebrations'
import { Ambient } from './Ambient'
import { Aparicoes } from './Aparicoes'
import { useData } from '../context/DataContext'
import { useAuth } from '../context/AuthContext'

const TABS: { to: string; label: string; icon: IconName; match: (p: string) => boolean }[] = [
  { to: '/', label: 'Início', icon: 'home', match: (p) => p === '/' },
  { to: '/estante', label: 'Estante', icon: 'shelf', match: (p) => p.startsWith('/estante') || p.startsWith('/livro') },
  { to: '/notas', label: 'Notas', icon: 'note', match: (p) => p.startsWith('/notas') },
  { to: '/numeros', label: 'Números', icon: 'chart', match: (p) => p.startsWith('/numeros') },
]

function Brand() {
  return (
    <Link to="/" className="flex items-center gap-2.5 px-2.5 pb-6 pt-2">
      <img src="icon.svg" alt="" className="h-[36px] w-[36px] rounded-[8px]" />
      <span className="leading-[1.05]">
        <span className="block font-serif text-[19px]">Minha <i className="text-accent">Livraria</i></span>
        <span className="block text-[10px] font-medium uppercase tracking-[.16em] text-muted">Ex libris</span>
      </span>
    </Link>
  )
}

/** Desktop: fixed sidebar. */
function Sidebar({ pathname }: { pathname: string }) {
  const { session } = useAuth()
  const email = session?.user.email ?? ''
  return (
    <aside className="fixed inset-y-0 left-0 z-40 hidden w-[248px] flex-col border-r border-line bg-[var(--surface)] px-3.5 py-5 lg:flex">
      <Brand />
      <Link
        to="/adicionar"
        className="mb-4 flex h-11 items-center justify-center gap-2 rounded-full bg-accent font-semibold text-on-accent transition-colors hover:bg-accent-600"
      >
        <Icon name="plus" size={18} /> Adicionar livro
      </Link>
      <nav aria-label="Navegação principal" className="flex flex-col gap-0.5">
        {[...TABS, { to: '/ajustes', label: 'Ajustes', icon: 'user' as IconName, match: (p: string) => p.startsWith('/ajustes') }].map((t) => {
          const on = t.match(pathname)
          return (
            <NavLink
              key={t.to}
              to={t.to}
              className={`flex items-center gap-3 rounded-full px-3.5 py-2.5 text-sm transition-colors ${on ? 'bg-accent-soft font-semibold text-accent' : 'font-medium text-muted hover:bg-surface2 hover:text-ink'}`}
            >
              <Icon name={t.icon} size={18} />
              {t.label}
            </NavLink>
          )
        })}
      </nav>
      <Link to="/ajustes" className="mt-auto flex items-center gap-2.5 border-t border-line pt-4">
        <span className="grid h-8 w-8 flex-none place-items-center rounded-full bg-accent text-xs font-bold uppercase text-on-accent">
          {email.slice(0, 2)}
        </span>
        <span className="min-w-0">
          <span className="block truncate text-[13px] font-semibold">{email}</span>
          <span className="block text-xs text-faint">Minha conta</span>
        </span>
      </Link>
    </aside>
  )
}

export function Layout() {
  const { pathname } = useLocation()
  const { loadError, reload } = useData()
  const tab = (t: (typeof TABS)[number]) => {
    const on = t.match(pathname)
    return (
      <NavLink
        key={t.to}
        to={t.to}
        className={`flex min-h-[52px] flex-col items-center justify-start gap-[3px] pt-0.5 text-[11px] ${on ? 'font-semibold text-accent' : 'font-medium text-muted'}`}
      >
        <Icon name={t.icon} size={22} />
        <span>{t.label}</span>
      </NavLink>
    )
  }
  return (
    <>
      <Ambient />
      <Sidebar pathname={pathname} />
      <div className="lg:pl-[248px]">
        <main className="mx-auto max-w-2xl px-6 pb-[120px] lg:max-w-4xl lg:px-10 lg:pb-16 lg:pt-6">
          {loadError && pathname !== '/' && (
            <div className="safe-top mt-3 rounded-lg bg-seal-soft p-4 text-sm text-seal" role="alert">
              <p>{loadError}</p>
              <button type="button" onClick={() => reload()} className="mt-2 font-semibold underline">Tentar de novo</button>
            </div>
          )}
          <Outlet />
          <Celebrations />
        </main>
      </div>
      <Aparicoes />
      <nav
        aria-label="Navegação principal"
        className="safe-bottom fixed inset-x-0 bottom-0 z-40 border-t border-line bg-surface/95 backdrop-blur-md lg:hidden"
      >
        <div className="mx-auto grid max-w-2xl grid-cols-5 items-start px-1 pt-2.5">
          {tab(TABS[0])}
          {tab(TABS[1])}
          <NavLink to="/adicionar" aria-label="Adicionar livro" className="grid place-items-center">
            <span className="-mt-[26px] grid h-14 w-14 place-items-center rounded-full bg-accent text-on-accent shadow-[0_0_0_5px_var(--bg)]">
              <Icon name="plus" size={24} />
            </span>
          </NavLink>
          {tab(TABS[2])}
          {tab(TABS[3])}
        </div>
      </nav>
    </>
  )
}
