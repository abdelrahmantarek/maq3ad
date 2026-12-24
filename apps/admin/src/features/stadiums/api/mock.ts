import type { Localized } from '../../../lib/contract'
import { checkVersion, fail, found, isoOf, mockCall, writeAudit, type MockDb } from '../../../mock/db'
import { toPanelStadium, upcomingMatches } from '../../../mock/stadiumDesk'
import type { StoredStadium } from '../../../mock/state'
import type { PanelStadiumDetail, StadiumsApi } from './types'

type FieldError = { field: string; code: string; message: string }

const refuse = (errors: FieldError[]) => {
  if (errors.length > 0) fail(400, 'validation_failed', undefined, errors)
}

/** What the server has against a text that needs both languages. */
function textProblems(field: string, text: Localized): FieldError[] {
  return (['ar', 'en'] as const).flatMap((lang) => {
    const value = text[lang].trim()
    const code = !value ? 'required' : value.length > 80 ? 'too_long' : null
    return code ? [{ field: `${field}.${lang}`, code, message: '' }] : []
  })
}

const subject = (stadium: StoredStadium) => ({ kind: 'stadium', id: stadium.id, code: stadium.slug })
const trimmed = ({ ar, en }: Localized): Localized => ({ ar: ar.trim(), en: en.trim() })

function toDetail(db: MockDb, stadium: StoredStadium): PanelStadiumDetail {
  const versions = db.layouts.all().filter((l) => l.stadiumId === stadium.id)
  return {
    ...toPanelStadium(db, stadium),
    versions: versions
      .sort((a, b) => b.createdAt - a.createdAt)
      .map((l) => ({
        layoutVersion: l.layoutVersion,
        seatCount: l.seatCount,
        createdAt: isoOf(l.createdAt),
        createdBy: l.createdBy,
        upcomingMatches: upcomingMatches(db, stadium.id, l.layoutVersion),
      })),
  }
}

export const mock: StadiumsApi = {
  list: (signal) =>
    mockCall(
      'staff',
      (db) =>
        db.stadiums
          .all()
          .sort((a, b) => a.slug.localeCompare(b.slug))
          .map((s) => toPanelStadium(db, s)),
      signal,
    ),

  get: (id, signal) => mockCall('staff', (db) => toDetail(db, found(db.stadiums.get(id))), signal),

  update: (id, { version, ...changes }) =>
    mockCall('admin', (db, actor) => {
      const stadium = found(db.stadiums.get(id))
      checkVersion(stadium.version, version)
      const { name = stadium.name, city = stadium.city, active = stadium.active } = changes
      refuse([...textProblems('name', name), ...textProblems('city', city)])
      const saved = db.stadiums.put({ ...stadium, name: trimmed(name), city: trimmed(city), active, version: version + 1 })
      writeAudit(db, actor, 'stadium.update', subject(saved), `${saved.slug}: ${Object.keys(changes).join('; ')}`)
      return toDetail(db, saved)
    }),
}
