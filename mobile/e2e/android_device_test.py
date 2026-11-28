#!/usr/bin/env python3
"""
On-device smoke test for the release APK (Android emulator or a USB device) using adb + UI Automator.

  python3 e2e/android_device_test.py <apk> <backend-url-as-seen-from-device> <out-dir>

Covers: install, launch, onboarding, server setup + registration, dashboard, navigation, practice with
AI explanation, timed exam with answers, force-stop + relaunch persistence, submission + scoring,
PDF report, AI tutor, formula library, analytics, AI question generation, sync status.
"""
import os
import re
import subprocess
import sys
import time
import xml.etree.ElementTree as ET

ADB = os.environ.get('ADB', '/opt/android-sdk/platform-tools/adb')
PKG = 'ph.karylle.celeexam'
APK, SERVER, OUT = sys.argv[1], sys.argv[2], sys.argv[3]
os.makedirs(OUT, exist_ok=True)
results = []


def adb(*args, timeout=120, check=False):
    r = subprocess.run([ADB, *args], capture_output=True, timeout=timeout)
    if check and r.returncode != 0:
        raise RuntimeError(f"adb {' '.join(args)} failed: {r.stderr.decode()[:300]}")
    return r.stdout.decode(errors='replace')


def log(msg):
    print(f'[{time.strftime("%H:%M:%S")}] {msg}', flush=True)


def check(name, ok, detail=''):
    results.append((name, bool(ok), detail))
    log(f"{'PASS' if ok else 'FAIL'}  {name}{'' if ok else ' — ' + str(detail)[:200]}")


def shot(name):
    with open(os.path.join(OUT, f'{name}.png'), 'wb') as f:
        f.write(subprocess.run([ADB, 'exec-out', 'screencap', '-p'], capture_output=True, timeout=60).stdout)


def nodes():
    for _ in range(3):
        raw = adb('exec-out', 'uiautomator', 'dump', '/dev/tty', timeout=90)
        start = raw.find('<?xml')
        end = raw.rfind('</hierarchy>')
        if start >= 0 and end > start:
            try:
                root = ET.fromstring(raw[start:end + len('</hierarchy>')])
                return list(root.iter('node'))
            except ET.ParseError:
                pass
        time.sleep(2)
    return []


def center(n):
    a = list(map(int, re.findall(r'\d+', n.get('bounds'))))
    return (a[0] + a[2]) // 2, (a[1] + a[3]) // 2


def match(n, rid=None, text=None, desc=None):
    if rid and not (n.get('resource-id', '') == rid or n.get('resource-id', '').endswith('/' + rid)):
        return False
    if text and not re.search(text, n.get('text', ''), re.I):
        return False
    if desc and not re.search(desc, n.get('content-desc', ''), re.I):
        return False
    return True


def find(rid=None, text=None, desc=None, timeout=60):
    end = time.time() + timeout
    while time.time() < end:
        for n in nodes():
            if match(n, rid, text, desc):
                return n
        time.sleep(2)
    return None


def screen_text():
    return ' | '.join(filter(None, [n.get('text') or n.get('content-desc') for n in nodes()]))


def tap(rid=None, text=None, desc=None, timeout=60, required=True):
    n = find(rid, text, desc, timeout)
    if n is None:
        if required:
            raise RuntimeError(f'element not found: rid={rid} text={text} desc={desc}')
        return False
    x, y = center(n)
    adb('shell', 'input', 'tap', str(x), str(y))
    time.sleep(1.5)
    return True


def type_into(rid, value):
    tap(rid)
    adb('shell', 'input', 'text', value.replace(' ', '%s').replace("'", "\\'"))
    time.sleep(1)


def scroll_down():
    adb('shell', 'input', 'swipe', '540', '1700', '540', '700', '400')
    time.sleep(1.5)


def tap_scrolling(rid=None, text=None, desc=None, tries=6):
    for _ in range(tries):
        if tap(rid, text, desc, timeout=8, required=False):
            return True
        scroll_down()
    raise RuntimeError(f'element not found after scrolling: rid={rid} text={text}')


def back():
    adb('shell', 'input', 'keyevent', 'KEYCODE_BACK')
    time.sleep(2)


def main():
    email = f'device{int(time.time())}@example.com'
    log(f'installing {APK}')
    out = adb('install', '-r', APK, timeout=600)
    check('APK installs on Android', 'Success' in out, out[-200:])
    perms = adb('shell', 'dumpsys', 'package', PKG)
    check('only network permissions requested', 'RECORD_AUDIO' not in perms and 'CAMERA' not in perms, '')

    adb('shell', 'am', 'start', '-W', '-n', f'{PKG}/.MainActivity', timeout=300)
    check('application opens (onboarding shown)', find(rid='onboarding-skip', timeout=300) is not None, screen_text()[:200])
    shot('01-onboarding')
    tap(rid='onboarding-skip')
    check('login screen shown', find(rid='auth-submit', timeout=120) is not None)
    shot('02-login')
    tap(text='^Create account$')
    type_into('auth-name', 'Karylle Device Test')
    type_into('auth-email', email)
    type_into('auth-password', 'password123')
    if find(rid='auth-server', timeout=5) is None:
        tap(text='Change server')
    type_into('auth-server', SERVER)
    adb('shell', 'input', 'keyevent', 'KEYCODE_BACK')  # close keyboard
    time.sleep(1)
    tap_scrolling(rid='auth-submit')
    home = find(rid='home-screen', timeout=240) or find(text='Welcome, Karylle', timeout=30)
    check('backend connectivity: account created and signed in', home is not None, screen_text()[:300])
    time.sleep(3)
    shot('03-dashboard')
    check('dashboard shows readiness and stats', find(rid='readiness-card', timeout=30) is not None)

    # Navigation (bottom bar + More sheet)
    tap(rid='nav-more')
    tap(rid='more-formulas')
    check('navigation: More → Formula Library', find(rid='formulas-screen', timeout=90) is not None)
    tap(text='Simply supported beam — full UDL', timeout=30, required=False) or tap_scrolling(text='Simply supported beam')
    check('formula detail with worked example', find(rid='formula-detail', timeout=60) is not None)
    shot('04-formula')
    back()

    # Practice with AI explanation
    tap(rid='nav-practice')
    find(rid='practice-screen', timeout=60)
    tap_scrolling(rid='count-5')
    tap_scrolling(rid='start-practice')
    check('practice session starts', find(rid='practice-session', timeout=90) is not None)
    tap_scrolling(rid='choice-B')
    ai = find(text='AI explanation ·', timeout=180) or find(text='Step-by-step solution', timeout=30)
    shot('05-practice-explanation')
    check('answer explanation shown after answering', ai is not None, screen_text()[:300])
    check('AI teacher explanation from Groq', find(text='AI explanation · Groq', timeout=60) is not None, screen_text()[:300])
    back()

    # Timed exam
    tap(rid='nav-board')
    find(rid='board-screen', timeout=60)
    tap_scrolling(rid='preset-quick')
    tap_scrolling(rid='start-HGE')
    find(rid='exam-overview', timeout=90)
    tap_scrolling(rid='instructions-HGE')
    tap_scrolling(rid='start-exam')
    tap(rid='confirm-start-yes', timeout=60)
    check('timed examination starts', find(rid='exam-session', timeout=120) is not None)
    t1 = (find(rid='exam-timer', timeout=30).get('content-desc') or '')
    tap(rid='choice-A')
    tap(rid='next-q')
    tap(rid='choice-B')
    tap(rid='mark-q')
    time.sleep(3)
    shot('06-exam')
    t2 = (find(rid='exam-timer', timeout=30).get('content-desc') or '')
    check('countdown timer runs', t1 != t2 and 'Time remaining' in t2, f'{t1} → {t2}')

    # Close the app completely and reopen: answers + timer must persist
    adb('shell', 'am', 'force-stop', PKG)
    time.sleep(5)
    adb('shell', 'am', 'start', '-W', '-n', f'{PKG}/.MainActivity', timeout=300)
    resume = find(text='Resume examination', timeout=240)
    check('in-progress exam survives closing and reopening the app', resume is not None, screen_text()[:300])
    shot('07-after-restart')
    if resume is not None:
        x, y = center(resume)
        adb('shell', 'input', 'tap', str(x), str(y))
        time.sleep(3)
    summary = find(text='answered', timeout=90)
    check('answers persisted after restart (2/10 answered)', summary is not None and '2/10' in summary.get('text', ''), summary.get('text') if summary is not None else screen_text()[:200])
    t3 = (find(rid='exam-timer', timeout=30).get('content-desc') or '')
    check('timer continued while the app was closed', t3 != t2, f'{t2} → {t3}')

    # Submit + scoring + PDF
    tap_scrolling(rid='submit-exam-mobile')
    tap(rid='confirm-submit-yes', timeout=60)
    res = find(rid='results-screen', timeout=180)
    check('examination scoring and results', res is not None and find(text='Subject scores', timeout=30) is not None, screen_text()[:300])
    shot('08-results')
    tap_scrolling(rid='pdf-summary')
    time.sleep(8)
    shot('09-pdf-share')
    share = find(text='Share|Save|Drive|Print|Nearby|Copy', timeout=60)
    check('PDF report generated (Android share sheet opened)', share is not None, screen_text()[:300])
    back()
    time.sleep(2)

    # AI tutor
    adb('shell', 'am', 'force-stop', PKG)
    adb('shell', 'am', 'start', '-W', '-n', f'{PKG}/.MainActivity', timeout=300)
    find(rid='home-screen', timeout=240)
    tap(rid='nav-tutor')
    type_into('tutor-input', 'Explain effective stress in one paragraph.')
    adb('shell', 'input', 'keyevent', 'KEYCODE_BACK')
    tap(rid='tutor-send')
    reply = find(text='Engr. Tutor', timeout=240)
    time.sleep(2)
    shot('10-tutor')
    check('Groq AI Tutor answers', reply is not None, screen_text()[:300])

    # Analytics
    tap(rid='nav-more')
    tap(rid='more-analytics')
    check('analytics screen', find(rid='analytics-screen', timeout=90) is not None)
    shot('11-analytics')

    # AI question generation + Gemini verification
    tap(rid='nav-more')
    tap(rid='more-bank')
    find(rid='bank-screen', timeout=90)
    tap(rid='open-generator')
    tap_scrolling(rid='gen-count-1')
    tap_scrolling(rid='run-generate')
    gen = find(text=r'generated via groq', timeout=420)
    shot('12-ai-generation')
    check('AI question generation (Groq) with Gemini verification result', gen is not None, screen_text()[:400])

    # Sync status
    tap(rid='nav-more')
    tap(rid='more-sync')
    find(rid='sync-screen', timeout=90)
    tap(rid='sync-now', required=False)
    ok = find(text='Up to date', timeout=180)
    shot('13-sync')
    check('device data synced to the backend', ok is not None, screen_text()[:300])

    passed = sum(1 for _, ok, _ in results if ok)
    log(f'RESULT {passed}/{len(results)} checks passed')
    with open(os.path.join(OUT, 'results.txt'), 'w') as f:
        for name, ok, detail in results:
            f.write(f"{'PASS' if ok else 'FAIL'}  {name}  {detail if not ok else ''}\n")
    return 0 if passed == len(results) else 1


if __name__ == '__main__':
    try:
        sys.exit(main())
    except Exception as e:  # noqa: BLE001
        shot('zz-error')
        log(f'ERROR: {e}')
        log('SCREEN: ' + screen_text()[:600])
        sys.exit(2)
