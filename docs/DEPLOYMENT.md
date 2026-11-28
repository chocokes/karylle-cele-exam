# Deployment and cross-device setup

To study on your phone, continue on an iPad and take a full mock exam on a laptop, every device must reach the **same backend**. The backend talks to **one PostgreSQL database** (Supabase recommended).

## 1. Database: Supabase (recommended) or any PostgreSQL

1. Create a Supabase project. In **Project Settings → Database**, copy the connection string (session pooler or direct), including the password.
2. Put it in `backend/.env`:
   ```
   DATABASE_URL=postgresql://postgres.<ref>:<password>@aws-0-<region>.pooler.supabase.com:5432/postgres
   DATABASE_SSL=true
   ```
3. Apply the schema and seed data from your computer:
   ```bash
   npm run db:migrate     # 0001 compat (no-op on Supabase), 0002 schema, 0003 Row Level Security
   npm run db:seed        # PRC blueprint, 85 formulas, 211 starter questions (idempotent)
   ```
   Migrations are tracked in `schema_migrations` with checksums. Re-running is safe, but an edited migration that was already applied is refused.
   (If you prefer, paste the three files from `database/migrations/` into the Supabase SQL editor, in order.)

Any PostgreSQL 14+ also works: Neon, RDS, a VPS, or a local install. On plain PostgreSQL, migration 0001 creates the `anon`/`authenticated` roles and an `auth.uid()` function so the RLS policies load.

## 2. Authentication mode

| Mode | Use when | Settings |
|---|---|---|
| `AUTH_MODE=local` (default) | Simplest personal setup | `APP_JWT_SECRET` (≥ 32 random chars). Accounts live in your `users` table (scrypt hashes). |
| `AUTH_MODE=supabase` | You want Supabase Auth (email confirmation, password reset emails) | `SUPABASE_URL`, `SUPABASE_ANON_KEY`; optionally `SUPABASE_JWT_SECRET` for legacy HS256 projects (otherwise tokens are verified against the project's JWKS). The backend proxies sign-in, so the app never needs Supabase keys. |

Set `OWNER_EMAIL=you@example.com` for **single-owner mode**: only that account can register or sign in.

## 3. AI keys

Put your **newly regenerated** keys in `backend/.env` only:
```
GROQ_API_KEY=...
GEMINI_API_KEY=...
# optional overrides — check each provider's current model list
GROQ_MODEL=llama-3.3-70b-versatile
GEMINI_MODEL=gemini-2.5-flash
```
Then run `npm run ai:check -w backend`. It makes one tiny call per route and prints the provider, model and latency for each. Model names change over time; if a model is retired, set a current one in the env vars (no code change needed).

## 4. Host the backend

The API is a standard Node 20+ service listening on `PORT` (default 4000).

**Docker** (any container host: Render, Railway, Fly.io, Google Cloud Run, a VPS):
```bash
docker build -f backend/Dockerfile -t karylle-cele-api .
docker run --env-file backend/.env -p 4000:4000 karylle-cele-api   # runs migrations, then starts
```
*The Dockerfile was written for this project but has not been built in the development environment (no Docker there). The same build steps (`npm run build -w backend`, `node backend/dist/server.js`) were run and tested directly.*

**Without Docker:**
```bash
npm ci
npm run build -w backend
NODE_ENV=production node backend/dist/db/migrate.js
NODE_ENV=production node backend/dist/server.js
```

Production checklist:
- HTTPS in front of the API (most hosts provide it). Mobile apps and browsers must call it over `https://`.
- `CORS_ORIGINS=https://your-web-app.example.com` (the browser app's origin; native apps don't need CORS).
- `NODE_ENV=production`, a strong `APP_JWT_SECRET`, `DATABASE_SSL=true` for hosted PostgreSQL.
- Rate limits are in-memory, which suits a single instance. For several instances, put a shared limiter in front.

## 5. Deploy the web app (Windows/macOS/Chromebook browsers, tablets)

```bash
EXPO_PUBLIC_API_URL=https://your-api.example.com npm run build:web -w @karylle/mobile
# output: mobile/dist  (static files + service worker + manifest)
```
Upload `mobile/dist` to any static host (Netlify, Vercel, Cloudflare Pages, Firebase Hosting, S3 + CloudFront, nginx). Requirements:
- **SPA fallback**: serve `index.html` for unknown paths (Netlify `_redirects`: `/* /index.html 200`; nginx `try_files $uri /index.html;`).
- Serve `sw.js` and `index.html` with `Cache-Control: no-cache`. Hashed files under `/_expo/` can be cached long-term.
- HTTPS is required for the service worker (offline reloads) and for the "Install app" prompt.

`node mobile/e2e/serve.mjs mobile/dist 8090` is a tiny preview server with the right fallback and cache headers.

## 6. Install on each device

| Device | How |
|---|---|
| Android phone/tablet | Install the APK from an EAS *preview* build, or publish the AAB to Google Play ([BUILDS.md](BUILDS.md)) |
| iPhone/iPad | TestFlight / App Store from an EAS iOS build, or open the web app in Safari → Share → *Add to Home Screen* |
| Windows/macOS laptop or desktop | Open the web app in Chrome, Edge or Safari (optionally *Install app*) |

Sign in with the **same account** on each device. Progress syncs automatically after changes (about 2.5 s later), every 60 s, when the app returns to the foreground, and when connectivity returns. **Device Sync** shows pending changes, the last sync time, all your devices and any rejected changes.

## 7. Backups

All data is in PostgreSQL. Use Supabase's daily backups or `pg_dump`. Devices keep a full local copy, so a device that was offline uploads its pending changes when it reconnects.
