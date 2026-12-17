// Validate AI models (validate.html): for testing and R&D only, not part of the meditation. Every clip in
// benchmark/clips.json goes to YAMNet on this computer and to two Gemini models through the user's own key
// (sound-compare.js askYamnet / askGemini: streaming, the JSON schema, the check, one retry with the errors).
// Each clip's right answer is known, so the scorecard (scorecard.js) is filled in without labelling.
// Runs are kept in this browser (store.js getBenchRuns), the last RUNS_KEPT of them.
import { getLiveKey, getBenchRuns, setBenchRuns, localDate } from './store.js';
import { askGemini, askYamnet, pickPair, THINKING, ANSWER_SCHEMA, SYSTEM_PROMPT, parseAnswer, retryPrompt, toBase64, slim } from './sound-compare.js';
import { loadClassifier } from './classifier.js';
import { summarize, tableRows, toCsv, toJson, toMarkdown, scoreAnswer, pct, withoutTokens } from './scorecard.js';
import { nameOf } from './sound-ids.js';
import { KeyForm } from './live.js';

const SET_URL = new URL('../benchmark/clips.json', import.meta.url);
const RUNS_KEPT = 10;
const SPACINGS = [4, 6, 8, 12, 20]; // seconds from one clip's start to the next
const DEFAULT_SPACING = 8; // about 7–8 requests a minute per model: under the free tier's usual limits
// Each model gets at most ANSWER_LIMIT_MS per clip, everything included (the format retry, and a
// re-ask after "rate limit" or "Google busy"). A model with no answer by then counts as "no answer",
// and the run moves on.
const ANSWER_LIMIT_MS = 20000;
const REASK_WAIT_MS = 3000; // after "rate limit" or "Google busy", wait this long, then ask once more…
const REASK_MIN_LEFT_MS = 8000; // …only if at least this much of the 20 s is left after the wait
const THINKING_LABELS = { low: 'Low (fastest; the default here)', default: 'The model\'s own default' };
const SETTING_IDS = ['modelA', 'modelB', 'clipSet', 'spacing', 'thinking', 'enforce', 'start'];

const REPLY_KEPT = 800; // characters of each reply kept in a saved run, for "Live replies" afterwards

const $ = (id) => document.getElementById(id);
const el = (tag, props = {}, ...kids) => {
  const e = Object.assign(document.createElement(tag), props);
  e.append(...kids.filter((k) => k != null && k !== false));
  return e;
};
// inspect: the clip shown under "Live replies" (the one being asked during a run, or a clicked row).
const state = { set: null, key: null, models: [], run: null, shown: null, ctrl: null, inspect: null, selfTest: null };

/* ---------- helpers ---------- */

const secs = (ms) => (ms == null ? '' : ms < 1000 ? `${ms} ms` : `${(ms / 1000).toFixed(1)} s`);
const sleep = (ms, signal) => new Promise((resolve, reject) => {
  if (signal?.aborted) return reject(new Error('stopped'));
  const t = setTimeout(() => { signal?.removeEventListener('abort', stop); resolve(); }, ms);
  const stop = () => { clearTimeout(t); reject(new Error('stopped')); };
  signal?.addEventListener('abort', stop, { once: true });
  return undefined;
});

// One clip plays at a time, in the run and from the ▶ buttons. The promise resolves when the clip ends,
// is stopped (stopClip, or the next clip starting) or can't play, so the run can wait for it.
let playing = null;
function stopClip() {
  playing?.pause();
  playing = null;
}
function playClip(file) {
  stopClip();
  const audio = new Audio(new URL(file, SET_URL));
  playing = audio;
  return new Promise((resolve) => {
    for (const e of ['ended', 'pause', 'error']) audio.addEventListener(e, () => resolve(), { once: true });
    audio.play().catch((err) => {
      console.warn(`Playing ${file} failed`, err);
      resolve();
    });
  });
}

// 16-bit PCM WAV → Float32 samples (the clips are made by make-benchmark.py: mono, 16 kHz).
export function parseWav(buf) {
  const v = new DataView(buf);
  const tag = (o) => String.fromCharCode(v.getUint8(o), v.getUint8(o + 1), v.getUint8(o + 2), v.getUint8(o + 3));
  if (tag(0) !== 'RIFF' || tag(8) !== 'WAVE') throw new Error('not a WAV file');
  let off = 12;
  let rate = 16000;
  let channels = 1;
  while (off + 8 <= v.byteLength) {
    const id = tag(off);
    const size = v.getUint32(off + 4, true);
    if (id === 'fmt ') {
      channels = v.getUint16(off + 10, true);
      rate = v.getUint32(off + 12, true);
      if (v.getUint16(off + 22, true) !== 16) throw new Error('only 16-bit WAV');
    }
    if (id === 'data') {
      const n = Math.floor(Math.min(size, v.byteLength - off - 8) / 2 / channels);
      const samples = new Float32Array(n);
      for (let i = 0; i < n; i++) samples[i] = v.getInt16(off + 8 + i * 2 * channels, true) / 32768;
      return { samples, sampleRate: rate };
    }
    off += 8 + size + (size % 2);
  }
  throw new Error('no audio in the WAV file');
}

// A run in the shape of a session record, so the scorecard functions read it as they read history.
const asSession = (run) => ({ id: run.id, startedAt: run.startedAt, compare: { models: run.models, clips: run.clips } });
const rowsOf = (run) => { const s = asSession(run); return run.clips.map((clip) => ({ session: s, clip })); };

function downloadText(text, name, type) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = Object.assign(document.createElement('a'), { href: url, download: name });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

/* ---------- setup ---------- */

function chosenClips() {
  const all = state.set.clips;
  const pick = $('clipSet').value;
  if (pick === 'one') return all.filter((c, i) => all.findIndex((x) => x.answer[0] === c.answer[0]) === i);
  if (pick === 'quick') return all.filter((c, i) => all.findIndex((x) => x.answer[0] === c.answer[0]) === i).slice(0, 6);
  return all;
}

function fillSelect(sel, options, value) {
  sel.replaceChildren(...options.map(([v, label]) => new Option(label, v)));
  if (value != null && options.some(([v]) => v === value)) sel.value = value;
}

// The saved key, and the models it can use (from the key check). Keeps the models already picked;
// otherwise suggests the newest Flash and Flash-Lite.
async function loadKey() {
  const rec = await getLiveKey();
  state.key = rec?.ok ? rec.key : null;
  const names = state.key ? rec?.audioModels ?? [] : [];
  const [autoA, autoB] = pickPair(names);
  const label = (n) => (n === autoA || n === autoB ? `${n} (suggested)` : n);
  const opts = names.map((n) => [n, label(n)]);
  const keep = (id, auto) => (names.includes($(id).value) ? $(id).value : auto);
  for (const [id, auto] of [['modelA', autoA], ['modelB', autoB]]) {
    fillSelect($(id), names.length ? [...opts, ['', 'None (YAMNet only)']] : [['', 'Save your key first']], keep(id, auto));
    $(id).disabled = !names.length || Boolean(state.ctrl);
  }
  const note = $('modelNote');
  note.classList.toggle('warn', !names.length);
  if (!state.key) note.textContent = 'Save your Gemini key above, and every Gemini model it can use to listen to a sound clip appears here to choose from.';
  else if (!names.length) note.textContent = 'This key was saved before the model list was kept: press "Check again" above to load its models.';
  else note.textContent = `Your key can use ${names.length} Gemini models that can listen to a sound clip. Pick any two to compare (suggested: the newest Flash and Flash-Lite), or None to leave one out. If Google adds models, press "Check again" above.`;
}

async function setup() {
  const res = await fetch(SET_URL);
  if (!res.ok) throw new Error(`couldn't load ${SET_URL.pathname} (${res.status})`);
  state.set = await res.json();
  const labels = new Set(state.set.clips.map((c) => c.answer[0]));
  $('setLede').textContent = `${state.set.name}: ${state.set.clips.length} clips of 3 seconds, ${labels.size} sounds, 2 of each, from the public ESC-50 dataset (credits in benchmark/CREDITS.md).`;

  new KeyForm($('keyForm'), { label: 'Your Gemini API key', tag: 'Needed for the Gemini models', onChange: () => loadKey().then(renderEstimate) }); // eslint-disable-line no-new
  await loadKey();
  const one = chosenClipsCount('one');
  fillSelect($('clipSet'), [['all', `All ${state.set.clips.length} clips`], ['one', `One per sound (${one})`], ['quick', 'Quick check (6)']], 'all');
  fillSelect($('spacing'), SPACINGS.map((s) => [String(s), `${s} seconds`]), String(DEFAULT_SPACING));
  fillSelect($('thinking'), THINKING.map((t) => [t, THINKING_LABELS[t]]), 'low');
  renderSchema();
  for (const id of ['modelA', 'modelB', 'clipSet', 'spacing', 'listen']) $(id).addEventListener('change', renderEstimate);
  $('listen').addEventListener('change', () => { if (!$('listen').checked) stopClip(); }); // can be switched mid-run
  renderEstimate();

  $('start').addEventListener('click', () => startRun().catch((err) => {
    console.error(err);
    stopClip();
    $('progress').textContent = `The run failed: ${err.message || err}`;
    endRunUi();
  }));
  $('stop').addEventListener('click', () => {
    state.ctrl?.abort();
    stopClip();
  });
  window.addEventListener('beforeunload', (e) => { if (state.ctrl && !state.ctrl.signal.aborted) e.preventDefault(); });
  wireResults();
  await renderRuns();
  const runs = await getBenchRuns();
  if (runs.length) showRun(runs[runs.length - 1]);
  else renderStreams(null);
  updateTasks();
}

function chosenClipsCount(pick) {
  const all = state.set.clips;
  const one = all.filter((c, i) => all.findIndex((x) => x.answer[0] === c.answer[0]) === i).length;
  return pick === 'one' ? one : all.length;
}

const chosenModels = () => [$('modelA').value, $('modelB').value].filter(Boolean);

function renderEstimate() {
  const note = $('keyNote');
  note.classList.toggle('warn', !state.key);
  const clips = chosenClips();
  const n = clips.length;
  const models = chosenModels();
  // Each clip takes the longer of the space between clips (with Gemini) and its own length (when played aloud).
  const perClip = clips.map((c) => Math.max(models.length ? Number($('spacing').value) : 0, $('listen').checked ? c.seconds ?? 3 : 0));
  const minutes = Math.max(1, Math.ceil(perClip.reduce((a, b) => a + b, 0) / 60));
  if (!state.key) {
    note.textContent = 'No checked Gemini key is saved, so only YAMNet can run. Save your key above.';
  } else if (models.length === 2 && models[0] === models[1]) {
    note.textContent = 'Model A and Model B are the same model. Pick two different ones to compare them.';
  } else {
    note.textContent = `${n} clips${models.length ? ` × ${models.length} Gemini ${models.length === 1 ? 'model' : 'models'} = ${n * models.length} requests (more if some are retried)` : ', YAMNet only'}, about ${minutes} ${minutes === 1 ? 'minute' : 'minutes'}. Keep this tab open and in front: Chrome slows timers in background tabs. On a free key, Google may use what it receives to improve its products; these clips are public recordings.`;
  }
  $('start').disabled = Boolean(state.ctrl) || (models.length === 2 && models[0] === models[1]);
  updateTasks();
}

/* ---------- running ---------- */

async function startRun() {
  const clips = chosenClips();
  const models = chosenModels();
  const enforce = $('enforce').checked;
  const spacingSec = Number($('spacing').value);
  const ctrl = new AbortController();
  state.ctrl = ctrl;
  for (const id of SETTING_IDS) $(id).disabled = true;
  $('stop').hidden = false;
  $('results').hidden = true;
  state.shown = null; // the task cards follow this run while it runs
  const run = {
    id: `bench-${Date.now()}`, startedAt: new Date().toISOString(), endedAt: null, set: state.set.name,
    models, enforce, spacingSec, clipSet: $('clipSet').value, thinking: $('thinking').value, timeoutSec: ANSWER_LIMIT_MS / 1000,
    stopped: false, rateLimitWaits: 0, busyWaits: 0, yamnet: true, clips: [],
  };
  state.run = run;

  $('progress').textContent = 'Loading YAMNet…';
  const classifier = await loadClassifier().catch((err) => {
    console.warn('YAMNet did not load', err);
    run.yamnet = false;
    return null;
  });
  liveTable(run);

  for (let i = 0; i < clips.length && !ctrl.signal.aborted; i++) {
    const t0 = performance.now();
    const c = clips[i];
    const rec = { id: c.id, t: i, seconds: c.seconds, peakDb: c.db, status: 'asking', results: {}, label: { sounds: [...c.answer] }, live: {}, tries: {} };
    run.clips.push(rec);
    state.inspect = rec;
    renderStreams(rec);
    $('progress').textContent = `Clip ${i + 1} of ${clips.length}: ${nameOf(c.answer[0])}`;
    let heard = null; // the clip playing aloud, if it is
    try {
      const buf = await (await fetch(new URL(c.file, SET_URL))).arrayBuffer();
      const { samples, sampleRate } = parseWav(buf);
      const wavBase64 = toBase64(new Uint8Array(buf));
      if ($('listen').checked) heard = playClip(c.file);
      const tasks = models.map((model, k) => askOne(run, rec, k === 0 ? 'a' : 'b', model, wavBase64, ctrl.signal));
      if (classifier) rec.results.yamnet = slim(askYamnet({ classifier, samples, sampleRate }));
      updateLiveRow(rec);
      streamsSoon(rec);
      await Promise.all(tasks);
    } catch (err) {
      console.warn(`Clip ${c.id} failed`, err);
      rec.error = err?.message || String(err);
    }
    await heard; // let the clip finish before the next one starts, so they don't overlap (Stop cuts it short)
    if (ctrl.signal.aborted) {
      run.clips.pop(); // stopped part-way: this clip's answers are incomplete, so it isn't counted
      removeLiveRow(rec);
      break;
    }
    rec.status = 'done';
    delete rec.live;
    updateLiveRow(rec);
    renderStreams(rec);
    updateTasks();
    if (i < clips.length - 1 && models.length) { // the space is for Google's rate limits only
      const wait = spacingSec * 1000 - (performance.now() - t0);
      if (wait > 0) {
        $('progress').textContent = `Clip ${i + 1} of ${clips.length} done · next in ${Math.ceil(wait / 1000)} s`;
        await sleep(wait, ctrl.signal).catch(() => {});
      }
    }
  }
  run.stopped = ctrl.signal.aborted;
  run.endedAt = new Date().toISOString();
  if (run.clips.length) {
    const runs = [...(await getBenchRuns()), run].slice(-RUNS_KEPT);
    await setBenchRuns(runs);
  }
  $('progress').textContent = run.clips.length
    ? `${run.stopped ? 'Stopped' : 'Done'}: ${run.clips.length} of ${clips.length} clips${run.rateLimitWaits ? ` · waited ${run.rateLimitWaits}× for Google's rate limit; a longer space between clips avoids that` : ''}${run.busyWaits ? ` · waited ${run.busyWaits}× because Google was busy` : ''}${run.yamnet ? '' : ' · YAMNet didn\'t load, so it isn\'t in this run'}.`
    : 'Stopped before the first clip finished: nothing saved.';
  endRunUi();
  await renderRuns();
  if (run.clips.length) showRun(run);
}

function endRunUi() {
  state.ctrl = null;
  for (const id of SETTING_IDS) $(id).disabled = false;
  if (!$('modelA').options[0]?.value) $('modelA').disabled = $('modelB').disabled = true; // no models: nothing to choose
  $('stop').hidden = true;
  renderEstimate();
}

// One model, one clip, within ANSWER_LIMIT_MS in all. "Rate limit" or "Google busy" isn't the model's
// answer: wait a moment and ask once more, if there's time left.
// rec.tries[slot]: each reply of this request, as it streams in and once checked (Live replies).
async function askOne(run, rec, slot, model, wavBase64, signal) {
  const deadline = performance.now() + ANSWER_LIMIT_MS;
  for (let attempt = 1; ; attempt++) {
    const tries = [];
    rec.tries[slot] = tries;
    const t0 = performance.now();
    const r = await askGemini({
      key: state.key, model, wavBase64, enforce: run.enforce, thinking: run.thinking ?? 'low', timeoutMs: Math.max(1000, deadline - performance.now()), limitMs: ANSWER_LIMIT_MS, signal,
      onFirstLabel: (label, ms) => { rec.live[slot] = { first: label, ms }; updateLiveRow(rec); },
      onRetry: () => { rec.live[slot] = { retrying: true }; updateLiveRow(rec); },
      onStream: (text, n) => {
        const t = (tries[n - 1] ??= { text: '', pieces: 0, firstTextMs: Math.round(performance.now() - t0) });
        t.text = text;
        t.pieces += 1;
        t.live = true;
        streamsSoon(rec);
      },
      onChecked: ({ attempt: n, text, errors, retry }) => {
        tries[n - 1] = { ...(tries[n - 1] ?? {}), text, errors, retry, live: false };
        streamsSoon(rec);
      },
    });
    // The final record, from askGemini's own timings; the reply text cut to REPLY_KEPT for storage.
    rec.tries[slot] = (r.tries ?? []).map((t) => ({ ...t, text: String(t.text ?? '').slice(0, REPLY_KEPT), ...(t.retry ? { retry: t.retry.slice(0, REPLY_KEPT) } : {}) }));
    streamsSoon(rec);
    const limited = /rate limit/.test(r.error ?? '');
    const busy = /busy|had an error/.test(r.error ?? '');
    const timeLeft = deadline - performance.now() - REASK_WAIT_MS;
    if (r.status === 'error' && (limited || busy) && attempt === 1 && !signal.aborted && timeLeft >= REASK_MIN_LEFT_MS) {
      if (limited) run.rateLimitWaits += 1;
      else run.busyWaits = (run.busyWaits ?? 0) + 1;
      rec.live[slot] = { waiting: limited ? 'rate limit' : 'Google busy', sec: REASK_WAIT_MS / 1000 };
      updateLiveRow(rec);
      try {
        await sleep(REASK_WAIT_MS, signal);
        continue;
      } catch { /* stopped */ }
    }
    rec.results[slot] = slim(r);
    updateLiveRow(rec);
    return;
  }
}

/* ---------- the live table ---------- */

const SLOT_NAMES = (run) => [['yamnet', 'YAMNet'], ...run.models.map((m, k) => [k === 0 ? 'a' : 'b', m])];

function liveTable(run) {
  $('liveBox').hidden = false;
  const table = $('liveTable');
  table.replaceChildren();
  const head = table.createTHead().insertRow();
  for (const t of ['Clip', 'Right answer', ...SLOT_NAMES(run).map(([, n]) => n)]) {
    const th = document.createElement('th');
    th.scope = 'col';
    th.textContent = t;
    head.append(th);
  }
  table.createTBody();
  for (const rec of run.clips) updateLiveRow(rec);
}

function cellFor(rec, slot) {
  const r = rec.results[slot];
  if (r) {
    const sc = scoreAnswer(r, rec.label);
    const mark = sc ? { right: '✓', later: '½', close: '½', wrong: '✗' }[sc.verdict] : '';
    const said = (r.answer?.sounds ?? []).map((s) => `${nameOf(s.label)} ${Math.round((s.confidence ?? 0) * 100)}%`).join(', ');
    const what = r.status === 'invalid' ? `no usable answer${r.errors?.length ? ` (${String(r.errors[0]).slice(0, 90)})` : ''}` : r.status === 'error' ? (/^no answer/.test(r.error ?? '') ? String(r.error) : `no answer${r.error ? ` (${String(r.error).slice(0, 90)})` : ''}`) : said;
    const note = r.status === 'retried' ? ' · retried' : '';
    return [`${mark} ${what}${slot === 'yamnet' ? '' : ` · ${secs(r.totalMs)}`}${note}`, sc?.verdict === 'right' ? 'right' : sc?.verdict === 'wrong' ? 'wrong' : ''];
  }
  const live = rec.live?.[slot];
  if (live?.waiting) return [`${live.waiting}: waiting ${live.sec} s, then asking once more…`, 'wait'];
  if (live?.first) return [`${nameOf(live.first)}… ${secs(live.ms)}${live.retrying ? ' · retrying' : ''}`, 'wait'];
  if (live?.retrying) return ['retrying…', 'wait'];
  return [rec.status === 'done' ? '—' : 'listening…', 'wait'];
}

function updateLiveRow(rec) {
  const run = state.run;
  const body = $('liveTable').tBodies[0];
  if (!body || !run) return;
  let tr = body.querySelector(`tr[data-id="${rec.id}"]`);
  if (!tr) {
    tr = body.insertRow();
    tr.dataset.id = rec.id;
    const clip = state.set.clips.find((c) => c.id === rec.id);
    const th = document.createElement('th');
    th.scope = 'row';
    const play = Object.assign(document.createElement('button'), { type: 'button', textContent: '▶', title: 'Play this clip' });
    play.setAttribute('aria-label', `Play ${rec.id}`);
    play.addEventListener('click', () => playClip(clip.file));
    th.append(play, rec.id);
    tr.append(th);
    tr.title = 'Show this clip\'s replies under Live replies';
    tr.addEventListener('click', (e) => {
      if (e.target.closest('button')) return;
      state.inspect = rec;
      renderStreams(rec);
      $('streamBox').scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
    tr.insertCell().textContent = rec.label.sounds.map(nameOf).join(' + ');
    for (let k = 0; k < SLOT_NAMES(run).length; k++) tr.insertCell();
    const wrap = $('liveTable').closest('.live-wrap');
    wrap.scrollTop = wrap.scrollHeight;
  }
  SLOT_NAMES(run).forEach(([slot], k) => {
    const td = tr.cells[2 + k];
    const [text, cls] = run.yamnet || slot !== 'yamnet' ? cellFor(rec, slot) : ['not loaded', 'wait'];
    td.textContent = text;
    td.className = cls;
    td.title = traceText(rec.results[slot]?.trace);
  });
}

// The hover text of a Gemini cell: how the last request went.
function traceText(t) {
  if (!t) return '';
  const ms = (x) => (x == null ? 'never' : secs(x));
  return `Google replied after ${ms(t.headersMs)} · first event ${ms(t.firstEventMs)} · first answer text ${ms(t.firstTextMs)} · ${t.events} events${t.finish ? ` · finished: ${t.finish}` : ''} · thinking ${t.thinkingLow ? 'low' : 'model default'}${t.thinkingRefused ? ' (the model refused "low")' : ''}`;
}

function removeLiveRow(rec) {
  $('liveTable').tBodies[0]?.querySelector(`tr[data-id="${rec.id}"]`)?.remove();
}

/* ---------- Task 2 and 3: live replies ---------- */

// Streamed pieces come quickly: draw at most once a frame.
let streamFrame = 0;
function streamsSoon(rec) {
  if (state.inspect !== rec || streamFrame) return;
  streamFrame = requestAnimationFrame(() => {
    streamFrame = 0;
    renderStreams(rec);
  });
}

const geminiSlots = (run) => (run?.models ?? []).map((m, k) => [k === 0 ? 'a' : 'b', m]);

// One card per Gemini model: each reply as it arrives, its check, and the message sent back for a retry.
function renderStreams(rec) {
  const box = $('streams');
  const strip = $('clipStrip');
  const run = state.run;
  for (const tr of $('liveTable').tBodies[0]?.rows ?? []) tr.classList.toggle('on', Boolean(rec) && tr.dataset.id === rec.id && rec.status === 'done');
  if (!rec || !run) {
    box.replaceChildren();
    strip.hidden = true;
    return;
  }
  // The clip: play it, and the answer every card is marked against.
  const clip = state.set.clips.find((c) => c.id === rec.id);
  const play = el('button', { type: 'button', textContent: '▶', title: 'Play this clip' });
  play.setAttribute('aria-label', `Play ${rec.id}`);
  play.addEventListener('click', () => clip && playClip(clip.file));
  strip.replaceChildren(play, el('b', { textContent: rec.id }),
    el('span', {}, 'Right answer: ', el('b', { textContent: rec.label.sounds.map(nameOf).join(' + ') })),
    el('span', { className: 'muted', textContent: rec.status === 'done' ? `clip ${rec.t + 1} of the run` : 'asking now…' }));
  strip.hidden = false;
  box.replaceChildren(yamnetCard(rec, run), ...geminiSlots(run).map(([slot, model]) => streamCard(rec, slot, model)));
}

// How an answer did against the clip's known sound, as a line at the top of its card.
function verdictLine(r, rec) {
  const sc = r ? scoreAnswer(r, rec.label) : null;
  if (!sc) return null;
  const [text, cls] = {
    right: ['✓ Right: its first guess is the clip\'s sound', 'right'],
    later: ['½ Half: the right sound is a later guess', 'half'],
    close: ['½ Half: same group, not the same sound', 'half'],
    wrong: [sc.said.length ? `✗ Wrong: it said ${nameOf(sc.said[0])} first` : '✗ Wrong: no usable answer', 'wrong'],
  }[sc.verdict];
  return el('p', { className: `verdict ${cls}`, textContent: text });
}

// YAMNet answers in one go on this computer: no streaming, no JSON from the model. The card shows its
// own top classes, and the answer the app builds from them in the same JSON shape as Gemini's.
function yamnetCard(rec, run) {
  const r = rec.results.yamnet;
  const head = (pill) => el('div', { className: 'stream-head' }, el('span', { textContent: 'YAMNet' }), el('span', { className: `pill ${pill[1]}`, textContent: pill[0] }));
  const card = el('article', { className: 'stream' });
  if (!run.yamnet) return card.append(head(['not loaded', 'bad']), el('p', { className: 'stream-foot', textContent: 'YAMNet didn\'t load in this run.' })), card;
  if (!r) return card.append(head(['listening…', '']), el('p', { className: 'stream-sub', textContent: 'On this computer' })), card;
  card.append(head(r.status === 'error' ? ['✗ failed', 'bad'] : ['✓ answered', 'ok']), el('p', { className: 'stream-sub', textContent: 'On this computer · answers in one go (no streaming)' }));
  const v = verdictLine(r, rec);
  if (v) card.append(v);
  if (r.status === 'error') return card.append(el('p', { className: 'check bad', textContent: `Failed: ${r.error}` })), card;
  if (r.top?.length) {
    card.append(el('div', { className: 'try' },
      el('p', { className: 'try-label', textContent: 'Its own top 5 sound classes (of 521)' }),
      el('pre', { className: 'reply', textContent: r.top.map((t) => `${t.name.padEnd(24)} ${t.score.toFixed(2)}`).join('\n') })));
  }
  card.append(el('div', { className: 'try' },
    el('p', { className: 'try-label', textContent: 'The answer, in the same JSON shape (built by the app)' }),
    el('pre', { className: 'reply', textContent: JSON.stringify(r.answer) })),
  el('p', { className: 'check ok', textContent: '✓ No check needed: the app builds this answer from YAMNet\'s classes, so it always fits the schema' }),
  el('p', { className: 'stream-foot', textContent: `answered after ${secs(r.totalMs)}` }));
  return card;
}

function streamCard(rec, slot, model) {
  const r = rec.results[slot];
  const tries = rec.tries?.[slot] ?? [];
  const live = rec.live?.[slot];
  const last = tries[tries.length - 1];
  let pill;
  if (r) {
    pill = {
      valid: ['✓ valid, first try', 'ok'], retried: ['✓ valid after one retry', 'ok'],
      invalid: ['✗ invalid after the retry', 'bad'], error: ['✗ no reply', 'bad'],
    }[r.status] ?? [r.status, ''];
  } else if (live?.waiting) pill = [`waiting: ${live.waiting}`, ''];
  else if (last?.live) pill = ['streaming…', 'streaming'];
  else if (last?.retry) pill = ['✗ failed the check · retrying', 'bad'];
  else pill = [rec.status === 'done' ? 'not asked' : 'sent · waiting for the first text', ''];

  const card = el('article', { className: 'stream' },
    el('div', { className: 'stream-head' }, el('span', { textContent: model }), el('span', { className: `pill ${pill[1]}`, textContent: pill[0] })),
    el('p', { className: 'stream-sub', textContent: `Model ${slot.toUpperCase()} · Gemini, through your key · streams its reply` }));
  const v = verdictLine(r, rec);
  if (v) card.append(v);

  if (!tries.length && r?.replies?.length) { // a run saved before every reply was kept
    r.replies.forEach((text, i) => card.append(tryBlock({ text, errors: i === r.replies.length - 1 ? r.errors ?? [] : ['(not kept)'] }, i)));
  }
  tries.forEach((t, i) => card.append(tryBlock(t, i)));
  if (r?.status === 'error' && r.error) card.append(el('p', { className: 'check bad', textContent: `No reply: ${r.error}` }));
  if (!tries.length && !r?.replies?.length && rec.status === 'done' && r?.status !== 'error') {
    card.append(el('p', { className: 'stream-foot', textContent: 'This run was saved before the replies themselves were kept.' }));
  }
  if (r) {
    const bits = [`answer checked after ${secs(r.totalMs)}`, r.firstLabelMs != null && r.status !== 'error' && r.status !== 'invalid' ? `first label after ${secs(r.firstLabelMs)}` : null,
    ];
    card.append(el('p', { className: 'stream-foot', textContent: bits.filter(Boolean).join(' · '), title: traceText(r.trace) }));
  }
  return card;
}

function tryBlock(t, i) {
  const head = [`Reply ${i + 1}${i ? ' (the retry)' : ''}`];
  if (t.firstTextMs != null) head.push(`first text after ${secs(t.firstTextMs)}`);
  if (t.live) head.push(`${t.pieces} ${t.pieces === 1 ? 'piece' : 'pieces'} so far`);
  else if (t.events) head.push(`${t.events} streamed ${t.events === 1 ? 'event' : 'events'}`);
  if (!t.live && t.ms != null) head.push(`done after ${secs(t.ms)}`);
  const block = el('div', { className: 'try' },
    el('p', { className: 'try-label', textContent: head.join(' · ') }),
    el('pre', { className: `reply${t.live ? ' live' : ''}`, textContent: t.text || (t.live ? '' : '(empty reply)') }));
  if (t.errors) {
    block.append(t.errors.length
      ? el('div', { className: 'check bad' }, `✗ Failed the check (${t.errors.length} ${t.errors.length === 1 ? 'problem' : 'problems'}):`, el('ul', {}, ...t.errors.map((e) => el('li', { textContent: e }))))
      : el('p', { className: 'check ok', textContent: '✓ Valid: JSON only, matches the schema and the rules' }));
  }
  if (t.retry) block.append(el('p', { className: 'sent' }, el('b', { textContent: 'Sent back for the one retry: ' }), `“${t.retry}”`));
  return block;
}

/* ---------- Task 3: the schema, and the check tested on sample replies ---------- */

// Sample replies, and whether the check should pass each one.
const SAMPLES = [
  ['A good reply', '{"sounds":[{"label":"dog","confidence":0.92,"detail":"small dog barking, close by"}]}', true],
  ['Two sounds, most likely first', '{"sounds":[{"label":"horn","confidence":0.7,"detail":"car horn"},{"label":"birds","confidence":0.4,"detail":"sparrows"}]}', true],
  ['Wrapped in a code fence', '```json\n{"sounds":[{"label":"dog","confidence":0.9,"detail":"barking"}]}\n```', false],
  ['Cut off part-way', '{"sounds":[{"label":"dog","conf', false],
  ['A label not in the list', '{"sounds":[{"label":"puppy","confidence":0.8,"detail":"yapping"}]}', false],
  ['"detail" missing, confidence above 1', '{"sounds":[{"label":"rain","confidence":1.4}]}', false],
  ['Four sounds', '{"sounds":[{"label":"dog","confidence":0.9,"detail":""},{"label":"horn","confidence":0.5,"detail":""},{"label":"birds","confidence":0.3,"detail":""},{"label":"crow","confidence":0.2,"detail":""}]}', false],
  ['"silence" with another sound', '{"sounds":[{"label":"silence","confidence":0.6,"detail":""},{"label":"appliance","confidence":0.3,"detail":"fan"}]}', false],
  ['"other" without saying what', '{"sounds":[{"label":"other","confidence":0.5,"detail":""}]}', false],
];

function renderSchema() {
  // The 54 labels are listed in the prompt; here the enum is shortened so the shape stays readable.
  const shown = JSON.stringify(ANSWER_SCHEMA, (k, v) => (k === 'enum' && Array.isArray(v) ? `${v.length} labels: ${v.slice(0, 6).join(', ')}, … ${v.slice(-2).join(', ')}` : v), 2);
  $('schemaText').textContent = shown;
  $('promptText').textContent = SYSTEM_PROMPT;

  const table = $('selfTest');
  table.replaceChildren();
  const head = table.createTHead().insertRow();
  for (const t of ['Sample reply', 'The check says', 'Sent back for the retry']) head.append(el('th', { scope: 'col', textContent: t }));
  const body = table.createTBody();
  let asExpected = 0;
  for (const [name, text, shouldPass] of SAMPLES) {
    const { errors } = parseAnswer(text);
    const ok = errors.length === 0;
    if (ok === shouldPass) asExpected += 1;
    const tr = body.insertRow();
    tr.append(el('th', { scope: 'row' }, el('div', { textContent: name }), el('code', { textContent: text })));
    tr.append(el('td', { className: ok ? 'ok' : 'bad', textContent: ok ? '✓ valid' : `✗ ${errors.join('; ')}` }));
    tr.append(el('td', { textContent: ok ? '— (no retry needed)' : `“${retryPrompt(errors)}”` }));
  }
  state.selfTest = { asExpected, of: SAMPLES.length };
}

/* ---------- the four task cards ---------- */

function setTask(n, stateName, text) {
  const li = document.querySelector(`#tasks li[data-task="${n}"]`);
  li.dataset.state = stateName;
  li.querySelector('.task-state').textContent = `${{ done: '✓', todo: '!', wait: '…' }[stateName]} ${text}`;
}

// Gemini answers in the run shown below: [{slot, model, r, tries}].
function geminiResults(run) {
  const out = [];
  for (const c of run?.clips ?? []) for (const [slot, model] of geminiSlots(run)) if (c.results?.[slot]) out.push({ slot, model, r: c.results[slot], tries: c.tries?.[slot] ?? [] });
  return out;
}

const median = (xs) => {
  const v = xs.filter(Number.isFinite).sort((a, b) => a - b);
  return v.length ? v[Math.floor((v.length - 1) / 2)] : null;
};

function updateTasks() {
  if (!state.set) return;
  const run = state.shown ?? (state.run?.clips?.length ? state.run : null);
  const all = geminiResults(run);
  const models = chosenModels();

  // 1. Connected
  if (!state.key) setTask(1, 'todo', 'No checked Gemini key is saved yet. Save yours under Your Gemini key.');
  else if (all.some((x) => x.r.status !== 'error')) setTask(1, 'done', `Connected: ${[...new Set(all.map((x) => x.model))].join(' and ')} answered through your key.`);
  else if (models.length) setTask(1, 'wait', `Key ready: ${models.join(' and ')} chosen. Run the benchmark to use them.`);
  else setTask(1, 'wait', 'Key ready. Pick Model A and Model B.');

  // 2. Streaming
  // Every reply, retries included (runs saved before replies were kept: the last request's trace).
  const streamed = all.flatMap((x) => (x.tries.length ? x.tries : x.r.trace ? [{ firstTextMs: x.r.trace.firstTextMs, events: x.r.trace.events }] : []))
    .filter((t) => t.firstTextMs != null);
  if (streamed.length) {
    const ev = streamed.map((t) => t.events ?? 0);
    // Times count from when the clip was sent, so only first replies give the time to first text.
    const firstText = median(all.map((x) => x.tries[0]?.firstTextMs ?? (x.r.attempts === 1 ? x.r.trace?.firstTextMs : null)));
    setTask(2, 'done', `${streamed.length} replies streamed in, ${Math.round(ev.reduce((a, b) => a + b, 0) / ev.length)} events each on average; first text ${secs(firstText)} after sending (median).`);
  } else setTask(2, all.length ? 'todo' : 'wait', all.length ? 'No reply in this run sent any text yet (see the errors under Live replies).' : 'Run with a Gemini model to see replies stream in.');

  // 3. Schema, check, one retry
  const st = state.selfTest;
  const self = st ? `Self-test: the check judged ${st.asExpected} of ${st.of} sample replies as expected.` : '';
  const answered = all.filter((x) => x.r.status !== 'error');
  if (answered.length) {
    const n = (s) => answered.filter((x) => x.r.status === s).length;
    const replies = answered.reduce((a, x) => a + (x.r.attempts ?? 1), 0);
    setTask(3, st && st.asExpected === st.of ? 'done' : 'todo', `${replies} replies checked: ${n('valid')} valid first try, ${n('retried') + n('invalid')} retried with the errors (${n('retried')} then valid, ${n('invalid')} still invalid). ${self}`);
  } else setTask(3, st && st.asExpected === st.of ? 'wait' : 'todo', `${self} Run with a Gemini model to check real replies.`);

  // 4. Baseline table
  const gm = [...new Set(all.map((x) => x.model))];
  if (!run) setTask(4, 'wait', 'Run the benchmark with two Gemini models to fill in the table.');
  else if (gm.length < 2) setTask(4, 'todo', `This run has ${gm.length ? 'one Gemini model' : 'no Gemini model'}: pick two and run again.`);
  else setTask(4, 'done', `${run.clips.length} clips × ${gm.length} models: success, valid JSON and latency all filled in${run.stopped ? ' (the run was stopped early)' : ''}.`);
}

/* ---------- Task 4: the short baseline table ---------- */

// [model, success, valid JSON, latency]: each cell {main, sub}. Shared by the screen and "Copy as text".
function baselineRows(summary) {
  return summary.map((m) => {
    const success = m.labelled ? { main: pct(m.right, m.labelled), sub: `${m.right} of ${m.labelled} first guess right · score ${m.score}` } : { main: '—', sub: '' };
    const valid = m.gemini
      ? { main: pct(m.valid, m.asked), sub: `first try · ${pct(m.valid + m.retried, m.asked)} after the retry · ${m.retried} retried, ${m.invalid} still invalid, ${m.error} no reply` }
      : { main: 'n/a', sub: 'no JSON: answers on this computer' };
    const latency = { main: secs(m.medianFirstMs) || '—', sub: `to the first label (median) · ${secs(m.medianTotalMs) || '—'} to the checked answer` };
    return { model: m.gemini ? m.model : 'YAMNet (on this computer, for reference)', cells: [success, valid, latency] };
  });
}

const BASELINE_HEAD = ['Model', 'Success', 'Valid JSON', 'Latency'];

function renderBaseline(run, summary) {
  const gm = summary.filter((m) => m.gemini).length;
  $('baselineNote').textContent = `Task set: ${run.set}, ${run.clips.length} clips with known answers${run.stopped ? ' (stopped early)' : ''}. ${gm === 2 ? 'Two Gemini models' : gm === 1 ? 'One Gemini model (pick two for the assignment)' : 'No Gemini model (pick two for the assignment)'}, with YAMNet as the on-device reference.`;
  const table = $('baselineTable');
  table.replaceChildren();
  const head = table.createTHead().insertRow();
  for (const t of BASELINE_HEAD) head.append(el('th', { scope: 'col', textContent: t }));
  const body = table.createTBody();
  for (const row of baselineRows(summary)) {
    const tr = body.insertRow();
    tr.append(el('th', { scope: 'row', textContent: row.model }));
    for (const c of row.cells) tr.append(el('td', { className: 'big' }, c.main, c.sub ? el('small', { textContent: c.sub }) : null));
  }
}

function baselineMarkdown(run, summary) {
  const rows = baselineRows(summary);
  return [
    `Baseline · ${run.set} · ${run.clips.length} clips`, '',
    `| ${BASELINE_HEAD.join(' | ')} |`, `|${BASELINE_HEAD.map(() => '---').join('|')}|`,
    ...rows.map((r) => `| ${r.model} | ${r.cells.map((c) => (c.sub ? `${c.main} (${c.sub})` : c.main)).join(' | ')} |`),
  ].join('\n');
}

/* ---------- results ---------- */

const KEY_ROWS = ['Score (out of 100)', 'First guess right', 'Valid JSON, first try', 'Valid after one retry', 'No answer (error, timeout)', 'Time to first label (median)', 'Total time (median)'];

function runLabel(run) {
  const d = new Date(run.startedAt);
  const when = `${localDate(d)} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  return `${when} · ${run.models.length ? run.models.join(' vs ') : 'YAMNet only'} · ${run.clips.length} clips${run.models.length ? ` · schema ${run.enforce ? 'on' : 'off'} · thinking ${run.thinking === 'low' ? 'low' : 'model default'} · ${run.timeoutSec ?? 20} s limit` : ''}${run.busyWaits ? ` · ${run.busyWaits} busy ${run.busyWaits === 1 ? 'wait' : 'waits'}` : ''}${run.rateLimitWaits ? ` · ${run.rateLimitWaits} rate-limit ${run.rateLimitWaits === 1 ? 'wait' : 'waits'}` : ''}${run.stopped ? ' · stopped early' : ''}`;
}

function markdownFor(run, summary) {
  const md = toMarkdown(summary, { sessions: 1, clips: run.clips.length, labelled: run.clips.length });
  const [, ...rest] = md.split('\n');
  return [`Shhanti benchmark · ${run.set} · ${runLabel(run)}`, '', baselineMarkdown(run, summary), '', 'Full detail', ...rest].join('\n');
}

function showRun(run) {
  state.shown = run;
  const summary = summarize(rowsOf(run));
  $('results').hidden = false;
  $('runTitle').textContent = `Results · ${runLabel(run)}`;
  if (state.run !== run) { // a saved run: show its clips too
    state.run = run;
    liveTable(run);
  }
  if (!state.inspect || !run.clips.includes(state.inspect)) state.inspect = run.clips[run.clips.length - 1] ?? null;
  renderStreams(state.inspect);
  renderBaseline(run, summary);
  updateTasks();

  const table = $('scoreTable');
  table.replaceChildren();
  const head = table.createTHead().insertRow();
  head.append(document.createElement('th'));
  for (const m of summary) {
    const th = document.createElement('th');
    th.scope = 'col';
    th.textContent = m.model;
    head.append(th);
  }
  const scores = summary.map((m) => (m.labelled ? m.score : null));
  const top = scores.filter((s) => s != null).length > 1 ? Math.max(...scores.filter((s) => s != null)) : null;
  const body = table.createTBody();
  for (const r of tableRows(summary).filter((x) => KEY_ROWS.includes(x.label))) {
    const tr = body.insertRow();
    const main = r.label === 'Score (out of 100)';
    if (main) tr.className = 'score-main';
    const th = document.createElement('th');
    th.scope = 'row';
    th.textContent = r.label;
    if (r.note) th.title = r.note;
    tr.append(th);
    r.values.forEach((v, k) => {
      const td = tr.insertCell();
      td.textContent = v;
      if (main && top != null && scores[k] === top) {
        td.className = 'best';
        td.append(Object.assign(document.createElement('span'), { className: 'best-tag', textContent: 'best' }));
      }
    });
  }

  const withMistakes = summary.filter((m) => m.mistakes.length);
  $('mistakes').hidden = !withMistakes.length;
  $('mistakeList').replaceChildren(...withMistakes.flatMap((m) => m.mistakes.map(([what, n]) => {
    const chip = document.createElement('span');
    const [yours, said] = what.split(' → ');
    chip.append(`${yours} → `, Object.assign(document.createElement('b'), { textContent: said ?? '' }), ` · ${m.model}${n > 1 ? ` ×${n}` : ''}`);
    return chip;
  })));
  for (const li of $('runs').children) li.classList.toggle('on', li.dataset.id === run.id);
}

function wireResults() {
  const stamp = () => `shhanti-benchmark-${localDate()}`;
  $('copy').addEventListener('click', async () => {
    const run = state.shown;
    try {
      await navigator.clipboard.writeText(markdownFor(run, summarize(rowsOf(run))));
      $('status').textContent = 'Copied the table as text.';
    } catch {
      $('status').textContent = 'Chrome didn\'t allow copying. Use Download CSV instead.';
    }
  });
  $('csv').addEventListener('click', () => {
    downloadText(toCsv(rowsOf(state.shown)), `${stamp()}.csv`, 'text/csv');
    $('status').textContent = `Saved ${stamp()}.csv to your downloads.`;
  });
  $('json').addEventListener('click', () => {
    const run = state.shown;
    const summary = summarize(rowsOf(run));
    const base = JSON.parse(toJson([asSession(run)], summary));
    const { clips, ...about } = run;
    downloadText(JSON.stringify({ ...base, benchmark: about, clips: withoutTokens({ clips }).clips }, null, 2), `${stamp()}.json`, 'application/json');
    $('status').textContent = `Saved ${stamp()}.json to your downloads.`;
  });
}

async function renderRuns() {
  const runs = await getBenchRuns();
  $('runsBox').hidden = !runs.length;
  $('runs').replaceChildren(...[...runs].reverse().map((run) => {
    const li = document.createElement('li');
    li.dataset.id = run.id;
    li.classList.toggle('on', state.shown?.id === run.id);
    const summary = summarize(rowsOf(run));
    const scores = summary.map((m) => `${m.model} ${m.score ?? '—'}`).join(' · ');
    li.append(Object.assign(document.createElement('span'), { className: 'grow', textContent: `${runLabel(run)} — scores: ${scores}` }));
    const btn = (text, fn) => {
      const b = Object.assign(document.createElement('button'), { type: 'button', className: 'btn ghost small', textContent: text });
      b.addEventListener('click', fn);
      return b;
    };
    li.append(btn('Show', () => { if (!state.ctrl) showRun(run); }), btn('Delete', async () => {
      if (state.ctrl || !window.confirm(`Delete the run from ${runLabel(run)}?`)) return;
      await setBenchRuns((await getBenchRuns()).filter((r) => r.id !== run.id));
      if (state.shown?.id === run.id) {
        state.shown = null;
        state.run = null;
        state.inspect = null;
        $('results').hidden = true;
        $('liveBox').hidden = true;
        renderStreams(null);
        updateTasks();
      }
      renderRuns();
    }));
    return li;
  }));
}

setup().catch((err) => {
  console.error(err);
  $('setLede').textContent = `The benchmark couldn't start: ${err.message || err}`;
  $('start').disabled = true;
});
