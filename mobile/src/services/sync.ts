import { shouldAdoptServerChange, type Question, type StudyProgressRecord, type SyncChange, type SyncEntity, type SyncMutation, type SyncPullResponse, type SyncPushResult } from '@karylle/shared';
import { AppState, Platform } from 'react-native';
import {
  applyServerRecord,
  clearTemplateRefs,
  COLLECTION_ENTITY,
  inFlight,
  putProgress,
  putQuestions,
  removeOutbox,
  saveSyncMeta,
  setSyncHint,
  useData,
} from '@/database/store';
import type { Collection } from '@/database/types';
import { api, ApiError } from './api';
import { nowIso } from './clock';

const ENTITY_TO_COLLECTION = Object.fromEntries(Object.entries(COLLECTION_ENTITY).map(([c, e]) => [e, c])) as Record<SyncEntity, Collection>;
const PUSH_BATCH = 200;

let running: Promise<void> | null = null;
let timer: ReturnType<typeof setTimeout> | null = null;
let interval: ReturnType<typeof setInterval> | null = null;

function canSync() {
  const s = useData.getState();
  return !!api.session && !!s.userId && !s.userId.startsWith('guest-');
}

/** Push local mutations, then pull remote changes. Safe to call any time; concurrent calls share one run. */
export function syncNow(): Promise<void> {
  if (!canSync()) {
    void saveSyncMeta({ status: 'signed_out' });
    return Promise.resolve();
  }
  running ??= run().finally(() => {
    running = null;
  });
  return running;
}

async function run() {
  await saveSyncMeta({ status: 'syncing' });
  try {
    await push();
    await pull();
    await saveSyncMeta({ status: 'idle', lastSyncAt: nowIso(), lastError: null });
  } catch (err) {
    const e = err as ApiError;
    await saveSyncMeta({ status: e?.isNetwork ? 'offline' : 'error', lastError: e?.message ?? String(err) });
  }
}

async function push() {
  for (let guard = 0; guard < 50; guard++) {
    const s = useData.getState();
    const batch = s.outbox.slice(0, PUSH_BATCH);
    if (!batch.length && !s.templateRefs.length) return;
    const refs = s.templateRefs.slice(0, 500);
    batch.forEach((m) => inFlight.add(m.mutationId));
    try {
      const res = await api.request<{ results: SyncPushResult[]; serverTime: string }>('/api/sync/push', {
        method: 'POST',
        body: { deviceId: s.meta.deviceId, platform: Platform.OS, mutations: batch, templateRefs: refs },
      });
      if (refs.length) await clearTemplateRefs(refs);
      const done: string[] = [];
      let conflicts = 0;
      const rejected = [...useData.getState().meta.rejected];
      for (const [i, r] of res.results.entries()) {
        const m = batch[i];
        done.push(m.mutationId);
        if (r.status === 'stale' && r.serverRecord) {
          // The server has a newer (or later-lifecycle) copy — adopt it locally.
          conflicts++;
          await applyServerRecord(ENTITY_TO_COLLECTION[m.entity], r.serverRecord.data, r.serverRecord.deleted);
        } else if (r.status === 'rejected') {
          rejected.unshift({ entity: m.entity, recordId: m.recordId, error: r.error ?? 'rejected', at: nowIso() });
        }
      }
      await removeOutbox(done);
      await saveSyncMeta({
        conflictsResolved: useData.getState().meta.conflictsResolved + conflicts,
        rejected: rejected.slice(0, 20),
      });
      if (batch.length < PUSH_BATCH && useData.getState().outbox.length === 0) return;
      if (!batch.length) return;
    } finally {
      batch.forEach((m) => inFlight.delete(m.mutationId));
    }
  }
}

async function pull() {
  for (let guard = 0; guard < 200; guard++) {
    const cursor = useData.getState().meta.cursor;
    const page = await api.request<SyncPullResponse>(`/api/sync/pull?cursor=${cursor}&limit=500`);
    await applyChanges(page.changes);
    await saveSyncMeta({ cursor: page.cursor });
    if (!page.hasMore) return;
  }
}

export async function applyChanges(changes: SyncChange[]) {
  const questions: Question[] = [];
  const progress: StudyProgressRecord[] = [];
  const pending = new Set(useData.getState().outbox.map((m: SyncMutation) => `${m.entity}:${m.recordId}`));
  for (const c of changes) {
    if (c.entity === 'question') {
      questions.push(c.data as Question);
      continue;
    }
    if (c.entity === 'study_progress') {
      progress.push(c.data as StudyProgressRecord);
      continue;
    }
    const collection = ENTITY_TO_COLLECTION[c.entity];
    const state = useData.getState() as any;
    const local = collection === 'profile' ? state.profile : state[collection][c.recordId];
    if (shouldAdoptServerChange(c.entity, local ?? undefined, { data: c.data, updatedAt: c.updatedAt, deleted: c.deleted }, pending.has(`${c.entity}:${c.recordId}`))) {
      await applyServerRecord(collection, c.data, c.deleted);
    }
  }
  if (questions.length) await putQuestions(questions);
  if (progress.length) await putProgress(progress);
}

/** Starts background synchronization: after writes (debounced), every 60 s, on reconnect and on foreground. */
export function startSyncLoop() {
  setSyncHint(() => {
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => void syncNow(), 2500);
  });
  interval ??= setInterval(() => void syncNow(), 60_000);
  const sub = AppState.addEventListener('change', (st) => {
    if (st === 'active') void syncNow();
  });
  const off = api.onReachableChange((ok) => {
    if (ok) void syncNow();
  });
  let onlineHandler: (() => void) | null = null;
  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    onlineHandler = () => void syncNow();
    window.addEventListener('online', onlineHandler);
  }
  void syncNow();
  return () => {
    sub.remove();
    off();
    if (onlineHandler) window.removeEventListener('online', onlineHandler);
    if (interval) clearInterval(interval);
    interval = null;
  };
}
