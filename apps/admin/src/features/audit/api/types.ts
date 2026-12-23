import type { Paged, Role } from '../../../lib/contract'

export type AuditEntry = {
  id: string
  at: string
  actor: { id: string; name: string; role: Role }
  action: string
  subject: { kind: string; id: string; code: string | null }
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
