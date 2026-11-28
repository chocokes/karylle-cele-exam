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
# Software-emulated devices (no KVM) are 20-50x slower than a phone: TIMEOUT_SCALE=3 stretches every wait.
SCALE = float(os.environ.get('TIMEOUT_SCALE', '1'))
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


def _dump():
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


def nodes():
    """UI tree; answers "Wait" on Android's "<app> isn't responding" dialogs (slow software emulators trigger them)."""
    ns = _dump()
    for _ in range(5):
        if not any(re.search(r"isn.t responding", n.get('text', '')) for n in ns):
            return ns
        wait = next((n for n in ns if re.fullmatch(r'Wait', n.get('text', ''))), None)
        log('ANR dialog shown by Android; pressing Wait')
        if wait is not None:
            x, y = center(wait)
            adb('shell', 'input', 'tap', str(x), str(y))
        time.sleep(5)
        ns = _dump()
    return ns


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


def on_screen(n):
    a = list(map(int, re.findall(r'\d+', n.get('bounds', '[0,0][0,0]'))))
    return a[2] - a[0] > 4 and a[3] - a[1] > 4


def find(rid=None, text=None, desc=None, timeout=60, visible=False):
    end = time.time() + timeout * SCALE
    while time.time() < end:
        for n in nodes():
            if match(n, rid, text, desc) and (not visible or on_screen(n)):
                return n
        time.sleep(2)
    return None


def screen_text():
    return ' | '.join(filter(None, [n.get('text') or n.get('content-desc') for n in nodes()]))


def tap(rid=None, text=None, desc=None, timeout=60, required=True):
    n = find(rid, text, desc, timeout, visible=True)
    if n is None:
        if required:
            raise RuntimeError(f'element not found: rid={rid} text={text} desc={desc}')
        return False
    x, y = center(n)
    adb('shell', 'input', 'tap', str(x), str(y))
    time.sleep(1.5)
    return True


def type_into(rid, value):
    tap_scrolling(rid=rid)
    adb('shell', 'input', 'text', value.replace(' ', '%s').replace("'", "\\'"))
    time.sleep(1)
    hide_keyboard()


def scroll_up():
    adb('shell', 'input', 'swipe', '540', '900', '540', '1600', '1500')
    time.sleep(1.5)


def scroll_down():
    adb('shell', 'input', 'swipe', '540', '1600', '540', '900', '1500')  # slow: fast flings are lost on software emulators
    time.sleep(1.5)


def tap_scrolling(rid=None, text=None, desc=None, tries=6):
    for _ in range(tries):
        if tap(rid, text, desc, timeout=8, required=False):
            return True
        scroll_down()
    raise RuntimeError(f'element not found after scrolling: rid={rid} text={text}')


def hide_keyboard():
    if 'mInputShown=true' in adb('shell', 'dumpsys', 'input_method'):
        adb('shell', 'input', 'keyevent', 'KEYCODE_BACK')
        time.sleep(1)


def find_scrolling(rid=None, text=None, desc=None, timeout=120, max_scrolls=8, up=False):
    """Off-screen content is not in the UI dump: scroll (down, or up) while waiting for it to appear."""
    end = time.time() + timeout * SCALE
    scrolls = 0
    while time.time() < end:
        n = find(rid, text, desc, timeout=5)
        if n is not None:
            return n
        if scrolls < max_scrolls:
            scroll_up() if up else scroll_down()
            scrolls += 1
        else:
            time.sleep(3)
    return None


_NAV_TOP = []


def tap_bottom_bar(rid):
    """Tap a button in a screen's fixed bottom bar. UI Automator clips nodes to the app area (it excludes the
    system-bar region that edge-to-edge apps draw into), so a fully visible button just above the navigation bar
    can be reported as [0,0][0,0]. Then tap it at the centre of the strip between that clip line and the nav bar."""
    if tap(rid=rid, timeout=20, required=False):
        return
    if find(rid=rid, timeout=20) is None:
        raise RuntimeError(f'element not found: rid={rid}')
    if not _NAV_TOP:
        top = adb('shell', 'dumpsys', 'activity', 'top')
        m = re.search(r'(\d+),(\d+)-(\d+),(\d+) #1020030 android:id/navigationBarBackground', top)
        root = _dump()[0]
        clip = list(map(int, re.findall(r'\d+', root.get('bounds'))))[3]
        _NAV_TOP.append((clip + int(m.group(2))) // 2 if m else clip + 60)
    adb('shell', 'input', 'tap', '540', str(_NAV_TOP[0]))
    time.sleep(1.5)


def back():
    adb('shell', 'input', 'keyevent', 'KEYCODE_BACK')
    time.sleep(2)


def wait_for_system(timeout=900):
    """Wait until Android's package manager answers (slow software emulators can restart system_server)."""
    end = time.time() + timeout
    while time.time() < end:
        svc = adb('shell', 'service', 'check', 'package')
        if ': found' in svc and adb('shell', 'getprop', 'sys.boot_completed').strip() == '1' \
                and 'package:' in adb('shell', 'pm', 'path', 'android'):
            return True
        time.sleep(10)
    raise RuntimeError('Android system services did not become ready')


def installed():
    return f'package:{PKG}' in adb('shell', 'pm', 'list', 'packages', PKG).split()


def main():
    email = f'device{int(time.time())}@example.com'
    wait_for_system()
    log(f'installing {APK}')
    out = 'Success (already installed)' if os.environ.get('SKIP_INSTALL') and installed() else ''
    for attempt in range(0 if out else 3):
        r = subprocess.run([ADB, 'install', '-r', APK], capture_output=True, timeout=900)
        out = (r.stdout + r.stderr).decode(errors='replace')
        if 'Success' in out and installed():
            break
        log(f'install attempt {attempt + 1} did not finish ({out.strip()[-160:]}); waiting for the system to recover')
        wait_for_system()
    check('APK installs on Android', 'Success' in out and installed(), out[-200:])
    perms = adb('shell', 'dumpsys', 'package', PKG)
    requested = perms.split('requested permissions:')[1].split('install permissions:')[0] if 'requested permissions:' in perms else ''
    check('only network permissions requested',
          'android.permission.INTERNET' in requested and not re.search(r'CAMERA|RECORD_AUDIO|LOCATION|CONTACTS|STORAGE|SMS', requested),
          requested.strip()[:300])

    adb('shell', 'pm', 'clear', PKG)  # start from a fresh-install state
    adb('shell', 'am', 'start', '-W', '-n', f'{PKG}/.MainActivity', timeout=300)
    check('application opens (onboarding shown)', find(rid='onboarding-skip', timeout=300) is not None, screen_text()[:200])
    shot('01-onboarding')
    tap_scrolling(rid='onboarding-skip')
    check('login screen shown', find(rid='auth-submit', timeout=120) is not None)
    shot('02-login')
    tap(text='^Create account$')
    type_into('auth-name', 'Karylle Device Test')
    type_into('auth-email', email)
    type_into('auth-password', 'password123')
    if find(rid='auth-server', timeout=20) is None:
        tap_scrolling(text='Change server')
    type_into('auth-server', SERVER)
    hide_keyboard()
    tap_scrolling(rid='auth-submit')
    home = find(rid='home-screen', timeout=240)
    if home is None:
        home = find(text='Welcome, Karylle', timeout=30)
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
    solution = find_scrolling(text='Step-by-step solution|Solution', timeout=120)
    check('answer explanation shown after answering', solution is not None, screen_text()[:300])
    ai = find_scrolling(text='AI explanation · Groq', timeout=240)
    shot('05-practice-explanation')
    check('AI teacher explanation from Groq', ai is not None, screen_text()[:300])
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

    part2()


def part2():
    # Submit + scoring + PDF
    tap_bottom_bar('submit-exam-mobile')
    tap(rid='confirm-submit-yes', timeout=60)
    res = find(rid='results-screen', timeout=180)
    check('examination scoring and results', res is not None and find_scrolling(text='Subject score|Score', timeout=90) is not None, screen_text()[:300])
    shot('08-results')
    tap_scrolling(rid='pdf-summary')
    time.sleep(8)
    shot('09-pdf-share')
    share = find(text='Share|Save|Drive|Print|Nearby|Copy|Files|Bluetooth', timeout=200)
    check('PDF report generated (Android share sheet opened)', share is not None, screen_text()[:300])
    back()
    time.sleep(2)

    # AI tutor
    adb('shell', 'am', 'force-stop', PKG)
    adb('shell', 'am', 'start', '-W', '-n', f'{PKG}/.MainActivity', timeout=300)
    find(rid='home-screen', timeout=240)
    tap(rid='nav-tutor')
    type_into('tutor-input', 'Explain effective stress in one paragraph.')
    hide_keyboard()
    tap(rid='tutor-send')
    # the reply bubble is labelled "Engr. Tutor · groq" (the spinner says "Engr. Tutor is thinking…")
    find(text='is thinking', timeout=30)
    end = time.time() + 300 * SCALE
    while time.time() < end and find(text='is thinking', timeout=3) is not None:
        time.sleep(5)
    reply = find_scrolling(text=r'Engr\. Tutor · (groq|gemini)', timeout=120, up=True)
    shot('10-tutor')
    check('Groq AI Tutor answers', reply is not None and 'groq' in reply.get('text', ''), screen_text()[:300])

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
    gen = find(text=r'generated via', timeout=420)
    if gen is None:
        gen = find_scrolling(text=r'generated via', timeout=60, max_scrolls=2)
    shot('12-ai-generation')
    detail = screen_text()[:400]
    check('AI question generation (Groq) with Gemini verification result', gen is not None and 'groq' in (gen.get('text') or ''), detail)

    # Sync status
    tap(rid='nav-more')
    tap(rid='more-sync')
    find(rid='sync-screen', timeout=90)
    tap(rid='sync-now', required=False)
    ok = find(text='Up to date', timeout=180)
    if ok is None:
        ok = find_scrolling(text='Up to date', timeout=60, max_scrolls=2)
    shot('13-sync')
    check('device data synced to the backend', ok is not None, screen_text()[:300])



def report():
    passed = sum(1 for _, ok, _ in results if ok)
    log(f'RESULT {passed}/{len(results)} checks passed')
    with open(os.path.join(OUT, 'results.txt'), 'w') as f:
        for name, ok, detail in results:
            f.write(f"{'PASS' if ok else 'FAIL'}  {name}  {detail if not ok else ''}\n")
    return 0 if passed == len(results) else 1


if __name__ == '__main__':
    try:
        # FROM_SUBMIT=1 continues from an in-progress exam already on screen (skips install → restart checks).
        part2() if os.environ.get('FROM_SUBMIT') else main()
        sys.exit(report())
    except Exception as e:  # noqa: BLE001
        shot('zz-error')
        log(f'ERROR: {e}')
        log('SCREEN: ' + screen_text()[:600])
        sys.exit(2)
