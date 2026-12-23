import type { Localized } from '../../../lib/contract'

export type CheckInOutcome = 'admitted' | 'alreadyUsed' | 'cancelled' | 'wrongMatch' | 'notYetOpen' | 'invalid'

export type CheckInResult = {
  result: CheckInOutcome
  ticket: {
    code: string
    block: string
    row: number
    number: number
    category: Localized
    match: Localized
    kickoffAt: string
  } | null
  usedAt: string | null
}

export type CheckInStats = { admitted: number; total: number }

export interface GateApi {
  checkIn(input: { code: string; matchId?: string }): Promise<CheckInResult>
  stats(matchId: string, signal?: AbortSignal): Promise<CheckInStats>
}
