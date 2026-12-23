import { useCallback, useEffect, useRef, useState } from "react";

export const AUTO_DISMISS_DURATION_MS = 4_000;

type ValueUpdater<T> = T | ((current: T) => T);

/**
 * Keeps short-lived feedback visible for a predictable amount of time.
 * Replacing the value resets the timer, and clearing it cancels the timer.
 */
export function useAutoDismissValue<T>(
  initialValue: T,
  isEmpty: (value: T) => boolean,
  durationMs = AUTO_DISMISS_DURATION_MS
) {
  const [entry, setEntry] = useState({
    value: initialValue,
    revision: 0
  });
  const initialValueRef = useRef(initialValue);
  const isEmptyRef = useRef(isEmpty);
  initialValueRef.current = initialValue;
  isEmptyRef.current = isEmpty;

  const setValue = useCallback(
    (next: ValueUpdater<T>) => {
      setEntry((current) => ({
        value:
          typeof next === "function"
            ? (next as (current: T) => T)(current.value)
            : next,
        revision: current.revision + 1
      }));
    },
    []
  );

  const clearValue = useCallback(() => {
    setEntry((current) => ({
      value: initialValueRef.current,
      revision: current.revision + 1
    }));
  }, []);

  useEffect(() => {
    if (isEmptyRef.current(entry.value)) return;
    const timer = window.setTimeout(() => {
      setEntry((current) => ({
        value: initialValueRef.current,
        revision: current.revision + 1
      }));
    }, durationMs);
    return () => window.clearTimeout(timer);
  }, [durationMs, entry.revision, entry.value]);

  return [entry.value, setValue, clearValue] as const;
}
