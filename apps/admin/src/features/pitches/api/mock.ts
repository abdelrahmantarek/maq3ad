import { newRequestId } from '../../../lib/api/client'
import type { Localized } from '../../../lib/contract'
import { DEFAULT_ZONE } from '../../../lib/time'
import { checkVersion, fail, found, mockCall, once, writeAudit, type MockDb } from '../../../mock/db'
import { LIVE, settle, toPanelPitch } from '../../../mock/pitchDesk'
import type { StoredPitch, StoredStaff } from '../../../mock/state'
import type { Area, Facility, PitchesApi, PitchFields } from './types'

type FieldError = { field: string; code: string; message: string }

const missing = (field: string, text: Localized | undefined): FieldError[] =>
  (['ar', 'en'] as const).filter((lang) => text && !text[lang].trim()).map((lang) => ({ field: `${field}.${lang}`, code: 'required', message: '' }))

const wrong = (field: string, refused: boolean): FieldError[] => (refused ? [{ field, code: 'out_of_range', message: '' }] : [])

function check(...errors: FieldError[]): void {
  if (errors.length > 0) fail(400, 'validation_failed', undefined, errors)
}

function checkPitch(fields: Partial<PitchFields>): void {
  const price = (minor: number | undefined) => minor !== undefined && !(Number.isInteger(minor) && minor > 0)
  check(
    ...missing('name', fields.name),
    ...missing('description', fields.description),
    ...wrong('priceMinor', price(fields.priceMinor)),
    ...wrong('peakPriceMinor', price(fields.peakPriceMinor)),
  )
}

/** The English name as part of an address, numbered when it is taken. */
function slugOf(name: Localized, fallback: string, rows: { slug: string }[]): string {
  const plain = name.en.normalize('NFD').replace(/[\p{M}'’]/gu, '').toLowerCase()
  const slug = plain.replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || fallback
  const taken = new Set(rows.map((row) => row.slug))
  let free = slug
  for (let number = 2; taken.has(free); number++) free = `${slug}-${number}`
  return free
}

/** What was different before, the way the server's log lists it. */
const noteOf = (row: { slug: string }, changes: object) =>
  `${row.slug}: ${Object.keys(changes).map((name) => name[0].toUpperCase() + name.slice(1)).join(', ')}`

const note = (db: MockDb, actor: StoredStaff, action: string, row: { id: string; slug: string }, summary = row.slug) =>
  writeAudit(db, actor, action, { kind: action.split('.')[0], id: row.id, code: null }, summary)

/** The mock keeps a copy of the place inside what stands in it. */
function moveInto(db: MockDb, facility: Facility): Facility {
  for (const pitch of db.pitches.all()) if (pitch.facility.id === facility.id) db.pitches.put({ ...pitch, facility })
  return db.facilities.put(facility)
}

function areaOf(db: MockDb, id: string): Area {
  return db.areas.get(id) ?? fail(400, 'validation_failed', undefined, [{ field: 'areaId', code: 'invalid', message: '' }])
}

export const mock: PitchesApi = {
  list: (signal) => mockCall('staff', (db) => db.pitches.all().map(toPanelPitch), signal),

  create: ({ requestId, ...input }) =>
    mockCall('admin', (db, actor) =>
      once(db, requestId, input, () => {
        checkPitch(input)
        const { facilityId, ...fields } = input
        const facility = db.facilities.get(facilityId)
        if (!facility) check({ field: 'facilityId', code: 'invalid', message: '' })
        const pitch: StoredPitch = {
          ...fields,
          id: newRequestId(),
          slug: slugOf(input.name, 'pitch', db.pitches.all()),
          facility: facility as Facility,
          active: true,
          version: 1,
        }
        note(db, actor, 'pitch.create', db.pitches.put(pitch))
        return toPanelPitch(pitch)
      }),
    ),

  update: (id, { version, ...changes }) =>
    mockCall('admin', (db, actor) => {
      settle(db)
      checkPitch(changes)
      const pitch = found(db.pitches.get(id))
      checkVersion(pitch.version, version)
      const taken = db.bookings.all().some((b) => b.pitchId === id && b.end > Date.now() && LIVE.includes(b.status))
      if (taken && changes.slotMinutes !== undefined && changes.slotMinutes !== pitch.slotMinutes) fail(409, 'pitch_has_bookings')
      const updated = db.pitches.put({ ...pitch, ...changes, version: pitch.version + 1 })
      note(db, actor, 'pitch.update', pitch, noteOf(pitch, changes))
      return toPanelPitch(updated)
    }),

  areas: (signal) => mockCall('staff', (db) => db.areas.all(), signal),

  createArea: ({ requestId, ...input }) =>
    mockCall('admin', (db, actor) =>
      once(db, requestId, input, () => {
        check(...missing('name', input.name))
        const area = db.areas.put({ id: newRequestId(), slug: slugOf(input.name, 'area', db.areas.all()), name: input.name })
        note(db, actor, 'area.create', area)
        return area
      }),
    ),

  updateArea: (id, changes) =>
    mockCall('admin', (db, actor) => {
      check(...missing('name', changes.name))
      const area = db.areas.put({ ...found(db.areas.get(id)), ...changes })
      for (const facility of db.facilities.all()) if (facility.area.id === id) moveInto(db, { ...facility, area })
      note(db, actor, 'area.update', area, noteOf(area, changes))
      return area
    }),

  facilities: (signal) => mockCall('staff', (db) => db.facilities.all(), signal),

  createFacility: ({ requestId, ...input }) =>
    mockCall('admin', (db, actor) =>
      once(db, requestId, input, () => {
        check(...missing('name', input.name), ...missing('address', input.address))
        const { areaId, ...fields } = input
        const facility = db.facilities.put({
          ...fields,
          id: newRequestId(),
          slug: slugOf(input.name, 'facility', db.facilities.all()),
          area: areaOf(db, areaId),
          timeZone: DEFAULT_ZONE,
        })
        note(db, actor, 'facility.create', facility)
        return facility
      }),
    ),

  updateFacility: (id, changes) =>
    mockCall('admin', (db, actor) => {
      check(...missing('name', changes.name), ...missing('address', changes.address))
      const facility = found(db.facilities.get(id))
      const { areaId, ...fields } = changes
      const updated = moveInto(db, { ...facility, ...fields, area: areaId ? areaOf(db, areaId) : facility.area })
      note(db, actor, 'facility.update', updated, noteOf(updated, changes))
      return updated
    }),
}
