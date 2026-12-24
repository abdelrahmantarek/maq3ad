import { newRequestId, noticeRefusal } from '../lib/api/client'
import { ApiError } from '../lib/api/problem'
import type { HistoryActor, Role } from '../lib/contract'
import { DEFAULT_ZONE, isoSeconds, localDate } from '../lib/time'
import { createSeed, type Seed } from './seed'
import type { StoredAudit, StoredStaff } from './state'
import { randomSecret } from './totp'

/** The mock's stand-in for a server: a seeded data set plus whatever was changed in this browser. */
const KEY = 'mq-panel-mock:v2'

type Saved = {
  now: number
  secrets: string[]
  demo: boolean
  session: MockSession | null
  changed: Record<string, Record<string, unknown>>
  removed: Record<string, string[]>
}

export type MockSession = { staffId: string; step: 'twoFactor' | 'twoFactorSetup' | 'complete' }

class Collection<T extends { id: string }> {
  private readonly items = new Map<string, T>()
  readonly changed: Record<string, T> = {}
  readonly removed: string[] = []

  private readonly onChange: () => void

  constructor(seeded: T[], saved: { changed?: Record<string, unknown>; removed?: string[] }, onChange: () => void) {
    this.onChange = onChange
    for (const item of seeded) this.items.set(item.id, item)
    for (const [id, item] of Object.entries(saved.changed ?? {})) {
      this.items.set(id, item as T)
      this.changed[id] = item as T
    }
    for (const id of saved.removed ?? []) {
      this.items.delete(id)
      this.removed.push(id)
    }
  }

  get(id: string): T | undefined {
    return this.items.get(id)
  }

  all(): T[] {
    return [...this.items.values()]
  }

  put(item: T): T {
    this.items.set(item.id, item)
    this.changed[item.id] = item
    this.onChange()
    return item
  }

  remove(id: string): void {
    this.items.delete(id)
    delete this.changed[id]
    this.removed.push(id)
    this.onChange()
  }
}

type Collections = { [K in keyof Seed]: Collection<Seed[K][number]> }

export type MockDb = Collections & {
  demo: boolean
  session: MockSession | null
  /** First results by requestId, so a repeated call gives the same answer. */
  requests: Map<string, { fingerprint: string; result: unknown }>
  save(): void
}

function load(): Saved | null {
  try {
    const raw = localStorage.getItem(KEY)
    return raw ? (JSON.parse(raw) as Saved) : null
  } catch {
    return null
  }
}

let instance: MockDb | null = null

export function database(): MockDb {
  if (instance) return instance
  const stored = load()
  // The seed is relative to its day; on another day it starts again but keeps the sign-in.
  const fresh = stored && localDate(stored.now, DEFAULT_ZONE) === localDate(Date.now(), DEFAULT_ZONE)
  const base: Saved = fresh
    ? stored
    : {
        now: Date.now(),
        secrets: stored?.secrets ?? [randomSecret(), randomSecret()],
        demo: stored?.demo ?? false,
        session: stored?.session ?? null,
        changed: {},
        removed: {},
      }
  const seed = createSeed(base.now, base.secrets)
  let scheduled = false
  const save = () => {
    if (scheduled) return
    scheduled = true
    queueMicrotask(() => {
      scheduled = false
      if (!instance) return
      const db = instance
      const names = Object.keys(seed) as (keyof Seed)[]
      const data: Saved = {
        now: base.now,
        secrets: base.secrets,
        demo: db.demo,
        session: db.session,
        changed: Object.fromEntries(names.map((n) => [n, db[n].changed])),
        removed: Object.fromEntries(names.map((n) => [n, db[n].removed])),
      }
      try {
        localStorage.setItem(KEY, JSON.stringify(data))
      } catch {
        // Private mode or a full quota: the data still lives as long as the tab.
      }
    })
  }
  const collections = Object.fromEntries(
    (Object.keys(seed) as (keyof Seed)[]).map((name) => [
      name,
      new Collection(seed[name] as { id: string }[], { changed: base.changed[name], removed: base.removed[name] }, save),
    ]),
  ) as unknown as Collections
  instance = { ...collections, demo: base.demo, session: base.session, requests: new Map(), save }
  save()
  return instance
}

export function resetDatabase(): void {
  instance = null
  localStorage.removeItem(KEY)
}

export function fail(
  status: number,
  code: string,
  params?: Record<string, unknown>,
  errors?: { field: string; code: string; message: string }[],
): never {
  throw new ApiError({ status, code, message: '', params, errors })
}

export function found<T>(item: T | undefined | null): T {
  return item ?? fail(404, 'not_found')
}

export function checkVersion(current: number, sent: number): void {
  if (current !== sent) fail(409, 'version_conflict', { version: current })
}

/** Runs once per requestId; repeating it returns the first result, a different payload is refused. */
export function once<T>(db: MockDb, requestId: string, payload: unknown, run: () => T): T {
  const fingerprint = JSON.stringify(payload)
  const earlier = db.requests.get(requestId)
  if (earlier) {
    if (earlier.fingerprint !== fingerprint) fail(409, 'request_mismatch')
    return earlier.result as T
  }
  const result = run()
  db.requests.set(requestId, { fingerprint, result })
  return result
}

export const isoOf = isoSeconds
export const isoOrNull = (instant: number | null): string | null => (instant === null ? null : isoOf(instant))

export function writeAudit(
  db: MockDb,
  actor: StoredStaff,
  action: string,
  subject: StoredAudit['subject'],
  summary: string | null = null,
): void {
  db.audit.put({
    id: newRequestId(),
    at: isoOf(Date.now()),
    actor: { id: actor.id, name: actor.name, role: actor.role },
    action,
    subject,
    summary,
  })
}

export function staffStep<S>(actor: StoredStaff, from: S, to: S, reason: string | null = null) {
  return { at: isoOf(Date.now()), from, to, actor: 'staff' as HistoryActor, actorName: actor.name, reason }
}

let failure: { code: string; status: number; after: boolean } | null = null

/**
 * Test hook: the next write fails. With `after` the "server" does its work and only the answer
 * is lost, which is when sending the same request again must not do it twice.
 */
export function failNextWrite(code: string, status: number, after = false): void {
  failure = { code, status, after }
}

function wait(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    const abort = () => reject(new DOMException('Aborted', 'AbortError'))
    if (signal?.aborted) return abort()
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', abort)
      resolve()
    }, ms)
    signal?.addEventListener('abort', () => {
      clearTimeout(timer)
      abort()
    })
  })
}

const LATENCY = 160

let calls = 0

/** How many answers are still on their way; tests measure a page only when there are none. */
export const callsInFlight = () => calls

/** `account` is any complete session, also one that still has a temporary password. */
type Access = 'public' | 'account' | Role

/** The refusals that close the panel are noticed here, as the API client does with real answers. */
function refuse(status: number, code: string): never {
  noticeRefusal(code)
  fail(status, code)
}

/** Answers like the server would: after a moment, only to a complete session, with a copy of the data. */
export async function mockCall<T>(
  access: Access,
  run: (db: MockDb, actor: StoredStaff) => T | Promise<T>,
  signal?: AbortSignal,
): Promise<T> {
  calls++
  try {
    return await answer(access, run, signal)
  } finally {
    calls--
  }
}

async function answer<T>(
  access: Access,
  run: (db: MockDb, actor: StoredStaff) => T | Promise<T>,
  signal?: AbortSignal,
): Promise<T> {
  await wait(LATENCY, signal)
  // Reads can be aborted and pass a signal; writes never do.
  const broken = signal ? null : failure
  if (broken) failure = null
  if (broken && !broken.after) fail(broken.status, broken.code)
  const db = database()
  const actor = db.session ? db.staff.get(db.session.staffId) : undefined
  if (access !== 'public') {
    if (!db.session || !actor || !actor.active) refuse(401, 'unauthenticated')
    if (db.session.step !== 'complete') refuse(401, 'two_factor_required')
    if (access === 'admin' && actor.role !== 'admin') fail(403, 'forbidden')
    if (access !== 'account' && actor.mustChangePassword) refuse(403, 'password_change_required')
  }
  const result = await run(db, actor as StoredStaff)
  if (broken) fail(broken.status, broken.code)
  return structuredClone(result)
}

export function pageOf<T>(items: T[], page = 1, pageSize = 20) {
  const size = Math.min(100, Math.max(1, pageSize))
  return { items: items.slice((page - 1) * size, page * size), total: items.length, page, pageSize: size }
}
