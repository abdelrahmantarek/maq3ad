import { draftLayout } from '@maq3ad/seatmap/design'
import type { StadiumLayout } from '@maq3ad/seatmap/core'
import { newRequestId } from '../../../lib/api/client'
import type { Localized } from '../../../lib/contract'
import { checkVersion, fail, found, isoOf, mockCall, once, writeAudit, type MockDb } from '../../../mock/db'
import { hashOf } from '../../../mock/hash'
import { layoutId } from '../../../mock/seed'
import { currentLayout, toPanelStadium, upcomingMatches } from '../../../mock/stadiumDesk'
import type { StoredLayout, StoredStadium } from '../../../mock/state'
import type { PanelStadiumDetail, StadiumDraft, StadiumsApi } from './types'

type FieldError = { field: string; code: string; message: string }

const problem = (field: string, code: string): FieldError => ({ field, code, message: '' })
const refuse = (errors: FieldError[]) => {
  if (errors.length > 0) fail(400, 'validation_failed', undefined, errors)
}

/** What the server has against a text that needs both languages. */
function textProblems(field: string, text: Localized): FieldError[] {
  return (['ar', 'en'] as const).flatMap((lang) => {
    const value = text[lang].trim()
    const code = !value ? 'required' : value.length > 80 ? 'too_long' : null
    return code ? [problem(`${field}.${lang}`, code)] : []
  })
}

const seatsOf = (blocks: StadiumDraft['blocks']) => blocks.reduce((sum, b) => sum + b.rows.reduce((a, n) => a + n, 0), 0)

/** The rules of the server that a wrong use of the builder could break; it checks the geometry as well. */
function draftProblems({ categories, blocks }: StadiumDraft): FieldError[] {
  const ids = categories.map((c) => c.id)
  return [
    ...(categories.length === 0 ? [problem('categories', 'required')] : categories.length > 8 ? [problem('categories', 'out_of_range')] : []),
    ...categories.flatMap((c, i) => [
      ...(ids.indexOf(c.id) < i ? [problem(`categories[${i}].id`, 'duplicate')] : []),
      ...textProblems(`categories[${i}].name`, c.name),
      ...(/^#[0-9a-f]{6}$/i.test(c.color) ? [] : [problem(`categories[${i}].color`, 'invalid')]),
      ...(blocks.some((b) => b.category === c.id) ? [] : [problem(`categories[${i}]`, 'does_not_fit')]),
    ]),
    ...blocks.flatMap((b, i) => [
      ...(b.category === 0 || ids.includes(b.category) ? [] : [problem(`blocks[${i}].category`, 'invalid')]),
      ...(b.away && b.category === 0 ? [problem(`blocks[${i}].away`, 'invalid')] : []),
    ]),
    ...(blocks.length > 240 || seatsOf(blocks) > 80_000 ? [problem('blocks', 'out_of_range')] : []),
    ...(blocks.every((b) => b.category === 0) ? [problem('blocks', 'required')] : []),
  ]
}

const subject = (stadium: StoredStadium) => ({ kind: 'stadium', id: stadium.id, code: stadium.slug })
const trimmed = ({ ar, en }: Localized): Localized => ({ ar: ar.trim(), en: en.trim() })

/** A name in the address; a number after it when it is taken. */
function slugFor(db: MockDb, name: string): string {
  const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 56) || 'stadium'
  const taken = new Set(db.stadiums.all().map((s) => s.slug))
  for (let n = 1; ; n++) {
    const free = n === 1 ? slug : `${slug}-${n}`
    if (!taken.has(free)) return free
  }
}

function layoutFrom(db: MockDb, stadiumId: string, key: string, draft: StadiumDraft, createdBy: string): StoredLayout {
  const { version: _, ...document } = draftLayout(key, draft.shape, draft.blocks)
  // Only as unique as sample data needs; the server takes a digest of the document.
  const text = JSON.stringify(document)
  const layoutVersion = `${document.seatCount.toString(36)}-${hashOf(text).toString(16)}${hashOf(`${text}~`).toString(16)}`
  const earlier = db.layouts.get(layoutId(stadiumId, layoutVersion))
  return {
    id: layoutId(stadiumId, layoutVersion),
    stadiumId,
    layoutVersion,
    seatCount: document.seatCount,
    categories: draft.categories.map((c) => ({ ...c, name: trimmed(c.name), seats: seatsOf(draft.blocks.filter((b) => b.category === c.id)) })),
    design: earlier?.design ?? draft.design,
    document: { ...document, version: layoutVersion },
    createdAt: earlier?.createdAt ?? Date.now(),
    createdBy: earlier ? earlier.createdBy : createdBy,
  }
}

async function toDetail(db: MockDb, stadium: StoredStadium): Promise<PanelStadiumDetail> {
  const current = currentLayout(db, stadium)
  const file = async () => (await import('@maq3ad/seatmap/layouts/grand-oasis.json')).default as unknown as StadiumLayout
  return {
    ...toPanelStadium(db, stadium),
    design: current.design,
    layout: current.document ?? (await file()),
    versions: db.layouts
      .all()
      .filter((l) => l.stadiumId === stadium.id)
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

  create: ({ requestId, name, city, ...draft }) =>
    mockCall('admin', (db, actor) =>
      once(db, requestId, { name, city, ...draft }, () => {
        refuse([...textProblems('name', name), ...textProblems('city', city), ...draftProblems(draft)])
        const id = newRequestId()
        const slug = slugFor(db, name.en)
        const layout = db.layouts.put(layoutFrom(db, id, slug, draft, actor.name))
        const stadium = db.stadiums.put({
          id,
          slug,
          name: trimmed(name),
          city: trimmed(city),
          active: true,
          layoutVersion: layout.layoutVersion,
          version: 1,
        })
        writeAudit(db, actor, 'stadium.create', subject(stadium), `${slug} ${layout.layoutVersion}; ${layout.seatCount} seats`)
        return toDetail(db, stadium)
      }),
    ),

  saveLayout: (id, { version, ...draft }) =>
    mockCall('admin', (db, actor) => {
      const stadium = found(db.stadiums.get(id))
      checkVersion(stadium.version, version)
      refuse(draftProblems(draft))
      const layout = db.layouts.put(layoutFrom(db, id, stadium.slug, draft, actor.name))
      const saved = db.stadiums.put({ ...stadium, layoutVersion: layout.layoutVersion, version: version + 1 })
      const note = `${saved.slug} ${stadium.layoutVersion} -> ${layout.layoutVersion}; ${layout.seatCount} seats`
      writeAudit(db, actor, 'stadium.layout', subject(saved), note)
      return toDetail(db, saved)
    }),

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
