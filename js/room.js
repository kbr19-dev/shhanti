// Meditation room: check-in → session → complete / ended.
import { loadLibrary, buildSession, moodKind, GOAL_ORDER } from './library.js';
import { DEFAULT_SETTINGS, getSettings, saveSettings, getHistory, addSession, updateSession, localDate, getCertificates, awardCertificate, shiftHistory, resetProgress, forgetBackgroundFile, setSessionUntil, forgetRetiredData } from './store.js';
import { courseStatus, nextDay, COURSE_DAYS } from './course.js';
import { LEVELS, LEVEL_NAMES, STREAK_GOAL, RESET_MESSAGE, streakInfo, mergeCertificates, flowUnlocked, showReset, streakCourseDays } from './progress.js';
import { Voice, getEnglishVoices, loadBuiltinVoices, pickDefaultVoice, PREVIEW_LINE } from './voice.js';
import { Bell } from './bell.js';
import { Orb } from './orb.js';
import { Player } from './player.js';
import { isAbort } from './clock.js';
import { MOODS, HELPED_OPTIONS, TEST_SWITCH, TIMER_LENGTHS, TIMER_INTERVALS, SOUND_MENTIONS, PAUSE_LENGTHS, WORK_BELL_EVERY, FLOW_SKILL } from './config.js';
import { Tour, TOUR_VERSION, wireHelpVideo, hasHelpVideo } from './tour.js';
import { Listening, describeSounds, RESPONDED } from './listening.js';
import { Embrace, loadNoiseLines, budgetFor } from './embrace.js';
import { BackgroundSound, SOURCES, RETIRED, IGNORE, IGNORE_TEXT, isSource, sourceName } from './background.js';

const $ = (id) => document.getElementById(id);

// The hidden test switch (development builds only, see config.js): room.html?dev&speed=20 shows the
// test tools and shortens silences; &silent ignores the voice. In the released version ?dev does nothing.
const params = new URLSearchParams(location.search);
const DEV = TEST_SWITCH && params.has('dev');
const SPEED = DEV ? Math.max(1, Number(params.get('speed')) || 1) : 1;
const FORCE_SILENT = DEV && params.has('silent');

const lengthsFor = (lib) => Object.keys(lib.lengths).map(Number);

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
  mode: 'guided', // the check-in tab: 'guided' sessions or the silent 'timer'
  afterSit: null, // the tab to come back to after a 1-minute sit started from Settings → Workday bells
  timer: { length: 10, interval: 0, listen: true },
  oneMinute: false, // opened from a workday bell: a 1-minute silent sit, not saved as the usual timer
};

const isTimer = () => state.mode === 'timer';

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
  for (const s of ['loading', 'tour', 'checkin', 'settings', 'session', 'complete', 'ended']) $(s).hidden = s !== id;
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
  if (isTimer()) {
    $('moodHint').textContent = 'Optional. Afterwards you can compare it with how you feel.';
    return;
  }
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
  const timer = isTimer();

  // Word Weave is a page of its own (quiz.html), which has the same menu to come back.
  radioGroup($('modePick'), [{ value: 'guided', label: 'Guided session' }, { value: 'timer', label: 'Silent timer' }, { value: 'quiz', label: 'Word Weave' }], state.mode, (m) => {
    if (m === 'quiz') {
      renderCheckin(); // so the browser's Back button finds the menu as it was
      location.href = 'quiz.html';
      return;
    }
    state.mode = m;
    state.oneMinute = false;
    state.timer = { ...DEFAULT_SETTINGS.timer, ...state.settings.timer };
    state.settings.mode = m;
    saveSettings({ mode: m });
    renderCheckin();
  });

  const unlocked = flowUnlocked(state.certs);
  $('levelPick').hidden = !unlocked || timer;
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
  $('greeting').textContent = greeting();
  const card = $('dayCard');
  card.classList.toggle('timer', timer);
  card.classList.toggle('flow', !timer && !foundation);
  $('timerNote').hidden = !timer;
  // Lengths: a segmented choice for the guided levels; the timer's nine lengths wrap as chips.
  $('lengths').className = timer ? 'chips' : 'segmented wrap';
  if (timer) {
    $('levelLine').textContent = state.oneMinute ? 'A mindful minute' : 'Silent timer';
    $('dayTitle').textContent = 'Sit in silence';
    $('daySkill').textContent = 'No guidance, just bells: one to begin, the ones you choose along the way, and one to end.';
  } else if (foundation) {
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
  $('streak').hidden = timer;
  renderStreak();
  $('devDays').hidden = !(DEV && foundation && !timer);
  if (DEV && foundation && !timer) renderDevDays();

  $('goalBox').hidden = timer;
  if (!timer) {
    radioGroup(
      $('goals'),
      GOAL_ORDER.map((g) => ({ value: g, html: `<strong>${lib.goals[g].name}</strong><span>${lib.goals[g].blurb}</span>` })),
      state.goal,
      (g) => { state.goal = g; saveSettings({ goal: g }); showGoalHint(); renderMentions(); updateBegin(); },
    );
    [...$('goals').children].forEach((b) => b.classList.add('goal'));
    previewOnHover($('goals'), showGoalHint);
    showGoalHint();
  }

  if (timer) {
    radioGroup($('lengths'), TIMER_LENGTHS.map((m) => ({ value: m, label: `${m} min` })), state.timer.length, (m) => {
      state.timer.length = m;
      saveTimer();
      renderIntervals();
      updateBegin();
    });
  } else {
    radioGroup(
      $('lengths'),
      lengthsFor(lib).map((m) => ({ value: m, label: `${m} min` })),
      state.length,
      (m) => {
        state.length = m;
        const key = state.level === 'flow' ? 'flowLength' : 'length';
        state.settings[key] = m;
        saveSettings({ [key]: m });
        renderMentions();
        updateBegin();
      },
    );
  }
  $('intervalBox').hidden = !timer;
  if (timer) renderIntervals();

  state.moodBefore = null;
  radioGroup($('moodBefore'), moodOptions(), null, (v) => { state.moodBefore = v; showMoodHint(); });
  previewOnHover($('moodBefore'), showMoodHint);
  showMoodHint();

  renderListening();
  $('timerRules').hidden = !timer;
  $('guidedRules').hidden = timer;

  // The silent timer is just bells: no background sound and no "how settled do you feel" question.
  for (const id of ['bgBox', 'moodBox']) $(id).hidden = timer;

  renderVoiceControls();
  renderBackground();
  renderBells();
  numberSteps();
  updateBegin();
}

// The numbered questions on the check-in screen, counting only the ones shown.
function numberSteps() {
  // Only a hidden part of the check-in counts, not the whole screen (it's hidden while loading).
  const nums = [...document.querySelectorAll('#checkin .step-num')].filter((n) => (n.closest('[hidden]') ?? $('checkin')) === $('checkin'));
  nums.forEach((n, i) => { n.textContent = String(i + 1); });
}

/* ---------- silent timer (check-in) ---------- */
function saveTimer() {
  if (state.oneMinute) return; // a workday-bell minute doesn't change the saved timer
  state.settings.timer = { ...state.timer };
  saveSettings({ timer: state.settings.timer });
}

function renderIntervals() {
  const { length } = state.timer;
  const options = TIMER_INTERVALS.filter((n) => n < length);
  if (!options.includes(state.timer.interval)) state.timer.interval = 0;
  radioGroup($('intervals'), options.map((n) => ({ value: n, label: n ? `Every ${n} min` : 'Off' })), state.timer.interval, (n) => {
    state.timer.interval = n;
    saveTimer();
    renderIntervalNote();
    updateBegin();
  });
  renderIntervalNote();
}

function renderIntervalNote() {
  const n = state.timer.interval;
  $('intervalNote').textContent = n
    ? `A softer bell every ${n} minutes, so you know where you are without looking.`
    : 'Only the bells at the start and the end.';
}

/* ---------- how often everyday sounds are mentioned (the silence budget) ---------- */
function currentBudget(setting = state.settings.soundMentions) {
  const day = state.devDay || state.day;
  const style = state.level === 'foundation' ? state.lib.days?.[String(day)]?.noiseStyle : null;
  return budgetFor(setting, { level: state.level, length: state.length, style });
}

function renderMentions() {
  choiceGroup('mentionPick', SOUND_MENTIONS, state.settings.soundMentions, (v) => ({ soundMentions: v }));
  renderMentionNote();
}

function renderMentionNote() {
  const b = currentBudget();
  const gap = Math.round(b.lineGapMs / 1000);
  const next = `your next ${state.lib.levelName} session (${state.length} minutes)`;
  const first = Number.isFinite(b.maxLines)
    ? `In ${next}: up to ${b.maxLines} ${b.maxLines === 1 ? 'mention' : 'mentions'} of everyday sounds, at least ${gap} seconds apart.`
    : `In ${next}: everyday sounds may be mentioned as often as every ${gap} seconds.`;
  $('mentionNote').textContent = `${first} Doorbells, phones and alarms are always mentioned. The silent timer never speaks.`;
  renderListenSummary();
}

/* ---------- the microphone: one line on the check-in; the test and options in Settings ---------- */
const MIC_LINE = {
  granted: ['ready', 'Microphone allowed: the guide will listen to the room.'],
  prompt: ['idle', 'Microphone not allowed yet. Without it the session runs, but nothing is heard.'],
  denied: ['blocked', 'Microphone blocked by Chrome: the session will run without listening.'],
  failed: ['error', 'The microphone didn\'t start: the session may run without listening.'],
};

function renderListening() {
  const listen = state.settings.timer?.listen ?? DEFAULT_SETTINGS.timer.listen;
  choiceGroup('timerListenPick', [{ value: true, label: 'Listen' }, { value: false, label: 'Don\'t listen' }], listen, (v) => {
    // Saved straight to the timer's settings, even while a workday-bell minute is set up.
    state.timer.listen = v;
    return { timer: { ...DEFAULT_SETTINGS.timer, ...state.settings.timer, listen: v } };
  }, { asSwitch: true });
  renderMentions();
  renderMicLine();
}

function renderMicLine() {
  if (!state.micPerm) return; // still asking Chrome: the line says "Checking the microphone…"
  const perm = state.micPerm;
  let [look, text] = MIC_LINE[perm] || MIC_LINE.prompt;
  if (isTimer() && !state.timer.listen) [look, text] = ['idle', 'The silent timer won\'t listen to the room.'];
  else if (isTimer() && perm === 'granted') text = 'Microphone allowed: listening only for doorbells, phones and alarms.';
  $('micLine').dataset.mic = look;
  $('micLineText').textContent = text;
  const off = isTimer() && !state.timer.listen;
  $('micLineBtn').hidden = off || perm !== 'prompt';
  $('micLineSettings').textContent = off ? 'Change in Settings' : perm === 'granted' ? 'Test it in Settings' : perm === 'prompt' ? 'Settings' : 'How to fix it';
  renderListenSummary();
}

function renderListenSummary() {
  const perm = { granted: 'Mic allowed', denied: 'Mic blocked', failed: 'Mic not working' }[state.micPerm] || 'Mic not allowed yet';
  const mentions = SOUND_MENTIONS.find((m) => m.value === (state.settings.soundMentions || 'balanced'))?.label;
  const left = missingSettings().filter((m) => m.box === 'listenBox').length;
  $('listenSummary').textContent = `${perm} · ${left ? toChoose(left) : `mentions: ${mentions?.toLowerCase()}`}`;
}

// The check-in's "Allow microphone": only asks Chrome; nothing is heard. The line then updates.
async function allowMic() {
  $('micLineBtn').disabled = true;
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    stream.getTracks().forEach((t) => t.stop());
  } catch (err) {
    console.info('Microphone', err);
  } finally {
    $('micLineBtn').disabled = false;
    await listening.refreshCheckin();
  }
}

/* ---------- background sound (check-in) ---------- */
// A saved choice that is no longer offered moves to the closest bundled sound (Forest → Ocean waves),
// or to the level's default (a YouTube link or a laptop file, removed in 1.2.0).
const bgKey = () => (isTimer() ? 'timer' : state.level); // the timer keeps its own background choice
function bgChoice(level = bgKey()) {
  const def = DEFAULT_SETTINGS.bg[level];
  const saved = { ...(state.settings.bg?.[level] || {}) };
  if (RETIRED[saved.source]) saved.source = RETIRED[saved.source];
  else if (saved.source && !isSource(saved.source)) saved.source = def.source;
  return { ...def, ...saved };
}

function saveBg(patch) {
  const all = { ...DEFAULT_SETTINGS.bg, ...state.settings.bg };
  all[bgKey()] = { ...bgChoice(), ...patch };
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
  updateBegin();
  $('bgVolume').value = String(c.volume);
  const note = $('bgNote');
  note.classList.remove('warn');
  if (c.source === 'off' && isTimer()) {
    note.textContent = 'Just the bells and the room. You can add a soft sound underneath if you like.';
  } else if (c.source === 'off') {
    note.textContent = state.level === 'foundation'
      ? 'Foundation keeps the background off or very soft, so the teaching stays clear. You can add a soft sound if you like.'
      : 'Flow works well with a calm sound underneath. It dips whenever the tutor speaks.';
  } else if (isTimer()) {
    const ignored = IGNORE_TEXT[c.source];
    note.textContent = `It plays softly under the silence${ignored ? `. Without headphones the microphone hears it too, so Shhanti ignores ${ignored} while it plays` : ''}.`;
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
  const timer = isTimer();
  const card = $('dayCard');
  const track = $('courseTrack');
  const dots = $('streakDots');
  const box = $('streak');
  if (timer) {
    card.classList.remove('today-done');
    $('checkin').classList.remove('today-done');
    return;
  }
  const st = streakInfo(state.history, state.level);
  const certified = Boolean(state.certs[state.level]);
  const name = LEVEL_NAMES[state.level];
  const foundation = state.level === 'foundation';
  const doneToday = st.doneToday && !state.devDay;
  card.classList.toggle('today-done', doneToday);
  $('checkin').classList.toggle('today-done', doneToday);

  track.hidden = !foundation;
  dots.replaceChildren();
  if (foundation) {
    const day = state.devDay || state.day;
    const done = streakCourseDays(day, st.count, doneToday);
    track.replaceChildren(...state.lib.course.map((c) => {
      const li = document.createElement('li');
      li.textContent = c.title;
      li.title = `Day ${c.day}: ${c.skill}`;
      if (done.has(c.day)) li.classList.add('done');
      if (c.day === day) {
        li.classList.add(doneToday ? 'today' : 'current');
        li.setAttribute('aria-current', 'step');
      }
      return li;
    }));
  } else if (!(certified && st.count >= st.goal)) {
    for (let i = 0; i < st.goal; i++) {
      const d = document.createElement('i');
      if (i < st.count) d.className = 'on';
      else if (i === st.count && !doneToday) d.className = 'now';
      dots.append(d);
    }
  }

  const reset = showReset(st, state.certs, state.history);
  const of = certified ? `${st.count}-day streak` : `Streak: ${st.count} of ${st.goal} days`;
  const text = $('streakText');
  const bold = (cls, words) => { const b = document.createElement('b'); b.className = cls; b.textContent = words; return b; };
  if (reset) {
    const [first, ...rest] = RESET_MESSAGE.split('. ');
    text.replaceChildren(bold('warn', `${first}.`), ` ${rest.join('. ')}${foundation ? ` Your course carries on from Day ${state.day}.` : ''}`);
  } else if (doneToday) {
    text.replaceChildren(bold('ok', '✓ Today is counted.'), ` ${of}. Another session today won't add a day.`);
  } else if (certified) {
    text.textContent = st.count ? `${of}. Today's session keeps it going.` : `${name} Certified. Practise today to start a new streak.`;
  } else if (st.count === st.goal - 1) {
    text.replaceChildren(`${of}. Complete today's session to earn `, bold('cert', `${name} Certified`), '.');
  } else if (st.count) {
    text.textContent = `${of}. Complete today's session to make it ${st.count + 1}.`;
  } else {
    text.textContent = `${of}. ${st.goal} days in a row earn ${name} Certified${foundation ? ' and unlock Flow' : ''}.`;
  }

  let badge = box.querySelector('.cert-badge');
  if (certified) {
    if (!badge) {
      badge = document.createElement('a');
      badge.className = 'cert-badge';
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

// "Good morning." on the check-in card, by the clock.
function greeting(now = new Date()) {
  const h = now.getHours();
  if (h >= 5 && h < 12) return 'Good morning.';
  if (h >= 12 && h < 17) return 'Good afternoon.';
  return 'Good evening.';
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
    ['Reset progress', resetProgress],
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
  if (!state.lib) return;
  const timer = isTimer();
  const btn = $('beginBtn');
  const blocked = !setupComplete();
  const again = !timer && $('checkin').classList.contains('today-done');
  btn.textContent = again ? 'Sit again' : 'Begin';
  // Still clickable while Settings are unfinished: a click points to the card that says what's left.
  if (blocked) btn.setAttribute('aria-disabled', 'true');
  else btn.removeAttribute('aria-disabled');
  const parts = [`${timer ? state.timer.length : state.length} min`];
  if (timer) {
    parts.push(state.timer.interval ? `Bells every ${state.timer.interval} min` : 'Bells at the start and end');
  } else {
    parts.push(state.lib.goals[state.goal]?.name);
    const source = bgChoice().source;
    parts.push(source === 'off' ? 'No background sound' : sourceName(source));
  }
  $('beginSummary').textContent = blocked ? 'Begin wakes up once Settings are done.' : parts.filter(Boolean).join(' · ');
}

/* ---------- workday bells (Settings; the bells themselves ring from service-worker.js) ---------- */
const hasExtensionApis = () => typeof chrome !== 'undefined' && Boolean(chrome.permissions && chrome.runtime?.id);
const hourLabel = (h) => `${h % 12 || 12}${h < 12 ? ' am' : ' pm'}`;

function bellsSettings() {
  return { ...DEFAULT_SETTINGS.workBells, ...(state.settings.workBells || {}) };
}

function renderBells() {
  const b = bellsSettings();
  const usable = hasExtensionApis();
  const on = isChosen('bells') && b.on && usable;
  choiceGroup('bellsOnPick', [{ value: true, label: 'On' }, { value: false, label: 'Off' }], b.on && usable, (v) => {
    if (v) turnBellsOn();
    else return { workBells: { ...bellsSettings(), on: false } };
    return null;
  }, { asSwitch: true });
  if (!usable) [...$('bellsOnPick').children].forEach((x) => { x.disabled = true; });
  $('bellsDetails').hidden = !on;
  const set = (patch) => ({ workBells: tidyBells({ ...bellsSettings(), ...patch }) });
  choiceGroup('bellsEvery', WORK_BELL_EVERY.map((m) => ({ value: m, label: m < 120 ? `${m} min` : '2 hours' })), b.every, (m) => set({ every: m }));
  for (const [id, value, from, to] of [['bellsFrom', b.from, 5, 22], ['bellsTo', b.to, 6, 23]]) {
    const sel = $(id);
    const hours = Array.from({ length: to - from + 1 }, (_, k) => new Option(hourLabel(from + k), String(from + k)));
    sel.replaceChildren(...(isChosen(sel.dataset.setting) ? [] : [new Option('Choose…', '')]), ...hours);
    sel.value = isChosen(sel.dataset.setting) ? String(value) : '';
  }
  choiceGroup('bellsDaysPick', [{ value: true, label: 'Monday to Friday' }, { value: false, label: 'Every day' }], b.weekdays, (v) => set({ weekdays: v }));
  choiceGroup('bellsSoundPick', [{ value: true, label: 'A soft bell' }, { value: false, label: 'Silent' }], b.sound !== false, (v) => set({ sound: v }));
  $('bellsTest').disabled = !usable;
  const note = $('bellsNote');
  note.classList.toggle('warn', !usable);
  if (!usable) note.textContent = 'Workday bells work when Shhanti runs as a Chrome extension.';
  else if (!isChosen('bells')) note.textContent = 'Choose On or Off. Chrome will ask once to allow notifications if you choose On.';
  else if (!b.on) note.textContent = 'Off.';
  else note.textContent = `On: every ${b.every < 120 ? `${b.every} minutes` : '2 hours'}, ${hourLabel(b.from)} to ${hourLabel(b.to)}${b.weekdays ? ', Monday to Friday' : ', every day'}${b.sound !== false ? ', with a soft bell' : ', silently'}. The first one comes ${b.every < 120 ? `${b.every} minutes` : '2 hours'} after you turn them on. Quiet while a session is running.`;
  const left = missingSettings().filter((m) => m.box === 'bellsBox').length;
  $('bellsSummary').textContent = left ? toChoose(left) : on ? `Every ${b.every < 120 ? `${b.every} min` : '2 h'}` : 'Off';
}

// The end hour always comes after the start hour.
function tidyBells(b) {
  if (b.to <= b.from) b.to = Math.min(23, b.from + 1);
  return b;
}

// Notifications are an optional permission, asked for only when the bells are turned on.
async function turnBellsOn() {
  let ok = false;
  try {
    ok = await chrome.permissions.request({ permissions: ['notifications'] });
  } catch (err) {
    console.info('Notifications permission', err);
  }
  if (!ok) {
    renderBells(); // nothing chosen yet
    $('bellsNote').textContent = 'Chrome didn\'t allow notifications, so the bells can\'t ring. Choose Off, or allow notifications and choose On again.';
    $('bellsNote').classList.add('warn');
    return;
  }
  await markChosen('bells', { workBells: { ...bellsSettings(), on: true } });
}

function wireBells() {
  const hour = (e) => {
    const key = e.target.dataset.setting;
    if (e.target.value === '') return;
    const patch = { [key === 'bellsFrom' ? 'from' : 'to']: Number(e.target.value) };
    markChosen(key, { workBells: tidyBells({ ...bellsSettings(), ...patch }) });
  };
  $('bellsFrom').addEventListener('change', hour);
  $('bellsTo').addEventListener('change', hour);
  $('bellsTest').addEventListener('click', async () => {
    let ok = await chrome.permissions.contains({ permissions: ['notifications'] });
    if (!ok) ok = await chrome.permissions.request({ permissions: ['notifications'] }).catch(() => false);
    if (!ok) {
      $('bellsNote').textContent = 'Chrome didn\'t allow notifications.';
      $('bellsNote').classList.add('warn');
      return;
    }
    chrome.runtime.sendMessage({ type: 'workday-bell-test' }).catch((err) => console.info('Workday bell test', err));
  });
}

function renderVoiceControls() {
  // Monika is the only voice: speed, pauses, captions and full screen are chosen here.
  const monika = Boolean(voice.voice);
  $('voiceName').textContent = monika ? `${voice.voice.name}, Shhanti's own voice` : 'Captions only (the voice couldn\'t load)';
  $('previewVoice').disabled = !monika;
  choiceGroup('ratePick', SPEEDS, state.settings.rate, (v) => {
    voice.rate = v;
    return { rate: v };
  });
  choiceGroup('pausePick', PAUSE_LENGTHS, state.settings.pauses, (v) => ({ pauses: v }));
  choiceGroup('captionsPick', [{ value: true, label: 'Show them' }, { value: false, label: 'Hide them' }], state.settings.captions, (v) => ({ captions: v }), { asSwitch: true });
  choiceGroup('fsPick', [{ value: 'ask', label: 'Offer it' }, { value: 'never', label: 'Don\'t offer' }], state.settings.fullscreen, (v) => ({ fullscreen: v }), { asSwitch: true });
  updateVoiceSummary();
}

// The three speeds. Monika's own speed (0.85 of the clip) is Normal.
const NORMAL_RATE = DEFAULT_SETTINGS.rate;
const SPEEDS = [{ value: 0.75, label: 'Slower' }, { value: NORMAL_RATE, label: 'Normal' }, { value: 0.95, label: 'Faster' }];

function updateVoiceSummary() {
  const missing = missingSettings().filter((m) => m.box === 'voiceBox').length;
  const speed = SPEEDS.find((x) => x.value === state.settings.rate)?.label.toLowerCase() ?? 'normal';
  const pauses = PAUSE_LENGTHS.find((p) => p.value === state.settings.pauses)?.label.toLowerCase() ?? 'normal';
  $('voiceSummary').textContent = missing ? toChoose(missing) : `${voice.voice?.name ?? 'Captions only'} · ${speed} speed · ${pauses} pauses`;
  const note = $('voiceNote');
  note.classList.toggle('warn', !voice.voice);
  note.textContent = voice.voice
    ? `${voice.voice.name} is Shhanti's own voice, built into the extension. It sounds the same on every computer, and nothing is sent online.`
    : 'Monika\'s voice couldn\'t load, so the guidance will appear as captions only. Try reloading the extension.';
}

/* ---------- Settings choices: none is preset, and each must be made before a session (1.5.1) ---------- */
const isChosen = (id) => Boolean(state.settings.chosen?.[id]);
const toChoose = (n) => `${n} to choose`;

// A row of buttons for one setting, with nothing selected until the user has chosen. pick(value)
// returns the settings to save; the choice is remembered as made.
// asSwitch: a yes/no setting (options[0] is "on"). Both answers show as buttons until it is
// chosen, so nothing is set for the user; after that it is a switch.
function choiceGroup(id, options, value, pick, { asSwitch = false } = {}) {
  const el = $(id);
  const key = el.dataset.setting;
  const save = (v) => {
    const patch = pick(v);
    if (patch) markChosen(key, patch);
  };
  const toggle = asSwitch && isChosen(key);
  el.classList.toggle('segmented', !toggle);
  el.classList.toggle('as-switch', toggle);
  if (!toggle) {
    el.setAttribute('role', 'radiogroup');
    radioGroup(el, options, isChosen(key) ? value : undefined, save);
    return;
  }
  el.setAttribute('role', 'group');
  const on = value === options[0].value;
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'set-switch';
  b.setAttribute('role', 'switch');
  b.setAttribute('aria-checked', String(on));
  b.setAttribute('aria-labelledby', el.getAttribute('aria-labelledby'));
  b.title = (on ? options[0] : options[1]).label;
  b.append(document.createElement('i'));
  b.addEventListener('click', () => {
    b.setAttribute('aria-checked', String(!on));
    save(on ? options[1].value : options[0].value);
  });
  el.replaceChildren(b);
}

// Saves a choice (and the settings it sets) and refreshes everything that shows what's left.
async function markChosen(keys, patch = {}) {
  const chosen = { ...(state.settings.chosen || {}) };
  for (const k of [].concat(keys)) chosen[k] = true;
  Object.assign(state.settings, patch, { chosen });
  await saveSettings({ ...patch, chosen });
  renderSettingsPage();
}

// Every choice still to make, in page order: { key, box (the Settings section), label }.
function missingSettings() {
  return requiredSettings().filter((m) => !m.done);
}

// Every choice that applies now (more appear with the bells on), and whether it's made.
function requiredSettings() {
  const need = [
    ['rate', 'voiceBox', 'Speed'], ['pauses', 'voiceBox', 'Pauses'], ['captions', 'voiceBox', 'Captions'], ['fullscreen', 'voiceBox', 'Full screen'],
    ['soundMentions', 'listenBox', 'Mention everyday sounds'], ['timerListen', 'listenBox', 'Listening in the silent timer'],
  ];
  if (hasExtensionApis()) {
    need.push(['bells', 'bellsBox', 'Workday bells on or off']);
    if (isChosen('bells') && bellsSettings().on) {
      need.push(['bellsEvery', 'bellsBox', 'How often the bells ring'], ['bellsFrom', 'bellsBox', 'When the bells start'], ['bellsTo', 'bellsBox', 'When the bells stop'],
        ['bellsDays', 'bellsBox', 'Which days'], ['bellsSound', 'bellsBox', 'The bell sound']);
    }
  }
  return need.map(([key, box, label]) => ({ key, box, label, done: isChosen(key) }));
}

const setupComplete = () => missingSettings().length === 0;

// The status line at the top of Settings, the marks on unanswered rows, and the check-in's card.
function renderSetup() {
  const all = requiredSettings();
  const missing = all.filter((m) => !m.done);
  const n = missing.length;
  const done = all.length - n;
  const status = $('setupStatus');
  status.classList.toggle('done', !n);
  status.textContent = n ? `${done} of ${all.length} chosen` : 'All set';
  $('setupBar').style.width = `${Math.round((done / all.length) * 100)}%`;
  $('setupBar').parentElement.classList.toggle('done', !n);
  for (const a of document.querySelectorAll('.set-nav-list a')) {
    const left = missing.filter((m) => m.box === a.dataset.box).length;
    a.classList.toggle('needs', left > 0);
    a.classList.toggle('done', !left && all.some((m) => m.box === a.dataset.box));
  }
  const show = Boolean(state.showMissing);
  for (const el of document.querySelectorAll('#settings [data-setting]')) {
    el.classList.toggle('needs', show && missing.some((m) => m.key === el.dataset.setting));
  }
  const list = $('setupMissing');
  list.hidden = !n;
  list.classList.toggle('warn', show);
  list.textContent = !n ? '' : show
    ? `${n} still to choose. Each one is marked "Choose one" below.`
    : `${n} ${n === 1 ? 'choice' : 'choices'} left. Nothing is set for you.`;
  $('settingsDone').textContent = n ? 'Save and continue' : 'Done';
  $('setupNeeded').hidden = !n;
  updateBegin();
  $('setupNeededText').textContent = `Every session uses your settings, and ${n === 1 ? '1 is' : `${n} are`} still to choose. Nothing starts until they're done.`;
}

// Everything on the Settings page that shows a choice.
function renderSettingsPage() {
  renderVoiceControls();
  renderListening();
  renderBells();
  renderSetup();
}

// "Save and continue": back to the check-in when everything is chosen; otherwise show what's left.
function settingsDone() {
  const missing = missingSettings();
  if (!missing.length) {
    state.showMissing = false;
    closeSettings();
    return;
  }
  state.showMissing = true;
  renderSetup();
  const first = document.querySelector('#settings .set-main .needs') || $(missing[0].box);
  first.scrollIntoView({ block: 'center', behavior: 'smooth' });
}

function wireCheckin() {
  $('previewVoice').addEventListener('click', () => {
    voice.preview(PREVIEW_LINE);
  });
  $('settingsDone').addEventListener('click', settingsDone);
  for (const a of document.querySelectorAll('.set-nav-list a')) {
    a.addEventListener('click', (e) => {
      e.preventDefault();
      $(a.dataset.box).scrollIntoView({ block: 'start', behavior: 'smooth' });
    });
  }
  $('setupNeededOpen').addEventListener('click', () => { state.showMissing = true; openSettings(); });
  $('settingsOpen').addEventListener('click', () => openSettings());
  $('settingsBack').addEventListener('click', closeSettings);
  $('beginBtn').addEventListener('click', begin);
  $('bellsSit').addEventListener('click', sitOneMinute);
  $('micLineBtn').addEventListener('click', allowMic);
  $('micLineSettings').addEventListener('click', () => openSettings('listenBox'));
  wireBackground();
  wireBells();
}

/* ---------- session ---------- */
const ui = {
  caption(text, kind = '') {
    const c = $('caption');
    c.textContent = text;
    c.classList.remove('dim');
    c.classList.toggle('noise', kind === 'noise');
    clearTimeout(ui._dimTimer);
    if (kind === 'noise' && state.running && !state.stopping) ripple(3); // the guide named a sound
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

// The silent timer as a plan the player can run: a bell, silences split by the interval bells (softer),
// and a closing bell that rings out for a few seconds before the session ends on time.
const TIMER_RING_OUT_SEC = 4;
function timerPlan({ length, interval }) {
  const total = length * 60;
  const sit = total - TIMER_RING_OUT_SEC;
  const practice = [];
  let t = 0;
  if (interval > 0) {
    const step = interval * 60;
    while (t + step < sit - 1) {
      practice.push({ type: 'pause', sec: step }, { type: 'bell', volume: 0.3 });
      t += step;
    }
  }
  practice.push({ type: 'pause', sec: sit - t });
  return {
    targetSec: total,
    maxSilence: Infinity,
    reminders: [],
    opening: [{ type: 'orb', mode: 'still' }, { type: 'focus', text: '' }, { type: 'bell' }],
    practice,
    closing: [{ type: 'bell' }, { type: 'pause', sec: TIMER_RING_OUT_SEC }],
    meta: { level: 'timer', levelName: 'Silent timer', day: null, goal: null, length, interval },
  };
}

// Settings → Workday bells → "Sit for one minute now": the same 1-minute silent sit a workday bell
// opens. Afterwards the check-in comes back to the tab it was on.
function sitOneMinute() {
  if (!setupComplete()) return askForSettings();
  state.afterSit = state.mode;
  state.mode = 'timer';
  state.oneMinute = true;
  state.timer = { ...DEFAULT_SETTINGS.timer, ...state.settings.timer, length: 1, interval: 0 };
  return begin();
}

async function begin() {
  if (!setupComplete()) return askForSettings();
  bell.unlock();
  voice.cancel();
  stopPreview();
  return startSession();
}

async function startSession() {
  const timer = isTimer();
  // The silent timer has no background sound (a choice saved before 1.5.1 is left alone, unused).
  const bgPick = timer ? { source: 'off' } : bgChoice();
  const plan = timer
    ? timerPlan(state.timer)
    : buildSession(state.lib, { day: state.devDay || state.day, goal: state.goal, length: state.length, mood: state.moodBefore });
  state.streakBefore = timer ? null : streakInfo(state.history, plan.meta.level);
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
    interval: timer ? plan.meta.interval : undefined,
    moodBefore: state.moodBefore,
    completed: false,
    background: bgPick.source !== 'off' ? bgPick.source : undefined,
    dev: DEV || undefined,
  };
  setSessionUntil(Date.now() + (plan.targetSec + 120) * 1000); // the workday bells stay quiet meanwhile

  if (timer) {
    const every = plan.meta.interval ? ` · a bell every ${plan.meta.interval} min` : '';
    $('sessionMeta').textContent = `${state.oneMinute ? 'A mindful minute' : 'Silent timer'}${every}`;
  } else {
    $('sessionMeta').textContent = plan.meta.day
      ? `Day ${plan.meta.day} · ${plan.meta.dayTitle} · ${plan.meta.goalName}`
      : `${plan.meta.levelName} · ${plan.meta.goalName}`;
  }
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
  $('session').classList.toggle('timer', timer);
  $('session').classList.remove('alarm');
  $('alarmAlert').hidden = true;
  $('timerBig').textContent = timer ? fmtClock(plan.targetSec * 1000) : '';
  $('timerNext').textContent = '';
  listening.onLabel = timer ? 'Listening for doorbells, phones, alarms' : 'Listening';
  setCaptions(state.settings.captions);
  setSoundsPanel(state.settings.soundsPanel);
  show('session');

  state.running = true;
  window.addEventListener('beforeunload', onBeforeUnload);
  lockScreen();

  // The timer's bells keep exact time, so its silences are never stretched by the pause setting.
  player = new Player({ voice, orb, bell, ui, speed: SPEED, pauseScale: timer ? 1 : state.settings.pauses ?? 1 });
  orb.showCount = plan.meta.level === 'foundation'; // Flow's orb and the timer's have no counting
  orb.setMode('still');
  // The tutor's responses to sounds (Milestone 3). In the timer it stays silent: only the
  // "I need to go" button for interruptions, and a smoke or fire alarm still stops the session.
  const embrace = new Embrace({
    lines: state.noiseLines,
    level: plan.meta.level,
    style: plan.meta.noiseStyle,
    speed: SPEED,
    silent: timer,
    budget: timer ? undefined : budgetFor(state.settings.soundMentions, { level: plan.meta.level, length: plan.meta.length, style: plan.meta.noiseStyle }),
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
  // The timer listens only if asked to (for doorbells, phones and alarms).
  if (!timer || state.timer.listen) {
    listening.startSession(() => player.elapsedMs * SPEED, embrace, {
      ignore: IGNORE[bgPick.source] || [],
      baselineAfterMs: bgPick.source !== 'off' ? 3500 : 0, // let the fade-in finish first
    });
  } else {
    state.notListening = true;
    $('heardList').replaceChildren();
    $('heardNow').textContent = 'not listening';
    $('heardBase').textContent = '';
    listening.setIndicator('off', 'Not listening');
  }
  tick = setInterval(() => {
    const total = player.targetMs;
    const el = player.elapsedMs;
    $('timer').textContent = `${fmtClock((total - el) * SPEED)} left`; // dev mode shows simulated time
    if (timer) showTimerFace((total - el) * SPEED, el * SPEED, plan.meta.interval);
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
  setSessionUntil(0);
  let heard = listening.endSession(); // microphone off
  if (state.notListening) heard = { listening: false, sounds: [], roomDb: null }; // a timer without listening
  state.notListening = false;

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

  state.history = await getHistory();
  if (completed) {
    const level = state.record.level;
    if (STREAK_GOAL[level]) { // course levels only: the timer has no streak
      state.streakAfter = streakInfo(state.history, level);
      if (!state.certs[level] && state.streakAfter.count >= STREAK_GOAL[level]) {
        state.certs = await awardCertificate(level, state.record.date);
        state.awarded = level;
      }
    }
    showComplete();
  } else {
    showEnded(reason, soundName);
  }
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
  if (reason === 'alarm') {
    const name = soundName || 'an alarm';
    $('alarmTitle').textContent = `${name[0].toUpperCase()}${name.slice(1)} is sounding.`;
    $('alarmAlert').hidden = false;
    $('session').classList.add('alarm');
  }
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

// The silent timer's face: the time left, and the next interval bell (none after the last one).
function showTimerFace(leftMs, doneMs, interval) {
  $('timerBig').textContent = fmtClock(Math.max(0, leftMs));
  const every = interval * 60000;
  const next = every ? every - (doneMs % every) : 0;
  $('timerNext').textContent = every && next < leftMs - 1000 ? `next bell in ${fmtClock(next)}` : '';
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
  const goalName = lib?.goals[r.goal]?.name;
  if (r.level === 'timer') {
    $('completeLede').textContent = `You sat for the full ${r.length} ${r.length === 1 ? 'minute' : 'minutes'}${r.interval ? `, with a bell every ${r.interval} minutes` : ''}.`;
    $('nextDay').textContent = 'Timer sits are just for you: they don\'t count toward the Foundation or Flow streak.';
  } else if (r.level === 'foundation') {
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
  $('moodAfterBox').hidden = r.level === 'timer'; // the silent timer asks nothing about mood, before or after
  radioGroup($('moodAfter'), moodOptions(), null, async (v) => {
    state.moodAfter = v;
    await updateSession(r.id, { moodAfter: v });
    renderSummary();
  });
  const chips = $('helped');
  chips.replaceChildren();
  for (const h of HELPED_OPTIONS.filter((x) => r.level !== 'timer' || x !== 'The voice')) {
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
  if (!r.listening && !r.sounds.length) stats.push(['Sounds noticed', r.level === 'timer' ? 'Not listening' : 'Not listening (microphone off)']);
  else if (!r.sounds.length) stats.push(['Sounds noticed', 'None. A quiet room.']);
  else {
    stats.push(['Sounds noticed', `${r.sounds.length}: ${describeSounds(r.sounds)}`]);
    const spoke = r.sounds.filter((x) => RESPONDED.test(x.response || '')).length;
    if (r.level !== 'timer') stats.push(['The tutor responded to', spoke === 1 ? '1 sound' : `${spoke} sounds`]);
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
  const r = state.record;
  // The mark: an open sage ring; for an alarm the alert tone; for the timer a small Corona,
  // its rim filled as far as the sit got.
  const timerSit = r?.level === 'timer';
  const mark = $('endedMark');
  mark.className = `ended-mark${reason === 'alarm' ? ' alarm' : timerSit ? ' timer' : ''}`;
  mark.style.setProperty('--sat', String(timerSit && r.length ? Math.min(1, (r.minutes || 0) / r.length) : 0));
  $('endedEyebrow').textContent = reason === 'alarm' ? 'Session stopped' : timerSit ? 'Silent timer' : 'Session ended';
  $('ended').classList.toggle('alarm', reason === 'alarm');
  if (r?.level === 'timer' && (reason === 'ended' || reason === 'need-to-go')) {
    // The timer has no streak to lose: just say how long the sit was.
    const m = Math.max(0, Math.round(r.minutes || 0));
    $('endedTitle').textContent = reason === 'ended' ? 'Timer stopped.' : ENDED['need-to-go'][0];
    $('endedLede').textContent = `You sat for ${m < 1 ? 'less than a minute' : `${m} ${m === 1 ? 'minute' : 'minutes'}`}. Every minute of practice counts.`;
  }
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
  if (state.afterSit) {
    state.mode = state.afterSit;
    state.afterSit = null;
    state.oneMinute = false;
    state.timer = { ...DEFAULT_SETTINGS.timer, ...state.settings.timer };
  }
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
  forgetRetiredData().catch(() => {});
  try {
    const [foundation, flow, settings, voices, noiseLines, builtins] = await Promise.all([loadLibrary('foundation'), loadLibrary('flow'), getSettings(), getEnglishVoices(), loadNoiseLines(), loadBuiltinVoices()]);
    state.libs = { foundation, flow };
    state.lib = foundation;
    state.noiseLines = noiseLines;
    state.settings = settings;
    state.voices = FORCE_SILENT ? [] : builtins; // Monika is the only voice (1.5.1)
    state.goal = foundation.goals[settings.goal] ? settings.goal : 'calm';
    state.mode = settings.mode === 'timer' ? 'timer' : 'guided'; // 'workday' (a tab only in 1.5.1 drafts) → guided
    state.timer = { ...DEFAULT_SETTINGS.timer, ...settings.timer };
    if (params.has('minute')) { // opened from a workday bell: a 1-minute silent sit
      state.mode = 'timer';
      state.oneMinute = true;
      state.timer = { ...state.timer, length: 1, interval: 0 };
    }
    voice.rate = settings.rate;
    voice.voice = pickDefaultVoice(state.voices);
    voice.fallback = FORCE_SILENT ? null : pickDefaultVoice(voices); // for a sentence Monika has no clip of yet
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
  $('helpVideoRow').hidden = !hasHelpVideo(); // shown once there is a video

  forgetBackgroundFile();
  wireCheckin();
  listening.onPermission = (perm) => { state.micPerm = perm; renderListening(); };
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
    markChosen('fullscreen', { fullscreen: 'never' });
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
  else await backToCheckin();
  // The toolbar popup's Settings button opens the room at #settings, or adds it to the address of
  // the room tab that's already open.
  openSettingsFromHash();
  window.addEventListener('hashchange', openSettingsFromHash);
}

async function openSettingsFromHash() {
  if (location.hash !== '#settings') return;
  history.replaceState(null, '', location.pathname + location.search); // so the next click works too
  if (state.running || state.stopping || !$('tour').hidden) return; // never interrupt a session or the tour
  if ($('settings').hidden) await openSettings();
}

/* ---------- Settings: the same for every session ---------- */
// A session can't start before every setting is chosen: say so where the user is.
function askForSettings() {
  state.showMissing = true;
  if (!$('settings').hidden) return settingsDone();
  renderSetup();
  const card = $('setupNeeded');
  card.classList.remove('flash');
  void card.offsetWidth; // restart the highlight
  card.classList.add('flash');
  card.scrollIntoView({ block: 'center', behavior: 'smooth' });
  $('setupNeededOpen').focus({ preventScroll: true });
  return undefined;
}

// section: the id of a part to scroll to (listenBox, helpBox). Back returns to the check-in.
async function openSettings(section = null) {
  voice.cancel();
  stopPreview();
  listening.stopTest();
  if ($('checkin').hidden) await backToCheckin(); // from the result screens: the check-in is up to date behind it
  renderSettingsPage(); // the mention note follows the check-in's level and length
  $('settingsLede').textContent = setupComplete()
    ? 'These are the same for every session.'
    : 'Before your first session, choose each setting below. They are the same for every session, and you can change them any time.';
  show('settings');
  const part = section && $(section);
  if (part) part.scrollIntoView({ block: 'start' });
  else window.scrollTo(0, 0);
}

function closeSettings() {
  voice.cancel();
  listening.stopTest();
  show('checkin');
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
      // After the first tour, Settings: every choice is made there before the first session.
      // A replay started from Settings goes back there too.
      openSettings(firstRun || !setupComplete() ? null : 'helpBox');
    },
  });
  show('tour');
}

init();
