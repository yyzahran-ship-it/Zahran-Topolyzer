"""Installs the APK on a running emulator and uses it as a person would. Prints what it saw."""
import glob, re, subprocess, sys, time, xml.etree.ElementTree as ET
PKG = 'com.zahran.refractivesuite'
def adb(*a, raw=False):
    r = subprocess.run(['adb', *a], capture_output=True, timeout=120)
    return r.stdout if raw else (r.stdout + r.stderr).decode('utf-8', 'replace')
def sh(c): return adb('shell', c)
def nodes():
    sh('uiautomator dump /sdcard/ui.xml')
    try: root = ET.fromstring(adb('exec-out', 'cat', '/sdcard/ui.xml', raw=True))
    except ET.ParseError: return []
    out = []
    for n in root.iter('node'):
        b = list(map(int, re.findall(r'-?\d+', n.get('bounds', '')))) or [0] * 4
        out.append((n.get('text') or n.get('content-desc') or '', b, n.get('class', ''), n.get('resource-id', '')))
    return out
def find(t, secs=25, scroll=False, exact=False):
    end = time.time() + secs; seen = []
    while time.time() < end:
        seen = nodes()
        for n in seen:
            if (n[0].lower() == t.lower() if exact else t.lower() in n[0].lower()) and n[1][2] > n[1][0] and n[1][3] - n[1][1] > 8: return n
        if scroll: sh('input swipe 540 1700 540 900 250')
        time.sleep(1)
    print('ON SCREEN:', [n[0] for n in seen if n[0]][:60]); print(adb('logcat', '-d', '-t', '150', '*:W')[-6000:]); sys.exit(f'FAILED: "{t}" not found')
def tap(n): b = n[1]; sh(f'input tap {(b[0] + b[2]) // 2} {(b[1] + b[3]) // 2}'); time.sleep(1.5)
def ok(m): print('PASS', m)
def start(): sh(f'am start -W -n {PKG}/.MainActivity'); time.sleep(4)

NEW = glob.glob('apk/**/*.apk', recursive=True)[0]; old = glob.glob('old/**/*.apk', recursive=True)
if old:
    print('version 1.0.0:', adb('install', old[0]).strip()); start(); tap(find('Load an example', 60)); find('Confirm the values'); time.sleep(2); sh('input keyevent 3'); time.sleep(2)
    r = adb('install', '-r', NEW); assert 'Success' in r, r; start(); find('EXAMPLE'); ok('update installs over version 1.0.0 and keeps the data'); adb('uninstall', PKG)
print(adb('install', '-r', NEW).strip())
print('WebView', re.findall(r'versionName=\S+', sh('dumpsys package com.google.android.webview'))[:1])
start(); find('Page to PDF', 60); ok('app opens')
tap(find('Load an example')); find('Confirm the values'); ok('example loads')
tap(find('Screening', exact=True)); find('Suspicious'); find('repeat advised'); ok('screening result is shown')
sh('input keyevent 4'); find('Confirm the values'); ok('back button')
sh('input keyevent 3'); time.sleep(2); sh(f'am force-stop {PKG}'); start(); find('EXAMPLE'); ok('case is still there after a restart')
TABS = ('Pages', 'Values', 'Screening', 'Staging', 'Progression', 'Surgery', 'K', 'Ablation', 'Wavefront', 'Report', 'Cases')
OPEN = {'Report': 'Your comment, printed', 'Cases': 'Saved cases', 'Pages': 'Page to PDF'}
def tab(t, back=False):
    for _ in range(14):
        row = [n for n in nodes() if n[0] in TABS and n[1][1] > 100 and n[1][1] < 900 and n[1][2] > n[1][0] and n[1][3] - n[1][1] > 40]
        hit = [n for n in row if n[0] == t and n[1][2] - n[1][0] > 60]
        if hit:
            tap(hit[0])
            if any(OPEN[t] in n[0] for n in nodes()): return
            continue
        y = (row[0][1][1] + row[0][1][3]) // 2 if row else 500
        sh(f'input swipe 250 {y} 900 {y} 300' if back else f'input swipe 900 {y} 250 {y} 300'); time.sleep(1.5)
    print([(n[0], n[1]) for n in nodes() if n[0]][:30]); sys.exit('FAILED: tab ' + t)
tab('Report'); tap(find('I have checked every value', scroll=True)); tap(find('Save case', exact=True)); find('Case saved'); ok('case saved')
def back_to_app():
    for _ in range(5):
        if any('Zahran Refractive Suite' == n[0] for n in nodes()) and PKG in sh('dumpsys activity activities | grep -m1 -E "topResumedActivity|mResumedActivity"'): return
        sh('input keyevent 4'); time.sleep(2)
    start()
tap(find('Save PDF report')); time.sleep(4); print('OPENED WITH', sh('dumpsys activity activities | grep -m1 topResumedActivity').strip()); back_to_app(); find('PDF saved in Downloads', 30); ok('PDF saved')
f = sh('find /sdcard/Download /sdcard/Documents -name "Topography*.pdf" 2>/dev/null').strip().splitlines()
print(adb('pull', f[0], 'report.pdf').strip()); d = open('report.pdf', 'rb').read(); assert d[:5] == b'%PDF-' and d.rstrip().endswith(b'%%EOF'), d[:80]; ok(f'PDF file is complete: {f[0]}, {len(d)} bytes')
perms = sh(f'dumpsys package {PKG}'); assert 'android.permission.INTERNET' not in perms, 'the app can use the internet'; ok('the app has no internet permission')
import csv, io, json
def top():
    for _ in range(4): sh('input swipe 540 900 540 2200 120')
    time.sleep(.5)
TRUTH = json.load(open('tests/pages/truth.json')); done = []
top(); tab('Pages', back=True)
for name, want in TRUTH.items():
    sh('rm -f /sdcard/Download/*.jpg'); adb('push', f'tests/pages/{name}.jpg', f'/sdcard/Download/{name}.jpg'); sh(f'am broadcast -a android.intent.action.MEDIA_SCANNER_SCAN_FILE -d file:///sdcard/Download/{name}.jpg'); time.sleep(1)
    top(); tap(find('No file chosen')); time.sleep(3); tap(find('Photo taken on', 30)); time.sleep(2)
    if not any('Page to PDF' in n[0] for n in nodes()):
        for w in ('Add', 'Select', 'Open', 'Done'):
            h = [n for n in nodes() if n[0].lower().split(' (')[0] == w.lower()]
            if h: tap(h[0]); break
    n0 = len(sh('ls /sdcard/Download/*.pdf').split('.pdf')); tap(find('Read and make PDF', 40)); t = time.time()
    while len(sh('ls /sdcard/Download/*.pdf').split('.pdf')) == n0:
        if time.time() - t > 240: find('PDF saved in Downloads', 5)
        time.sleep(2)
    print(name, f'{time.time() - t:.0f}s to PDF'); time.sleep(3); back_to_app(); top(); print('   ', find('PDF saved in Downloads', 30)[0]); done.append(name)
ok('one tap from page to PDF')
top(); tab('Cases'); tap(find('Download all as CSV')); time.sleep(3); tap(find('SAVE', exact=True)); time.sleep(3)
f = sh('find /sdcard/Download /sdcard/Documents -name "*cases*.csv"').strip().splitlines(); print(adb('pull', f[0], 'cases.csv').strip())
rows = [r for r in csv.DictReader(io.StringIO(open('cases.csv', encoding='utf-8-sig').read())) if r['study_id'] != 'EXAMPLE']; assert len(rows) == len(done), (len(rows), done)
good = wrong = blank = 0
for name, r in zip(done, rows):
    w = TRUTH[name]; bad = {}; no = []
    if r['eye'] != w['eye'] or r['device'] != w['device']: bad['page'] = (r['eye'], r['device'])
    keys = [k for k in r if k not in ('study_id', 'device', 'exam_date', 'eye', 'quality', 'category')]
    for k in keys:
        a, b = r[k], w['values'].get(k); same = b is not None and (a == b if isinstance(b, str) else a != '' and float(a) == float(b))
        if a == '': no += [k] if b is not None else []
        elif same: good += 1
        else: bad[k] = (a, b)
    wrong += len(bad); blank += len(no); print('  ', name, 'WRONG ' + str(bad) if bad else 'nothing wrong', '| left for the surgeon:', ' '.join(no) or 'none')
print(f'READING: {good} right, {wrong} wrong, {blank} left for the surgeon, of {good + wrong + blank}'); assert not wrong, 'a wrong value was filled in'; ok('no wrong value was filled in from the test pages')
crash = adb('logcat', '-d', '-b', 'crash'); assert PKG not in crash, crash; ok('no crash')
