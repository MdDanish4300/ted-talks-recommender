import { useEffect, useRef, useState } from "react";

const persistedStateEvent = "tedwise:persisted-state";

export function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every(item => typeof item === "string");
}

export function usePersistedState<T>(
  key: string,
  initialValue: T,
  isValid: (value: unknown) => value is T = (_value): _value is T => true,
  synchronize = false,
) {
  const initialValueRef = useRef(initialValue);
  const isValidRef = useRef(isValid);
  const [value, setValue] = useState<T>(initialValue);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const read = () => {
      try {
        const saved = window.localStorage.getItem(key);
        if (saved === null) return initialValueRef.current;
        const parsed: unknown = JSON.parse(saved);
        if (isValidRef.current(parsed)) return parsed;
        window.localStorage.removeItem(key);
      } catch {
        window.localStorage.removeItem(key);
      }
      return initialValueRef.current;
    };

    setValue(read());
    setReady(true);

    const sync = (event: Event) => {
      if (event instanceof StorageEvent && event.key !== key && event.key !== null) return;
      if (event instanceof CustomEvent && event.detail?.key !== key) return;
      const next = read();
      setValue(current => JSON.stringify(current) === JSON.stringify(next) ? current : next);
    };

    if (synchronize) {
      window.addEventListener("storage", sync);
      window.addEventListener(persistedStateEvent, sync);
    }
    return () => {
      if (synchronize) {
        window.removeEventListener("storage", sync);
        window.removeEventListener(persistedStateEvent, sync);
      }
    };
  }, [key]);

  useEffect(() => {
    if (!ready) return;
    try {
      window.localStorage.setItem(key, JSON.stringify(value));
      if (synchronize) window.dispatchEvent(new CustomEvent(persistedStateEvent, { detail: { key } }));
    } catch {
      // Storage can be unavailable or full; keep the in-memory value usable.
    }
  }, [key, ready, value]);

  return [value, setValue, ready] as const;
}
