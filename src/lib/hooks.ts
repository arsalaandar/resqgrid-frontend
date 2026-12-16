import { useEffect, useState, useSyncExternalStore } from "react";
import { api, getSession, getSlowCount, subscribeSession, subscribeSlow } from "./client";
import { errMsg } from "./format";
import type { IncidentOptions, Session } from "./types";

export function useSession(): Session | null {
  return useSyncExternalStore(subscribeSession, getSession);
}

export function useSlowServer(): boolean {
  return useSyncExternalStore(subscribeSlow, getSlowCount) > 0;
}

export function useFetch<T>(fn: () => Promise<T>, deps: unknown[]) {
  const [state, setState] = useState<{ data: T | null; error: string | null; loading: boolean }>({
    data: null,
    error: null,
    loading: true,
  });
  const [tick, setTick] = useState(0);

  useEffect(() => {
    let alive = true;
    setState((s) => ({ ...s, loading: true, error: null }));
    fn()
      .then((data) => alive && setState({ data, error: null, loading: false }))
      .catch((e) => alive && setState({ data: null, error: errMsg(e), loading: false }));
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, tick]);

  return { ...state, reload: () => setTick((t) => t + 1) };
}

let optionsPromise: Promise<IncidentOptions> | null = null;
function loadOptions() {
  if (!optionsPromise) {
    optionsPromise = api<IncidentOptions>("/api/v1/incidents/options", { auth: false }).catch((e) => {
      optionsPromise = null;
      throw e;
    });
  }
  return optionsPromise;
}

export function useIncidentOptions() {
  const [opts, setOpts] = useState<IncidentOptions | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    loadOptions()
      .then(setOpts)
      .catch((e) => setError(errMsg(e)));
  }, []);
  return { opts, error };
}

const tehsilCache = new Map<string, string[]>();

export function useTehsils(district: string): string[] {
  const [list, setList] = useState<string[]>(() => tehsilCache.get(district) ?? []);
  useEffect(() => {
    if (!district) {
      setList([]);
      return;
    }
    const cached = tehsilCache.get(district);
    if (cached) {
      setList(cached);
      return;
    }
    let alive = true;
    api<{ tehsils: string[] }>("/api/v1/incidents/options/tehsils", {
      auth: false,
      query: { district },
    })
      .then((r) => {
        tehsilCache.set(district, r.tehsils);
        if (alive) setList(r.tehsils);
      })
      .catch(() => alive && setList([]));
    return () => {
      alive = false;
    };
  }, [district]);
  return list;
}
