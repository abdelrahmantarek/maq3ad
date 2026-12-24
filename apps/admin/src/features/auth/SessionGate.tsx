import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { Button, Spinner } from '../../components/ui/Button'
import { errorText } from '../../lib/errorText'
import { isAbort, onSessionRefused } from '../../lib/api'
import { syncClock } from '../../lib/clock'
import { useText, useTitle } from '../../lib/prefs'
import { authApi, type PanelSession } from './api'
import { EntryFrame } from './components/EntryFrame'
import { ReplacePassword } from './components/ReplacePassword'
import { SignIn } from './components/SignIn'
import { SessionContext, type Session } from './session'

type State =
  | { status: 'checking' }
  | { status: 'failed'; error: unknown }
  | { status: 'signedOut'; ended: boolean }
  | { status: 'signedIn'; session: PanelSession }

const withPasswordChange = (state: State, mustChangePassword: boolean): State =>
  state.status === 'signedIn' && state.session.user
    ? { ...state, session: { ...state.session, user: { ...state.session.user, mustChangePassword } } }
    : state

/**
 * Nothing of the panel is mounted (or even downloaded) until the server says the session is
 * complete, second factor included, and a temporary password has been replaced. The address
 * stays, so signing in continues where it was.
 */
export function SessionGate({ children }: { children: ReactNode }) {
  const { t } = useText()
  const [state, setState] = useState<State>({ status: 'checking' })

  const check = useCallback((signal?: AbortSignal) => {
    authApi.session(signal).then(
      (session) => {
        syncClock(session.serverTime)
        setState(session.user ? { status: 'signedIn', session } : { status: 'signedOut', ended: false })
      },
      (error: unknown) => {
        if (!isAbort(error)) setState({ status: 'failed', error })
      },
    )
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    check(controller.signal)
    return () => controller.abort()
  }, [check])

  useEffect(
    () =>
      onSessionRefused((refusal) =>
        setState((s) => {
          if (refusal === 'passwordChange') return withPasswordChange(s, true)
          return s.status === 'signedIn' ? { status: 'signedOut', ended: true } : s
        }),
      ),
    [],
  )

  useEffect(() => {
    // A page brought back by the browser's Back button may belong to a session that has ended.
    const restored = (event: PageTransitionEvent) => {
      if (event.persisted) window.location.reload()
    }
    window.addEventListener('pageshow', restored)
    return () => window.removeEventListener('pageshow', restored)
  }, [])

  const session = useMemo<Session | null>(() => {
    if (state.status !== 'signedIn' || !state.session.user) return null
    return {
      user: state.session.user,
      demo: state.session.demo,
      signOut: async () => {
        await authApi.logout()
        // A full load leaves no customer data of this session in memory.
        window.location.assign('/')
      },
    }
  }, [state])

  if (session) {
    return (
      <SessionContext.Provider value={session}>
        {session.user.mustChangePassword ? <ReplacePassword onDone={() => setState((s) => withPasswordChange(s, false))} /> : children}
      </SessionContext.Provider>
    )
  }

  if (state.status === 'signedOut') {
    return (
      <SignIn ended={state.ended} onSignedIn={() => check()} />
    )
  }
  if (state.status === 'failed') {
    return (
      <EntryFrame title={t.auth.unavailable}>
        <p role="alert" className="text-ink-2">
          {errorText(state.error, t)}
        </p>
        <Button
          variant="primary"
          icon="refresh"
          onClick={() => {
            setState({ status: 'checking' })
            check()
          }}
        >
          {t.actions.retry}
        </Button>
      </EntryFrame>
    )
  }
  return <Checking />
}

function Checking() {
  const { t } = useText()
  useTitle(t.app.panel)
  return (
    <div role="status" className="grid min-h-dvh place-content-center justify-items-center gap-3 text-ink-2">
      <Spinner className="size-7" />
      {t.auth.checking}
    </div>
  )
}
