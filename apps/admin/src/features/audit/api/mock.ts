import { DEFAULT_ZONE, localDate } from '../../../lib/time'
import { mockCall, pageOf } from '../../../mock/db'
import type { AuditApi } from './types'

export const mock: AuditApi = {
  list: (q, signal) =>
    mockCall('admin', (db) => {
      const items = db.audit
        .all()
        .filter((e) => {
          const date = localDate(Date.parse(e.at), DEFAULT_ZONE)
          return (
            (!q.actorId || e.actor.id === q.actorId) &&
            (!q.action || e.action === q.action) &&
            (!q.from || date >= q.from) &&
            (!q.to || date <= q.to)
          )
        })
        .sort((a, b) => b.at.localeCompare(a.at))
      return pageOf(items, q.page, q.pageSize)
    }, signal),
}
