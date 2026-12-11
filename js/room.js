// Meditation room: check-in → session → complete / ended.
import { loadLibrary, buildSession, moodKind, GOAL_ORDER } from './library.js';
import { DEFAULT_SETTINGS, getSettings, saveSettings, getHistory, addSession, updateSession, localDate, getCertificates, awardCertificate, shiftHistory, resetProgress, forgetBackgroundFile } from './store.js';
import { courseStatus, nextDay, COURSE_DAYS } from './course.js';
import { LEVELS, LEVEL_NAMES, STREAK_GOAL, RESET_MESSAGE, streakInfo, mergeCertificates, flowUnlocked, showReset } from './progress.js';
import { Voice, getEnglishVoices, loadBuiltinVoices, pickDefaultVoice, voiceLabel, isIndianVoice, PREVIEW_LINE } from './voice.js';
import { Bell } from './bell.js';
import { Orb } from './orb.js';
import { Player } from './player.js';
import { isAbort } from './clock.js';
import { MOODS, HELPED_OPTIONS, TEST_SWITCH } from './config.js';
import { Tour, TOUR_VERSION, wireHelpVideo } from './tour.js';
import { Listening, describeSounds, RESPONDED } from './listening.js';
import { Embrace, loadNoiseLines } from './embrace.js';
import { BackgroundSound, SOURCES, RETIRED, IGNORE, IGNORE_TEXT, isSource, sourceName } from './background.js';

const $ = (id) => document.getElementById(id);

// The hidden test switch (development builds only, see config.js): room.html?dev&speed=20 shows the
// test tools and shortens silences; &silent ignores the voice. In the released version ?dev does nothing.
const params = new URLSearchParams(location.search);
const DEV = TEST_SWITCH && params.has('dev');
const SPEED = DEV ? Math.max(1, Number(params.get('speed')) || 1) : 1;
const FORCE_SILENT = DEV && params.has('silent');

const lengthsFor = (lib) => Object.keys(lib.lengths).map(Number);
const FLOW_SKILL = 'Short cues and more space. Rest with the breath, and let sounds come and go.';

const state = {
  libs: {}, // foundation and flow script libraries
  lib: null, // the library of the chosen level
  level: 'foundation',
  history: [],
  certs: {}, // certificates earned: {foundation: {date}, flow: {date}}
  streakBefore: null, // the chosen level's streak when the session began
  streakAfter: null,
  awarded: null, // level whose certificate this session earned
  noiseLines: null,
  settings: null,
  voices: [],
  goal: 'calm',
  length: 10,
  day: 1, // today's course day (see course.js)
  doneToday: false,
  devDay: null, // developer override from the check-in day picker
  moodBefore: null,
  moodAfter: null,
  helped: new Set(),
  record: null,
  running: false,
};

const voice = new Voice();
const bell = new Bell();
const audioCtx = () => { bell.unlock(); return bell.ctx; }; // one AudioContext, started by a click
const bg = new BackgroundSound({ getCtx: audioCtx, notice: showBgNotice });
const previewBg = new BackgroundSound({ getCtx: audioCtx });
let previewTimer = null;
let orb;
let listening;
let tour;
let player = null;
let tick = null;
let wakeLock = null;

function show(id) {
  for (const s of ['loading', 'tour', 'checkin', 'session', 'complete', 'ended']) $(s).hidden = s !== id;
  document.body.classList.toggle('in-session', id === 'session'); // the session screen goes dark
  window.scrollTo(0, 0);
}

/* ---------- radio-like button groups ---------- */
function radioGroup(container, options, selected, onPick, { role = 'radio', attr = 'aria-checked' } = {}) {
  container.replaceChildren();
  for (const opt of options) {
    const b = document.createElement('button');
    b.type = 'button';
    b.setAttribute('role', role);
    b.dataset.value = opt.value;
    b.setAttribute(attr, String(opt.value === selected));
    if (opt.html) b.innerHTML = opt.html;
    else b.textContent = opt.label;
    if (opt.style) b.setAttribute('style', opt.style);
    b.addEventListener('click', () => {
      for (const x of container.children) x.setAttribute(attr, String(x === b));
      onPick(opt.value);
    });
    container.append(b);
  }
}

function moodOptions() {
  return MOODS.map((m) => ({ value: m.value, label: m.label, style: `--dot:${4 + m.value * 2}px` }));
}

function moodName(v) {
  return MOODS.find((m) => m.value === v)?.label ?? '—';
}

// One line under the goal and mood questions says what the choice will do. Hovering or tabbing to
// an option previews its line; leaving it shows the chosen one again.
const MOOD_EFFECT = {
  unsettled: 'the tutor will start with three slow breaths to help you settle.',
  okay: 'the session starts as usual.',
  settled: 'the tutor will help you build on that.',
};
const MOOD_OVERVIEW = 'Unsettled: the tutor starts with three slow breaths. Okay: as usual. Settled: it builds on that.';

function setHint(el, name, text) {
  const b = document.createElement('b');
  b.textContent = `${name}: `;
  el.replaceChildren(b, text);
}
function showGoalHint(goal = state.goal) {
  const g = state.lib.goals[goal];
  setHint($('goalHint'), g.name, g.effect);
}
function showMoodHint(mood = state.moodBefore) {
  if (!mood) $('moodHint').textContent = MOOD_OVERVIEW;
  else setHint($('moodHint'), moodName(mood), MOOD_EFFECT[moodKind(mood) || 'okay']);
}
function previewOnHover(container, show) {
  for (const b of container.children) {
    const v = Number.isNaN(Number(b.dataset.value)) ? b.dataset.value : Number(b.dataset.value);
    b.addEventListener('mouseenter', () => show(v));
    b.addEventListener('focus', () => show(v));
    b.addEventListener('mouseleave', () => show());
    b.addEventListener('blur', () => show());
  }
}

// Before → after across recent sessions (this one included), once there are at least 3 with both answers.
function moodTrend(history, current) {
  const pairs = history
    .filter((h) => h.completed && h.moodBefore && h.moodAfter && h.id !== current.id)
    .map((h) => h.moodAfter - h.moodBefore);
  if (current.moodBefore && current.moodAfter) pairs.push(current.moodAfter - current.moodBefore);
  const recent = pairs.slice(-5);
  if (recent.length < 3) return null;
  const avg = recent.reduce((a, b) => a + b, 0) / recent.length;
  const n = Math.abs(avg).toFixed(1).replace(/\.0$/, '');
  const steps = n === '1' ? 'step' : 'steps';
  const text = avg >= 0.25 ? `On average you finished about ${n} ${steps} more settled than you started.`
    : avg <= -0.25 ? `On average you finished about ${n} ${steps} less settled than you started. Some days are like that.`
      : 'On average you finished about as settled as you started.';
  return [`Your last ${recent.length} sessions`, text, true];
}

/* ---------- check-in ---------- */
function setLevel(level) {
  state.level = level;
  state.lib = state.libs[level];
  const lengths = lengthsFor(state.lib);
  const saved = level === 'flow' ? state.settings.flowLength : state.settings.length;
  state.length = lengths.includes(saved) ? saved : lengths[Math.min(1, lengths.length - 1)];
}

function renderCheckin() {
  const { lib, level } = state;
  const foundation = level === 'foundation';

  const unlocked = flowUnlocked(state.certs);
  $('levelPick').hidden = !unlocked;
  if (unlocked) {
    radioGroup($('levelPick'), LEVELS.map((l) => ({ value: l, label: LEVEL_NAMES[l] })), level, (l) => {
      state.settings.level = l;
      saveSettings({ level: l });
      setLevel(l);
      renderCheckin();
    });
  }

  const day = state.devDay || state.day;
  const note = $('dayNote');
  note.hidden = true;
  if (foundation) {
    const info = lib.course.find((c) => c.day === day);
    $('levelLine').textContent = `${lib.levelName} · Day ${day} of ${COURSE_DAYS}`;
    $('dayTitle').textContent = info.title;
    $('daySkill').textContent = info.skill;
    if (state.doneToday && !state.devDay) {
      const next = lib.course.find((c) => c.day === nextDay(day));
      note.textContent = `Practising again repeats Day ${day}; Day ${next.day} (${next.title}) opens tomorrow.`;
      note.hidden = false;
    }
  } else {
    $('levelLine').textContent = 'Flow';
    $('dayTitle').textContent = 'Flow';
    $('daySkill').textContent = FLOW_SKILL;
  }
  renderStreak();
  $('devDays').hidden = !(DEV && foundation);
  if (DEV && foundation) renderDevDays();

  radioGroup(
    $('goals'),
    GOAL_ORDER.map((g) => ({ value: g, html: `<strong>${lib.goals[g].name}</strong><span>${lib.goals[g].blurb}</span>` })),
    state.goal,
    (g) => { state.goal = g; saveSettings({ goal: g }); showGoalHint(); },
  );
  [...$('goals').children].forEach((b) => b.classList.add('goal'));
  previewOnHover($('goals'), showGoalHint);
  showGoalHint();

  radioGroup(
    $('lengths'),
    lengthsFor(lib).map((m) => ({ value: m, label: `${m} min` })),
    state.length,
    (m) => {
      state.length = m;
      const key = state.level === 'flow' ? 'flowLength' : 'length';
      state.settings[key] = m;
      saveSettings({ [key]: m });
      updateBegin();
    },
  );

  state.moodBefore = null;
  radioGroup($('moodBefore'), moodOptions(), null, (v) => { state.moodBefore = v; showMoodHint(); });
  previewOnHover($('moodBefore'), showMoodHint);
  showMoodHint();

  renderVoiceControls();
  renderBackground();
  updateBegin();
}

/* ---------- background sound (check-in) ---------- */
// A saved choice that is no longer offered moves to the closest bundled sound (Forest → Ocean waves),
// or to the level's default (a YouTube link or a laptop file, removed in 1.2.0).
function bgChoice(level = state.level) {
  const def = DEFAULT_SETTINGS.bg[level];
  const saved = { ...(state.settings.bg?.[level] || {}) };
  if (RETIRED[saved.source]) saved.source = RETIRED[saved.source];
  else if (saved.source && !isSource(saved.source)) saved.source = def.source;
  return { ...def, ...saved };
}

function saveBg(patch) {
  const all = { ...DEFAULT_SETTINGS.bg, ...state.settings.bg };
  all[state.level] = { ...bgChoice(), ...patch };
  state.settings.bg = all;
  saveSettings({ bg: all });
}

function renderBackground() {
  const c = bgChoice();
  radioGroup($('bgSources'), SOURCES.map((s) => ({ value: s.id, label: s.name })), c.source, (source) => {
    stopPreview();
    saveBg({ source });
    renderBackground();
  });
  $('bgVolumeRow').hidden = c.source === 'off';
  $('bgVolume').value = String(c.volume);
  const note = $('bgNote');
  note.classList.remove('warn');
  if (c.source === 'off') {
    note.textContent = state.level === 'foundation'
      ? 'Foundation keeps the background off or very soft, so the teaching stays clear. You can add a soft sound if you like.'
      : 'Flow works well with a calm sound underneath. It dips whenever the tutor speaks.';
  } else {
    const ignored = IGNORE_TEXT[c.source];
    note.textContent = `It dips whenever the tutor speaks. Headphones help: without them the microphone hears the background too${ignored ? `, so Shhanti ignores ${ignored} while it plays` : ''}.`;
  }
}

function stopPreview() {
  clearTimeout(previewTimer);
  previewBg.stop(0.3);
  $('bgPreview').textContent = 'Preview';
}

async function togglePreview() {
  if ($('bgPreview').textContent !== 'Preview') return stopPreview();
  stopPreview();
  $('bgPreview').textContent = 'Stop preview';
  const ok = await previewBg.start(bgChoice(), { fadeSec: 0.6 });
  if (!ok) {
    stopPreview();
    const note = $('bgNote');
    note.textContent = 'The sound couldn\'t play.';
    note.classList.add('warn');
    return;
  }
  previewTimer = setTimeout(stopPreview, 20000);
}

function wireBackground() {
  $('bgVolume').addEventListener('input', (e) => {
    const v = Number(e.target.value);
    previewBg.setVolume(v);
  });
  $('bgVolume').addEventListener('change', (e) => saveBg({ volume: Number(e.target.value) }));
  $('bgPreview').addEventListener('click', togglePreview);
}

let noticeTimer = null;
function showBgNotice(text) {
  const n = $('bgNotice');
  n.textContent = text;
  n.hidden = false;
  clearTimeout(noticeTimer);
  noticeTimer = setTimeout(() => { n.hidden = true; }, 10000);
}

function setBgButton(on) {
  $('bgBtn').setAttribute('aria-pressed', String(on));
}

// The streak line under the day: dots toward the certificate, and what today means for it.
function renderStreak() {
  const st = streakInfo(state.history, state.level);
  const certified = Boolean(state.certs[state.level]);
  const name = LEVEL_NAMES[state.level];
  const dots = $('streakDots');
  dots.replaceChildren();
  for (let i = 0; i < st.goal; i++) {
    const d = document.createElement('i');
    if (i < Math.min(st.count, st.goal) || (certified && st.count >= st.goal)) d.className = 'on';
    dots.append(d);
  }
  dots.hidden = certified && st.count >= st.goal;
  const box = $('streak');
  const reset = showReset(st, state.certs, state.history);
  box.classList.toggle('reset', reset);
  const of = certified ? `${st.count}-day streak` : `Streak: ${st.count} of ${st.goal} days`;
  let text;
  if (reset) {
    text = `${RESET_MESSAGE}${state.level === 'foundation' ? ` Your course carries on from Day ${state.day}.` : ''}`;
  } else if (st.doneToday) {
    text = `${of}. Today is counted; another session today won't add a day.`;
  } else if (certified) {
    text = st.count ? `${of}. Today's session keeps it going.` : `${name} Certified. Practise today to start a new streak.`;
  } else if (st.count === st.goal - 1) {
    text = `${of}. Complete today's session to earn ${name} Certified.`;
  } else if (st.count) {
    text = `${of}. Complete today's session to make it ${st.count + 1}.`;
  } else {
    text = `${of}. ${st.goal} days in a row earn ${name} Certified${state.level === 'foundation' ? ' and unlock Flow' : ''}.`;
  }
  $('streakText').textContent = text;
  let badge = box.querySelector('.badge');
  if (certified) {
    if (!badge) {
      badge = document.createElement('a');
      badge.className = 'badge';
      badge.target = '_blank';
      badge.rel = 'noopener';
      box.append(badge);
    }
    badge.textContent = `${name} Certified`;
    badge.href = `certificate.html?level=${state.level}`;
  } else {
    badge?.remove();
  }
}

// Test switch: completed days and passing days, so streaks and certificates can be tried in one sitting.
function renderDevTools() {
  const box = $('devTools');
  box.hidden = false;
  if (box.querySelector('button')) return;
  for (const [label, fn] of [
    ['Complete a day instantly', simulateDay],
    ['Pretend a day has passed', () => shiftHistory(1)],
    ['Miss a day', () => shiftHistory(2)],
    ['Reset progress', () => resetProgress()],
  ]) {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = label;
    b.addEventListener('click', async () => {
      await fn();
      state.devDay = null;
      await backToCheckin();
    });
    box.append(b);
  }
}

// Test switch: one more completed day at the current level, as if today's session was finished and a
// day then passed. Each press adds one day to the streak, and leaves today ready for the next day.
async function simulateDay() {
  const level = state.level;
  if (streakInfo(await getHistory(), level).doneToday) await shiftHistory(1);
  const history = await getHistory();
  const now = new Date();
  const length = level === 'flow' ? state.settings.flowLength : state.settings.length;
  await addSession({
    id: crypto.randomUUID(),
    date: localDate(now),
    startedAt: now.toISOString(),
    level,
    day: level === 'foundation' ? courseStatus(history).day : null,
    goal: state.goal,
    length,
    completed: true,
    minutes: length,
    simulated: true,
    dev: true,
  });
  await shiftHistory(1);
}

// Developer-only: jump to any course day without completing the ones before it.
function renderDevDays() {
  const box = $('devDays');
  box.hidden = false;
  box.querySelectorAll('button').forEach((b) => b.remove());
  for (const c of state.lib.course) {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = String(c.day);
    b.title = c.title;
    b.setAttribute('aria-pressed', String(c.day === (state.devDay || state.day)));
    b.addEventListener('click', () => {
      state.devDay = c.day === state.day ? null : c.day;
      renderCheckin();
    });
    box.append(b);
  }
}

function updateBegin() {
  $('beginBtn').textContent = `Begin · ${state.length} minutes`;
}

function renderVoiceControls() {
  const sel = $('voiceSelect');
  sel.replaceChildren();
  if (!state.voices.length) {
    const o = new Option('No English voice found', '');
    sel.append(o);
    sel.disabled = true;
    $('previewVoice').disabled = true;
  } else {
    const builtin = state.voices.filter((v) => v.builtin);
    const indian = state.voices.filter(isIndianVoice);
    const other = state.voices.filter((v) => !v.builtin && !isIndianVoice(v));
    const options = (list) => list.map((v) => new Option(voiceLabel(v), v.voiceURI));
    const here = builtin.length ? ' (this computer)' : '';
    const groups = [['Shhanti voices', builtin], [`Indian English${here}`, indian], [builtin.length ? `English${here}` : 'Other English', other]]
      .filter(([, list]) => list.length);
    if (groups.length > 1) {
      for (const [label, list] of groups) {
        const group = document.createElement('optgroup');
        group.label = label;
        group.append(...options(list));
        sel.append(group);
      }
    } else {
      sel.append(...options(state.voices));
    }
    sel.value = voice.voice?.voiceURI ?? '';
  }
  $('rate').value = String(voice.rate);
  $('captions').checked = state.settings.captions;
  $('fsAsk').checked = state.settings.fullscreen !== 'never';
  updateVoiceSummary();
}

function updateVoiceSummary() {
  $('rateOut').textContent = `${Number(voice.rate).toFixed(2)}×`;
  const v = voice.voice;
  $('voiceSummary').textContent = v ? `${v.name} · ${Number(voice.rate).toFixed(2)}×` : 'Captions only';
  const note = $('voiceNote');
  note.classList.remove('warn');
  if (!state.voices.length) {
    note.textContent = 'This browser has no English voice installed, so the guidance will appear as captions only. You can add a voice in your computer\'s speech settings.';
    note.classList.add('warn');
  } else if (v?.builtin) {
    note.textContent = `${v.name} is one of Shhanti's own voices, built into the extension. It sounds the same on every computer, and nothing is sent online.`;
  } else if (v && !v.localService) {
    note.textContent = 'This is an online voice: the script text is sent to the voice provider to be spoken. Pick a voice without "(online)" to stay fully offline.';
    note.classList.add('warn');
  } else if (v && isIndianVoice(v)) {
    note.textContent = 'An Indian English voice that runs on your computer. Nothing is sent online.';
  } else {
    note.textContent = 'This voice runs on your computer. Nothing is sent online.';
  }
  showVoiceTip();
}

// How to add an Indian English voice, shown only when this computer has none.
function showVoiceTip() {
  const tip = $('voiceTip');
  tip.hidden = !state.voices.length || state.voices.some((v) => v.builtin || isIndianVoice(v));
  if (tip.hidden) return;
  const platform = navigator.userAgentData?.platform || navigator.platform || '';
  const how = /win/i.test(platform)
    ? 'On Windows: Settings → Time & language → Speech → Add voices → English (India). Then restart Chrome and pick Heera or Ravi here.'
    : /mac/i.test(platform)
      ? 'On a Mac: System Settings → Accessibility → Spoken Content → System voice → Manage Voices → English (India), then download Isha or Rishi. Then restart Chrome and pick it here.'
      : 'Add an English (India) voice in your computer\'s speech settings, then restart Chrome and pick it here.';
  tip.textContent = `Prefer an Indian English voice? ${how}`;
}

function wireCheckin() {
  $('voiceSelect').addEventListener('change', (e) => {
    voice.voice = state.voices.find((v) => v.voiceURI === e.target.value) || null;
    saveSettings({ voiceURI: voice.voice?.voiceURI ?? null });
    updateVoiceSummary();
  });
  $('rate').addEventListener('input', (e) => {
    voice.rate = Number(e.target.value);
    updateVoiceSummary();
  });
  $('rate').addEventListener('change', () => saveSettings({ rate: voice.rate }));
  $('captions').addEventListener('change', (e) => {
    state.settings.captions = e.target.checked;
    saveSettings({ captions: e.target.checked });
  });
  $('fsAsk').addEventListener('change', (e) => {
    state.settings.fullscreen = e.target.checked ? 'ask' : 'never';
    saveSettings({ fullscreen: state.settings.fullscreen });
  });
  $('previewVoice').addEventListener('click', () => {
    voice.preview(PREVIEW_LINE);
  });
  $('beginBtn').addEventListener('click', begin);
  wireBackground();
}

/* ---------- session ---------- */
const ui = {
  caption(text, kind = '') {
    const c = $('caption');
    c.textContent = text;
    c.classList.remove('dim');
    c.classList.toggle('noise', kind === 'noise');
    clearTimeout(ui._dimTimer);
  },
  resting(on) {
    clearTimeout(ui._dimTimer);
    if (on) ui._dimTimer = setTimeout(() => $('caption').classList.add('dim'), 4000 / SPEED);
  },
  focus(text) {
    $('focusLabel').textContent = text;
  },
};

function fmtClock(ms) {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

function setSoundsPanel(on) {
  $('session').classList.toggle('no-sounds', !on);
  $('soundsBtn').setAttribute('aria-pressed', String(on));
}

function setCaptions(on) {
  $('session').classList.toggle('no-captions', !on);
  $('ccBtn').setAttribute('aria-pressed', String(on));
}

/* ---------- session screen: settings menu, full screen, calm controls, animations ---------- */
function setMenu(open) {
  $('sessionMenu').hidden = !open;
  $('menuBtn').setAttribute('aria-expanded', String(open));
  if (open) wakeControls();
}

const inFullscreen = () => Boolean(document.fullscreenElement);
async function setFullscreen(on) {
  try {
    if (on && !inFullscreen()) await document.documentElement.requestFullscreen();
    else if (!on && inFullscreen()) await document.exitFullscreen();
  } catch (err) {
    console.info('Full screen', err);
  }
}

// A polite offer when the session starts; it fades away on its own if ignored.
let fsPromptTimer;
function offerFullscreen() {
  if (inFullscreen() || state.settings.fullscreen === 'never' || !document.fullscreenEnabled) return;
  const box = $('fsPrompt');
  box.classList.remove('fading');
  box.hidden = false;
  clearTimeout(fsPromptTimer);
  fsPromptTimer = setTimeout(() => {
    box.classList.add('fading');
    fsPromptTimer = setTimeout(hideFsPrompt, 700);
  }, 15000);
}
function hideFsPrompt() {
  clearTimeout(fsPromptTimer);
  $('fsPrompt').hidden = true;
  $('fsPrompt').classList.remove('fading');
}

// After 4 still seconds the top bar, buttons and Sounds panel fade; any movement brings them back.
let calmTimer;
function wakeControls() {
  $('session').classList.remove('calm-ui');
  clearTimeout(calmTimer);
  if (!state.running) return;
  calmTimer = setTimeout(() => {
    if (state.running && $('sessionMenu').hidden && $('fsPrompt').hidden && $('needBox').hidden) $('session').classList.add('calm-ui');
  }, 4000);
}

// Light on a path: the dot's place on the ring shows how much of the session has passed.
function setRingDot(fraction) {
  $('ringDot').style.transform = `rotate(${(Math.min(1, Math.max(0, fraction)) * 360).toFixed(2)}deg)`;
}

// The sound check's countdown (15 s at the start of every session): the seconds left in the orb,
// a ring that sweeps away clockwise, and faint rings drifting in toward the orb. sec is session
// time (what's shown); ms is how long it lasts on screen (shorter in test mode).
const checkCountdown = {
  start({ sec = 15, ms = sec * 1000 } = {}) {
    this.stop();
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const arc = $('checkArc');
    arc.style.transition = 'none';
    arc.style.strokeDashoffset = '0';
    void arc.getBoundingClientRect();
    if (!reduced) {
      arc.style.transition = `stroke-dashoffset ${ms}ms linear`;
      arc.style.strokeDashoffset = '-100';
    }
    $('checkRing').classList.add('on');
    $('orbText').classList.add('countdown');
    const t0 = performance.now();
    let shown = null;
    const tick = () => {
      const left = Math.max(1, Math.ceil(sec * (1 - (performance.now() - t0) / ms)));
      $('orbWord').textContent = 'seconds';
      $('orbCount').textContent = String(left);
      if (left === shown) return;
      shown = left;
      if (reduced) arc.style.strokeDashoffset = String((-100 * (sec - left)) / sec);
      const c = $('orbCount');
      c.classList.remove('tick');
      void c.offsetWidth; // restart the tick animation
      c.classList.add('tick');
    };
    tick();
    this.timer = setInterval(tick, 100);
    if (!reduced) {
      this.wave();
      this.waves = setInterval(() => this.wave(), 1700);
    }
  },
  wave() {
    const w = document.createElement('i');
    w.className = 'listen-wave';
    w.addEventListener('animationend', () => w.remove());
    $('ripples').append(w);
  },
  stop() {
    if (!this.timer) return;
    clearInterval(this.timer);
    clearInterval(this.waves);
    this.timer = null;
    $('checkRing').classList.remove('on');
    $('orbText').classList.remove('countdown');
    $('orbWord').textContent = '';
    $('orbCount').textContent = '';
    $('orbCount').classList.remove('tick');
  },
};

// Start ripples: soft rings spread from the orb whenever the bell rings.
function ripple(count = 3) {
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
  const box = $('ripples');
  for (let i = 0; i < count; i++) {
    const r = document.createElement('i');
    r.className = 'ripple';
    r.style.animationDelay = `${i * 0.9}s`;
    r.addEventListener('animationend', () => r.remove());
    box.append(r);
  }
}

async function lockScreen() {
  try {
    wakeLock = await navigator.wakeLock?.request('screen');
  } catch {
    wakeLock = null;
  }
}

function onBeforeUnload(e) {
  e.preventDefault();
  e.returnValue = '';
}

async function begin() {
  bell.unlock();
  voice.cancel();
  stopPreview();
  const bgPick = bgChoice();
  const plan = buildSession(state.lib, { day: state.devDay || state.day, goal: state.goal, length: state.length, mood: state.moodBefore });
  state.streakBefore = streakInfo(state.history, plan.meta.level);
  state.streakAfter = null;
  state.awarded = null;
  const started = new Date();
  state.record = {
    id: crypto.randomUUID(),
    date: localDate(started),
    startedAt: started.toISOString(),
    level: plan.meta.level,
    day: plan.meta.day,
    goal: plan.meta.goal,
    length: plan.meta.length,
    moodBefore: state.moodBefore,
    completed: false,
    background: bgPick.source !== 'off' ? bgPick.source : undefined,
    dev: DEV || undefined,
  };

  $('sessionMeta').textContent = plan.meta.day
    ? `Day ${plan.meta.day} · ${plan.meta.dayTitle} · ${plan.meta.goalName}`
    : `${plan.meta.levelName} · ${plan.meta.goalName}`;
  $('timer').textContent = fmtClock(plan.targetSec * 1000);
  $('caption').textContent = '';
  $('focusLabel').textContent = '';
  $('voiceWarning').hidden = true;
  $('ringFg').style.strokeDashoffset = '609.5';
  $('ringDot').style.transition = 'none';
  setRingDot(0);
  void $('ringDot').getBoundingClientRect();
  $('ringDot').style.transition = '';
  setMenu(false);
  setCaptions(state.settings.captions);
  setSoundsPanel(state.settings.soundsPanel);
  show('session');

  state.running = true;
  window.addEventListener('beforeunload', onBeforeUnload);
  lockScreen();

  player = new Player({ voice, orb, bell, ui, speed: SPEED });
  orb.showCount = plan.meta.level !== 'flow'; // Flow's orb has no counting
  orb.setMode('still');
  // The tutor's responses to sounds (Milestone 3).
  const embrace = new Embrace({
    lines: state.noiseLines,
    level: plan.meta.level,
    style: plan.meta.noiseStyle,
    speed: SPEED,
    say: (text, opts) => player.interject(text, opts),
    stop: stopFor,
    offerExit: offerNeedToGo,
    canSpeak: () => player.phase !== 'closing',
    onLineResult: (ev, said) => listening.lineResult(ev, said),
  });
  // The sound check at the start names each new sound (see [soundcheck] in the scripts), with a countdown.
  ui.soundCheck = (on, info) => {
    if (on) {
      embrace.startCheck();
      checkCountdown.start(info);
    } else {
      checkCountdown.stop();
      embrace.endCheck(listening.listening);
    }
  };
  // Background sound fades in, then dips whenever the tutor speaks (Milestone 6).
  $('bgNotice').hidden = true;
  $('bgBtn').hidden = bgPick.source === 'off';
  $('bgVolRow').hidden = bgPick.source === 'off';
  $('bgVol').value = String(bgPick.volume ?? 0.5);
  setBgButton(true);
  if (bgPick.source !== 'off') bg.start(bgPick, { fadeSec: 3, voice });
  // Listening starts alongside the session; if the microphone is unavailable the session still runs.
  listening.startSession(() => player.elapsedMs * SPEED, embrace, {
    ignore: IGNORE[bgPick.source] || [],
    baselineAfterMs: bgPick.source !== 'off' ? 3500 : 0, // let the fade-in finish first
  });
  tick = setInterval(() => {
    const total = player.targetMs;
    const el = player.elapsedMs;
    $('timer').textContent = `${fmtClock((total - el) * SPEED)} left`; // dev mode shows simulated time
    $('ringFg').style.strokeDashoffset = String(609.5 * (1 - Math.min(1, el / total)));
    setRingDot(el / total);
  }, 250);
  offerFullscreen();
  wakeControls();

  try {
    const result = await player.run(plan);
    await finishSession(true, result.elapsedMs);
  } catch (err) {
    if (!isAbort(err)) {
      console.error(err);
      await finishSession(false, player.elapsedMs, 'error');
    }
  }
}

async function finishSession(completed, elapsedMs, reason = completed ? 'completed' : 'ended', soundName = null) {
  if (!state.running) return;
  state.running = false;
  state.stopping = false;
  hideNeedToGo();
  clearInterval(tick);
  checkCountdown.stop();
  window.removeEventListener('beforeunload', onBeforeUnload);
  wakeLock?.release?.().catch(() => {});
  wakeLock = null;
  voice.cancel();
  orb.stop();
  bg.stop(completed ? 4 : 1.2);
  $('bgBtn').hidden = true;
  $('bgVolRow').hidden = true;
  setMenu(false);
  hideFsPrompt();
  clearTimeout(calmTimer);
  $('session').classList.remove('calm-ui');
  setFullscreen(false);
  const heard = listening.endSession(); // microphone off

  const realMinutes = (elapsedMs * SPEED) / 60000;
  Object.assign(state.record, {
    endedAt: new Date().toISOString(),
    completed,
    endReason: reason,
    stoppedBy: soundName || undefined,
    minutes: Math.round(realMinutes * 10) / 10,
    listening: heard.listening,
    sounds: heard.sounds,
    roomDb: heard.roomDb == null ? null : Math.round(heard.roomDb),
  });
  await addSession(state.record);

  if (completed) {
    const level = state.record.level;
    state.history = await getHistory();
    state.streakAfter = streakInfo(state.history, level);
    if (!state.certs[level] && state.streakAfter.count >= STREAK_GOAL[level]) {
      state.certs = await awardCertificate(level, state.record.date);
      state.awarded = level;
    }
    showComplete();
  }
  else showEnded(reason, soundName);
}

function endEarly(reason = 'ended', soundName = null) {
  if (!state.running || state.stopping) return;
  const elapsed = player.elapsedMs;
  player.stop();
  finishSession(false, elapsed, reason, soundName);
}

// The tutor stops the session (third interruption, an alarm, or too much noise): it says why, then shows the result.
async function stopFor(reason, line, soundName) {
  if (!state.running || state.stopping) return;
  state.stopping = true;
  const elapsed = player.elapsedMs;
  hideNeedToGo();
  $('endDialog').open && $('endDialog').close();
  // An alarm's warning that is being said ("…Please check that you're safe.") finishes first.
  await player.finishUrgent();
  player.stop();
  ui.caption(line, 'noise');
  orb.setMode('still');
  const t = performance.now();
  const spoken = await voice.speak(line);
  if (!spoken) await new Promise((r) => setTimeout(r, Math.max(0, Math.min(8000, line.split(' ').length * 400) / SPEED - (performance.now() - t))));
  state.stopping = false;
  finishSession(false, elapsed, reason, soundName);
}

/* ---------- "I need to go" ---------- */
let needTimer = null;
function offerNeedToGo(soundName, ms) {
  const b = $('needBtn');
  b.dataset.sound = soundName;
  $('needHint').textContent = `Ends the session to attend to ${soundName}. It won't count.`;
  b.title = $('needHint').textContent; // the hint, where narrower windows show only the button
  $('needBox').hidden = false;
  clearTimeout(needTimer);
  needTimer = setTimeout(hideNeedToGo, ms);
}
function hideNeedToGo() {
  clearTimeout(needTimer);
  $('needBox').hidden = true;
}

/* ---------- results ---------- */
function showComplete() {
  const r = state.record;
  const lib = state.libs[r.level];
  const goalName = lib.goals[r.goal].name;
  if (r.level === 'foundation') {
    const dayTitle = lib.course.find((c) => c.day === r.day).title;
    const next = lib.course.find((c) => c.day === nextDay(r.day));
    $('completeLede').textContent = `You stayed for the full ${r.length} minutes. Day ${r.day} · ${dayTitle} (${goalName}) is done for today.`;
    $('nextDay').textContent = r.day === COURSE_DAYS
      ? `That's all five Foundation days. Tomorrow the course begins again with Day 1 · ${next.title}.`
      : `Tomorrow: Day ${next.day} · ${next.title}. ${next.skill}`;
  } else {
    $('completeLede').textContent = `You stayed for the full ${r.length} minutes of Flow (${goalName}).`;
    $('nextDay').textContent = 'Come back tomorrow to keep your Flow streak going.';
  }
  renderAward();
  state.moodAfter = null;
  state.helped = new Set();
  radioGroup($('moodAfter'), moodOptions(), null, async (v) => {
    state.moodAfter = v;
    await updateSession(r.id, { moodAfter: v });
    renderSummary();
  });
  const chips = $('helped');
  chips.replaceChildren();
  for (const h of HELPED_OPTIONS) {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = h;
    b.setAttribute('aria-pressed', 'false');
    b.addEventListener('click', async () => {
      const on = !state.helped.has(h);
      if (on) state.helped.add(h);
      else state.helped.delete(h);
      b.setAttribute('aria-pressed', String(on));
      await updateSession(r.id, { helped: [...state.helped] });
    });
    chips.append(b);
  }
  renderSummary();
  show('complete');
}

// The certificate this session earned, if any.
function renderAward() {
  const level = state.awarded;
  $('award').hidden = !level;
  if (!level) return;
  $('awardTitle').textContent = `${LEVEL_NAMES[level]} Certified`;
  $('awardText').textContent = level === 'foundation'
    ? 'Five days in a row, and all five skills practised. Flow is now unlocked: shorter cues, more space, 15 to 25 minutes. Choose it at the top of the check-in screen. Foundation stays open to you any day.'
    : 'Seven days of Flow in a row. You\'ve completed both levels of Shhanti. Keep your streak going for as long as you like.';
  $('awardView').href = `certificate.html?level=${level}`;
}

function streakSummary() {
  const r = state.record;
  const before = state.streakBefore;
  const after = state.streakAfter;
  if (!before || !after) return null;
  const certifiedBefore = state.certs[r.level] && state.awarded !== r.level;
  const value = certifiedBefore ? `${after.count} days` : `${Math.min(after.count, after.goal)} of ${after.goal} days`;
  let note = '';
  if (before.doneToday) note = ' (today was already counted)';
  else if (after.count === 1 && (before.broken || before.lastRun > 0)) note = ' (a fresh start)';
  else note = ' (+1 today)';
  return [`${LEVEL_NAMES[r.level]} streak`, value + note];
}

function renderSummary() {
  const r = state.record;
  const stats = [['Minutes meditated', String(r.length)]];
  const streak = streakSummary();
  if (streak) stats.push(streak);
  if (r.background) stats.push(['Background sound', sourceName(r.background)]);
  if (!r.listening && !r.sounds.length) stats.push(['Sounds noticed', 'Not listening (microphone off)']);
  else if (!r.sounds.length) stats.push(['Sounds noticed', 'None. A quiet room.']);
  else {
    stats.push(['Sounds noticed', `${r.sounds.length}: ${describeSounds(r.sounds)}`]);
    const spoke = r.sounds.filter((x) => RESPONDED.test(x.response || '')).length;
    stats.push(['The tutor responded to', spoke === 1 ? '1 sound' : `${spoke} sounds`]);
  }
  if (r.moodBefore && state.moodAfter) {
    const diff = state.moodAfter - r.moodBefore;
    const sign = diff > 0 ? `+${diff}` : String(diff);
    stats.push(['Before → now', `${moodName(r.moodBefore)} → ${moodName(state.moodAfter)} (${sign})`]);
  } else if (state.moodAfter) {
    stats.push(['How you feel now', moodName(state.moodAfter)]);
  }
  const trend = moodTrend(state.history, { ...r, moodAfter: state.moodAfter });
  if (trend) stats.push(trend);
  $('summary').replaceChildren(...stats.map(([k, v, wide]) => {
    const d = document.createElement('div');
    d.className = wide ? 'stat wide' : 'stat';
    d.innerHTML = '<div class="k"></div><div class="v"></div>';
    d.querySelector('.k').textContent = k;
    d.querySelector('.v').textContent = v;
    return d;
  }));
}

const ENDED = {
  ended: ['This one doesn\'t count.', () => 'Staying until the bell is part of the practice. Begin again whenever you\'re ready: the session starts from the beginning.'],
  'need-to-go': ['Go and take care of it.', (s) => `You stepped away for ${s}. Life comes first. This session doesn't count, so begin again from the start when you're back.`],
  interrupted: ['The session stopped.', (s) => `${cap(s)} was heard a third time, so the session stopped. It doesn't count. Start again when things are settled.`],
  alarm: ['Please check that you\'re safe.', () => 'The session stopped because an alarm kept sounding. It doesn\'t count. When everything is fine, you can start again.'],
  'too-noisy': ['It got too noisy.', () => 'The session stopped because the room was too noisy to settle. It doesn\'t count. Try again when it\'s quieter, or with headphones.'],
  error: ['Something went wrong.', () => 'The session stopped because of an error. It doesn\'t count. Please start again; it begins from the beginning.'],
};
const cap = (t) => t.charAt(0).toUpperCase() + t.slice(1);

function showEnded(reason, soundName) {
  const [title, lede] = ENDED[reason] || ENDED.ended;
  $('endedTitle').textContent = title;
  $('endedLede').textContent = lede(soundName || 'a sound');
  show('ended');
}

function closeTab() {
  if (typeof chrome !== 'undefined' && chrome.tabs?.getCurrent) {
    chrome.tabs.getCurrent((tab) => (tab ? chrome.tabs.remove(tab.id) : window.close()));
  } else {
    window.close();
  }
}

async function backToCheckin() {
  const [history, stored] = await Promise.all([getHistory(), getCertificates()]);
  state.history = history;
  state.certs = mergeCertificates(stored, history);
  for (const level of LEVELS) if (state.certs[level] && !stored[level]) await awardCertificate(level, state.certs[level].date);
  const status = courseStatus(history);
  state.day = status.day;
  state.doneToday = status.doneToday;
  if (state.devDay === state.day) state.devDay = null;
  const unlocked = flowUnlocked(state.certs);
  setLevel(unlocked ? state.settings.level || 'flow' : 'foundation');
  if (DEV) renderDevTools();
  renderCheckin();
  listening.refreshCheckin();
  show('checkin');
}

/* ---------- start-up ---------- */
async function init() {
  orb = new Orb($('orb'), $('orbWord'), $('orbCount'));
  listening = new Listening({ voice, bell });
  const onRing = bell.onRing;
  bell.onRing = (...args) => { onRing?.(...args); if (state.running) ripple(3); };
  try {
    const [foundation, flow, settings, voices, noiseLines, builtins] = await Promise.all([loadLibrary('foundation'), loadLibrary('flow'), getSettings(), getEnglishVoices(), loadNoiseLines(), loadBuiltinVoices()]);
    state.libs = { foundation, flow };
    state.lib = foundation;
    state.noiseLines = noiseLines;
    state.settings = settings;
    state.voices = FORCE_SILENT ? [] : [...builtins, ...voices];
    state.goal = foundation.goals[settings.goal] ? settings.goal : 'calm';
    voice.rate = settings.rate;
    let chosen = state.voices.find((v) => v.voiceURI === settings.voiceURI);
    if (builtins.length && !FORCE_SILENT && settings.voiceV < 1) {
      // Shhanti's own voices arrived: the default one is chosen once, even over an earlier choice.
      chosen = pickDefaultVoice(builtins);
      state.settings = await saveSettings({ voiceURI: chosen.voiceURI, voiceV: 1 });
    }
    voice.voice = chosen || pickDefaultVoice(state.voices);
    voice.fallback = FORCE_SILENT ? null : pickDefaultVoice(voices); // for a sentence without a clip
    voice.onTrouble = () => { if (state.running) $('voiceWarning').hidden = false; };
  } catch (err) {
    console.error(err);
    $('loading').textContent = 'Shhanti could not load its scripts. Try reloading the extension.';
    return;
  }

  if (DEV) {
    $('devBadge').hidden = false;
    $('devBadge').textContent = `Test mode${SPEED > 1 ? ` · silences ×${SPEED} faster` : ''}${FORCE_SILENT ? ' · no voice' : ''}`;
    $('heardTag').hidden = false;
  }

  tour = new Tour();
  $('replayTour').addEventListener('click', () => startTour(false));
  wireHelpVideo($('helpVideo'), $('helpVideoNote'));

  forgetBackgroundFile();
  wireCheckin();
  await listening.initCheckin();
  $('soundsBtn').addEventListener('click', () => {
    const on = $('soundsBtn').getAttribute('aria-pressed') !== 'true';
    setSoundsPanel(on);
    state.settings.soundsPanel = on;
    saveSettings({ soundsPanel: on });
  });
  $('bgBtn').addEventListener('click', () => {
    const on = $('bgBtn').getAttribute('aria-pressed') !== 'true';
    setBgButton(on);
    bg.setMuted(!on);
  });
  $('endBtn').addEventListener('click', () => $('endDialog').showModal());
  $('keepBtn').addEventListener('click', () => $('endDialog').close());
  $('confirmEndBtn').addEventListener('click', () => {
    $('endDialog').close();
    endEarly();
  });
  $('needBtn').addEventListener('click', () => endEarly('need-to-go', $('needBtn').dataset.sound));
  if (DEV) {
    // Developer buttons that pretend a sound was heard, to try the responses without real noise.
    const box = $('simBox');
    box.hidden = false;
    for (const [label, name] of [['Dog', 'a dog barking'], ['Horn', 'a horn'], ['Door', 'a door'], ['Voices', 'voices'], ['Rain', 'rain'], ['Crackers', 'fireworks'], ['Doorbell', 'the doorbell'], ['Knock', 'a knock at the door'], ['Phone', 'a phone ringing'], ['Baby', 'a baby crying'], ['Smoke alarm', 'a smoke or fire alarm']]) {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = label;
      b.addEventListener('click', () => listening.simulate(name));
      box.append(b);
    }
    const loud = document.createElement('button');
    loud.type = 'button';
    loud.textContent = 'Loud 70 s';
    loud.addEventListener('click', () => listening.simulateLoud(70000 / SPEED));
    box.append(loud);
  }
  $('ccBtn').addEventListener('click', () => {
    const on = $('ccBtn').getAttribute('aria-pressed') !== 'true';
    setCaptions(on);
  });
  // Session settings menu (the gear next to the timer).
  $('menuBtn').addEventListener('click', (e) => {
    e.stopPropagation();
    setMenu($('sessionMenu').hidden);
  });
  document.addEventListener('click', (e) => {
    if (!$('sessionMenu').hidden && !e.target.closest('#sessionMenu, #menuBtn')) setMenu(false);
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !$('sessionMenu').hidden) {
      setMenu(false);
      $('menuBtn').focus();
    }
  });
  $('bgVol').addEventListener('input', (e) => bg.setVolume(Number(e.target.value)));
  $('bgVol').addEventListener('change', (e) => saveBg({ volume: Number(e.target.value) }));
  $('fsBtn').addEventListener('click', () => setFullscreen(!inFullscreen()));
  document.addEventListener('fullscreenchange', () => {
    $('fsBtn').setAttribute('aria-pressed', String(inFullscreen()));
    if (inFullscreen()) hideFsPrompt();
  });
  // The full-screen offer: go, not now, or don't ask again.
  $('fsYes').addEventListener('click', () => { hideFsPrompt(); setFullscreen(true); });
  $('fsNo').addEventListener('click', hideFsPrompt);
  $('fsNever').addEventListener('click', () => {
    hideFsPrompt();
    state.settings.fullscreen = 'never';
    $('fsAsk').checked = false;
    saveSettings({ fullscreen: 'never' });
  });
  // Calm controls: any movement during a session brings the controls back for a few seconds.
  for (const ev of ['mousemove', 'pointerdown', 'keydown', 'touchstart']) document.addEventListener(ev, () => { if (state.running) wakeControls(); }, { passive: true });
  $('doneBtn').addEventListener('click', closeTab);
  $('closeBtn').addEventListener('click', closeTab);
  $('againBtn').addEventListener('click', backToCheckin);
  $('restartBtn').addEventListener('click', backToCheckin);
  document.addEventListener('visibilitychange', () => {
    if (state.running && document.visibilityState === 'visible' && (!wakeLock || wakeLock.released)) lockScreen();
  });

  if (DEV) window.__shhanti = { listening, voice, bg, get player() { return player; } };
  // On first use the welcome tour runs before anything else.
  const seen = (state.settings.tourSeen || 0) >= TOUR_VERSION;
  if (!seen || params.has('tour')) startTour(!seen);
  else backToCheckin();
}

/* ---------- welcome tour ---------- */
function startTour(firstRun) {
  voice.cancel();
  stopPreview();
  listening.stopTest();
  tour.start({
    firstRun,
    onDone: async () => {
      if ((state.settings.tourSeen || 0) < TOUR_VERSION) {
        state.settings.tourSeen = TOUR_VERSION;
        await saveSettings({ tourSeen: TOUR_VERSION });
      }
      await backToCheckin();
      if (!firstRun) $('helpBox').scrollIntoView({ block: 'center' });
    },
  });
  show('tour');
}

init();
