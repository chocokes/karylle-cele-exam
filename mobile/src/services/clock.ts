/**
 * Trusted clock: device time corrected by the offset measured against the server.
 * Exam timers and sync timestamps use this so a wrong device clock cannot add exam time
 * or make old records look newer than they are.
 */
let offsetMs = 0;
const listeners = new Set<() => void>();

export function nowMs(): number {
  return Date.now() + offsetMs;
}

export function nowIso(): string {
  return new Date(nowMs()).toISOString();
}

export function getClockOffset(): number {
  return offsetMs;
}

export function setClockOffset(ms: number) {
  if (!Number.isFinite(ms)) return;
  // Ignore jitter below 1 s; cap absurd values (12 h) caused by bad responses.
  if (Math.abs(ms - offsetMs) < 1000) return;
  offsetMs = Math.max(-12 * 3600_000, Math.min(12 * 3600_000, ms));
  listeners.forEach((l) => l());
}

/** Updates the offset from a server timestamp observed between `sentAt` and `receivedAt` (device ms). */
export function observeServerTime(serverIso: string | undefined | null, sentAt: number, receivedAt: number) {
  if (!serverIso) return;
  const server = Date.parse(serverIso);
  if (!Number.isFinite(server)) return;
  const midpoint = (sentAt + receivedAt) / 2;
  setClockOffset(server - midpoint);
}

export function onClockOffsetChange(fn: () => void) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}
