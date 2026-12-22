import { useEffect, useState } from "react";

export const WAKE_WORD_ENABLED_STORAGE_KEY =
  "zhiyao-wake-enabled";
export const WAKE_WORD_ENABLED_CHANGE_EVENT =
  "zhiyao-wake-enabled-change";

export function readWakeWordPreference(): boolean {
  if (typeof window === "undefined") return true;
  try {
    const stored = window.localStorage.getItem(
      WAKE_WORD_ENABLED_STORAGE_KEY
    );
    if (stored === null) {
      window.localStorage.setItem(
        WAKE_WORD_ENABLED_STORAGE_KEY,
        "1"
      );
      return true;
    }
    return stored !== "0";
  } catch {
    return true;
  }
}

export function useWakeWordPreference(): readonly [
  boolean,
  (enabled: boolean) => void
] {
  const [enabled, setEnabled] = useState(
    readWakeWordPreference
  );

  useEffect(() => {
    const syncFromStorage = (event: StorageEvent) => {
      if (
        event.key === null ||
        event.key === WAKE_WORD_ENABLED_STORAGE_KEY
      ) {
        setEnabled(readWakeWordPreference());
      }
    };
    const syncFromEvent = (event: Event) => {
      const detail = (event as CustomEvent<boolean>).detail;
      setEnabled(
        typeof detail === "boolean"
          ? detail
          : readWakeWordPreference()
      );
    };
    window.addEventListener("storage", syncFromStorage);
    window.addEventListener(
      WAKE_WORD_ENABLED_CHANGE_EVENT,
      syncFromEvent
    );
    return () => {
      window.removeEventListener(
        "storage",
        syncFromStorage
      );
      window.removeEventListener(
        WAKE_WORD_ENABLED_CHANGE_EVENT,
        syncFromEvent
      );
    };
  }, []);

  function updatePreference(next: boolean) {
    setEnabled(next);
    try {
      window.localStorage.setItem(
        WAKE_WORD_ENABLED_STORAGE_KEY,
        next ? "1" : "0"
      );
    } catch {
      // Keep the current-session state even when storage is unavailable.
    }
    window.dispatchEvent(
      new CustomEvent(WAKE_WORD_ENABLED_CHANGE_EVENT, {
        detail: next
      })
    );
  }

  return [enabled, updatePreference] as const;
}
