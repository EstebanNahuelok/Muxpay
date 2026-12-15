import { useCallback, useEffect, useRef, useState } from "react";

interface Polled<T> {
  data: T | undefined;
  error: unknown;
  refresh: () => void;
}

/**
 * Calls `load` now and every `intervalMs`, keeping the last good value while a refresh is
 * in flight or fails. A null `load` pauses polling and clears the value.
 */
export function usePolling<T>(load: (() => Promise<T>) | null, intervalMs: number): Polled<T> {
  const [data, setData] = useState<T | undefined>(undefined);
  const [error, setError] = useState<unknown>(null);
  const [tick, setTick] = useState(0);
  const latest = useRef(load);
  latest.current = load;
  const active = load !== null;

  useEffect(() => {
    if (!active) {
      setData(undefined);
      return;
    }
    let cancelled = false;
    const run = () =>
      latest.current?.().then(
        (value) => {
          if (cancelled) return;
          setData(value);
          setError(null);
        },
        (reason) => !cancelled && setError(reason),
      );
    run();
    const timer = window.setInterval(run, intervalMs);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [active, intervalMs, tick]);

  const refresh = useCallback(() => setTick((value) => value + 1), []);
  return { data, error, refresh };
}

/** A value kept in localStorage. Setting null removes it. */
export function useStored(key: string): [string | null, (value: string | null) => void] {
  const [value, setValue] = useState(() => localStorage.getItem(key));
  const store = useCallback(
    (next: string | null) => {
      if (next === null) localStorage.removeItem(key);
      else localStorage.setItem(key, next);
      setValue(next);
    },
    [key],
  );
  return [value, store];
}
