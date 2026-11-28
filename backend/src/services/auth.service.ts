import { SignJWT, createRemoteJWKSet, jwtVerify, type JWTPayload } from 'jose';
import type { Env } from '../config/env';
import type { Db, DbClient } from '../db/pool';
import { hashPassword, randomToken, sha256, verifyPassword } from '../utils/crypto';
import { HttpError, badRequest, conflict, forbidden, unauthorized } from '../utils/http-error';
import type { FetchLike } from './ai-errors';

export interface AuthUser {
  id: string;
  email: string;
  displayName: string;
  isOwner: boolean;
}

export interface AuthResult {
  accessToken: string;
  refreshToken: string;
  expiresAt: string;
  user: AuthUser;
  /** Supabase may require email confirmation before a session exists. */
  confirmationRequired?: boolean;
}

const ISSUER = 'karylle-cele-exam';
const AUDIENCE = 'karylle-cele-app';

async function loadUser(db: DbClient, userId: string): Promise<AuthUser | null> {
  const r = await db.query(
    `select u.id, u.email, u.is_owner, coalesce(p.display_name, split_part(u.email, '@', 1)) as display_name
     from users u left join user_profiles p on p.user_id = u.id where u.id = $1`,
    [userId],
  );
  if (!r.rowCount) return null;
  const row = r.rows[0];
  return { id: row.id, email: row.email, displayName: row.display_name, isOwner: row.is_owner };
}

async function ensureProfile(db: DbClient, userId: string, displayName: string) {
  await db.query(
    `insert into user_profiles (user_id, display_name, updated_at) values ($1, $2, now()) on conflict (user_id) do nothing`,
    [userId, displayName.slice(0, 80) || 'Engineer'],
  );
}

export class AuthService {
  private secret: Uint8Array;
  private jwks: ReturnType<typeof createRemoteJWKSet> | null = null;

  constructor(
    private env: Env,
    private db: Db,
    private fetchImpl: FetchLike = fetch,
  ) {
    this.secret = new TextEncoder().encode(env.APP_JWT_SECRET || 'unused-in-supabase-mode-unused-in-supabase-mode');
  }

  get mode() {
    return this.env.AUTH_MODE;
  }

  private assertOwnerEmail(email: string) {
    if (this.env.OWNER_EMAIL && email !== this.env.OWNER_EMAIL) {
      throw forbidden('This is a personal-use installation. Only the configured owner account can sign in.');
    }
  }

  async register(email: string, password: string, displayName: string): Promise<AuthResult> {
    this.assertOwnerEmail(email);
    if (this.env.AUTH_MODE === 'supabase') return this.supabaseRegister(email, password, displayName);
    const existing = await this.db.query('select id from users where email = $1', [email]);
    if (existing.rowCount) throw conflict('An account with this email already exists');
    const ownerExists = (await this.db.query('select 1 from users where is_owner')).rowCount! > 0;
    const hash = await hashPassword(password);
    const ins = await this.db.query(
      `insert into users (email, password_hash, auth_provider, is_owner, last_login_at) values ($1, $2, 'local', $3, now()) returning id`,
      [email, hash, !ownerExists],
    );
    const userId = ins.rows[0].id as string;
    await ensureProfile(this.db, userId, displayName);
    return this.issueLocalTokens(userId);
  }

  async login(email: string, password: string, deviceLabel?: string): Promise<AuthResult> {
    this.assertOwnerEmail(email);
    if (this.env.AUTH_MODE === 'supabase') return this.supabaseToken('password', { email, password });
    const r = await this.db.query('select id, password_hash from users where email = $1 and auth_provider = $2', [email, 'local']);
    // Same error for unknown email and wrong password.
    if (!r.rowCount || !r.rows[0].password_hash || !(await verifyPassword(password, r.rows[0].password_hash))) {
      throw unauthorized('Invalid email or password');
    }
    await this.db.query('update users set last_login_at = now() where id = $1', [r.rows[0].id]);
    return this.issueLocalTokens(r.rows[0].id, deviceLabel);
  }

  async refresh(refreshToken: string): Promise<AuthResult> {
    if (this.env.AUTH_MODE === 'supabase') return this.supabaseToken('refresh_token', { refresh_token: refreshToken });
    const hash = sha256(refreshToken);
    const r = await this.db.query(
      'update refresh_tokens set revoked_at = now() where token_hash = $1 and revoked_at is null and expires_at > now() returning user_id, device_label',
      [hash],
    );
    if (!r.rowCount) throw unauthorized('Session expired. Please sign in again.');
    return this.issueLocalTokens(r.rows[0].user_id, r.rows[0].device_label);
  }

  async logout(refreshToken: string | undefined, accessToken?: string): Promise<void> {
    if (this.env.AUTH_MODE === 'supabase') {
      if (accessToken) {
        await this.fetchImpl(`${this.env.SUPABASE_URL}/auth/v1/logout`, {
          method: 'POST',
          headers: { apikey: this.env.SUPABASE_ANON_KEY, Authorization: `Bearer ${accessToken}` },
        }).catch(() => undefined);
      }
      return;
    }
    if (refreshToken) await this.db.query('update refresh_tokens set revoked_at = now() where token_hash = $1', [sha256(refreshToken)]);
  }

  /** Verifies an access token and returns the (provisioned) user. */
  async authenticate(token: string): Promise<AuthUser> {
    let payload: JWTPayload;
    try {
      if (this.env.AUTH_MODE === 'local') {
        payload = (await jwtVerify(token, this.secret, { issuer: ISSUER, audience: AUDIENCE })).payload;
      } else if (this.env.SUPABASE_JWT_SECRET) {
        payload = (await jwtVerify(token, new TextEncoder().encode(this.env.SUPABASE_JWT_SECRET), { audience: 'authenticated' })).payload;
      } else {
        this.jwks ??= createRemoteJWKSet(new URL(`${this.env.SUPABASE_URL}/auth/v1/.well-known/jwks.json`));
        payload = (await jwtVerify(token, this.jwks, { audience: 'authenticated' })).payload;
      }
    } catch {
      throw unauthorized('Invalid or expired access token');
    }
    const userId = payload.sub;
    if (!userId) throw unauthorized('Token has no subject');
    let user = await loadUser(this.db, userId);
    if (!user && this.env.AUTH_MODE === 'supabase') {
      // First request from a Supabase user: provision the local user row.
      const email = String(payload.email ?? '').toLowerCase();
      this.assertOwnerEmail(email);
      const ownerExists = (await this.db.query('select 1 from users where is_owner')).rowCount! > 0;
      await this.db.query(
        `insert into users (id, email, auth_provider, is_owner, last_login_at) values ($1, $2, 'supabase', $3, now()) on conflict (id) do nothing`,
        [userId, email, !ownerExists],
      );
      const meta = (payload as any).user_metadata ?? {};
      await ensureProfile(this.db, userId, meta.display_name ?? email.split('@')[0]);
      user = await loadUser(this.db, userId);
    }
    if (!user) throw unauthorized('Account not found');
    return user;
  }

  private async issueLocalTokens(userId: string, deviceLabel?: string | null): Promise<AuthResult> {
    const user = await loadUser(this.db, userId);
    if (!user) throw unauthorized('Account not found');
    const expires = new Date(Date.now() + this.env.ACCESS_TOKEN_TTL_MINUTES * 60_000);
    const accessToken = await new SignJWT({ email: user.email })
      .setProtectedHeader({ alg: 'HS256' })
      .setSubject(userId)
      .setIssuer(ISSUER)
      .setAudience(AUDIENCE)
      .setIssuedAt()
      .setExpirationTime(Math.floor(expires.getTime() / 1000))
      .sign(this.secret);
    const refreshToken = randomToken();
    await this.db.query(
      `insert into refresh_tokens (user_id, token_hash, device_label, expires_at) values ($1, $2, $3, now() + ($4 || ' days')::interval)`,
      [userId, sha256(refreshToken), deviceLabel ?? null, String(this.env.REFRESH_TOKEN_TTL_DAYS)],
    );
    return { accessToken, refreshToken, expiresAt: expires.toISOString(), user };
  }

  // ------------------------------------------------------------------------------- Supabase Auth proxy
  private async supabaseCall(path: string, body: unknown): Promise<any> {
    const res = await this.fetchImpl(`${this.env.SUPABASE_URL}/auth/v1/${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: this.env.SUPABASE_ANON_KEY },
      body: JSON.stringify(body),
    });
    const data: any = await res.json().catch(() => ({}));
    if (!res.ok) {
      const msg = data?.error_description ?? data?.msg ?? data?.message ?? 'Supabase Auth error';
      if (res.status === 400 || res.status === 401) throw unauthorized(msg);
      if (res.status === 422) throw badRequest(msg);
      if (res.status === 429) throw new HttpError(429, 'rate_limited', msg);
      throw new HttpError(502, 'auth_provider_error', msg);
    }
    return data;
  }

  private async fromSupabaseSession(data: any): Promise<AuthResult> {
    const user = await this.authenticate(data.access_token);
    return {
      accessToken: data.access_token,
      refreshToken: data.refresh_token,
      expiresAt: new Date((data.expires_at ? data.expires_at * 1000 : Date.now() + (data.expires_in ?? 3600) * 1000)).toISOString(),
      user,
    };
  }

  private async supabaseRegister(email: string, password: string, displayName: string): Promise<AuthResult> {
    const data = await this.supabaseCall('signup', { email, password, data: { display_name: displayName } });
    if (!data.access_token) {
      return {
        accessToken: '',
        refreshToken: '',
        expiresAt: new Date().toISOString(),
        user: { id: data.id ?? data.user?.id ?? '', email, displayName, isOwner: false },
        confirmationRequired: true,
      };
    }
    return this.fromSupabaseSession(data);
  }

  private async supabaseToken(grant: 'password' | 'refresh_token', body: Record<string, string>): Promise<AuthResult> {
    const data = await this.supabaseCall(`token?grant_type=${grant}`, body);
    return this.fromSupabaseSession(data);
  }
}
