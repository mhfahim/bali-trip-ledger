import { useSyncExternalStore } from 'react';

export type ThemePref = 'system' | 'light' | 'dark';

const KEY = 'theme';
const mq = () => window.matchMedia('(prefers-color-scheme: dark)');
const subs = new Set<() => void>();

export function getPref(): ThemePref {
  try {
    const v = localStorage.getItem(KEY);
    return v === 'light' || v === 'dark' ? v : 'system';
  } catch { return 'system'; }
}

const isDark = (p: ThemePref) => (p === 'system' ? mq().matches : p === 'dark');

function apply() {
  const dark = isDark(getPref());
  document.documentElement.classList.toggle('dark-mode', dark);
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#0C111D' : '#175CD3');
  subs.forEach((f) => f());
}

export function setPref(p: ThemePref) {
  try { if (p === 'system') localStorage.removeItem(KEY); else localStorage.setItem(KEY, p); } catch { /* private mode */ }
  apply();
}

if (typeof window !== 'undefined') {
  mq().addEventListener('change', () => { if (getPref() === 'system') apply(); });
  window.addEventListener('storage', (e) => { if (e.key === KEY) apply(); });
}

const snap = () => `${getPref()}:${isDark(getPref()) ? 'dark' : 'light'}`;
const subscribe = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };

/** Current preference, whether the page is dark right now, and a setter. */
export function useTheme() {
  const [pref, mode] = useSyncExternalStore(subscribe, snap).split(':') as [ThemePref, 'dark' | 'light'];
  return { pref, dark: mode === 'dark', setPref };
}
