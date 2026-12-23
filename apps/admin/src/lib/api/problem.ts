/** The error body every API failure carries (docs/api-contract.md, "Errors"). */
export type Problem = {
  status: number
  code: string
  message: string
  params?: Record<string, unknown>
  errors?: { field: string; code: string; message: string }[]
  traceId?: string
}

export class ApiError extends Error {
  readonly status: number
  readonly code: string
  readonly params: Record<string, unknown>
  readonly fieldErrors: { field: string; code: string; message: string }[]
  readonly traceId: string | null
  /** Seconds to wait before trying again; only on `rate_limited`. */
  readonly retryAfter: number | null

  constructor(problem: Problem, retryAfter: number | null = null) {
    super(problem.message)
    this.name = 'ApiError'
    this.status = problem.status
    this.code = problem.code
    this.params = problem.params ?? {}
    this.fieldErrors = problem.errors ?? []
    this.traceId = problem.traceId ?? null
    this.retryAfter = retryAfter
  }
}

export function isApiError(error: unknown, code?: string): error is ApiError {
  return error instanceof ApiError && (code === undefined || error.code === code)
}

/** The request may or may not have reached the server, so it is safe to repeat with the same requestId. */
export function isNetworkError(error: unknown): boolean {
  return isApiError(error, 'network_error') || (isApiError(error) && error.status >= 500)
}

export function isAbort(error: unknown): boolean {
  return error instanceof DOMException && error.name === 'AbortError'
}
