// Word Weave (quiz.html): the page around the quiz. The game itself is played by the agent
// (quiz-agent.js) through its four tools (quiz-tools.js); this file gives the tools a voice, a beep and
// a microphone, and shows the results and every step Gemini took.
import { KeyForm } from './live.js';
import { getLiveKey, getQuizChoices, setQuizChoices, saveSettings } from './store.js';
import { pickPair } from './sound-compare.js';
import { Bell } from './bell.js';
import { ReplyRecorder } from './reply-recorder.js';
import { QuizVoice, wait } from './quiz-voice.js';
import { LINES, goodbyeLine, numberWord } from './quiz-lines.js';
import { MODES, ROUNDS, WORDS } from './quiz-patterns.js';
import { createTools } from './quiz-tools.js';
import { runAgent, logText, AgentError } from './quiz-agent.js';

const $ = (id) => document.getElementById(id);
const DEFAULT_MODEL = 'gemini-3.5-flash-lite'; // free tier, and quick enough for a game
const PACE_NOTES = { slow: 'Slow and even', normal: 'A steady pace', changing: 'The speed changes' };
// What Gemini is asked for: "Easy, please: three rounds with two words."
const requestFor = (id) => `${MODES[id].title}, please: ${numberWord(ROUNDS)} rounds with ${numberWord(MODES[id].words)} words.`;
const QUIET_SEC = 60;

const voice = new QuizVoice();
const bell = new Bell();
const recorder = new ReplyRecorder();
let answerBy = 'voice';
let mode = 'easy';
let hasKey = false;
let game = null; // { ac, steps, tools, model, typing, startedAt }
let choices = {};

/* ---------- screens ---------- */

function show(name) {
  for (const s of ['ready', 'play', 'done']) $(s).hidden = s !== name;
  document.body.classList.toggle('in-session', name === 'play');
  $('steps').hidden = name === 'ready' || (name === 'play' && !document.body.classList.contains('steps-open'));
  $('copyLog').hidden = name === 'play';
  window.scrollTo(0, 0);
}

function showProblem(text) {
  $('problem').textContent = text;
  $('problem').hidden = !text;
  if (text) $('problem').scrollIntoView({ block: 'center' });
}

function breathe(way) {
  $('orb').dataset.breath = way;
}

function setState(text, { listening = false } = {}) {
  $('state').textContent = text;
  $('orb').classList.toggle('listening', listening);
  if (!listening) $('orb').style.setProperty('--level', 0);
}

voice.onLine = (text) => {
  if (voice.weaving) {
    $('caption').textContent = 'Listen…';
    setState('');
  } else if (text) {
    $('caption').textContent = text;
    setState('');
  } else if (game && !game.ac.signal.aborted && $('board').hidden) {
    $('caption').textContent = ''; // while the player picks, eyes open, the last line stays
  }
};

recorder.onLevel = (db) => $('orb').style.setProperty('--level', Math.max(0, Math.min(1, (db + 55) / 40)).toFixed(2));

/* ---------- the ten words on the screen, while the player picks ---------- */

function showBoard(words) {
  $('board').replaceChildren(...words.map((w) => {
    const li = document.createElement('li');
    li.dataset.word = w;
    li.textContent = w;
    return li;
  }));
  $('board').hidden = false;
  document.body.classList.add('picking');
}

// Lights up the word being read, or the words the player chose.
function markBoard(name, words) {
  for (const li of $('board').children) li.classList.toggle(name, words.includes(li.dataset.word));
}

function hideBoard() {
  $('board').hidden = true;
  document.body.classList.remove('picking');
}

/* ---------- waiting for Gemini: the screen is never left blank ---------- */

let waiting = 0;
function waitForGemini(on) {
  clearInterval(waiting);
  if ($('state').dataset.waiting) { delete $('state').dataset.waiting; setState(''); }
  if (!on) return;
  const from = performance.now();
  waiting = setInterval(() => {
    const sec = (performance.now() - from) / 1000;
    if (!game || sec < 1.5 || $('orb').classList.contains('listening') || voice.busy) return;
    setState(sec < 8 ? 'Waiting for Gemini…' : `Gemini is slow. Still waiting… ${Math.round(sec)} s`);
    $('state').dataset.waiting = '1';
  }, 500);
}

/* ---------- the key and the model ---------- */

async function refreshKey() {
  const rec = await getLiveKey();
  const models = rec?.ok ? rec.audioModels ?? [] : [];
  const select = $('model');
  const wanted = [choices.model, DEFAULT_MODEL, pickPair(models)[1], models[0]].find((m) => m && models.includes(m));
  select.replaceChildren(...models.map((m) => new Option(m, m, m === wanted, m === wanted)));
  $('modelRow').hidden = !models.length;
  hasKey = models.length > 0;
  renderSummary();
}

function renderSummary() {
  $('start').disabled = !hasKey;
  const how = answerBy === 'voice' ? 'answered by voice' : 'answered by typing';
  $('summary').textContent = hasKey ? `${MODES[mode].title}, ${numberWord(ROUNDS)} rounds, ${how}. Ends with a quiet minute.` : 'Begin wakes up once your Gemini key is saved.';
}

/* ---------- what the tools can do with sound ---------- */

// Two soft notes: "your turn".
function beep() {
  const { ctx } = bell;
  if (!ctx) return;
  [[523, 0], [784, 0.11]].forEach(([freq, at]) => {
    const t = ctx.currentTime + 0.02 + at;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.16, t + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.24);
    osc.connect(g).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.26);
  });
}

function typedReply(kind, need, signal) {
  const form = $('typeForm');
  const input = $('typed');
  input.value = '';
  input.placeholder = kind === 'words' ? WORDS.slice(0, need).join(', ') : 'moon 3, river 3, total 6';
  form.hidden = false;
  input.focus();
  return new Promise((resolve) => {
    const finish = (text) => {
      form.hidden = true;
      form.onsubmit = null;
      signal.removeEventListener('abort', cancel);
      resolve(text ? { text } : null);
    };
    const cancel = () => finish('');
    signal.addEventListener('abort', cancel, { once: true });
    form.onsubmit = (e) => {
      e.preventDefault();
      if (input.value.trim()) finish(input.value.trim());
    };
  });
}

function makeIo(signal, typing, need) {
  return {
    typing,
    say: (lines) => voice.say(lines, signal),
    // "You chose moon and river.": on the screen too, while the words are still there.
    sayPicked(opening, words) {
      voice.queue(() => markBoard('chosen', words), signal);
      return voice.sayPicked(opening, words, signal);
    },
    // The words appear at once, and each lights up as it's read.
    readWords(words, { aloud }) {
      showBoard(words);
      return aloud ? voice.sayWords(words, signal, (w) => markBoard('now', [w])) : voice.idle();
    },
    settle: () => settle(signal),
    sayCounts: (opening, counts, total) => voice.sayCounts(opening, counts, total, signal),
    playBeats: (beats) => voice.playBeats(beats, signal),
    idle: () => voice.idle(),
    async reply({ kind }) {
      await voice.idle();
      if (signal.aborted) return null;
      beep();
      const what = kind === 'words' ? `${numberWord(need)} words` : 'your answer';
      setState(`Your turn: ${typing ? 'type' : 'say'} ${what}`, { listening: true });
      let out;
      if (typing) out = await typedReply(kind, need, signal);
      else {
        await wait(450, signal); // the beep mustn't be in the recording
        // Counting back takes a moment, so a count gets longer to begin than a choice of words.
        const audio = await recorder.record({ signal, startSec: kind === 'count' ? 10 : 8 });
        if (audio) out = { audio, seconds: audio.seconds, noise: audio.noise };
        else out = recorder.noisyRoom() ? { onlyNoise: true } : null;
      }
      setState('');
      return out;
    },
  };
}

// Once the words are chosen: eyes closed, and three breaths.
function settle(signal) {
  voice.queue(hideBoard, signal);
  voice.say([LINES.closeEyes, LINES.breaths], signal);
  return voice.queue(async () => {
    for (let i = 0; i < 3 && !signal.aborted; i++) {
      breathe('in');
      await Promise.all([voice.speak(LINES.breatheIn, signal), wait(4000, signal)]);
      breathe('out');
      await Promise.all([voice.speak(LINES.breatheOut, signal), wait(6000, signal)]);
    }
    breathe('');
  }, signal);
}

/* ---------- one game ---------- */

function micMessage(err) {
  if (err?.name === 'NotAllowedError') return 'Shhanti can\'t use the microphone. Allow it from the icon in the address bar and press Begin again, or choose “By typing”.';
  if (err?.name === 'NotFoundError') return 'No microphone was found. Connect one, or choose “By typing”.';
  return 'The microphone couldn\'t start. Another app may be using it. Try again, or choose “By typing”.';
}

async function start() {
  if (game) return;
  bell.unlock(); // from the click, so Chrome lets the page make sound
  showProblem('');
  $('start').disabled = true;
  const rec = await getLiveKey();
  const model = $('model').value;
  const typing = answerBy === 'type';
  choices = { model, answerBy, mode };
  setQuizChoices(choices);
  if (!typing) {
    try {
      await recorder.open();
    } catch (err) {
      $('start').disabled = false;
      showProblem(micMessage(err));
      return;
    }
  }
  $('start').disabled = false;

  const ac = new AbortController();
  const { signal } = ac;
  game = { ac, steps: [], model, typing, mode, startedAt: new Date() };
  game.tools = createTools(makeIo(signal, typing, MODES[mode].words), mode);
  $('stepList').replaceChildren();
  $('caption').textContent = '';
  setState('');
  hideBoard();
  show('play');
  voice.say([LINES.welcome], signal);

  let answer = '';
  let problem = null;
  try {
    answer = await runAgent({ key: rec.key, model, request: requestFor(mode), tools: game.tools, onStep: addStep, signal });
  } catch (err) {
    if (!(err instanceof AgentError)) console.error(err);
    problem = err instanceof AgentError ? err : new AgentError('reply', 'Something went wrong in the game.');
    addStep({ type: 'stopped', text: problem.message });
  }
  recorder.close(); // the microphone is off from here
  if (!problem && !game.steps.some((x) => x.type === 'tool_call')) {
    problem = new AgentError('reply', 'Gemini answered, but didn\'t start the game. Try again, or choose another model.');
  }
  if (signal.aborted) breathe('');

  // Nothing has been played yet (a refused key, for example): say why on the screen, eyes open.
  if (problem && problem.kind !== 'stopped' && !game.steps.some((s) => s.type === 'tool_call')) {
    ac.abort();
    voice.stop();
    game = null;
    show('ready');
    showProblem(`${problem.message} (${model})`);
    return;
  }

  const checked = game.tools.rounds().filter((r) => r.result);
  // Gemini's goodbye is one of Monika's recorded lines.
  const goodbye = goodbyeLine(answer, checked.map((r) => r.result));
  if (!signal.aborted) {
    voice.queue(hideBoard, signal);
    voice.say([problem ? LINES.lost : goodbye], signal);
    await voice.say([LINES.rest], signal);
    $('caption').textContent = '';
    if (!signal.aborted) setState('One quiet minute');
    await wait(QUIET_SEC * 1000, signal);
    if (!signal.aborted) {
      bell.ring();
      await wait(4500, signal);
      await voice.say([LINES.open], signal);
    }
  }
  hideBoard();
  finish({ goodbye, problem, checked });
}

function stop() {
  if (!game) return;
  game.ac.abort();
  voice.stop();
}

const PATTERN_NAMES = { krama: 'Krama', jata: 'Jata', ghana: 'Ghana' };
const cap = (s) => s[0].toUpperCase() + s.slice(1);

function countItem(name, said, real) {
  const li = document.createElement('li');
  const b = document.createElement('b');
  b.textContent = real;
  li.append(`${name} `, b);
  if (said !== real) {
    li.className = 'off';
    li.append(said == null ? ' · not answered' : ` · you said ${said}`);
  }
  return li;
}

function roundCard(r) {
  const card = document.createElement('article');
  card.className = 'q-round';
  card.innerHTML = '<header><h2></h2><span></span></header><p class="q-said"></p><ul class="q-counts"></ul>';
  card.querySelector('h2').textContent = `Round ${r.id.slice(1)}${r.result.allCorrect ? ': all correct' : r.result.nearly ? ': so close' : ''}`;
  card.querySelector('header span').textContent = `${r.total} words · ${r.patterns.map((p) => PATTERN_NAMES[p]).join(' + ')}`;
  card.querySelector('.q-said').textContent = r.parts.map((p) => p.map((g) => g.join(' ')).join(', ')).join(' … ');
  card.querySelector('ul').append(...r.words.map((w) => countItem(cap(w), r.result.said[w], r.counts[w])), countItem('Total', r.result.saidTotal, r.total));
  return card;
}

function finish({ goodbye, problem, checked }) {
  $('doneTitle').textContent = checked.length ? 'Well listened.' : 'Until next time.';
  $('doneLede').textContent = !problem ? goodbye : problem.kind === 'stopped' ? 'You stopped the game.' : problem.message;
  $('results').replaceChildren(...checked.map(roundCard));
  last = game;
  game = null;
  show('done');
}
let last = null; // the finished game, for "Copy the log"

/* ---------- Gemini's steps ---------- */

const argText = (v) => {
  if (Array.isArray(v)) return v.map((x) => (x && typeof x === 'object' ? `${x.word} ${x.count}` : x)).join(', ');
  return typeof v === 'object' ? JSON.stringify(v) : String(v);
};

const NOISE_NOTES = { none: 'No background noise.', some: 'Some background noise.', strong: 'Strong background noise.' };

function resultText(s) {
  if (s.error) return s.error;
  const r = s.result;
  if (s.voiceSec) return `Voice reply, ${s.voiceSec} seconds. ${NOISE_NOTES[s.noise] ?? ''}`.trim();
  if (r.typed_reply) return `Typed reply: “${r.typed_reply}”`;
  if (r.round_id) return `Round ${r.round}, playing for ${r.seconds} seconds. The counts stay hidden.${r.told_player ? ` You heard: “${r.told_player}”` : ''}`;
  if (r.counts) return `${r.all_correct ? 'All correct.' : 'Not all correct.'} Real counts: ${r.counts.map((c) => `${c.word} ${c.real}`).join(', ')}, total ${r.total.real}.`;
  return JSON.stringify(r);
}

const LABELS = { request: 'You', thought: 'Thought', tool_call: 'Tool call', tool_result: 'Tool result', nudge: 'Reminder', answer: 'Answer', stopped: 'Ended' };

function addStep(s) {
  if (s.type === 'query') waitForGemini(true);
  if (s.type === 'reply' || s.type === 'stopped') waitForGemini(false);
  if (s.type === 'reply') return;
  game?.steps.push(s);
  const li = document.createElement('li');
  li.className = s.type + (s.error ? ' error' : '');
  if (s.type === 'query') {
    li.textContent = `Query ${s.query} to Gemini · full history, ${s.messages} message${s.messages === 1 ? '' : 's'}`;
  } else {
    const label = document.createElement('b');
    label.textContent = LABELS[s.type];
    const body = document.createElement('span');
    if (s.type === 'tool_call') {
      const code = document.createElement('code');
      code.textContent = s.name;
      const args = document.createElement('span');
      args.className = 'args';
      args.textContent = Object.entries(s.args).map(([k, v]) => `${k}: ${argText(v)}`).join(' · ');
      body.append(code, ' ', args);
    } else body.textContent = s.type === 'tool_result' ? resultText(s) : s.text;
    li.append(label, body);
  }
  $('stepList').append(li);
  $('stepList').scrollTop = $('stepList').scrollHeight; // it scrolls only while the game is on
  const queries = game?.steps.filter((x) => x.type === 'query').length ?? 0;
  const calls = game?.steps.filter((x) => x.type === 'tool_call').length ?? 0;
  $('stepsNote').textContent = `${queries} ${queries === 1 ? 'query' : 'queries'} and ${calls} tool ${calls === 1 ? 'call' : 'calls'} with ${game?.model}. Your voice is never in the log.`;
}

async function copyLog() {
  const version = globalThis.chrome?.runtime?.getManifest?.().version;
  const button = $('copyLog');
  try {
    await navigator.clipboard.writeText(logText(last.steps, { model: last.model, version, date: last.startedAt }));
    button.textContent = 'Copied';
  } catch {
    button.textContent = 'Couldn\'t copy';
  }
  setTimeout(() => { button.textContent = 'Copy the log'; }, 2000);
}

/* ---------- setting up ---------- */

function setAnswerBy(v) {
  answerBy = v === 'type' ? 'type' : 'voice';
  for (const b of $('answer').children) {
    b.setAttribute('aria-checked', String(b.dataset.v === answerBy));
    b.tabIndex = b.dataset.v === answerBy ? 0 : -1;
  }
  $('privacyNote').textContent = answerBy === 'voice'
    ? 'Your short spoken replies go to Google\'s Gemini with your own key. On a free key, Google may use them to improve its products. Shhanti records only after the beep and never saves the recordings.'
    : 'What you type goes to Google\'s Gemini with your own key, and the microphone stays off. You\'ll need to open your eyes to type.';
  renderSummary();
}

function setMode(id, { focus = false } = {}) {
  mode = Object.hasOwn(MODES, id ?? '') ? id : 'easy';
  for (const b of $('modes').children) {
    const on = b.dataset.id === mode;
    b.setAttribute('aria-checked', String(on));
    b.tabIndex = on ? 0 : -1;
    if (on && focus) b.focus();
  }
  renderSummary();
}

async function init() {
  choices = await getQuizChoices();
  const ids = Object.keys(MODES);
  $('modes').append(...ids.map((id) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'goal';
    b.dataset.id = id;
    b.setAttribute('role', 'radio');
    b.innerHTML = '<strong></strong><span></span><span></span>';
    [MODES[id].title, `${ROUNDS} rounds, ${MODES[id].words} words`, PACE_NOTES[MODES[id].pace]].forEach((t, i) => { b.children[i].textContent = t; });
    b.addEventListener('click', () => setMode(id));
    return b;
  }));
  $('modes').addEventListener('keydown', (e) => {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (!step) return;
    e.preventDefault();
    setMode(ids[(ids.indexOf(mode) + step + ids.length) % ids.length], { focus: true });
  });
  setMode(choices.mode);
  setAnswerBy(choices.answerBy);
  $('answer').addEventListener('click', (e) => { if (e.target.dataset.v) setAnswerBy(e.target.dataset.v); });
  $('answer').addEventListener('keydown', (e) => {
    if (!e.key.startsWith('Arrow')) return;
    e.preventDefault();
    setAnswerBy(answerBy === 'voice' ? 'type' : 'voice');
    $('answer').querySelector('[aria-checked="true"]').focus();
  });
  new KeyForm($('keyForm'), { label: 'Paste it once. It stays in this browser.', onChange: refreshKey }); // eslint-disable-line no-new
  // The top menu: back to the meditation check-in (room.html), or to its Settings.
  $('modePick').addEventListener('click', async (e) => {
    const to = e.target.dataset.mode;
    if (!to || to === 'quiz') return;
    await saveSettings({ mode: to });
    location.href = 'room.html';
  });
  $('settingsOpen').addEventListener('click', () => { location.href = 'room.html#settings'; });
  $('start').addEventListener('click', start);
  $('stop').addEventListener('click', stop);
  $('again').addEventListener('click', () => show('ready'));
  $('copyLog').addEventListener('click', copyLog);
  $('toggleSteps').addEventListener('click', () => {
    const open = document.body.classList.toggle('steps-open');
    $('toggleSteps').setAttribute('aria-expanded', String(open));
    $('toggleSteps').textContent = open ? 'Hide Gemini\'s steps' : 'Show Gemini\'s steps';
    $('steps').hidden = !open;
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') stop(); });
  window.addEventListener('pagehide', () => { stop(); recorder.close(); });
  await Promise.all([refreshKey(), voice.load()]);
  // Until every quiz line has a recording of Monika (dev/make-voice.mjs), Chrome's own voice speaks.
  $('voiceNote').hidden = voice.recorded;
  $('voiceNote').textContent = voice.name
    ? `Monika's quiz lines aren't recorded yet, so ${voice.name} speaks for now.`
    : 'Monika\'s quiz lines aren\'t recorded yet, and this browser has no English voice of its own. You\'ll see the lines on the screen, but you won\'t hear them.';
}

init();
