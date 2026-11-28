import { create } from 'zustand';
import { bindUser, enterGuestMode, signOutLocal, useData } from '@/database/store';
import { api, ApiError, type StoredSession } from './api';
import { syncNow } from './sync';

export type SessionStatus = 'loading' | 'signedOut' | 'signedIn' | 'guest';

interface SessionState {
  status: SessionStatus;
  user: StoredSession['user'] | null;
}

export const useSession = create<SessionState>(() => ({ status: 'loading', user: null }));

api.setSessionListener((s) => {
  const guest = useData.getState().userId?.startsWith('guest-');
  useSession.setState({ user: s?.user ?? null, status: s ? 'signedIn' : guest ? 'guest' : 'signedOut' });
});

export async function loadSession() {
  const s = await api.loadConfig();
  const guest = useData.getState().userId?.startsWith('guest-');
  useSession.setState({ user: s?.user ?? null, status: s ? 'signedIn' : guest ? 'guest' : 'signedOut' });
  if (s) {
    // Validate quietly; if the server is unreachable we stay signed in and work offline.
    api.request('/api/auth/me').catch((e: ApiError) => {
      if (e.status === 401) void api.setSession(null);
    });
  }
}

async function finishSignIn(s: StoredSession) {
  await api.setSession(s);
  await bindUser(s.user.id, s.user.displayName);
  void syncNow();
}

export async function signIn(email: string, password: string) {
  const s = await api.request<StoredSession>('/api/auth/login', { method: 'POST', body: { email, password }, auth: false });
  await finishSignIn(s);
}

export async function register(email: string, password: string, displayName: string): Promise<'ok' | 'confirm_email'> {
  const s = await api.request<StoredSession & { confirmationRequired?: boolean }>('/api/auth/register', {
    method: 'POST',
    body: { email, password, displayName },
    auth: false,
  });
  if (s.confirmationRequired) return 'confirm_email';
  await finishSignIn(s);
  return 'ok';
}

export async function continueAsGuest() {
  await enterGuestMode();
  useSession.setState({ status: 'guest', user: null });
}

export async function signOut(clearLocalData: boolean) {
  const s = api.session;
  if (s) {
    await syncNow().catch(() => undefined);
    api.request('/api/auth/logout', { method: 'POST', body: { refreshToken: s.refreshToken } }).catch(() => undefined);
  }
  await api.setSession(null);
  await signOutLocal(clearLocalData);
  useSession.setState({ status: 'signedOut', user: null });
}
