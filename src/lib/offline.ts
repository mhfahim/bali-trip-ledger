import type { State, User } from './money';

// The last data seen on this device, so the app opens at once and still shows
// something without a connection. Read-only: changes always go to the server.
// Removed on log out.
const PRE = 'kori:';
const get = <T,>(k: string): T | null => { try { return JSON.parse(localStorage.getItem(PRE + k) || 'null'); } catch { return null; } };
const set = (k: string, v: unknown) => { try { localStorage.setItem(PRE + k, JSON.stringify(v)); } catch { /* full or private mode */ } };

export const savedUser = () => get<User>('user');
export const saveUser = (u: User) => set('user', u);
export const savedState = (book: string) => get<{ at: number; S: State }>(`book:${book}`);
export const saveState = (S: State) => set(`book:${S.book}`, { at: Date.now(), S });
export const lastBook = () => { try { return localStorage.getItem('book') || ''; } catch { return ''; } };
export const setLastBook = (b: string) => { try { localStorage.setItem('book', b); } catch { /* private mode */ } };

/** Drop saved copies of books this login can no longer open. */
export function pruneBooks(ids: string[]) {
  try {
    for (const k of Object.keys(localStorage)) if (k.startsWith(`${PRE}book:`) && !ids.includes(k.slice(PRE.length + 5))) localStorage.removeItem(k);
  } catch { /* private mode */ }
}
export function forgetAll() {
  try {
    for (const k of Object.keys(localStorage)) if (k.startsWith(PRE)) localStorage.removeItem(k);
    localStorage.removeItem('book');
  } catch { /* private mode */ }
}
