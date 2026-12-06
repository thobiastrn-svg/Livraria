import { NavLink, Outlet, useLocation } from 'react-router-dom'
import { Icon, type IconName } from './Icon'
import { useData } from '../context/DataContext'

const TABS: { to: string; label: string; icon: IconName; match: (p: string) => boolean }[] = [
  { to: '/', label: 'Início', icon: 'home', match: (p) => p === '/' || p.startsWith('/ajustes') },
  { to: '/estante', label: 'Estante', icon: 'shelf', match: (p) => p.startsWith('/estante') || p.startsWith('/livro') },
  { to: '/notas', label: 'Notas', icon: 'note', match: (p) => p.startsWith('/notas') },
  { to: '/numeros', label: 'Números', icon: 'chart', match: (p) => p.startsWith('/numeros') },
]

export function Layout() {
  const { pathname } = useLocation()
  const { loadError, reload } = useData()
  const tab = (t: (typeof TABS)[number]) => (
    <NavLink
      key={t.to}
      to={t.to}
      className={`flex min-h-[50px] flex-col items-center justify-center gap-0.5 text-[11px] font-medium ${t.match(pathname) ? 'text-accent' : 'text-muted'}`}
    >
      <Icon name={t.icon} size={24} />
      <span>{t.label}</span>
    </NavLink>
  )
  return (
    <>
      <main className="mx-auto max-w-2xl px-4 pb-[120px]">
        {loadError && pathname !== '/' && (
          <div className="safe-top mt-3 rounded-2xl bg-accent/12 p-4 text-sm text-accent" role="alert">
            <p>{loadError}</p>
            <button type="button" onClick={() => reload()} className="mt-2 font-semibold underline">Tentar de novo</button>
          </div>
        )}
        <Outlet />
      </main>
      <nav
        aria-label="Navegação principal"
        className="safe-bottom fixed inset-x-0 bottom-0 z-40 border-t border-line bg-bg/90 backdrop-blur-md"
      >
        <div className="mx-auto grid max-w-2xl grid-cols-5 items-center px-1 pt-1.5">
          {tab(TABS[0])}
          {tab(TABS[1])}
          <NavLink to="/adicionar" aria-label="Adicionar livro" className="grid place-items-center">
            <span className="grid h-[50px] w-[50px] place-items-center rounded-[17px] bg-accent text-on-accent shadow-[0_6px_14px_color-mix(in_srgb,var(--accent)_35%,transparent)]">
              <Icon name="plus" size={26} />
            </span>
          </NavLink>
          {tab(TABS[2])}
          {tab(TABS[3])}
        </div>
      </nav>
    </>
  )
}
