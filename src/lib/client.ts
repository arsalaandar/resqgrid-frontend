import type { Session } from "./types";

const STORAGE_KEY = "resqgrid.session";
const REQUEST_TIMEOUT_MS = 90_000;
const SLOW_AFTER_MS = 4_000;

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

/* ---------- session store (tabs keep it for a reload, not after closing) ---------- */

function load(): Session | null {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as Session) : null;
  } catch {
    return null;
  }
}

let session: Session | null = load();
const sessionSubs = new Set<() => void>();

export function subscribeSession(fn: () => void) {
  sessionSubs.add(fn);
  return () => {
    sessionSubs.delete(fn);
  };
}
export const getSession = () => session;

export function setSession(next: Session | null) {
  session = next;
  try {
    if (next) sessionStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    else sessionStorage.removeItem(STORAGE_KEY);
  } catch {
    /* storage unavailable: the session just lives in memory */
  }
  sessionSubs.forEach((fn) => fn());
}

/* ---------- "server is slow" signal (the free demo server sleeps when idle) ---------- */

let slowCount = 0;
const slowSubs = new Set<() => void>();
export function subscribeSlow(fn: () => void) {
  slowSubs.add(fn);
  return () => {
    slowSubs.delete(fn);
  };
}
export const getSlowCount = () => slowCount;
function bumpSlow(by: number) {
  slowCount += by;
  slowSubs.forEach((fn) => fn());
}

/* ---------- error messages ---------- */

function fieldName(loc: unknown): string {
  if (!Array.isArray(loc)) return "";
  const parts = loc.filter((p) => p !== "body" && p !== "query");
  return parts.map(String).join(" ").replace(/_/g, " ");
}

function messageFrom(status: number, body: unknown): string {
  if (status === 429) return "Too many attempts. Wait a minute, then try again.";
  if (body && typeof body === "object") {
    const b = body as { detail?: unknown; error?: unknown };
    if (typeof b.detail === "string") return b.detail;
    if (Array.isArray(b.detail)) {
      return b.detail
        .map((d: { loc?: unknown; msg?: string }) => {
          const f = fieldName(d.loc);
          return f ? `${f}: ${d.msg ?? "invalid"}` : (d.msg ?? "invalid");
        })
        .join(". ");
    }
    if (typeof b.error === "string") return b.error;
  }
  if (status >= 500) return "The server had a problem. Try again in a moment.";
  return `Request failed (${status}).`;
}

/* ---------- requests ---------- */

type Query = Record<string, string | number | boolean | null | undefined>;
interface Options {
  method?: string;
  body?: unknown;
  form?: FormData;
  query?: Query;
  auth?: boolean;
  /** "blob" returns the raw bytes, used for photos. */
  responseType?: "json" | "blob";
  headers?: Record<string, string>;
}

async function send(path: string, o: Options, token?: string): Promise<Response> {
  const url = new URL(path, window.location.origin);
  for (const [k, v] of Object.entries(o.query ?? {})) {
    if (v !== undefined && v !== null && v !== "") url.searchParams.set(k, String(v));
  }
  const headers: Record<string, string> = { Accept: "application/json", ...o.headers };
  if (token) headers.Authorization = `Bearer ${token}`;
  let body: BodyInit | undefined;
  if (o.form) body = o.form; // the browser sets the multipart boundary
  else if (o.body !== undefined) {
    headers["Content-Type"] = "application/json";
    body = JSON.stringify(o.body);
  }

  const ctl = new AbortController();
  const killer = setTimeout(() => ctl.abort(), REQUEST_TIMEOUT_MS);
  let flagged = false;
  const slowTimer = setTimeout(() => {
    flagged = true;
    bumpSlow(1);
  }, SLOW_AFTER_MS);
  try {
    return await fetch(url, { method: o.method ?? "GET", headers, body, signal: ctl.signal });
  } finally {
    clearTimeout(killer);
    clearTimeout(slowTimer);
    if (flagged) bumpSlow(-1);
  }
}

/*
 * Refresh tokens rotate and the backend treats reuse of an old one as theft.
 * So only one refresh may be in flight: parallel 401s all wait for the same
 * result instead of each spending the same refresh token.
 */
let refreshing: Promise<boolean> | null = null;

function refreshOnce(): Promise<boolean> {
  if (!refreshing) {
    refreshing = doRefresh().finally(() => {
      refreshing = null;
    });
  }
  return refreshing;
}

async function doRefresh(): Promise<boolean> {
  const current = session;
  if (!current) return false;
  try {
    const res = await send("/api/v1/auth/refresh", {
      method: "POST",
      body: { refresh_token: current.refreshToken },
    });
    if (!res.ok) {
      setSession(null);
      return false;
    }
    const d = await res.json();
    setSession({
      ...current,
      accessToken: d.access_token,
      refreshToken: d.refresh_token,
      role: d.role,
    });
    return true;
  } catch {
    return false; // network trouble: keep the session and let the caller report it
  }
}

const OFFLINE = "Can't reach the server. Check your connection and try again.";

export async function api<T>(path: string, o: Options = {}): Promise<T> {
  const useAuth = o.auth !== false;
  const tokenUsed = useAuth ? session?.accessToken : undefined;

  let res: Response;
  try {
    res = await send(path, o, tokenUsed);
  } catch {
    throw new ApiError(0, OFFLINE);
  }

  if (res.status === 401 && useAuth && session) {
    // Another request may already have refreshed while this one was in flight.
    const alreadyRefreshed = session.accessToken !== tokenUsed;
    const ok = alreadyRefreshed || (await refreshOnce());
    if (!ok) {
      if (!session) throw new ApiError(401, "Your session has expired. Sign in again.");
      throw new ApiError(0, OFFLINE);
    }
    try {
      res = await send(path, o, session?.accessToken);
    } catch {
      throw new ApiError(0, OFFLINE);
    }
  }

  if (res.ok && o.responseType === "blob") return (await res.blob()) as T;

  const text = await res.text();
  let data: unknown = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    /* non-JSON body */
  }
  if (!res.ok) throw new ApiError(res.status, messageFrom(res.status, data));
  return data as T;
}

export async function signOut() {
  const s = session;
  setSession(null);
  if (s) {
    try {
      await send("/api/v1/auth/logout", { method: "POST", body: { refresh_token: s.refreshToken } });
    } catch {
      /* already signed out locally */
    }
  }
}
