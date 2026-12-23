import { useEffect, useRef } from 'react'
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { MODULES } from '../lib/modules'
import { isForm } from '../lib/paths'
import { usePreferences } from '../lib/preferences'
import { ErrorBoundary } from './ErrorBoundary'
import { Icon, type IconName } from './Icon'

type Destination = { path: string; name: string; icon: IconName }

const TODAY: Destination = { path: '/', name: 'Today', icon: 'today' }
const MORE: Destination = { path: '/more', name: 'More', icon: 'more' }
const SETTINGS: Destination = { path: '/settings', name: 'Settings', icon: 'settings' }

const isInside = (pathname: string, path: string) =>
  path === '/' ? pathname === '/' || /^\/(tasks|plans)\//.test(pathname) : pathname === path || pathname.startsWith(`${path}/`)

function NavLinks({ items, activePath, className }: { items: Destination[]; activePath?: string; className: string }) {
  return items.map((item) => (
    <Link
      key={item.path}
      to={item.path}
      aria-current={item.path === activePath ? 'page' : undefined}
      className={`rounded-control text-muted transition-colors hover:text-ink aria-[current=page]:bg-accent-soft aria-[current=page]:text-accent ${className}`}
    >
      <Icon name={item.icon} />
      {item.name}
    </Link>
  ))
}

export function Shell() {
  const { pathname } = useLocation()
  const { tabs } = usePreferences().preferences
  const main = useRef<HTMLElement>(null)
  const lastPath = useRef(pathname)
  const navigate = useNavigate()

  // Someone tapped a reminder while the app was already open (see public/notifications.js).
  useEffect(() => {
    const onMessage = ({ data }: MessageEvent) => {
      if (typeof data?.open === 'string' && !isForm(window.location.pathname)) navigate(data.open)
    }
    navigator.serviceWorker?.addEventListener('message', onMessage)
    return () => navigator.serviceWorker?.removeEventListener('message', onMessage)
  }, [navigate])

  // Moving to a new screen starts at the top and tells screen readers where they are.
  useEffect(() => {
    if (lastPath.current === pathname) return
    lastPath.current = pathname
    window.scrollTo(0, 0)
    // A form that focuses its own first field keeps that focus.
    if (!main.current?.contains(document.activeElement)) main.current?.focus({ preventScroll: true })
  }, [pathname])

  const bar = [TODAY, ...MODULES.filter((m) => tabs.includes(m.id)), MORE]
  // A module that isn't in the bar was opened from More, so More stays highlighted.
  const activeTab = bar.find((item) => isInside(pathname, item.path)) ?? MORE
  const sidebar = [TODAY, ...MODULES, SETTINGS]

  return (
    <div className="lg:pl-60">
      <a href="#main" className="sr-only z-20 rounded-control bg-surface px-4 py-3 text-row focus:not-sr-only focus:fixed focus:left-4 focus:top-4">
        Skip to content
      </a>

      <nav aria-label="Main" className="fixed inset-y-0 left-0 hidden w-60 flex-col gap-1 overflow-y-auto border-r border-line bg-surface p-4 lg:flex">
        <NavLinks items={sidebar} activePath={sidebar.find((i) => isInside(pathname, i.path))?.path} className="flex min-h-12 items-center gap-3 px-3 text-row" />
      </nav>

      <main
        id="main"
        ref={main}
        tabIndex={-1}
        className="mx-auto flex max-w-xl flex-col gap-4 px-5 pt-[max(1.5rem,env(safe-area-inset-top))] pb-[calc(7rem+env(safe-area-inset-bottom))] outline-none lg:max-w-2xl lg:py-10"
      >
        <ErrorBoundary key={pathname}>
          <Outlet />
        </ErrorBoundary>
      </main>

      {!isForm(pathname) && <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-10 border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] lg:hidden">
        <div className="mx-auto flex max-w-xl gap-0.5 px-[6px] py-1.5">
          <NavLinks items={bar} activePath={activeTab.path} className="flex min-h-14 min-w-0 flex-1 flex-col items-center justify-center gap-1 text-tab" />
        </div>
      </nav>}
    </div>
  )
}
