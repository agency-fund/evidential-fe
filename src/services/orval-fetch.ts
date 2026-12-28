import { currentSessionToken } from '@/providers/use-auth-storage';
import { API_BASE_URL } from '@/services/constants';
import { API_401_EVENT } from '@/providers/auth-provider';
import { DwhErrorCode, DwhErrorResponse, HTTPValidationError } from '@/api/methods.schemas';

const messageFromBody = (status: number, data: unknown): string => {
  if (data !== null && typeof data === 'object') {
    const body = data as { message?: unknown; detail?: unknown };
    if (typeof body.message === 'string') {
      return body.message;
    }
    if (typeof body.detail === 'string') {
      return body.detail;
    }
  }
  return `HTTP ${status}`;
};

/** The API request that failed. path includes the query string. */
export interface ApiRequestInfo {
  method: string;
  path: string;
}

/**
 * Error raised when the FastAPI backend returned an unsuccessful response.
 */
export class ApiError extends Error {
  constructor(
    public readonly response: { status: number; data: unknown },
    public readonly request: ApiRequestInfo | null = null,
  ) {
    super(messageFromBody(response.status, response.data));
    this.name = 'ApiError';
  }
}

/**
 * Error raised when the backend rejected the request we sent as invalid: a 422 whose body is a Pydantic
 * HTTPValidationError. `message` lists each problem on its own line. Not to be confused with a ZodError, which is
 * raised locally before any request is sent.
 */
export class ApiRequestValidationError extends ApiError {
  public readonly data: HTTPValidationError;

  constructor(response: { status: 422; data: HTTPValidationError }, request: ApiRequestInfo | null = null) {
    super(response, request);
    this.name = 'ApiRequestValidationError';
    this.data = response.data;
    const problems = (response.data.detail ?? []).map((detail) => `${detail.loc.join('.')}: ${detail.msg}`);
    if (problems.length > 0) {
      this.message = problems.join('\n');
    }
  }
}

/**
 * Error raised when the backend classified a data warehouse failure and answered with a DwhErrorResponse. `message`
 * is the response's user-facing summary; the other fields carry its structured detail.
 */
export class ApiDwhError extends ApiError {
  public readonly code: DwhErrorCode;
  public readonly hint: string | null;
  public readonly hintCommand: string | null;
  public readonly dwhMessage: string | null;
  public readonly tableName: string | null;
  public readonly requestId: string | null;

  constructor(response: { status: number; data: DwhErrorResponse }, request: ApiRequestInfo | null = null) {
    super(response, request);
    this.name = 'ApiDwhError';
    this.code = response.data.code;
    this.hint = response.data.hint ?? null;
    this.hintCommand = response.data.hint_command ?? null;
    this.dwhMessage = response.data.dwh_message ?? null;
    this.tableName = response.data.table_name ?? null;
    this.requestId = response.data.request_id ?? null;
  }
}

const DWH_ERROR_CODES: readonly string[] = Object.values(DwhErrorCode);

export const isDwhErrorResponse = (data: unknown): data is DwhErrorResponse => {
  if (data === null || typeof data !== 'object') {
    return false;
  }
  const body = data as { message?: unknown; code?: unknown };
  return typeof body.message === 'string' && typeof body.code === 'string' && DWH_ERROR_CODES.includes(body.code);
};

/**
 * Error raised when fetch() rejected, which browsers do for network failures and for responses blocked by CORS. The
 * browser does not tell us which of those happened.
 */
export class ApiNetworkError extends Error {
  constructor(options?: { cause?: unknown }) {
    super(
      'The request did not complete. Check your connection and try again. If the problem continues, contact support.',
      options,
    );
    this.name = 'ApiNetworkError';
  }
}

export const isApiDwhError = (err: unknown): err is ApiDwhError => err instanceof ApiDwhError;

export const getErrorMessage = (err: unknown): string => (err instanceof Error ? err.message : String(err));

const getBody = async (c: Response): Promise<unknown> => {
  const contentType = c.headers.get('content-type');
  if (contentType && contentType.includes('application/json')) {
    return c.json();
  }
  if (contentType && contentType.includes('text/csv')) {
    return c.text();
  }
  if (c.status === 204) {
    return null;
  }
  if (c.status === 304) {
    // not modified
    return null;
  }
  const text = await c.text();
  return text === '' ? null : text;
};

// Returns headers to send with API requests. If we currently have a session token in localStorage, we also send that. Note
// that this means we may generate requests that do not contain the session token.
const getHeaders = (options: RequestInit) => {
  const sessionToken = currentSessionToken();
  return {
    ...options.headers,
    'Content-Type': 'application/json',
    ...(sessionToken && { Authorization: 'Bearer ' + sessionToken }),
  };
};

const sendCustomLogoutEvent = () => {
  window.dispatchEvent(new CustomEvent(API_401_EVENT));
};

/**
 * orvalFetch is used by Orval's generated API clients as the "fetcher". It handles all API requests made by the Orval
 * code.
 *
 * It takes care of:
 * - Adding authentication headers (from localstorage)
 * - Processing responses (reading the body and handling content-type variations)
 * - Handling errors in a consistent way
 *
 * When an API call succeeds, the data is returned directly.
 *
 * When an API call fails (non-2xx response):
 * - For regular function calls: the error is thrown.
 * - For data loading hooks: the error appears in the `error` property.
 * - For mutation triggers: the error is thrown when trigger is invoked.
 *
 * When fetch() itself rejects (network failure or a CORS-blocked response), an ApiNetworkError is thrown.
 *
 * The thrown error may be inspected; if it is an ApiRequestValidationError or an ApiDwhError, you can extract structured
 * information from the error.
 *
 * See orval.config.ts for configuration details.
 */
export const orvalFetch = async <T>(path: string, options: RequestInit): Promise<T> => {
  const requestUrl = new URL(path, API_BASE_URL);
  const requestInit: RequestInit = {
    ...options,
    headers: getHeaders(options),
  };
  const request = new Request(requestUrl, requestInit);
  let response: Response;
  try {
    response = await fetch(request);
  } catch (err) {
    if (err instanceof TypeError) {
      throw new ApiNetworkError({ cause: err });
    }
    throw err;
  }
  const data = await getBody(response);

  if (request.headers.has('Authorization') && response.status === 401) {
    // Orval doesn't allow us to pass through context so we cannot invoke the logout() handler directly; instead,
    // we trigger a custom event which auth-provider will react to.
    sendCustomLogoutEvent();
  }
  const result = { status: response.status, data: data, headers: response.headers };
  const requestInfo: ApiRequestInfo = { method: request.method, path: requestUrl.pathname + requestUrl.search };
  if (result.status === 422 && Array.isArray((data as { detail?: unknown } | null)?.detail)) {
    throw new ApiRequestValidationError({ ...result, status: 422, data: data as HTTPValidationError }, requestInfo);
  } else if (response.status < 200 || response.status >= 300) {
    if (isDwhErrorResponse(data)) {
      throw new ApiDwhError({ ...result, data }, requestInfo);
    }
    throw new ApiError(result, requestInfo);
  }
  return data as T;
};

/**
 * The error type of every Orval-generated hook. Orval requires this export, and passes it the error bodies declared in
 * the OpenAPI spec.
 *
 * We ignore those, because requests also fail in ways the spec does not declare, such as a dropped connection or a
 * proxy's 502. To handle a specific failure, check the error with `instanceof`:
 * - ApiNetworkError: the request did not complete (network failure or a CORS-blocked response).
 * - ApiError: any non-2xx response; `message` is human-readable and `response` holds the status and body.
 * - ApiRequestValidationError: an ApiError for a 422 whose body is a Pydantic HTTPValidationError.
 * - ApiDwhError: an ApiError for a data warehouse failure, classified by `code`.
 */
// eslint-disable-next-line @typescript-eslint/no-unused-vars
export type ErrorType<GeneratedErrorPayload> = Error;
