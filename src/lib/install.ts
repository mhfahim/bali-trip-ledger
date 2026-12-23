import { useSyncExternalStore } from 'react';

// Installing Kori on the home screen. Chrome and Edge offer a prompt we can
// open from a button; iPhone and iPad only have the Share menu.
interface PromptEvent extends Event { prompt: () => Promise<void>; userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }> }
let deferred: PromptEvent | null = null;
let installed = false;
const subs = new Set<() => void>();
const tell = () => subs.forEach((f) => f());

export const isStandalone = () => window.matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;
const isIos = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

/** Call once at start: the browser fires its event before any screen is up. */
export function watchInstall() {
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferred = e as PromptEvent; tell(); });
  window.addEventListener('appinstalled', () => { installed = true; deferred = null; tell(); });
  if ('serviceWorker' in navigator && import.meta.env.PROD) window.addEventListener('load', () => { navigator.serviceWorker.register('/sw.js').catch(() => { /* works without it */ }); });
}

export type InstallWay = 'installed' | 'prompt' | 'ios' | 'menu';
const way = (): InstallWay => (installed || isStandalone() ? 'installed' : deferred ? 'prompt' : isIos() ? 'ios' : 'menu');
export const useInstall = () => useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, way);

export async function promptInstall() {
  if (!deferred) return;
  const p = deferred; deferred = null;
  await p.prompt(); await p.userChoice; tell();
}
