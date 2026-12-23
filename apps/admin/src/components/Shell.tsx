import { Suspense, useState } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router'
import { ChangePassword } from '../features/auth/components/ChangePassword'
import { useSession } from '../features/auth/session'
import { usePrefs, useText } from '../lib/prefs'
import { DemoBadge, Mark } from './Brand'
import { PrefButtons } from './PrefButtons'
import { Icon, type IconName } from './ui/Icon'
import { Menu, type MenuItem } from './ui/Menu'
import { SkeletonRows } from './ui/States'

type Section = 'calendar' | 'bookings' | 'pitches' | 'matches' | 'orders' | 'gate' | 'overview' | 'customers' | 'audit' | 'staff'

const icons: Record<Section, IconName> = {
  calendar: 'calendar',
  bookings: 'list',
  pitches: 'pitch',
  matches: 'ball',
  orders: 'ticket',
  gate: 'gate',
  overview: 'chart',
  customers: 'people',
  audit: 'shield',
  staff: 'badge',
}

const daily: Section[] = ['calendar', 'bookings', 'pitches', 'matches', 'orders', 'gate', 'overview']
const adminOnly: Section[] = ['customers', 'audit', 'staff']
/** What fits on narrower screens; the rest is one press away. */
const onTablet = new Set<Section>(['calendar', 'bookings', 'matches', 'gate'])
const onPhone: Section[] = ['calendar', 'bookings', 'gate', 'overview']

type Popup = { items: MenuItem[]; label: string; anchor: DOMRect; account?: boolean }

export function Shell() {
  const { t } = useText()
  const { theme, setTheme, lang, setLang } = usePrefs()
  const { user, signOut } = useSession()
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const [popup, setPopup] = useState<Popup | null>(null)
  const [changing, setChanging] = useState(false)

  const admin = user.role === 'admin' ? adminOnly : []
  const isIn = (sections: Section[]) => sections.some((s) => pathname.startsWith(`/${s}`))
  const go = (section: Section): MenuItem => ({
    label: t.nav[section],
    icon: icons[section],
    onSelect: () => void navigate(`/${section}`),
  })
  const open = (label: string, sections: Section[], anchor: Element) =>
    setPopup({ label, items: sections.map(go), anchor: anchor.getBoundingClientRect() })
  const account = (anchor: Element, withPrefs: boolean) =>
    setPopup({
      label: t.nav.account,
      account: true,
      anchor: anchor.getBoundingClientRect(),
      items: [
        ...(withPrefs
          ? [
              { label: t.prefs.language, icon: 'globe' as const, onSelect: () => setLang(lang === 'ar' ? 'en' : 'ar') },
              {
                label: theme === 'dark' ? t.prefs.light : t.prefs.dark,
                icon: theme === 'dark' ? ('sun' as const) : ('moon' as const),
                onSelect: () => setTheme(theme === 'dark' ? 'light' : 'dark'),
              },
            ]
          : []),
        { label: t.auth.change.action, icon: 'key', onSelect: () => setChanging(true) },
        { label: t.prefs.signOut, icon: 'leave', onSelect: () => void signOut() },
      ],
    })

  const rest = [...daily.filter((s) => !onTablet.has(s)), ...admin]
  const phoneRest = [...daily, ...admin].filter((s) => !onPhone.includes(s))
  const top = (active: boolean) =>
    `inline-flex min-h-11 items-center gap-1.5 rounded-lg px-2.5 text-sm whitespace-nowrap transition-colors xl:px-3 ${
      active ? 'bg-accent-soft font-semibold text-accent-text' : 'font-medium text-ink-2 hover:bg-raised hover:text-ink'
    }`
  const bottom = (active: boolean) =>
    `flex min-h-14 flex-col items-center justify-center gap-0.5 px-1 text-xs ${active ? 'font-semibold text-accent-text' : 'text-ink-2'}`

  return (
    <div className="flex min-h-dvh flex-col">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:start-4 focus:top-2 focus:z-50 focus:rounded-lg focus:bg-accent focus:px-4 focus:py-2 focus:text-accent-ink"
      >
        {t.nav.skip}
      </a>

      <header className="sticky top-0 z-20 flex h-14 items-center gap-1 border-b border-line bg-surface px-3 md:px-4">
        <span className="me-1 flex items-center gap-2.5 lg:me-3">
          <Mark className="size-8" />
          <span className="font-semibold md:max-lg:sr-only">{t.app.name}</span>
          <DemoBadge />
        </span>
        <nav aria-label={t.nav.main} className="hidden items-center gap-0.5 md:flex">
          {daily.map((section) => (
            <NavLink
              key={section}
              to={`/${section}`}
              className={({ isActive }) => `${top(isActive)} ${onTablet.has(section) ? '' : 'max-lg:hidden'}`}
            >
              {t.nav[section]}
            </NavLink>
          ))}
          <button
            type="button"
            aria-haspopup="menu"
            onClick={(e) => open(t.nav.more, rest, e.currentTarget)}
            className={`${top(isIn(rest))} lg:hidden`}
          >
            {t.nav.more}
            <Icon name="down" className="size-4" />
          </button>
          {admin.length > 0 && (
            <button
              type="button"
              aria-haspopup="menu"
              onClick={(e) => open(t.nav.manage, admin, e.currentTarget)}
              className={`${top(isIn(admin))} max-lg:hidden`}
            >
              {t.nav.manage}
              <Icon name="down" className="size-4" />
            </button>
          )}
        </nav>
        <span className="ms-auto flex items-center">
          <span className="hidden items-center md:flex">
            <PrefButtons />
          </span>
          <button
            type="button"
            aria-haspopup="menu"
            aria-label={`${t.nav.account}: ${user.name}`}
            onClick={(e) => account(e.currentTarget, window.innerWidth < 768)}
            className="flex min-h-11 items-center gap-2 rounded-lg px-2 text-sm font-medium hover:bg-raised"
          >
            <Icon name="user" className="size-5 text-ink-2" />
            <span className="max-w-32 truncate max-xl:sr-only">{user.name}</span>
          </button>
        </span>
      </header>

      <main id="main" tabIndex={-1} className="flex min-w-0 flex-1 flex-col pb-14 outline-none md:pb-0">
        <Suspense
          fallback={
            <div className="mx-auto w-full max-w-7xl px-4 py-7">
              <SkeletonRows />
            </div>
          }
        >
          <Outlet />
        </Suspense>
      </main>

      <nav
        aria-label={t.nav.main}
        className="fixed inset-x-0 bottom-0 z-20 grid grid-cols-5 border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] md:hidden"
      >
        {onPhone.map((section) => (
          <NavLink key={section} to={`/${section}`} className={({ isActive }) => bottom(isActive)}>
            <Icon name={icons[section]} />
            <span className="max-w-full truncate">{t.nav[section]}</span>
          </NavLink>
        ))}
        <button
          type="button"
          aria-haspopup="menu"
          onClick={(e) => open(t.nav.more, phoneRest, e.currentTarget)}
          className={bottom(isIn(phoneRest))}
        >
          <Icon name="menu" />
          {t.nav.more}
        </button>
      </nav>

      {changing && <ChangePassword onClose={() => setChanging(false)} />}
      {popup && (
        <Menu
          anchor={popup.anchor}
          label={popup.label}
          items={popup.items}
          onClose={() => setPopup(null)}
          header={
            popup.account && (
              <>
                <span className="block font-semibold text-ink">{user.name}</span>
                <span className="text-ink-2">{t.roles[user.role]}</span>
              </>
            )
          }
        />
      )}
    </div>
  )
}
