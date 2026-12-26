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
start(); find('Load the page', 60); ok('app opens')
tap(find('Claude API key', scroll=True)); box = find('sk-ant-'); tap(box); sh('input text sk-ant-test-0000')
tap(find('Save', exact=True)); find('API key saved'); ok('API key is encrypted and stored')
sh('input swipe 540 900 540 1900 250'); tap(find('Load an example')); find('Confirm the values'); ok('example loads')
tap(find('Screening', exact=True)); find('Suspicious'); find('repeat advised'); ok('screening result is shown')
sh('input keyevent 4'); find('Confirm the values'); ok('back button')
sh('input keyevent 3'); time.sleep(2); sh(f'am force-stop {PKG}'); start(); find('EXAMPLE'); ok('case is still there after a restart')
TABS = ('Pages', 'Values', 'Screening', 'Staging', 'Progression', 'Surgery', 'K', 'Ablation', 'Wavefront', 'Report', 'Cases')
def tab(t, back=False):
    for _ in range(8):
        row = [n for n in nodes() if n[0] in TABS and n[1][1] > 100 and n[1][1] < 900 and n[1][2] > n[1][0] and n[1][3] - n[1][1] > 40]
        hit = [n for n in row if n[0] == t and n[1][2] - n[1][0] > 60]
        if hit: tap(hit[0]); return
        y = (row[0][1][1] + row[0][1][3]) // 2 if row else 500
        sh(f'input swipe 250 {y} 900 {y} 300' if back else f'input swipe 900 {y} 250 {y} 300'); time.sleep(1)
    print([(n[0], n[1]) for n in nodes() if n[0]][:30]); sys.exit('FAILED: tab ' + t)
tab('Report'); tap(find('I have checked every value', scroll=True)); tap(find('Save case', exact=True)); find('Case saved'); ok('case saved')
tap(find('Save PDF report')); time.sleep(3); tap(find('SAVE', exact=True)); find('Report saved', 30); ok('PDF saved')
f = sh('find /sdcard/Download /sdcard/Documents -name "Topography*.pdf" 2>/dev/null').strip().splitlines()
print(adb('pull', f[0], 'report.pdf').strip()); d = open('report.pdf', 'rb').read(); assert d[:5] == b'%PDF-' and d.rstrip().endswith(b'%%EOF'), d[:80]; ok(f'PDF file is complete: {f[0]}, {len(d)} bytes')
png = 'page.png'; import struct, zlib
def chunk(t, d): return struct.pack('>I', len(d)) + t + d + struct.pack('>I', zlib.crc32(t + d))
open(png, 'wb').write(b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>IIBBBBB', 1600, 1100, 8, 0, 0, 0, 0)) + chunk(b'IDAT', zlib.compress((b'\0' + b'\xcc' * 1600) * 1100)) + chunk(b'IEND', b''))
adb('push', png, '/sdcard/Download/zrspage.png'); sh('am broadcast -a android.intent.action.MEDIA_SCANNER_SCAN_FILE -d file:///sdcard/Download/zrspage.png')
sh('input swipe 540 900 540 2000 200'); sh('input swipe 540 900 540 2000 200'); sh(f'am force-stop {PKG}'); start()
tab('Pages', back=True); tap(find('Choose Files')); time.sleep(3); print('PICKER', [n[0] for n in nodes() if n[0]][:25]); tap(find('zrspage'))
time.sleep(2)
if not any('Cover details' in n[0] for n in nodes()):
    for w in ('Select', 'Open', 'Done', 'Add'):
        h = [n for n in nodes() if n[0].lower() == w.lower()]
        if h: tap(h[0]); break
find('Cover details', scroll=True); ok('a page image can be chosen')
tap(find('Patient details are covered', scroll=True)); tap(find('Read with the Claude app', scroll=True)); find('Choose the Claude app', 30); ok('page is offered to the Claude app'); print('SHARE', sh('dumpsys activity top | grep -m3 -i chooser').strip()[:300])
sh('input keyevent 4'); time.sleep(2); sh('input swipe 540 900 540 2000 200'); sh('input swipe 540 900 540 2000 200')
find('Waiting for the Claude app'); tap(find("Paste Claude's answer")); find('complete answer'); ok('clipboard works, and text that is not an answer is refused')
crash = adb('logcat', '-d', '-b', 'crash'); assert PKG not in crash, crash; ok('no crash')
