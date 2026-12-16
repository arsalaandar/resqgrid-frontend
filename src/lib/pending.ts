import { ApiError, api } from "./client";
import type { IncidentSummary } from "./types";

/*
 * Reports waiting to be sent live in IndexedDB until the server confirms them.
 * Each one keeps its Idempotency-Key, so sending it twice never creates two incidents.
 */

const DB_NAME = "resqgrid";
const STORE = "pending-reports";

export interface PendingReport {
  key: string;
  userId: number;
  body: unknown;
  voice: Blob | null;
  createdAt: number;
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") return reject(new Error("IndexedDB is not available."));
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE, { keyPath: "key" });
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function run<T>(mode: IDBTransactionMode, make: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await openDb();
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(STORE, mode);
      const req = make(tx.objectStore(STORE));
      tx.oncomplete = () => resolve(req.result);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

export async function savePending(r: PendingReport): Promise<void> {
  await run("readwrite", (s) => s.put(r));
}

export async function deletePending(key: string): Promise<void> {
  await run("readwrite", (s) => s.delete(key));
}

export async function listPending(userId: number): Promise<PendingReport[]> {
  const all = await run<PendingReport[]>("readonly", (s) => s.getAll() as IDBRequest<PendingReport[]>);
  return all.filter((r) => r.userId === userId).sort((a, b) => a.createdAt - b.createdAt);
}

/* ---------- sending ---------- */

export type SendResult =
  | { kind: "sent"; incidentId: number; voiceFailed: boolean }
  | { kind: "retry" } // no connection or a server problem: keep it and try again later
  | { kind: "rejected"; message: string }; // the server said no: retrying will not help

/** Trouble that may pass: no network, a timeout, a server error, an expired login, rate limits. */
function retryable(err: unknown): boolean {
  if (!(err instanceof ApiError)) return true;
  return err.status === 0 || err.status >= 500 || err.status === 401 || err.status === 408 || err.status === 429;
}

function voiceName(blob: Blob): string {
  if (blob.type.includes("mp4")) return "voice.m4a";
  if (blob.type.includes("ogg")) return "voice.ogg";
  return "voice.webm";
}

async function sendPending(r: PendingReport): Promise<SendResult> {
  let created: IncidentSummary;
  try {
    created = await api<IncidentSummary>("/api/v1/incidents", {
      method: "POST",
      body: r.body,
      headers: { "Idempotency-Key": r.key },
    });
  } catch (err) {
    if (retryable(err)) return { kind: "retry" };
    return { kind: "rejected", message: err instanceof Error ? err.message : "The report was refused." };
  }

  let voiceFailed = false;
  if (r.voice) {
    const form = new FormData();
    form.append("file", r.voice, voiceName(r.voice));
    try {
      await api(`/api/v1/incidents/${created.id}/voice`, { method: "POST", form });
    } catch (err) {
      // 409 means an earlier try already attached it.
      if (err instanceof ApiError && err.status === 409) {
        /* already there */
      } else if (retryable(err)) {
        return { kind: "retry" }; // the same key brings back the same incident next time
      } else {
        voiceFailed = true;
      }
    }
  }
  return { kind: "sent", incidentId: created.id, voiceFailed };
}

/* A send that the report form started itself, so the background sender skips it. */
const inFlight = new Set<string>();

export async function sendNow(r: PendingReport): Promise<SendResult> {
  inFlight.add(r.key);
  try {
    return await sendPending(r);
  } finally {
    inFlight.delete(r.key);
  }
}

/* ---------- background sending and the banner's state ---------- */

export interface PendingState {
  waiting: number;
  sending: boolean;
  sent: { incidentId: number; voiceFailed: boolean }[];
  refused: string[];
}

let state: PendingState = { waiting: 0, sending: false, sent: [], refused: [] };
const subs = new Set<() => void>();

export function subscribePending(fn: () => void) {
  subs.add(fn);
  return () => {
    subs.delete(fn);
  };
}
export const getPendingState = () => state;

function update(patch: Partial<PendingState>) {
  state = { ...state, ...patch };
  subs.forEach((fn) => fn());
}

export function dismissPendingNotices() {
  update({ sent: [], refused: [] });
}

/** Updates the "waiting" count on the banner without sending anything. */
export async function refreshPending(userId: number): Promise<void> {
  const items = await listPending(userId).catch(() => []);
  update({ waiting: items.length });
}

let flushing = false;

export async function flushPending(userId: number): Promise<void> {
  if (flushing) return;
  flushing = true;
  update({ sending: true });
  try {
    const items = (await listPending(userId).catch(() => [])).filter((i) => !inFlight.has(i.key));
    update({ waiting: items.length });

    for (const item of items) {
      const result = await sendNow(item);
      if (result.kind === "retry") break; // still offline, so the rest wait too

      await deletePending(item.key).catch(() => undefined);
      if (result.kind === "sent") {
        update({
          sent: [...state.sent, { incidentId: result.incidentId, voiceFailed: result.voiceFailed }],
          waiting: state.waiting - 1,
        });
      } else {
        update({ refused: [...state.refused, result.message], waiting: state.waiting - 1 });
      }
    }
  } finally {
    flushing = false;
    update({ sending: false });
  }
}