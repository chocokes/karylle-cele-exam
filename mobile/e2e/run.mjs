/**
 * End-to-end + responsive test suite for the web build (Chromium via Playwright).
 *
 *   1. backend running on E2E_API (default http://localhost:4000) with a migrated + seeded database
 *   2. web build served on E2E_BASE (default http://localhost:8090):  npm run build:web && node e2e/serve.mjs dist 8090
 *   3. node e2e/run.mjs
 *
 * Covers: first run, guest/offline mode, registration, every screen at phone/tablet/desktop sizes (no horizontal
 * overflow, no runtime errors), practice with explanations, timed exam with refresh persistence, keyboard shortcuts,
 * auto-submit on expiry (fake clock), results + PDF download, cross-device sync, offline → online sync.
 */
import { createRequire } from 'node:module';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
const require = createRequire(import.meta.url);
const { chromium, devices } = require('playwright');

const BASE = process.env.E2E_BASE ?? 'http://localhost:8090';
const API = process.env.E2E_API ?? 'http://localhost:4000';
const OUT = new URL('./artifacts/', import.meta.url).pathname;
mkdirSync(OUT, { recursive: true });

const results = [];
const log = (...a) => console.log(...a);
function check(name, ok, detail = '') {
  results.push({ name, ok: !!ok, detail: String(detail ?? '') });
  log(`${ok ? '  ✔' : '  ✘'} ${name}${detail && !ok ? ` — ${detail}` : ''}`);
}

const VIEWPORTS = {
  'small-android': { viewport: { width: 360, height: 740 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 },
  'large-android': { ...devices['Pixel 7'], deviceScaleFactor: 1 },
  iphone: { ...devices['iPhone 14'], deviceScaleFactor: 1, defaultBrowserType: undefined },
  'android-tablet-portrait': { viewport: { width: 800, height: 1280 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 },
  'ipad-portrait': { ...devices['iPad (gen 7)'], deviceScaleFactor: 1, defaultBrowserType: undefined },
  'ipad-landscape': { ...devices['iPad (gen 7) landscape'], deviceScaleFactor: 1, defaultBrowserType: undefined },
  laptop: { viewport: { width: 1366, height: 768 }, deviceScaleFactor: 1 },
  desktop: { viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 },
  'wide-desktop': { viewport: { width: 2560, height: 1440 }, deviceScaleFactor: 1 },
};

const ROUTES = [
  ['home', 'home-screen'],
  ['board', 'board-screen'],
  ['practice', 'practice-screen'],
  ['tutor', 'tutor-screen'],
  ['bank', 'bank-screen'],
  ['formulas', 'formulas-screen'],
  ['analytics', 'analytics-screen'],
  ['settings', 'settings-screen'],
  ['mistakes', 'mistakes-screen'],
  ['history', 'history-screen'],
  ['profile', 'profile-screen'],
  ['sync', 'sync-screen'],
  ['formula/som-flexure', 'formula-detail'],
];

function watchErrors(page) {
  const errors = [];
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('console', (m) => {
    if (m.type() !== 'error') return;
    const t = m.text();
    // Expected network failures while deliberately offline or before sign-in.
    if (/Failed to load resource|ERR_INTERNET_DISCONNECTED|net::ERR_|status of 401/.test(t)) return;
    errors.push(t);
  });
  return errors;
}

async function overflow(page) {
  return page.evaluate(() => {
    const W = window.innerWidth;
    const bad = [];
    for (const el of document.querySelectorAll('body *')) {
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height) continue;
      const s = getComputedStyle(el);
      if (s.visibility === 'hidden' || s.display === 'none' || s.position === 'fixed') continue;
      if (r.right > W + 1.5 || r.left < -1.5) {
        // ignore elements clipped by an ancestor with overflow hidden (e.g., the drafting grid svg)
        let p = el.parentElement;
        let clipped = false;
        while (p) {
          const ps = getComputedStyle(p);
          const pr = p.getBoundingClientRect();
          if ((ps.overflowX === 'hidden' || ps.overflow === 'hidden') && pr.right <= W + 1.5 && pr.left >= -1.5) {
            clipped = true;
            break;
          }
          p = p.parentElement;
        }
        if (!clipped) bad.push(`${el.tagName.toLowerCase()}[${el.getAttribute('data-testid') ?? ''}] "${(el.textContent ?? '').trim().slice(0, 40)}" ${Math.round(r.left)}→${Math.round(r.right)}`);
      }
    }
    return { scrollW: document.documentElement.scrollWidth, W, bad: bad.slice(0, 5), count: bad.length };
  });
}

async function firstRunAsGuest(page) {
  await page.goto(`${BASE}/`);
  await page.getByTestId('onboarding').waitFor({ timeout: 20000 });
  await page.getByTestId('onboarding-next').click();
  await page.getByTestId('onboarding-next').click();
  await page.getByTestId('onboarding-start').click();
  await page.getByTestId('login').waitFor();
  await page.getByTestId('auth-guest').click();
  await page.getByTestId('home-screen').waitFor({ timeout: 15000 });
}

async function goto(page, path, testId) {
  await page.goto(`${BASE}/${path}`);
  await page.getByTestId(testId).first().waitFor({ timeout: 15000 });
  await page.waitForTimeout(250);
}

/* ------------------------------------------------------------------------------------------------ */

async function responsiveSuite(browser) {
  log('\n▶ Responsive layouts: every screen at phone, tablet and desktop sizes');
  for (const [name, opts] of Object.entries(VIEWPORTS)) {
    const ctx = await browser.newContext(opts);
    const page = await ctx.newPage();
    const errors = watchErrors(page);
    await firstRunAsGuest(page);
    const w = page.viewportSize().width;
    const nav = w < 768 ? 'bottom' : 'side';
    if (nav === 'bottom') {
      check(`${name}: bottom navigation visible`, await page.getByTestId('nav-more').isVisible());
      await page.getByTestId('nav-more').click();
      await page.getByTestId('more-formulas').click();
      await page.getByTestId('formulas-screen').waitFor();
      check(`${name}: "More" sheet navigates to Formula Library`, true);
    } else {
      check(`${name}: sidebar/rail navigation visible`, await page.getByTestId('nav-analytics').isVisible());
      await page.getByTestId('nav-analytics').click();
      await page.getByTestId('analytics-screen').waitFor();
    }
    for (const [path, tid] of ROUTES) {
      await goto(page, path, tid);
      const o = await overflow(page);
      check(`${name}: /${path} has no horizontal overflow`, o.count === 0 && o.scrollW <= o.W + 1, JSON.stringify(o.bad));
      if (['home', 'board', 'practice', 'analytics', 'formulas', 'tutor'].includes(path)) await page.screenshot({ path: `${OUT}${name}-${path.replace(/\//g, '_')}.png` });
    }
    check(`${name}: no runtime errors`, errors.length === 0, errors.slice(0, 3).join(' | '));
    await ctx.close();
  }
}

/* ------------------------------------------------------------------------------------------------ */

async function startSubjectExam(page, subject = 'HGE', preset = 'quick') {
  await goto(page, 'board', 'board-screen');
  await page.getByTestId(`preset-${preset}`).click();
  await page.getByTestId(`start-${subject}`).click();
  await page.getByTestId('exam-overview').waitFor();
  await page.getByTestId(`instructions-${subject}`).click();
  await page.getByTestId('instructions-screen').waitFor();
  await page.getByTestId('start-exam').click();
  await page.getByTestId('confirm-start-yes').click();
  await page.getByTestId('exam-session').waitFor();
}

async function examFlows(browser) {
  log('\n▶ Timed examination: answering, keyboard shortcuts, refresh persistence, submission, results, PDF');
  const ctx = await browser.newContext({ ...VIEWPORTS.laptop, acceptDownloads: true });
  const page = await ctx.newPage();
  const errors = watchErrors(page);
  const email = `e2e${Date.now()}@example.com`;
  await page.goto(`${BASE}/`);
  await page.getByTestId('onboarding-skip').click();
  await page.getByTestId('login').waitFor();
  await page.getByText('Create account').first().click();
  await page.getByTestId('auth-name').fill('Karylle E2E');
  await page.getByTestId('auth-email').fill(email);
  await page.getByTestId('auth-password').fill('password123');
  await page.getByTestId('auth-submit').click();
  await page.getByTestId('home-screen').waitFor({ timeout: 15000 });
  check('register + sign in through the UI', (await page.textContent('[data-testid="home-screen"]')).includes('Karylle'));

  await startSubjectExam(page, 'HGE', 'quick');
  const timer0 = await page.getByTestId('exam-timer').textContent();
  check('timer starts at 4:00:00 for Hydraulics & Geotechnical (4 h)', /^3:59:5\d|^4:00:00/.test(timer0.trim()), timer0);
  check('no solutions or AI tools shown during the exam', !(await page.getByTestId('solution-panel').count()) && !(await page.getByTestId('ai-explanation').count()));
  // answer 3 questions via mouse, 1 via keyboard
  await page.getByTestId('choice-A').click();
  await page.getByTestId('next-q').click();
  await page.getByTestId('choice-B').click();
  await page.getByTestId('mark-q').click();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('c');
  await page.waitForTimeout(300);
  const selectedC = await page.getByTestId('choice-C').getAttribute('aria-checked');
  check('keyboard shortcut "c" selects choice C', selectedC === 'true', selectedC);
  await page.keyboard.press('ArrowRight');
  await page.getByTestId('choice-D').click();
  await page.waitForTimeout(1500);
  const before = await page.getByTestId('exam-timer').textContent();
  // refresh the browser tab mid-exam
  await page.reload();
  await page.getByTestId('exam-session').waitFor({ timeout: 20000 });
  await page.waitForTimeout(800);
  const after = await page.getByTestId('exam-timer').textContent();
  const toSec = (t) => t.trim().split(':').map(Number).reduce((a, b) => a * 60 + b, 0);
  check('timer survives a browser refresh (continues, not reset)', toSec(after) <= toSec(before) && toSec(before) - toSec(after) < 30, `${before} → ${after}`);
  const nav = await page.getByTestId('question-navigator').textContent();
  check('answers and marks persist after refresh', /Answered 4/.test(nav) && /Marked 1/.test(nav), nav.slice(0, 80));
  await page.getByTestId('nav-q-10').click();
  await page.getByTestId('choice-A').click();
  await page.getByTestId('submit-exam').click();
  await page.getByTestId('confirm-submit').waitFor();
  check('confirmation before submission lists unanswered items', (await page.getByTestId('confirm-submit').textContent()).includes('unanswered'));
  await page.getByTestId('confirm-submit-yes').click();
  await page.getByTestId('results-screen').waitFor({ timeout: 15000 });
  check('results screen shows subject score and answer review', (await page.textContent('[data-testid="results-screen"]')).includes('Answer review'));
  check('weighted score withheld for a single subject', (await page.getByTestId('weighted-score').textContent()).includes('Available after all three subjects'));
  await page.getByTestId('filter-all').click();
  await page.getByTestId('review-1').waitFor();
  check('correct answers revealed after submission', (await page.locator('[aria-label*="(correct answer)"]').count()) >= 10);
  await page.screenshot({ path: `${OUT}laptop-results.png` });

  // AI explanation screen (AI keys are not configured in CI → graceful fallback to stored solution)
  await page.getByTestId('explain-1').click();
  await page.getByTestId('explain-screen').waitFor();
  await page.getByTestId('solution-panel').first().waitFor({ timeout: 15000 });
  const explainText = await page.textContent('[data-testid="explain-screen"]');
  check('explanation screen shows verdict + stored step-by-step solution', explainText.includes('Step-by-step solution') && /correct answer is|Correct —/.test(explainText));
  check('AI unavailability is reported honestly (no fake AI output)', /not configured|unavailable|Showing the stored solution|AI explanations need internet/.test(explainText) || explainText.includes('AI explanation ·'), explainText.slice(0, 200));
  await page.goBack();
  await page.getByTestId('results-screen').waitFor();

  // Sync to the backend, then verify server-side scoring
  await goto(page, 'sync', 'sync-screen');
  await page.getByTestId('sync-now').click();
  await page.waitForFunction(() => document.body.innerText.includes('Up to date'), null, { timeout: 30000 });
  const login = await (await fetch(`${API}/api/auth/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, password: 'password123' }) })).json();
  const summary = await (await fetch(`${API}/api/analytics/summary`, { headers: { authorization: `Bearer ${login.accessToken}` } })).json();
  const r = summary.examResults?.[0];
  check('backend re-scored the synced exam (examination_results)', r && r.total === 10 && r.correct + r.incorrect + r.unanswered === 10, JSON.stringify(r));

  // PDF reports from the results page (server-rendered download)
  await page.goBack();
  await page.getByTestId('results-screen').waitFor();
  const [download] = await Promise.all([page.waitForEvent('download', { timeout: 20000 }), page.getByTestId('pdf-summary').click()]);
  const path = `${OUT}report.pdf`;
  await download.saveAs(path);
  check('examination report downloads as a real PDF', readFileSync(path).subarray(0, 5).toString() === '%PDF-');
  const [d2] = await Promise.all([page.waitForEvent('download', { timeout: 20000 }), page.getByTestId('pdf-answers').click()]);
  await d2.saveAs(`${OUT}answers.pdf`);
  check('answer review downloads as a PDF', readFileSync(`${OUT}answers.pdf`).subarray(0, 5).toString() === '%PDF-');

  // Practice mode with instant feedback
  await goto(page, 'practice', 'practice-screen');
  await page.getByTestId('subj-SAD').click();
  await page.getByTestId('count-5').click();
  await page.getByTestId('start-practice').click();
  await page.getByTestId('practice-session').waitFor();
  for (let i = 0; i < 5; i++) {
    await page.getByTestId('choice-B').click();
    await page.getByTestId('ai-explanation').waitFor();
    if (i === 0) check('practice shows the explanation after each answer', (await page.textContent('[data-testid="ai-explanation"]')).includes('Step-by-step solution'));
    await page.getByTestId('practice-next').click();
  }
  await page.getByTestId('practice-summary').waitFor();
  check('practice session summary shown at the end', (await page.textContent('[data-testid="practice-summary"]')).includes('correct'));
  await goto(page, 'mistakes', 'mistakes-screen');
  const mistakes = await page.getByTestId('mistake-item').count();
  check('wrong answers land in Learn From My Mistakes with a category', mistakes >= 1, `${mistakes} items`);

  // Tutor without AI keys: honest error, nothing fabricated
  await goto(page, 'tutor', 'tutor-screen');
  await page.getByTestId('tutor-input').fill('Explain Bernoulli');
  await page.getByTestId('tutor-send').click();
  await page.waitForFunction(() => /not configured|unavailable|Engr\. Tutor/.test(document.body.innerText), null, { timeout: 20000 });
  check('AI Tutor reports missing configuration instead of faking a reply', /not configured/.test(await page.textContent('[data-testid="tutor-screen"]')));

  check('exam/practice flows: no runtime errors', errors.length === 0, errors.slice(0, 3).join(' | '));
  await ctx.close();
  return email;
}

async function crossDeviceAndOffline(browser, email) {
  log('\n▶ Cross-device synchronization and offline mode');
  // A second device (iPad) signs in and receives the exam taken on the laptop.
  const ipad = await browser.newContext(VIEWPORTS['ipad-landscape']);
  const page = await ipad.newPage();
  const errors = watchErrors(page);
  await page.goto(`${BASE}/`);
  await page.getByTestId('onboarding-skip').click();
  await page.getByTestId('auth-email').fill(email);
  await page.getByTestId('auth-password').fill('password123');
  await page.getByTestId('auth-submit').click();
  await page.getByTestId('home-screen').waitFor({ timeout: 15000 });
  await goto(page, 'history', 'history-screen');
  await page.getByTestId('history-exam').first().waitFor({ timeout: 30000 });
  check('second device receives examination history via sync', (await page.getByTestId('history-exam').count()) >= 1);
  await goto(page, 'mistakes', 'mistakes-screen');
  await page.getByTestId('mistake-item').first().waitFor({ timeout: 20000 });
  check('second device receives the mistake log', (await page.getByTestId('mistake-item').count()) >= 1);

  // Go offline on the iPad and keep studying.
  await ipad.setOffline(true);
  await page.evaluate(() => window.dispatchEvent(new Event('offline')));
  // Reload while offline: the service worker serves the cached app shell, IndexedDB holds the data.
  await page.reload();
  await page.getByTestId('mistakes-screen').waitFor({ timeout: 20000 });
  check('web app reloads while offline (service worker + IndexedDB)', true);
  await page.getByTestId('nav-practice').click();
  await page.getByTestId('practice-screen').waitFor();
  await page.getByTestId('count-5').click();
  await page.getByTestId('start-practice').click();
  await page.getByTestId('practice-session').waitFor();
  await page.getByTestId('choice-A').click();
  await page.getByTestId('ai-explanation').waitFor();
  check('practice works offline with the stored solution', (await page.textContent('[data-testid="ai-explanation"]')).includes('Step-by-step solution'));
  await page.getByRole('button', { name: 'Back' }).click();
  await page.getByTestId('practice-screen').waitFor();
  check('Back returns to the existing Practice tab (no duplicate screens)', (await page.getByTestId('practice-screen').count()) === 1);
  await page.getByTestId('nav-sync').click();
  await page.getByTestId('sync-screen').waitFor();
  check('sync screen reports offline status and pending changes', /Offline/.test(await page.textContent('[data-testid="sync-screen"]')));

  // Back online → pending changes upload.
  await ipad.setOffline(false);
  await page.evaluate(() => window.dispatchEvent(new Event('online')));
  await page.getByTestId('sync-now').click();
  await page.waitForFunction(() => document.body.innerText.includes('Up to date'), null, { timeout: 30000 });
  check('changes made offline sync after reconnecting', true);
  check('cross-device: no runtime errors', errors.length === 0, errors.slice(0, 3).join(' | '));
  await ipad.close();
}

async function expiredTokenFlow(browser, email) {
  log('\n▶ Expired access token (app reopened after the 60-minute token lifetime)');
  const ctx = await browser.newContext(VIEWPORTS['large-android']);
  const page = await ctx.newPage();
  const errors = watchErrors(page);
  await page.goto(`${BASE}/`);
  await page.getByTestId('onboarding-skip').click();
  await page.getByTestId('auth-email').fill(email);
  await page.getByTestId('auth-password').fill('password123');
  await page.getByTestId('auth-submit').click();
  await page.getByTestId('home-screen').waitFor({ timeout: 15000 });
  // Replace the access token with an expired/invalid one, as after an hour, then reopen the app.
  const before = await page.evaluate(() => {
    const s = JSON.parse(localStorage.getItem('karylle.session'));
    const old = s.refreshToken;
    s.accessToken = 'expired.' + s.accessToken.split('.').slice(1).join('.');
    localStorage.setItem('karylle.session', JSON.stringify(s));
    return old;
  });
  await page.reload();
  await page.getByTestId('home-screen').waitFor({ timeout: 20000 });
  await page.waitForFunction((old) => {
    const s = JSON.parse(localStorage.getItem('karylle.session') || 'null');
    return s && s.refreshToken !== old;
  }, before, { timeout: 20000 }).catch(() => undefined);
  const after = await page.evaluate(() => JSON.parse(localStorage.getItem('karylle.session') || 'null'));
  check('expired access token is refreshed silently (user stays signed in)', !!after && after.refreshToken !== before && /Signed in as/.test(await page.textContent('[data-testid="home-screen"]')));
  await goto(page, 'sync', 'sync-screen');
  await page.getByTestId('sync-now').click();
  await page.waitForFunction(() => document.body.innerText.includes('Up to date'), null, { timeout: 30000 }).then(() => true, () => false)
    .then((ok) => check('authenticated requests work after the refresh (sync)', ok));
  check('expired token: no runtime errors', errors.length === 0, errors.slice(0, 3).join(' | '));
  await ctx.close();
}

async function autoSubmitFlow(browser) {
  log('\n▶ Automatic submission when time expires (fake clock), on a phone');
  const ctx = await browser.newContext(VIEWPORTS['large-android']);
  const page = await ctx.newPage();
  await page.clock.install();
  const errors = watchErrors(page);
  await firstRunAsGuest(page);
  await startSubjectExam(page, 'HGE', 'quick');
  await page.getByTestId('choice-A').click();
  await page.screenshot({ path: `${OUT}phone-exam.png` });
  await page.getByTestId('toggle-navigator').click();
  await page.getByTestId('navigator-sheet').waitFor();
  check('phone: collapsible question navigator opens', await page.getByTestId('nav-q-1').isVisible());
  await page.screenshot({ path: `${OUT}phone-navigator.png` });
  await page.getByTestId('nav-q-2').click();
  await page.clock.fastForward('04:00:05');
  await page.getByTestId('results-screen').waitFor({ timeout: 20000 });
  check('session auto-submits at 00:00', (await page.textContent('[data-testid="results-screen"]')).includes('Time expired'));

  // Expiry while the app was closed: start a session, close the tab, come back after the deadline.
  await startSubjectExam(page, 'HGE', 'quick');
  await page.goto('about:blank');
  await page.clock.fastForward('05:00:00');
  await page.goto(`${BASE}/history`);
  await page.getByTestId('history-screen').waitFor({ timeout: 20000 });
  await page.getByTestId('history-exam').first().waitFor();
  const hist = await page.textContent('[data-testid="history-screen"]');
  check('session that expired while the app was closed is auto-submitted on reopen', !/In progress/.test(hist), hist.slice(0, 160));
  check('auto-submit: no runtime errors', errors.length === 0, errors.slice(0, 3).join(' | '));
  await ctx.close();
}

async function themeAndA11y(browser) {
  log('\n▶ Dark theme and accessibility basics');
  const ctx = await browser.newContext({ ...VIEWPORTS.desktop, colorScheme: 'dark' });
  const page = await ctx.newPage();
  await firstRunAsGuest(page);
  await page.screenshot({ path: `${OUT}desktop-dark-home.png` });
  const bg = await page.evaluate(() => getComputedStyle(document.querySelector('[data-testid="home-screen"]')).backgroundColor);
  check('dark mode follows the system setting', bg !== 'rgb(244, 247, 251)', bg);
  const unlabeled = await page.evaluate(() => [...document.querySelectorAll('[role="button"]')].filter((b) => !(b.getAttribute('aria-label') || b.textContent.trim())).length);
  check('every button has an accessible name', unlabeled === 0, `${unlabeled} unlabeled`);
  await ctx.close();
}

const browser = await chromium.launch();
const started = Date.now();
try {
  if (process.env.E2E_ONLY === 'expired-token') {
    // Focused regression run: register through the API, then reopen the app with an expired access token.
    const email = `token${Date.now()}@example.com`;
    const r = await fetch(`${API}/api/auth/register`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password: 'password123', displayName: 'Token Test' }) });
    if (!r.ok) throw new Error(`register failed: ${r.status}`);
    await expiredTokenFlow(browser, email);
    throw Object.assign(new Error('done'), { done: true });
  }
  await responsiveSuite(browser);
  const email = await examFlows(browser);
  await crossDeviceAndOffline(browser, email);
  await expiredTokenFlow(browser, email);
  await autoSubmitFlow(browser);
  await themeAndA11y(browser);
} catch (e) {
  if (!e.done) check('suite completed without crashing', false, e.stack?.split('\n').slice(0, 4).join(' '));
} finally {
  await browser.close();
}
const failed = results.filter((r) => !r.ok);
writeFileSync(`${OUT}results.json`, JSON.stringify({ base: BASE, api: API, durationSec: Math.round((Date.now() - started) / 1000), passed: results.length - failed.length, failed: failed.length, results }, null, 2));
log(`\n${results.length - failed.length}/${results.length} checks passed in ${Math.round((Date.now() - started) / 1000)}s. Screenshots: ${OUT}`);
process.exit(failed.length ? 1 : 0);
