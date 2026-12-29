import { useCallback, useEffect, useState } from 'react';

export type ResolvedTheme = 'light' | 'dark';
type StoredScheme = 'light' | 'dark' | null;

const STORAGE_KEY = 'edutransit-color-scheme';

function getSystemTheme(): ResolvedTheme {
  if (typeof window === 'undefined' || !window.matchMedia) return 'dark';
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

function readStoredScheme(): StoredScheme {
  try {
    const val = localStorage.getItem(STORAGE_KEY);
    if (val === 'dark' || val === 'light') return val;
  } catch {
    // Storage unavailable; fall back to system preference
  }
  return null;
}

function syncMetaColorScheme(stored: StoredScheme) {
  const meta = document.querySelector<HTMLMetaElement>('meta[name="color-scheme"]');
  if (meta) {
    meta.content = stored ?? 'light dark';
  }
}

/**
 * Two-state system-aware color-scheme controller following modern-web-guidance:
 * - No stored override => follows system preference (meta content="light dark").
 * - Toggling selects the opposite of the currently rendered theme.
 * - If the target matches current system preference, the override is cleared so
 *   future OS theme transitions resume naturally.
 */
export function useColorScheme() {
  const [stored, setStored] = useState<StoredScheme>(() => readStoredScheme());
  const [systemTheme, setSystemTheme] = useState<ResolvedTheme>(() => getSystemTheme());

  const resolvedTheme: ResolvedTheme = stored ?? systemTheme;

  useEffect(() => {
    syncMetaColorScheme(stored);
  }, [stored]);

  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onMediaChange = (e: MediaQueryListEvent) => {
      setSystemTheme(e.matches ? 'dark' : 'light');
    };
    const onStorage = (e: StorageEvent) => {
      if (e.key === STORAGE_KEY) {
        const next = e.newValue === 'dark' || e.newValue === 'light' ? e.newValue : null;
        setStored(next);
      }
    };
    mq.addEventListener('change', onMediaChange);
    window.addEventListener('storage', onStorage);
    return () => {
      mq.removeEventListener('change', onMediaChange);
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  const toggleTheme = useCallback(() => {
    const currentSys = getSystemTheme();
    const target: ResolvedTheme = resolvedTheme === 'dark' ? 'light' : 'dark';
    const nextStored: StoredScheme = target === currentSys ? null : target;
    setStored(nextStored);
    try {
      if (nextStored === null) {
        localStorage.removeItem(STORAGE_KEY);
      } else {
        localStorage.setItem(STORAGE_KEY, nextStored);
      }
    } catch {
      // Theme still applies in memory even if storage is blocked
    }
  }, [resolvedTheme]);

  return { resolvedTheme, isOverride: stored !== null, toggleTheme };
}
