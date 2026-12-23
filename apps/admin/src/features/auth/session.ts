import { createContext, useContext } from 'react'
import type { PanelUser } from './api'

export type Session = {
  user: PanelUser
  /** The deployment keeps only sample details of customers. */
  demo: boolean
  signOut: () => Promise<void>
}

export const SessionContext = createContext<Session | null>(null)

export function useSession(): Session {
  const session = useContext(SessionContext)
  if (!session) throw new Error('useSession needs a signed-in session')
  return session
}
