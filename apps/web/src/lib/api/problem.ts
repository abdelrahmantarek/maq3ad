/** The error body every API failure carries (docs/api-contract.md, "Errors"). */
export type Problem = {
  status: number;
  code: string;
  message: string;
  params?: Record<string, unknown>;
  errors?: { field: string; code: string; message: string }[];
  traceId?: string;
};

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly params: Record<string, unknown>;
  readonly fieldErrors: { field: string; code: string; message: string }[];
  readonly traceId: string | null;

  constructor(problem: Problem) {
    super(problem.message);
    this.name = "ApiError";
    this.status = problem.status;
    this.code = problem.code;
    this.params = problem.params ?? {};
    this.fieldErrors = problem.errors ?? [];
    this.traceId = problem.traceId ?? null;
  }
}

/** A request that never reached the server or came back unreadable. */
export function networkProblem(): Problem {
  return { status: 0, code: "network_error", message: "" };
}

export function isApiError(error: unknown, code?: string): error is ApiError {
  return error instanceof ApiError && (code === undefined || error.code === code);
}
