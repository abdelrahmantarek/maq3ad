import { lazy, type ReactNode } from 'react'
import { BrowserRouter, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router'
import { ErrorBoundary } from './components/ErrorBoundary'
import { Button } from './components/ui/Button'
import { Empty } from './components/ui/States'
import { Toaster } from './components/ui/Toaster'
import { SessionGate } from './features/auth/SessionGate'
import { useSession } from './features/auth/session'
import { PrefsProvider } from './lib/PrefsProvider'
import { useText, useTitle } from './lib/prefs'

const Shell = lazy(() => import('./components/Shell').then((m) => ({ default: m.Shell })))
const CalendarPage = lazy(() => import('./features/calendar/CalendarPage'))
const BookingsPage = lazy(() => import('./features/bookings/BookingsPage'))
const PitchesPage = lazy(() => import('./features/pitches/PitchesPage'))
const MatchesPage = lazy(() => import('./features/matches/MatchesPage'))
const MatchSalesPage = lazy(() => import('./features/matches/MatchSalesPage'))
const OrdersPage = lazy(() => import('./features/orders/OrdersPage'))
const GatePage = lazy(() => import('./features/gate/GatePage'))
const OverviewPage = lazy(() => import('./features/overview/OverviewPage'))
const CustomersPage = lazy(() => import('./features/customers/CustomersPage'))
const CustomerPage = lazy(() => import('./features/customers/CustomerPage'))
const StadiumsPage = lazy(() => import('./features/stadiums/StadiumsPage'))
const StadiumPage = lazy(() => import('./features/stadiums/StadiumPage'))
const BuilderPage = lazy(() => import('./features/stadiums/BuilderPage'))
const AuditPage = lazy(() => import('./features/audit/AuditPage'))
const StaffPage = lazy(() => import('./features/staff/StaffPage'))

function NotFound() {
  const { t } = useText()
  const navigate = useNavigate()
  useTitle(t.notFound.title)
  return (
    <Empty
      icon="search"
      title={t.notFound.title}
      text={t.notFound.text}
      action={<Button onClick={() => void navigate('/calendar')}>{t.notFound.back}</Button>}
    />
  )
}

function Crashed() {
  const { t } = useText()
  return (
    <div role="alert">
      <Empty
        icon="warning"
        title={t.crashed.title}
        text={t.crashed.text}
        action={<Button onClick={() => window.location.reload()}>{t.crashed.reload}</Button>}
      />
    </div>
  )
}

/** Hides what the server would refuse anyway. */
function AdminOnly({ children }: { children: ReactNode }) {
  const { user } = useSession()
  return user.role === 'admin' ? children : <Forbidden />
}

function Forbidden() {
  const { t } = useText()
  useTitle(t.forbidden.title)
  return <Empty icon="shield" title={t.forbidden.title} text={t.forbidden.text} />
}

function Section({ children }: { children: ReactNode }) {
  const { pathname } = useLocation()
  return (
    <ErrorBoundary key={pathname} fallback={<Crashed />}>
      {children}
    </ErrorBoundary>
  )
}

const page = (element: ReactNode) => <Section>{element}</Section>
const adminPage = (element: ReactNode) => page(<AdminOnly>{element}</AdminOnly>)

export default function App() {
  return (
    <PrefsProvider>
      <ErrorBoundary fallback={<Crashed />}>
        <SessionGate>
          <BrowserRouter>
            <Routes>
              <Route element={<Shell />}>
                <Route index element={<Navigate to="/calendar" replace />} />
                <Route path="calendar" element={page(<CalendarPage />)} />
                <Route path="bookings" element={page(<BookingsPage />)} />
                <Route path="pitches" element={page(<PitchesPage />)} />
                <Route path="matches" element={page(<MatchesPage />)} />
                <Route path="matches/:id" element={page(<MatchSalesPage />)} />
                <Route path="orders" element={page(<OrdersPage />)} />
                <Route path="gate" element={page(<GatePage />)} />
                <Route path="overview" element={page(<OverviewPage />)} />
                <Route path="customers" element={adminPage(<CustomersPage />)} />
                <Route path="customers/:id" element={adminPage(<CustomerPage />)} />
                <Route path="stadiums" element={adminPage(<StadiumsPage />)} />
                <Route path="stadiums/new" element={adminPage(<BuilderPage />)} />
                <Route path="stadiums/:id" element={adminPage(<StadiumPage />)} />
                <Route path="stadiums/:id/edit" element={adminPage(<BuilderPage />)} />
                <Route path="audit" element={adminPage(<AuditPage />)} />
                <Route path="staff" element={adminPage(<StaffPage />)} />
                <Route path="*" element={<NotFound />} />
              </Route>
            </Routes>
          </BrowserRouter>
        </SessionGate>
        <Toaster />
      </ErrorBoundary>
    </PrefsProvider>
  )
}
