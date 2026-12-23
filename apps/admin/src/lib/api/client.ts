import { ApiError, type Problem } from './problem'

export type ApiInit = {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'
  body?: unknown
  signal?: AbortSignal
  /** Sent as If-None-Match; `apiConditional` then resolves to `null` on a 304. */
  etag?: string | null
}

const BASE = '/api/panel/v1'

/** Why the server closed the panel: the session is gone, or its password has to be replaced first. */
export type SessionRefusal = 'signedOut' | 'passwordChange'

const refusals: Record<string, SessionRefusal> = {
  unauthenticated: 'signedOut',
  two_factor_required: 'signedOut',
  password_change_required: 'passwordChange',
}

type Listener = (refusal: SessionRefusal) => void
const listeners = new Set<Listener>()

/** Called whenever an answer closes the panel, whichever screen asked. */
export function onSessionRefused(listener: Listener): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function noticeRefusal(code: string): void {
  if (Object.hasOwn(refusals, code)) for (const listener of listeners) listener(refusals[code])
}

async function send(path: string, init: ApiInit, base: string): Promise<Response> {
  const method = init.method ?? 'GET'
  const headers: Record<string, string> = {
    Accept: 'application/json',
    'Accept-Language': document.documentElement.lang || 'ar',
  }
  if (method !== 'GET') headers['X-Maq3ad-Client'] = 'panel/1'
  if (init.body !== undefined) headers['Content-Type'] = 'application/json'
  if (init.etag) headers['If-None-Match'] = init.etag

  let response: Response
  try {
    response = await fetch(`${base}${path}`, {
      method,
      headers,
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
      signal: init.signal,
      credentials: 'same-origin',
      // Staff screens show personal data: nothing of them stays in the browser's cache.
      cache: 'no-store',
    })
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') throw error
    throw new ApiError({ status: 0, code: 'network_error', message: '' })
  }
  if (response.ok || response.status === 304) return response

  let problem: Problem
  try {
    problem = { ...((await response.json()) as Problem), status: response.status }
  } catch {
    problem = { status: response.status, code: 'unexpected_response', message: '' }
  }
  noticeRefusal(problem.code)
  const wait = Number(response.headers.get('Retry-After'))
  throw new ApiError(problem, Number.isFinite(wait) && wait > 0 ? wait : null)
}

/** Calls the staff API. `path` is relative to /api/panel/v1. Throws `ApiError`. */
export async function api<T>(path: string, init: ApiInit = {}, base = BASE): Promise<T> {
  const response = await send(path, init, base)
  if (response.status === 204) return undefined as T
  return (await response.json()) as T
}

/** Like `api`, for endpoints that support ETags: `null` means "unchanged". */
export async function apiConditional<T>(
  path: string,
  init: ApiInit = {},
): Promise<{ data: T; etag: string | null } | null> {
  const response = await send(path, init, BASE)
  if (response.status === 304) return null
  return { data: (await response.json()) as T, etag: response.headers.get('ETag') }
}

/** Builds a query string from the parameters that have a value. Never pass personal data here. */
export function query(params: Record<string, string | number | boolean | null | undefined>): string {
  const search = new URLSearchParams()
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== '' && value !== false) search.set(key, String(value))
  }
  const text = search.toString()
  return text ? `?${text}` : ''
}

/**
 * One id per intent (a click on "book", "move", "cancel"): keep it and resend the same
 * value when retrying, so the server can tell a retry from a second request.
 */
export function newRequestId(): string {
  return crypto.randomUUID().replace(/-/g, '')
}
