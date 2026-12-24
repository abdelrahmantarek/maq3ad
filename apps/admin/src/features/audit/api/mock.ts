import { DEFAULT_ZONE, localDate } from '../../../lib/time'
import { mockCall, pageOf, type MockDb } from '../../../mock/db'
import { titleOf } from '../../../mock/matchDesk'
import type { StoredAudit } from '../../../mock/state'
import type { AuditApi, AuditEntry } from './types'

/** What staff call the thing an entry is about, as the server looks it up. */
function named(db: MockDb, entry: StoredAudit): AuditEntry {
  const { kind, id } = entry.subject
  const nameOf = (): AuditEntry['subject']['name'] => {
    if (kind === 'match') {
      const match = db.matches.get(id)
      return match ? titleOf(match) : null
    }
    if (kind === 'staff') {
      const name = db.staff.get(id)?.name
      return name ? { ar: name, en: name } : null
    }
    // A block is known by its pitch, which the summary starts with: the block itself may be gone.
    if (kind === 'pitchBlock') return db.pitches.all().find((p) => p.slug === entry.summary?.split(' ')[0])?.name ?? null
    const rows = { stadium: db.stadiums, pitch: db.pitches, facility: db.facilities, area: db.areas }[kind]
    return rows?.get(id)?.name ?? null
  }
  return { ...entry, subject: { ...entry.subject, name: nameOf() } }
}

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
      const page = pageOf(items, q.page, q.pageSize)
      return { ...page, items: page.items.map((entry) => named(db, entry)) }
    }, signal),
}
