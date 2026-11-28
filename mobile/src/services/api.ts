import { Platform } from 'react-native';
import { observeServerTime } from './clock';
import { secureStorage } from './secure-storage';

/**
 * HTTP client for the Karylle CELE Exam backend. The app never talks to Groq or Gemini directly —
 * all AI calls go through the backend, which holds the API keys.
 */

const DEFAULT_URL = process.env.EXPO_PUBLIC_API_URL || (Platform.OS === 'android' ? 'http://10.0.2.2:4000' : 'http://localhost:4000');
const URL_KEY = 'karylle.apiUrl';
const SESSION_KEY = 'karylle.session';

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public details?: unknown,
  ) {
    super(message);
  }
  get isNetwork() {
    return this.status === 0;
  }
  get isAiUnavailable() {
    return this.code.startsWith('ai_') || this.status === 503;
  }
}

export interface StoredSession {
  accessToken: string;
  refreshToken: string;
  expiresAt: string;
  user: { id: string; email: string; displayName: string; isOwner: boolean };
}

let baseUrl = DEFAULT_URL;
let session: StoredSession | null = null;
let refreshing: Promise<StoredSession | null> | null = null;
let onSessionChange: (s: StoredSession | null) => void = () => undefined;
let reachable = true;
const reachListeners = new Set<(ok: boolean) => void>();

function setReachable(ok: boolean) {
  if (ok === reachable) return;
  reachable = ok;
  reachListeners.forEach((l) => l(ok));
}

export const api = {
  get baseUrl() {
    return baseUrl;
  },
  defaultUrl: DEFAULT_URL,
  get session() {
    return session;
  },
  get reachable() {
    return reachable;
  },
  onReachableChange(fn: (ok: boolean) => void) {
    reachListeners.add(fn);
    return () => {
      reachListeners.delete(fn);
    };
  },

  async loadConfig(): Promise<StoredSession | null> {
    const url = await secureStorage.get(URL_KEY);
    if (url) baseUrl = url;
    const raw = await secureStorage.get(SESSION_KEY);
    session = raw ? (JSON.parse(raw) as StoredSession) : null;
    return session;
  },

  async setBaseUrl(url: string) {
    baseUrl = url.replace(/\/+$/, '') || DEFAULT_URL;
    await secureStorage.set(URL_KEY, baseUrl);
  },

  setSessionListener(fn: (s: StoredSession | null) => void) {
    onSessionChange = fn;
  },

  async setSession(s: StoredSession | null) {
    session = s;
    if (s) await secureStorage.set(SESSION_KEY, JSON.stringify(s));
    else await secureStorage.remove(SESSION_KEY);
    onSessionChange(s);
  },

  async refresh(): Promise<StoredSession | null> {
    if (!session?.refreshToken) return null;
    refreshing ??= (async () => {
      try {
        const res = await rawFetch('/api/auth/refresh', { method: 'POST', body: JSON.stringify({ refreshToken: session!.refreshToken }) });
        if (!res.ok) {
          if (res.status === 401) await api.setSession(null);
          return null;
        }
        const data = (await res.json()) as StoredSession;
        await api.setSession(data);
        return data;
      } catch {
        return null; // offline: keep the session, try later
      } finally {
        refreshing = null;
      }
    })();
    return refreshing;
  },

  async request<T>(path: string, opts: { method?: string; body?: unknown; auth?: boolean; timeoutMs?: number } = {}): Promise<T> {
    const doFetch = async () => {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (opts.auth !== false && session?.accessToken) headers.Authorization = `Bearer ${session.accessToken}`;
      return rawFetch(path, { method: opts.method ?? 'GET', headers, body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined }, opts.timeoutMs);
    };
    let res = await doFetch();
    if (res.status === 401 && opts.auth !== false && session?.refreshToken) {
      const s = await api.refresh();
      if (s) res = await doFetch();
    }
    if (res.status === 204) return undefined as T;
    const text = await res.text();
    let data: any = null;
    try {
      data = text ? JSON.parse(text) : null;
    } catch {
      data = null;
    }
    if (!res.ok) {
      const e = data?.error ?? {};
      throw new ApiError(res.status, e.code ?? `http_${res.status}`, e.message ?? `Request failed (${res.status})`, e.details);
    }
    if (data && typeof data === 'object' && typeof data.serverTime === 'string') observeServerTime(data.serverTime, (res as any)._sentAt, (res as any)._receivedAt);
    return data as T;
  },

  /** Authenticated binary download (PDF reports). */
  async download(path: string): Promise<Blob> {
    const headers: Record<string, string> = {};
    if (session?.accessToken) headers.Authorization = `Bearer ${session.accessToken}`;
    let res = await rawFetch(path, { headers });
    if (res.status === 401 && (await api.refresh())) res = await rawFetch(path, { headers: { Authorization: `Bearer ${session!.accessToken}` } });
    if (!res.ok) throw new ApiError(res.status, `http_${res.status}`, 'Download failed');
    return res.blob();
  },
};

async function rawFetch(path: string, init: RequestInit, timeoutMs = 60_000): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const sentAt = Date.now();
  try {
    const res = await fetch(`${baseUrl}${path}`, { ...init, signal: controller.signal });
    setReachable(true);
    (res as any)._sentAt = sentAt;
    (res as any)._receivedAt = Date.now();
    return res;
  } catch (err) {
    setReachable(false);
    const aborted = (err as Error)?.name === 'AbortError';
    throw new ApiError(0, aborted ? 'timeout' : 'network', aborted ? 'The server took too long to respond.' : 'Cannot reach the server. You appear to be offline.');
  } finally {
    clearTimeout(timer);
  }
}
