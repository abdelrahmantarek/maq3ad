import type { Localized, Paged, Role } from '../../../lib/contract'

export type AuditEntry = {
  id: string
  at: string
  actor: { id: string; name: string; role: Role }
  action: string
  /** A reference, or a name where staff know it by one. Customers have neither, and neither does what is gone. */
  subject: { kind: string; id: string; code: string | null; name: Localized | null }
  summary: string | null
}

export type AuditQuery = {
  actorId?: string | null
  action?: string | null
  from?: string | null
  to?: string | null
  page?: number
  pageSize?: number
}

export interface AuditApi {
  list(query: AuditQuery, signal?: AbortSignal): Promise<Paged<AuditEntry>>
}
