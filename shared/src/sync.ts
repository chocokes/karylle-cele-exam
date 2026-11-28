import type { SyncEntity } from './schemas';

/**
 * Conflict-resolution rules shared by client and server.
 *
 *  1. Last-writer-wins per record, by `updatedAt` (ISO-8601, device clock corrected by the measured server offset).
 *  2. Equal timestamps are treated as duplicates (no change).
 *  3. Monotonic lifecycle: a submitted exam session, a completed exam or a completed practice attempt can never be
 *     reverted to an earlier state by an older or concurrent write from another device.
 *  4. Answers for a session that is already submitted are rejected.
 */

export function isNewer(incoming: string, existing: string | null | undefined): boolean {
  if (!existing) return true;
  return Date.parse(incoming) > Date.parse(existing);
}

const RANK: Record<string, Record<string, number>> = {
  exam_session: { not_started: 0, in_progress: 1, submitted: 2, auto_submitted: 2 },
  exam: { not_started: 0, in_progress: 1, completed: 2 },
  practice_attempt: { in_progress: 0, completed: 1 },
};

export function lifecycleRank(entity: SyncEntity, data: any): number | null {
  const table = RANK[entity];
  if (!table || !data || typeof data.status !== 'string') return null;
  return table[data.status] ?? null;
}

export type MergeDecision = 'apply' | 'stale' | 'duplicate';

export function decideMerge(
  entity: SyncEntity,
  existing: { data: any; updatedAt: string; deleted?: boolean } | null | undefined,
  incoming: { data: any; updatedAt: string; deleted?: boolean },
): MergeDecision {
  if (!existing) return 'apply';
  const e = Date.parse(existing.updatedAt);
  const i = Date.parse(incoming.updatedAt);
  const er = lifecycleRank(entity, existing.data);
  const ir = lifecycleRank(entity, incoming.data);
  if (er != null && ir != null && ir < er && !incoming.deleted) return 'stale';
  if (er != null && ir != null && ir > er) return 'apply';
  if (i === e) return 'duplicate';
  return i > e ? 'apply' : 'stale';
}

/** Client side: should a pulled server change overwrite the local copy? */
export function shouldAdoptServerChange(
  entity: SyncEntity | 'question' | 'study_progress',
  local: { data: any; updatedAt: string } | undefined,
  server: { data: any; updatedAt: string; deleted?: boolean },
  hasPendingLocalMutation: boolean,
): boolean {
  if (!local) return true;
  if (entity === 'question' || entity === 'study_progress') return isNewer(server.updatedAt, local.updatedAt) || !hasPendingLocalMutation;
  const d = decideMerge(entity, local, server);
  if (d === 'apply') return true;
  if (d === 'duplicate') return !hasPendingLocalMutation;
  return false;
}
