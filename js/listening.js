// The room's ears: microphone permission and test (Settings, and one line on the check-in), the listening
// indicator and "Sounds heard" panel during a session, and the sounds kept for the summary.
import { Listener, micPermission } from './listener.js';
import { loadClassifier } from './classifier.js';
import { SoundDetector, SOUNDS, GROUP_NAMES } from './sounds.js';

const $ = (id) => document.getElementById(id);

const HELP = {
  denied: 'Chrome is blocking the microphone for Shhanti. Open the settings below, set <b>Microphone</b> to <b>Allow</b>, then come back and press "Try again".',
  'no-device': 'No microphone was found. Plug one in, or check that your computer can see it, then press "Try again".',
  busy: 'Chrome could not open the microphone. Another app may be using it, or your computer may be blocking Chrome. On a Mac: System Settings → Privacy &amp; Security → Microphone → turn on Google Chrome. On Windows: Settings → Privacy → Microphone.',
  unsupported: 'This browser cannot use the microphone here.',
  model: 'The sound model could not start, so this session would run without listening. Try reloading the page.',
  other: 'The microphone could not start. Try again, or reload the page.',
};

// What our own singing-bowl bell can sound like to the model, ignored while it rings.
const OUR_BELL = new Set(['the doorbell', 'a phone ringing', 'bells', 'a beep', 'music nearby']);
// Responses where the tutor said something about the sound (for the panel and the summary).
export const RESPONDED = /^(spoke|spoke again|named in sound check)$| of \d/;
const BLOCK_MS = 100; // the listener reports the level ten times a second
const BASELINE_BLOCKS = 100; // 10 s of the room while the tutor is silent

const fmtTime = (sec) => `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, '0')}`;
const pct = (s) => `${Math.round(s * 100)}%`;
const bare = (name) => name.replace(/^(a|an|the) /, '');

export class Listening {
  constructor({ voice, bell }) {
    this.voice = voice;
    this.bell = bell;
    this.listener = new Listener();
    this.detector = new SoundDetector({ hopMs: 500 });
    this.mode = 'idle'; // idle | test | session
    this.sounds = [];
    this.recs = new Map(); // sound event → its record, to update when a line is dropped
    this.sessionClock = () => 0;
    this.lastHearing = 0;
    this.token = 0;

    bell.onRing = () => {
      // Our own bell can sound like a doorbell, a phone or bells; ignore those for the length of the ring.
      this.detector.mute(12000, (sound) => OUR_BELL.has(sound.name));
    };
    this.listener.onLevel = (db) => this.level(db);
    this.listener.onFrame = (cats, now) => this.frame(cats, now);
  }

  /* ---------- check-in ---------- */
  async initCheckin() {
    $('micBtn').addEventListener('click', () => this.onMicButton());
    const perm = await micPermission();
    if (perm) perm.onchange = () => { if (this.mode === 'idle') this.showPermission(perm.state); };
    this.showPermission(perm?.state ?? 'prompt');
    // Warm up the model quietly when the microphone is already allowed, so Begin is instant.
    if (perm?.state === 'granted') loadClassifier().catch(() => {});
  }

  async refreshCheckin() {
    const perm = await micPermission();
    this.showPermission(perm?.state ?? 'prompt');
  }

  showPermission(state) {
    this.onPermission?.(state); // the check-in's one-line status
    $('micTest').hidden = true;
    $('micHelp').hidden = true;
    if (state === 'granted') this.setStatus('ready', 'Allowed. Press "Test microphone" to check it hears the room.', 'Test microphone');
    else if (state === 'denied') this.showError('denied');
    else this.setStatus('idle', 'Not allowed yet', 'Allow microphone');
  }

  setStatus(state, text, button) {
    $('micBox').dataset.mic = state;
    $('micStatusText').textContent = text;
    if (button) $('micBtn').textContent = button;
    $('micBtn').disabled = state === 'loading';
  }

  showError(kind) {
    const blocked = kind === 'denied';
    this.onPermission?.(blocked ? 'denied' : 'failed');
    this.setStatus(blocked ? 'blocked' : 'error', blocked ? 'Blocked' : 'Not working', 'Try again');
    const help = $('micHelp');
    help.innerHTML = HELP[kind] || HELP.other;
    if (blocked && typeof chrome !== 'undefined' && chrome.tabs) {
      const b = document.createElement('button');
      b.className = 'btn ghost small';
      b.type = 'button';
      b.textContent = 'Open microphone settings';
      b.addEventListener('click', () => chrome.tabs.create({ url: `chrome://settings/content/siteDetails?site=${encodeURIComponent(location.origin)}` }));
      help.append(document.createElement('br'), b);
    }
    help.hidden = false;
    $('micTest').hidden = true;
  }

  async onMicButton() {
    if (this.mode === 'test') {
      this.stopAll();
      this.showPermission('granted');
      return;
    }
    this.setStatus('loading', 'Starting the microphone and sound model…');
    $('micHelp').hidden = true;
    try {
      await this.listener.start();
    } catch (err) {
      console.info('Microphone', err.kind, err.cause || err);
      this.showError(err.kind);
      return;
    }
    this.mode = 'test';
    this.setStatus('on', 'Microphone on. Make a sound, like a clap or a word.', 'Stop test');
    $('micTest').hidden = false;
    $('micHearing').textContent = 'listening…';
  }

  /* ---------- session ---------- */
  // Starts listening for a session. Never throws: without a microphone the session simply runs without listening.
  // ignore: sound names the background sound itself makes; baselineAfterMs: wait for its fade-in
  // before measuring the room's normal level.
  async startSession(sessionClock, embrace = null, { ignore = [], baselineAfterMs = 0 } = {}) {
    const token = ++this.token;
    this.sessionClock = sessionClock;
    this.embrace = embrace;
    this.quietLevels = [];
    this.baselineFrom = performance.now() + baselineAfterMs;
    this.loudBoostUntil = 0;
    this.sounds = [];
    this.recs = new Map();
    this.detector.reset();
    this.detector.setIgnored(ignore);
    this.listening = false;
    this.baselineDb = null;
    $('heardList').replaceChildren();
    $('heardNow').textContent = '—';
    $('heardBase').textContent = '';
    this.setIndicator('off', 'Starting microphone…');
    try {
      await this.listener.start();
      if (token !== this.token) { // the session ended while the permission prompt was open
        this.stopAll();
        return false;
      }
      this.mode = 'session';
      this.listening = true;
      this.setIndicator('on', this.onLabel || 'Listening');
    } catch (err) {
      console.info('Session without listening:', err.kind, err.cause || err);
      this.mode = 'idle';
      this.setIndicator('off', err.kind === 'denied' ? 'Mic blocked · not listening' : 'Not listening');
      $('heardNow').textContent = 'microphone off';
    }
    return this.listening;
  }

  setIndicator(state, text) {
    $('micInd').dataset.mic = state;
    $('micIndText').textContent = text;
    $('micInd').style.setProperty('--lvl', 1);
  }

  // Ends listening and returns what the summary and history keep: sound events only, never audio.
  endSession() {
    this.token += 1;
    clearInterval(this.simTimer);
    this.embrace = null;
    const result = {
      listening: this.listening,
      sounds: this.sounds.map(({ t, name, group, response }) => ({ t, name, group, response })),
      roomDb: this.baselineDb,
    };
    this.stopAll();
    return result;
  }

  stopAll() {
    this.listener.stop();
    this.mode = 'idle';
    this.listening = false;
  }

  // Turns off the check-in microphone test, if it's running (e.g. when the tour is replayed).
  stopTest() {
    if (this.mode !== 'test') return;
    this.stopAll();
    this.showPermission('granted');
  }

  /* ---------- live audio ---------- */
  level(db) {
    const norm = Math.min(1, Math.max(0, (db + 70) / 55));
    if (this.mode === 'test') $('micMeter').style.width = `${Math.round(norm * 100)}%`;
    if (this.mode === 'session') {
      $('micInd').style.setProperty('--lvl', (1 + norm * 0.9).toFixed(2));
      this.sessionLevel(db);
    }
    this.currentDb = db;
  }

  // Room level while the tutor is silent: the first 10 s set the room's normal level (the
  // baseline); after that, staying far above it for a minute counts as "too noisy".
  sessionLevel(db) {
    const simulated = performance.now() < this.loudBoostUntil; // developer simulation
    if (this.voice.speakingNow && !simulated) return;
    if (simulated) db += 45;
    if (this.baselineDb == null) {
      if (performance.now() < this.baselineFrom) return;
      this.quietLevels.push(db);
      if (this.quietLevels.length >= BASELINE_BLOCKS) {
        const sorted = [...this.quietLevels].sort((a, b) => a - b);
        this.baselineDb = sorted[Math.floor(sorted.length / 2)];
        this.embrace?.setBaseline(this.baselineDb);
        this.showBaseline();
      }
      return;
    }
    this.embrace?.onLevel(db, BLOCK_MS);
  }

  frame(categories, now) {
    const top = categories.filter((c) => c.score >= 0.1).slice(0, 3);
    const text = top.length ? top.map((c) => `${c.name} ${pct(c.score)}`).join(' · ') : 'quiet';
    if (this.mode === 'test') {
      $('micHearing').textContent = text;
      return;
    }
    if (this.mode !== 'session') return;
    const tutor = this.voice.speakingNow;
    $('heardNow').textContent = tutor ? `${text} (tutor speaking)` : text;
    const events = this.detector.process(categories, now, { tutorSpeaking: tutor });
    for (const ev of events) this.handle(ev, now);
    if (this.baselineDb != null && now - this.lastHearing > 2000) {
      this.lastHearing = now;
      this.showBaseline();
    }
  }

  // A counted sound: the tutor decides what to do, and the panel and history log it.
  handle(ev, now = performance.now()) {
    const response = this.embrace ? this.embrace.onSound(ev, now) : 'not listening';
    const rec = { t: Math.round(this.sessionClock() / 1000), name: ev.name, group: ev.group, label: ev.label, score: ev.score, response };
    // A smoke alarm's repeats count toward stopping, but are one sound in the summary.
    if (!ev.repeat) this.sounds.push(rec);
    if (!ev.repeat || /of \d/.test(response)) rec.li = this.addHeard(rec);
    this.recs.set(ev, rec);
  }

  // A line the tutor queued about a sound was said, or dropped because its moment passed.
  lineResult(ev, said) {
    const rec = this.recs.get(ev);
    this.recs.delete(ev);
    if (!rec || said || !RESPONDED.test(rec.response) || / of \d/.test(rec.response)) return;
    rec.response = 'not mentioned · the moment passed';
    if (rec.li) {
      rec.li.querySelector('.g').textContent = rec.response;
      rec.li.classList.remove('acted');
    }
  }

  /* ---------- developer simulation (room.html?dev) ---------- */
  simulate(name) {
    const sound = [...SOUNDS.values()].find((s) => s.name === name);
    if (!sound || !this.embrace) return;
    const label = [...SOUNDS].find(([, s]) => s === sound)[0];
    const fire = (repeat) => this.handle({ name, group: sound.group, label, score: 0.9, at: performance.now(), repeat });
    fire(false);
    if (name === 'a smoke or fire alarm') {
      let n = 0;
      clearInterval(this.simTimer);
      this.simTimer = setInterval(() => { fire(true); if (++n >= 3) clearInterval(this.simTimer); }, 1000);
    }
  }

  simulateLoud(ms) {
    this.loudBoostUntil = performance.now() + ms;
    if (this.listening) return;
    // No microphone: feed made-up level blocks instead.
    if (this.baselineDb == null) {
      this.baselineDb = -60;
      this.embrace?.setBaseline(-60);
    }
    clearInterval(this.simTimer);
    const until = this.loudBoostUntil;
    this.simTimer = setInterval(() => {
      if (performance.now() > until || !this.embrace) return clearInterval(this.simTimer);
      this.embrace.onLevel(-15, BLOCK_MS);
    }, BLOCK_MS);
  }

  addHeard(rec) {
    const li = document.createElement('li');
    li.innerHTML = '<span class="t"></span><span class="n"></span><span class="g"></span>';
    li.querySelector('.t').textContent = fmtTime(rec.t);
    li.querySelector('.n').textContent = bare(rec.name);
    li.querySelector('.n').title = `${GROUP_NAMES[rec.group]} · ${rec.label} ${pct(rec.score)}`;
    li.querySelector('.g').textContent = rec.response;
    if (RESPONDED.test(rec.response) || /stopped/.test(rec.response)) li.classList.add('acted');
    const list = $('heardList');
    list.prepend(li);
    while (list.children.length > 8) list.lastChild.remove();
    return li;
  }

  showBaseline() {
    const cur = this.currentDb != null ? ` · now ${Math.round(this.currentDb)} dB` : '';
    $('heardBase').textContent = `Room level: ${Math.round(this.baselineDb)} dB${cur}`;
  }
}

// "3 sounds: dog barking ×2, horn ×1"
export function describeSounds(sounds) {
  const counts = new Map();
  for (const s of sounds) counts.set(bare(s.name), (counts.get(bare(s.name)) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1]).map(([n, c]) => (c > 1 ? `${n} ×${c}` : n)).join(', ');
}
