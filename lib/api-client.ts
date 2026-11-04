/**
 * Single browser-side entry point to the care API. Every call goes through the
 * same-origin BFF (/api/demo/*), which attaches the HttpOnly session and renews
 * it when needed. Errors are typed so screens can tell a conflict (409) or a
 * missing record (404) from an outage, and nothing is ever silently faked.
 */

export class ApiError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
    this.name = "ApiError";
  }
  get isConflict() { return this.status === 409; }
  get isNotFound() { return this.status === 404; }
  get isUnavailable() { return this.status === 503 || this.status === 0; }
}

const FRIENDLY: Record<number, string> = {
  400: "Some details need attention.",
  403: "Your role cannot perform this action.",
  404: "This record is not available.",
  409: "This changed since you opened it. Reload to see the latest version.",
  413: "That file is too large.",
  429: "Too many requests. Wait a moment and try again.",
  503: "The care service is unavailable. Try again shortly.",
};

function redirectToSignIn() {
  if (typeof window === "undefined") return;
  const next = `${window.location.pathname}${window.location.search}`;
  window.location.assign(`/login?expired=1&next=${encodeURIComponent(next)}`);
}

export async function api<T>(path: string, method = "GET", body?: unknown, init?: { signal?: AbortSignal }): Promise<T> {
  const response = await request(path, method, body, init);
  if (response.status === 204) return null as T;
  const text = await response.text();
  return (text ? JSON.parse(text) : null) as T;
}

/** Binary response (a generated PDF), with the same error handling as {@link api}. */
export async function apiBlob(path: string, method = "GET", body?: unknown): Promise<Blob> {
  return (await request(path, method, body)).blob();
}

async function request(path: string, method: string, body?: unknown, init?: { signal?: AbortSignal }): Promise<Response> {
  let response: Response;
  try {
    response = await fetch(`/api/demo/${path}`, {
      method,
      headers: body === undefined || body instanceof FormData ? undefined : { "Content-Type": "application/json" },
      body: body === undefined ? undefined : body instanceof FormData ? body : JSON.stringify(body),
      cache: "no-store",
      signal: init?.signal,
    });
  } catch (error) {
    if ((error as Error).name === "AbortError") throw error;
    throw new ApiError(FRIENDLY[503], 0);
  }
  if (response.status === 401) {
    redirectToSignIn();
    throw new ApiError("Your session has ended. Sign in again.", 401);
  }
  if (!response.ok) {
    const detail = await response.json().catch(() => ({} as Record<string, unknown>));
    const message = (detail.error ?? detail.detail ?? FRIENDLY[response.status] ?? `Request failed (${response.status})`) as string;
    throw new ApiError(message, response.status);
  }
  return response;
}

/** Message suitable for the UI from any thrown value. */
export function errorMessage(error: unknown, fallback = "Something went wrong."): string {
  return error instanceof Error && error.message ? error.message : fallback;
}

/** API timestamps are UTC; some arrive without a zone designator. */
export function parseUtc(iso: string | null | undefined): Date | null {
  if (!iso) return null;
  const date = new Date(/[zZ]|[+-]\d\d:?\d\d$/.test(iso) ? iso : `${iso.replace(" ", "T")}Z`);
  return Number.isNaN(date.getTime()) ? null : date;
}
