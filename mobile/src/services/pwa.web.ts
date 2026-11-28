/** Registers the offline app-shell service worker in production web builds. */
export function registerServiceWorker() {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
  if (process.env.NODE_ENV !== 'production') return;
  if (location.hostname !== 'localhost' && location.protocol !== 'https:') return;
  navigator.serviceWorker.register('/sw.js').catch(() => undefined);
}
