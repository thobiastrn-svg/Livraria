import { useEffect, useLayoutEffect, useRef, type RefObject } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom'
import { Icon, type IconName } from './Icon'
import { Celebrations } from './Celebrations'
import { Ambient } from './Ambient'
import { Aparicoes } from './Aparicoes'
import { QuickAdd } from './QuickAdd'
import { cascade, motionLevel, rememberCover, turnPage } from '../lib/motion'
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

/**
 * Chrome on Android, opening the installed app cold, can lay the page out taller than the screen for a
 * moment, and a bar fixed to the bottom ends up below it, cut off, until a scroll makes it measure again.
 * Lift the bar by the part of the page that is below what is really visible (never for the keyboard).
 */
function useNavLift() {
  useEffect(() => {
    const vv = window.visualViewport
    if (!vv) return
    const root = document.documentElement
    const typing = () => { const e = document.activeElement as HTMLElement | null; return !!e && (e.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(e.tagName)) }
    const measure = () => {
      const below = Math.round(window.innerHeight - (vv.height + vv.offsetTop))
      root.style.setProperty('--nav-lift', below > 1 && below < 200 && !typing() && vv.scale <= 1.01 ? `${below}px` : '0px')
    }
    measure()
    // the first moments after opening are when the sizes settle
    const timers = [150, 500, 1200, 2500].map((ms) => window.setTimeout(measure, ms))
    vv.addEventListener('resize', measure)
    vv.addEventListener('scroll', measure)
    window.addEventListener('resize', measure)
    window.addEventListener('pageshow', measure)
    document.addEventListener('visibilitychange', measure)
    return () => {
      timers.forEach(clearTimeout)
      vv.removeEventListener('resize', measure)
      vv.removeEventListener('scroll', measure)
      window.removeEventListener('resize', measure)
      window.removeEventListener('pageshow', measure)
      document.removeEventListener('visibilitychange', measure)
      root.style.removeProperty('--nav-lift')
    }
  }, [])
}

/** Desktop: fixed sidebar. */
function Sidebar({ pathname }: { pathname: string }) {
  const { session } = useAuth()
  const { profile } = useData()
  const email = session?.user.email ?? ''
  const name = profile?.display_name?.trim() ?? ''
  const initials = name ? name.split(/\s+/).slice(0, 2).map((w) => w[0]).join('') : email.slice(0, 2)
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
          {initials}
        </span>
        <span className="min-w-0">
          <span className="block truncate text-[13px] font-semibold">{name || email}</span>
          <span className="block truncate text-xs text-faint">{name ? email : 'Minha conta'}</span>
        </span>
      </Link>
    </aside>
  )
}

const PARALLAX = ['/notas', '/estante', '/numeros']

/** Screens arrive in cascade, blocks further down rise into view while scrolling, titles drift a little. */
function useMotion(main: RefObject<HTMLElement | null>, pathname: string, loading: boolean, back: RefObject<boolean>) {
  useLayoutEffect(() => {
    const el = main.current
    if (!el || loading) return
    if (back.current) { back.current = false; turnPage(el, false) }
    cascade(el)
  }, [pathname, loading]) // eslint-disable-line react-hooks/exhaustive-deps

  // reveal on scroll: anything marked data-rv that starts below the fold waits until it is reached
  useEffect(() => {
    const el = main.current
    if (!el) return
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) {
        if (!e.isIntersecting) continue
        ;(e.target as HTMLElement).dataset.rvState = 'in'
        io.unobserve(e.target)
      }
    }, { rootMargin: '0px 0px -8% 0px' })
    const scan = () => {
      if (motionLevel() === 'off') return
      el.querySelectorAll<HTMLElement>('[data-rv]:not([data-rv-state])').forEach((n) => {
        if (n.getBoundingClientRect().top < window.innerHeight * 0.95) n.dataset.rvState = 'in'
        else { n.dataset.rvState = 'wait'; io.observe(n) }
      })
    }
    scan()
    const mo = new MutationObserver(scan)
    mo.observe(el, { childList: true, subtree: true })
    return () => { mo.disconnect(); io.disconnect() }
  }, [main])

  // the page title drifts up and fades a little while the list scrolls under it
  useEffect(() => {
    if (!PARALLAX.includes(pathname)) return
    const h1 = main.current?.querySelector<HTMLElement>('header h1')
    if (!h1) return
    let raf = 0
    const onScroll = () => {
      cancelAnimationFrame(raf)
      raf = requestAnimationFrame(() => {
        if (motionLevel() !== 'full') { h1.style.transform = ''; h1.style.opacity = ''; return }
        const y = Math.min(window.scrollY, 260)
        h1.style.transform = y > 0 ? `translateY(${y * 0.3}px)` : ''
        h1.style.opacity = y > 0 ? String(1 - y / 340) : ''
      })
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => { window.removeEventListener('scroll', onScroll); cancelAnimationFrame(raf); h1.style.transform = ''; h1.style.opacity = '' }
  }, [pathname, main])

  // remember where a cover was tapped, so it can grow into the book's page
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      const a = (e.target as Element | null)?.closest?.('a[href^="#/livro/"]')
      if (!a || !/^#\/livro\/[^/?]+$/.test(a.getAttribute('href') ?? '')) return
      const c = a.querySelector('.cover-shell')
      if (c) rememberCover(c.getBoundingClientRect())
    }
    document.addEventListener('click', onClick, true)
    return () => document.removeEventListener('click', onClick, true)
  }, [])
}

export function Layout() {
  const { pathname } = useLocation()
  useNavLift()
  const { loadError, reload, loading } = useData()
  const main = useRef<HTMLElement>(null)
  const back = useRef(false)
  useMotion(main, pathname, loading, back)

  const tabIndex = TABS.findIndex((t) => t.match(pathname))
  const tab = (t: (typeof TABS)[number]) => {
    const on = t.match(pathname)
    const i = TABS.indexOf(t)
    return (
      <NavLink
        key={t.to}
        to={t.to}
        onClick={() => {
          if (on || tabIndex < 0 || !main.current) return
          if (i > tabIndex) turnPage(main.current, true)
          else back.current = true
        }}
        className={`flex min-h-[52px] flex-col items-center justify-start gap-[3px] pt-0.5 text-[11px] ${on ? 'font-semibold text-accent' : 'font-medium text-muted'}`}
      >
        <span key={on ? 'on' : 'off'} className={on ? 'mv-hop' : ''}><Icon name={t.icon} size={22} /></span>
        <span>{t.label}</span>
      </NavLink>
    )
  }
  return (
    <>
      <Ambient />
      <Sidebar pathname={pathname} />
      <div className="lg:pl-[248px]">
        <main ref={main} className="mx-auto max-w-2xl px-6 pb-[120px] lg:max-w-4xl lg:px-10 lg:pb-16 lg:pt-6">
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
        style={{ bottom: 'var(--nav-lift, 0px)' }}
      >
        <div className="mx-auto grid max-w-2xl grid-cols-5 items-start px-1 pt-2.5">
          {tab(TABS[0])}
          {tab(TABS[1])}
          <QuickAdd />
          {tab(TABS[2])}
          {tab(TABS[3])}
        </div>
      </nav>
    </>
  )
}
