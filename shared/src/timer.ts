import type { ExamSessionRecord } from './schemas';

/**
 * Exam timing is derived from persisted timestamps (startedAt/endsAt), never from an in-memory counter,
 * so it survives app minimization, closing, browser refresh and device restarts.
 * `nowMs` should be the device clock corrected by the measured server offset.
 */
export function remainingSeconds(session: Pick<ExamSessionRecord, 'status' | 'endsAt' | 'durationSeconds'>, nowMs: number): number {
  if (session.status === 'not_started') return session.durationSeconds;
  if (session.status !== 'in_progress' || !session.endsAt) return 0;
  return Math.max(0, Math.ceil((Date.parse(session.endsAt) - nowMs) / 1000));
}

export function isExpired(session: Pick<ExamSessionRecord, 'status' | 'endsAt'>, nowMs: number): boolean {
  return session.status === 'in_progress' && !!session.endsAt && Date.parse(session.endsAt) <= nowMs;
}

export function startSessionTimes(durationSeconds: number, nowMs: number): { startedAt: string; endsAt: string } {
  return { startedAt: new Date(nowMs).toISOString(), endsAt: new Date(nowMs + durationSeconds * 1000).toISOString() };
}

export function formatClock(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const pad = (x: number) => String(x).padStart(2, '0');
  return h > 0 ? `${h}:${pad(m)}:${pad(sec)}` : `${pad(m)}:${pad(sec)}`;
}

export function formatDuration(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m ? `${h} h ${m} min` : `${h} hours`;
}
