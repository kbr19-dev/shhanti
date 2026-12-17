// The live "Model answers" table in the bottom-left panel during a session, while "Compare sound
// models" is on: one row per clip, with YAMNet's and both Gemini models' classifications filling in
// as they arrive (a Gemini model's first label shows as soon as it streams in). Above it, a line that
// explains the clip trigger: the room's level, the level a clip needs, the level now, and how many
// loud moments were blocked (during Shhanti's voice or bell, too soon after a clip, over the limit).
// Without echo cancellation the microphone hears Shhanti's own voice, so most of the first count
// is the voice itself, not missed room sounds.
import { nameOf } from './sound-ids.js';

const $ = (id) => document.getElementById(id);
const fmtTime = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
const secs = (ms) => (ms == null ? '' : ms < 1000 ? `${ms} ms` : `${(ms / 1000).toFixed(1)} s`);
const NEAR_BOTTOM = 28; // px: closer than this to the bottom counts as "following the newest row"

function soundsText(answer) {
  return (answer?.sounds ?? []).map((s) => {
    const name = s.label === 'other' ? `something else${s.detail ? ` (${s.detail})` : ''}` : nameOf(s.label);
    return `${name} ${Math.round((s.confidence ?? 0) * 100)}%`;
  }).join(', ');
}

// What one Gemini cell says: [text, state] where state styles it.
function geminiCell(rec, slot) {
  const r = rec.results?.[slot];
  const live = rec.live?.[slot];
  if (r) {
    if (r.status === 'valid' || r.status === 'retried') {
      const note = r.status === 'retried' ? ' · retried' : r.busyRetries ? ' · asked twice (Google busy)' : '';
      return [`${soundsText(r.answer)} · ${secs(r.totalMs)}${note}`, r.status === 'retried' ? 'retried' : 'done'];
    }
    if (r.status === 'invalid') return ['no usable answer (broke the format twice)', 'fail'];
    const err = String(r.error ?? '');
    return [/^no answer/i.test(err) ? err : `no answer${err ? ` (${err.slice(0, 60)})` : ''}`, 'fail'];
  }
  if (rec.status === 'waiting') return ['waiting for the clip before', 'wait'];
  if (rec.status === 'no-answer') return ['no answer', 'fail'];
  if (live?.first) return [`${nameOf(live.first)}… ${secs(live.ms)}${live.retrying ? ' · retrying' : ''}`, 'live'];
  if (live?.retrying) return ['retrying…', 'live'];
  return ['listening…', 'live'];
}

function yamnetCell(rec) {
  const r = rec.results?.yamnet;
  if (r?.answer) return [soundsText(r.answer), 'done'];
  if (r?.status === 'error') return ['no answer', 'fail'];
  if (rec.status === 'waiting') return ['waiting', 'wait'];
  if (rec.status === 'done' || rec.status === 'no-answer') return ['— (sound model not loaded)', 'fail'];
  return ['…', 'live'];
}

export class ComparePanel {
  constructor() {
    this.panel = $('heardPanel');
    this.wrap = $('cmpLiveWrap');
    this.body = $('cmpLiveBody');
    this.rows = new Map(); // clip id → <tr>
    this.session = null;
    this.timer = null;
    this.wrap.addEventListener('scroll', () => {
      if (this.atBottom()) $('cmpLiveLatest').hidden = true;
    });
    $('cmpLiveLatest').addEventListener('click', () => {
      this.wrap.scrollTop = this.wrap.scrollHeight;
      $('cmpLiveLatest').hidden = true;
    });
  }

  atBottom() {
    return this.wrap.scrollHeight - this.wrap.scrollTop - this.wrap.clientHeight < NEAR_BOTTOM;
  }

  // session: a CompareSession.
  start(session) {
    this.session = session;
    this.rows.clear();
    this.body.replaceChildren();
    const [a, b] = session.models;
    for (const [id, name] of [['cmpLiveA', a], ['cmpLiveB', b]]) {
      $(id).textContent = name;
      $(id).title = name;
    }
    $('cmpLive').hidden = false;
    $('cmpLiveEmpty').hidden = false;
    $('cmpLiveLatest').hidden = true;
    this.panel.classList.add('wide');
    $('heardTitle').textContent = 'The guide heard';
    this.update();
    clearInterval(this.timer);
    this.timer = setInterval(() => this.diag(), 500);
  }

  stop() {
    clearInterval(this.timer);
    this.timer = null;
    this.session = null;
    $('cmpLive').hidden = true;
    this.panel.classList.remove('wide');
    $('heardTitle').textContent = 'Sounds heard';
  }

  // After every change in the comparing session.
  update() {
    if (!this.session) return;
    const follow = this.atBottom();
    let added = false;
    for (const rec of this.session.clips) {
      let tr = this.rows.get(rec.id);
      if (!tr) {
        tr = document.createElement('tr');
        tr.innerHTML = '<td class="t"></td><td></td><td></td><td></td>';
        this.body.append(tr);
        this.rows.set(rec.id, tr);
        added = true;
      }
      this.fill(tr, rec);
    }
    $('cmpLiveEmpty').hidden = this.rows.size > 0;
    $('cmpLiveCount').textContent = this.rows.size ? `${this.rows.size} ${this.rows.size === 1 ? 'clip' : 'clips'}` : '';
    if (follow) this.wrap.scrollTop = this.wrap.scrollHeight;
    else if (added) $('cmpLiveLatest').hidden = false;
    this.diag();
  }

  fill(tr, rec) {
    const [t, y, a, b] = tr.children;
    t.textContent = `${fmtTime(rec.t ?? 0)}${rec.cut ? ' ✂' : ''}`;
    t.title = `${rec.seconds ?? ''} s clip${rec.peakDb != null && rec.baseDb != null ? `, ${Math.round(rec.peakDb - rec.baseDb)} dB louder than the room` : ''}${rec.cut ? ', cut short when the guide spoke' : ''}`;
    if (rec.status === 'dropped') {
      tr.className = 'dropped';
      y.colSpan = 3;
      y.textContent = 'not sent: 3 clips were already waiting';
      a.hidden = true;
      b.hidden = true;
      return;
    }
    for (const [td, [text, state]] of [[y, yamnetCell(rec)], [a, geminiCell(rec, 'a')], [b, geminiCell(rec, 'b')]]) {
      td.textContent = text;
      td.className = state;
    }
  }

  // "Room −46 dB · clips start above −36 dB · now −44 dB · blocked: 4 during Shhanti's voice, 1 too soon"
  diag() {
    const s = this.session?.trigger();
    const el = $('cmpDiag');
    if (!this.session) return;
    if (!s) {
      el.textContent = 'Starting: listening to the room…';
      return;
    }
    const db = (x) => `${Math.round(x)} dB`.replace('-', '−');
    const parts = [];
    if (s.baseDb == null) parts.push('Learning the room\'s normal level (needs about 3 quiet seconds)…');
    else parts.push(`Room ${db(s.baseDb)}`, `clips start above ${db(s.triggerDb)}`);
    if (s.nowDb != null) parts.push(`now ${db(s.nowDb)}${s.recording ? ' · recording a clip' : s.appNow ? ' · Shhanti\'s voice or bell is sounding: no clips' : ''}`);
    const k = s.skipped;
    const blocked = [k.app && `${k.app} during Shhanti's voice or bell (mostly the voice itself)`, k.gap && `${k.gap} too soon after a clip`, k.max && `${k.max} over the ${s.maxClips}-clip limit`].filter(Boolean);
    if (blocked.length) parts.push(`blocked: ${blocked.join(', ')}`);
    el.textContent = parts.join(' · ');
    el.classList.toggle('busy', Boolean(s.appNow && !s.recording));
  }
}
