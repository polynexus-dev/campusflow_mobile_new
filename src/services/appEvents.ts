// App-wide event bus. httpClient publishes request outcomes here and
// <GlobalStatus /> turns them into UI states (reconnecting, maintenance,
// rate limited, timeout, slow request) so screens don't each re-implement them.

export type AppEventName =
  | "session-expired"
  | "maintenance"
  | "rate-limited"
  | "timeout"
  | "network-error"
  | "request-ok"
  | "request-slow"
  | "request-settled";

type Listener = (payload?: any) => void;
const listeners = new Map<AppEventName, Set<Listener>>();

export const onAppEvent = (name: AppEventName, fn: Listener) => {
  if (!listeners.has(name)) listeners.set(name, new Set());
  listeners.get(name)!.add(fn);
  return () => {
    listeners.get(name)?.delete(fn);
  };
};

export const emitAppEvent = (name: AppEventName, payload?: any) => {
  listeners.get(name)?.forEach((fn) => {
    try {
      fn(payload);
    } catch (e) {
      if (__DEV__) console.warn(`[appEvents] listener for "${name}" failed`, e);
    }
  });
};

/** Seconds from a Retry-After header (seconds or HTTP date), or null. */
export const parseRetryAfter = (value?: string | null): number | null => {
  if (!value) return null;
  const secs = Number(value);
  if (Number.isFinite(secs)) return Math.max(0, Math.round(secs));
  const date = Date.parse(value);
  return Number.isNaN(date) ? null : Math.max(0, Math.round((date - Date.now()) / 1000));
};
