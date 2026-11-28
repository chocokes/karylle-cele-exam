# Phone-only setup (no PC needed)

Everything below works from an Android phone's browser.

## 1. Install the app (works immediately, offline)

1. Download **`CELE-AI-BOARD-EXAM-SIMULATOR-v1.0.0.apk`** on your phone.
2. Open the downloaded file. If Android asks, allow **Install unknown apps** for your browser or Files app (Settings → Apps → *your browser* → Install unknown apps → Allow).
3. Tap **Install**, then **Open**.
4. On the sign-in screen, tap **Continue offline without an account** to start right away.

What works offline with no server: board simulations (timer, autosave, auto-submit, scoring), practice with stored step-by-step solutions, 211 starter questions plus unlimited generated problems, the formula library, Learn From My Mistakes, analytics, history and PDF reports.

**Needs your backend (step 2):** AI question generation, AI explanations, the AI Tutor, Gemini verification, and syncing between devices.

App details: version **1.0.0** (versionCode 1), package `ph.karylle.celeexam`, Android **7.0 or newer** (arm64 / armv7 / x86_64).
Permissions: **Internet**, **network state** and **Wi-Fi state** only (used to reach your server and to detect when you are offline). Android grants these automatically; the app never asks for camera, microphone, location, contacts or storage.

## 2. Put the backend online (one-time, about 10 minutes)

You need three free accounts: **GitHub** (holds the code), **Render** (runs the server and database) and your **Groq + Gemini keys**.

1. **GitHub:** sign in at github.com and create an empty repository, e.g. `karylle-cele-exam` (private is fine).
2. **Give the code a home:** connect GitHub to Claude (claude.ai → Settings → Connectors → GitHub) and tell Claude the `owner/repo` name. Claude pushes the project, including `render.yaml`.
3. **Deploy on Render:** open `https://render.com/deploy?repo=https://github.com/<owner>/<repo>` in your phone browser and sign in with GitHub. Render reads `render.yaml` and creates:
   - **karylle-cele-api**: the API (free plan, Singapore region)
   - **karylle-cele-db**: PostgreSQL (free plan)

   It then asks for three values:
   | Variable | What to enter |
   |---|---|
   | `GROQ_API_KEY` | your Groq key (console.groq.com → API Keys) |
   | `GEMINI_API_KEY` | your Gemini key (aistudio.google.com → Get API key; starts with `AIza`) |
   | `OWNER_EMAIL` | the email you will sign in with (only this account can register) |

   Tap **Apply**. The first deploy takes about 5–10 minutes. On every start it runs the database migrations and loads the PRC blueprint, formulas and starter questions automatically.
4. Open the service and copy its URL, e.g. `https://karylle-cele-api.onrender.com`. Opening `<URL>/api/health` should show `"status":"ok"` and `"ai":{"groq":true,"gemini":true}`.

## 3. Connect the app

In the app: **Settings → Account → Sign in** (or the sign-in screen) → **Change server** → paste your Render URL → **Create account** with the `OWNER_EMAIL` address. Your offline guest data is uploaded to your new account.
Sign in with the same account on any other phone, tablet or browser to sync.

## Good to know

- **Free Render web services sleep** after about 15 minutes without traffic. The first request after that takes up to a minute while the server wakes up (sign-in may say "cannot reach the server": just try again).
- **Render's free PostgreSQL is time-limited** (Render deletes free databases after a period; check Render's current terms). For long-term free storage, create a free **Supabase** project, copy its *Session pooler* connection string, and replace `DATABASE_URL` in the Render service's Environment tab (set `DATABASE_SSL=true`). The app keeps a full copy on your phone, so nothing is lost while you switch.
- **AI models**: Groq `openai/gpt-oss-120b` (an open-weight model run by Groq; nothing is sent to OpenAI) and Gemini `gemini-3.8-flash`, falling back to `gemini-3.1-flash-lite` when Gemini is overloaded. If a provider retires a model, change `GROQ_MODEL` / `GEMINI_MODEL` in Render's Environment tab; no rebuild of the app is needed.
- **Updating the app**: install a newer APK signed with the same key over the old one (data is kept). An APK signed with a different key requires uninstalling first. Your synced data comes back after you sign in.
