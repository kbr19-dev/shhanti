"""Screenshots for README.md, from the test build in headless Chrome.

  python3 dev/video/readme_shots.py <base-url> [shot ...]

<base-url> serves an unzipped shhanti-test.zip (the test build has the room's ?dev tools, which can
pretend a sound was heard) with dev/video/.cache/seed.html copied next to room.html. Chrome gets a
fake microphone. The developer-only parts of the page are hidden before each picture.
Shots go to docs/images/. Shots: tour checkin settings session complete certificate popup.
Uses only the standard library: a small DevTools-protocol client over a websocket.
"""
import base64
import json
import os
import socket
import struct
import subprocess
import sys
import tempfile
import time
import urllib.parse
import urllib.request

REPO = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUT = os.path.join(REPO, 'docs', 'images')
PORT = 9333
HIDE_DEV = '#testLink,#devBadge,#devTools,#devDays,#simBox,.dev-only{display:none!important}'


class WS:
    """Just enough of a websocket client for the DevTools protocol (text frames, client masking)."""

    def __init__(self, url):
        u = urllib.parse.urlparse(url)
        self.s = socket.create_connection((u.hostname, u.port))
        key = base64.b64encode(os.urandom(16)).decode()
        self.s.sendall((f'GET {u.path} HTTP/1.1\r\nHost: {u.hostname}:{u.port}\r\nUpgrade: websocket\r\n'
                        f'Connection: Upgrade\r\nSec-WebSocket-Key: {key}\r\nSec-WebSocket-Version: 13\r\n\r\n').encode())
        buf = b''
        while b'\r\n\r\n' not in buf:
            buf += self.s.recv(4096)
        assert b' 101 ' in buf.split(b'\r\n')[0], buf[:200]
        self.rest = buf.split(b'\r\n\r\n', 1)[1]
        self.n = 0

    def _read(self, k):
        while len(self.rest) < k:
            chunk = self.s.recv(1 << 20)
            if not chunk:
                raise ConnectionError('websocket closed')
            self.rest += chunk
        out, self.rest = self.rest[:k], self.rest[k:]
        return out

    def send(self, text):
        data = text.encode()
        head = bytes([0x81])
        n = len(data)
        if n < 126:
            head += bytes([0x80 | n])
        elif n < 65536:
            head += bytes([0x80 | 126]) + struct.pack('>H', n)
        else:
            head += bytes([0x80 | 127]) + struct.pack('>Q', n)
        mask = os.urandom(4)
        self.s.sendall(head + mask + bytes(b ^ mask[i % 4] for i, b in enumerate(data)))

    def recv(self):
        msg = b''
        while True:
            b1, b2 = self._read(2)
            n = b2 & 0x7F
            if n == 126:
                n = struct.unpack('>H', self._read(2))[0]
            elif n == 127:
                n = struct.unpack('>Q', self._read(8))[0]
            payload = self._read(n)
            msg += payload
            if b1 & 0x80:
                return msg.decode('utf-8', 'replace')

    def call(self, method, **params):
        self.n += 1
        my = self.n
        self.send(json.dumps({'id': my, 'method': method, 'params': params}))
        while True:
            m = json.loads(self.recv())
            if m.get('id') == my:
                if 'error' in m:
                    raise RuntimeError(f"{method}: {m['error']}")
                return m.get('result', {})


class Page:
    def __init__(self, base, w=1440, h=900, scale=1):
        self.base = base.rstrip('/')
        self.prof = tempfile.mkdtemp(prefix='shots-')
        self.chrome = subprocess.Popen([
            'google-chrome', '--headless=new', f'--remote-debugging-port={PORT}', f'--user-data-dir={self.prof}',
            '--no-first-run', '--hide-scrollbars', '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream',
            '--autoplay-policy=no-user-gesture-required', f'--window-size={w},{h}', 'about:blank',
        ], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        for _ in range(100):
            try:
                tabs = json.load(urllib.request.urlopen(f'http://127.0.0.1:{PORT}/json/list'))
                url = next(t['webSocketDebuggerUrl'] for t in tabs if t['type'] == 'page')
                break
            except Exception:
                time.sleep(0.1)
        self.ws = WS(url)
        self.ws.call('Page.enable')
        self.size(w, h, scale)

    def size(self, w, h, scale=1):
        self.w, self.h = w, h
        self.ws.call('Emulation.setDeviceMetricsOverride', width=w, height=h, deviceScaleFactor=scale, mobile=False)

    def js(self, expr):
        r = self.ws.call('Runtime.evaluate', expression=expr, awaitPromise=True, returnByValue=True)
        if 'exceptionDetails' in r:
            raise RuntimeError(r['exceptionDetails'].get('exception', {}).get('description', r['exceptionDetails']))
        return r.get('result', {}).get('value')

    def open(self, to, tour=False, keep=False):
        """Open a page of the build. Unless keep, its settings are reset first (seed.html)."""
        if keep:
            url = f'{self.base}{to}'
        else:
            url = f"{self.base}/seed.html?{urllib.parse.urlencode({'to': to, **({'tour': 1} if tour else {})})}"
        self.ws.call('Page.navigate', url=url)
        time.sleep(0.6)
        self.wait('document.readyState === "complete" && !location.pathname.endsWith("seed.html")', 15)
        time.sleep(1.2)

    def wait(self, cond, timeout=30, every=0.25):
        end = time.time() + timeout
        while time.time() < end:
            try:
                if self.js(f'!!({cond})'):
                    return True
            except RuntimeError:
                pass
            time.sleep(every)
        raise TimeoutError(cond)

    def click_text(self, text, sel='button'):
        ok = self.js(f"""(() => {{ const b = [...document.querySelectorAll({json.dumps(sel)})]
            .find(e => e.offsetParent && e.textContent.trim() === {json.dumps(text)}); if (b) b.click(); return !!b; }})()""")
        if not ok:
            raise RuntimeError(f'no visible {sel} "{text}"')

    def shot(self, name, clip=None, quality=88):
        self.js(f"""(() => {{ let s = document.getElementById('__hide'); if (!s) {{ s = document.createElement('style');
            s.id = '__hide'; document.head.append(s); }} s.textContent = {json.dumps(HIDE_DEV)}; }})()""")
        time.sleep(0.4)
        params = {'format': 'jpeg', 'quality': quality}
        if clip:
            params['clip'] = {**clip, 'scale': 1}
        data = self.ws.call('Page.captureScreenshot', **params)['data']
        path = os.path.join(OUT, f'{name}.jpg')
        with open(path, 'wb') as f:
            f.write(base64.b64decode(data))
        print('  wrote', os.path.relpath(path, REPO), flush=True)

    def close(self):
        self.chrome.terminate()
        self.chrome.wait()


CAPTION = "(document.getElementById('caption')?.textContent || '')"


def session(p):
    """A real session: the sound check names a dog, a dog barks later, then the phone rings."""
    p.open('/room.html?dev')
    p.click_text('Begin')
    time.sleep(1.5)
    p.js("document.getElementById('fsNo')?.click()")  # "Not now"
    p.wait("document.getElementById('orbCount')?.textContent.trim().match(/^1[0-3]$/)", 60)
    p.js("window.__shhanti.listening.simulate('a dog barking')")
    p.wait(f"/dog/i.test({CAPTION})", 20)
    time.sleep(2.0)
    p.shot('04-sound-check')
    # wait until the practice is under way, then the dog again
    p.wait(f"!/listen to the sounds|won't mention|dog|welcome/i.test({CAPTION}) && {CAPTION}.length > 20", 150, 0.5)
    time.sleep(50)
    p.js("window.__shhanti.listening.simulate('a dog barking')")
    p.wait(f"/dog|bark/i.test({CAPTION})", 40)
    time.sleep(2.5)
    p.shot('05-noise-line')
    time.sleep(8)
    p.js("window.__shhanti.listening.simulate('a phone ringing')")
    p.wait("document.getElementById('needBtn').offsetParent !== null", 20)
    p.wait(f"/phone/i.test({CAPTION})", 20)
    time.sleep(3.5)
    p.shot('06-interruption')


def complete(p):
    """Day 5 finished: four days completed with the test switch, then a fast, silent fifth session."""
    p.open('/room.html?dev')
    for _ in range(4):
        p.click_text('Complete a day instantly')
        time.sleep(1.0)
    p.open('/room.html?dev&speed=200&silent', keep=True)
    p.click_text('Begin')
    time.sleep(1.5)
    p.js("document.getElementById('fsNo')?.click()")
    p.wait("document.getElementById('complete') && !document.getElementById('complete').hidden", 900, 1.0)
    time.sleep(2.5)
    p.click_text('Settled')
    time.sleep(0.4)
    p.click_text('The breathing')
    p.click_text('Listening to sounds')
    time.sleep(1.0)
    p.shot('07-complete')
    p.open('/certificate.html?level=foundation', keep=True)
    p.js("""(() => { const i = document.querySelector('input[type=text], input:not([type])');
        if (i) { i.value = 'Asha Rao'; i.dispatchEvent(new Event('input', {bubbles: true})); i.dispatchEvent(new Event('change', {bubbles: true})); } })()""")
    time.sleep(1.5)
    h = p.js('Math.min(1100, document.documentElement.scrollHeight)')
    p.size(1440, h)
    time.sleep(0.8)
    p.shot('08-certificate')
    p.size(1440, 900)


def main():
    base = sys.argv[1]
    want = set(sys.argv[2:]) or {'tour', 'checkin', 'settings', 'session', 'complete', 'popup'}
    p = Page(base)
    try:
        if 'tour' in want:
            p.open('/room.html', tour=True)
            p.shot('01-welcome-tour')
        if 'checkin' in want:
            p.open('/room.html')
            p.shot('03-check-in')
        if 'settings' in want:
            p.open('/room.html')
            p.click_text('Settings', 'button, button span')
            time.sleep(1.2)
            p.shot('09-settings')
        if 'session' in want:
            session(p)
        if 'complete' in want:
            complete(p)
        if 'popup' in want:
            # Outside the extension the popup has no chrome.runtime or chrome.tabs: a stand-in for this page only.
            sid = p.ws.call('Page.addScriptToEvaluateOnNewDocument', source="""window.chrome = { runtime: {
                getManifest: () => ({ version: '1.5.1' }), getURL: u => u }, tabs: { query: async () => [], create() {} } };""")['identifier']
            p.size(340, 400, 2)
            p.open('/popup.html', keep='complete' in want)  # after "complete", it shows the certified state
            p.js("document.getElementById('build').textContent = 'Version 1.5.1'")
            h = p.js('Math.ceil(document.documentElement.scrollHeight)')
            p.size(340, h, 2)
            time.sleep(0.5)
            p.shot('02-popup')
            p.ws.call('Page.removeScriptToEvaluateOnNewDocument', identifier=sid)
            p.size(1440, 900)
    finally:
        p.close()


if __name__ == '__main__':
    main()
