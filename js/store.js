// Settings and session history in chrome.storage.local (localStorage when opened outside the extension).
const hasChromeStorage = typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local;

async function get(key, fallback) {
  if (hasChromeStorage) {
    const r = await chrome.storage.local.get(key);
    return r[key] ?? fallback;
  }
  try {
    // "tapause" is the app's original name, kept here so saved settings and history carry over.
    const v = localStorage.getItem(`tapause:${key}`);
    return v ? JSON.parse(v) : fallback;
  } catch {
    return fallback;
  }
}

async function set(key, value) {
  if (hasChromeStorage) return chrome.storage.local.set({ [key]: value });
  try {
    localStorage.setItem(`tapause:${key}`, JSON.stringify(value));
  } catch {
    /* storage unavailable: settings last for this page only */
  }
}

export const DEFAULT_SETTINGS = {
  rate: 0.85, captions: true, soundsPanel: true, goal: 'calm',
  length: 10, // Foundation length
  flowLength: 20,
  level: null, // the level chosen last; null = Flow once it's unlocked, Foundation before
  certName: '', // optional name printed on certificates
  tourSeen: 0, // the welcome tour version last seen (see tour.js)
  fullscreen: 'ask', // 'ask': offer full screen when a session starts; 'never': don't offer
  // Background sound per level: Foundation keeps it off or very soft; Flow defaults to rain.
  bg: { foundation: { source: 'off', volume: 0.35 }, flow: { source: 'rain', volume: 0.55 }, timer: { source: 'off', volume: 0.4 } },
  pauses: 1, // pause length: 0.75 shorter, 1 normal, 1.5 longer
  soundMentions: 'balanced', // how often everyday sounds are mentioned: often | balanced | rarely
  mode: 'guided', // 'guided' sessions or the silent 'timer'
  timer: { length: 10, interval: 0, listen: true },
  // Gentle reminders during the workday (service-worker.js). Off until the user turns them on.
  workBells: { on: false, every: 90, from: 9, to: 18, weekdays: true, sound: true },
  // The Settings choices the user has made (1.5.1): every setting must be chosen before the first
  // session, so the values above are only placeholders until then. { rate: true, pauses: true, … }
  chosen: {},
};

// Settings that are no longer used; dropped the next time settings are saved.
// The YouTube background (removed in 1.2.0); 'live': the Live AI conversation's language, voice and
// daily limit (the conversation was removed: Live AI now only classifies sounds).
// 'safety', 'safetyAsked': the optional safety questions, removed in 1.5.1. 'voiceURI', 'voiceV': the
// voice choice (Monika is the only voice since 1.5.1). 'pathAsked', 'path', 'compare': the Free / Live AI
// choice and comparing sound models during sessions (1.5.1: AI models are tested only on the Validate AI
// models page, validate.html, and sessions stay entirely on this computer).
const RETIRED_SETTINGS = ['youtubeUrl', 'youtubeMode', 'live', 'safety', 'safetyAsked', 'voiceURI', 'voiceV', 'pathAsked', 'path', 'compare'];
// Their marks in settings.chosen.
const RETIRED_CHOICES = ['path', 'key', 'compare', 'cmpA', 'cmpB', 'cmpMax', 'cmpKeep'];
const dropRetired = (saved) => {
  for (const k of RETIRED_SETTINGS) delete saved[k];
  if (saved.chosen && RETIRED_CHOICES.some((k) => k in saved.chosen)) {
    saved.chosen = { ...saved.chosen };
    for (const k of RETIRED_CHOICES) delete saved.chosen[k];
  }
  return saved;
};
const hasRetired = (saved) => RETIRED_SETTINGS.some((k) => k in saved) || RETIRED_CHOICES.some((k) => k in (saved.chosen ?? {}));

export async function getSettings() {
  const saved = dropRetired({ ...(await get('settings', {})) });
  return { ...DEFAULT_SETTINGS, ...saved };
}

// "My file" (a background sound from the laptop, removed in 1.2.0) kept the file in this browser's
// IndexedDB, under the app's original name. Deleting the database frees that space; it's harmless
// when there is none.
export function forgetBackgroundFile() {
  try {
    indexedDB.deleteDatabase('tapause');
  } catch {
    /* IndexedDB unavailable */
  }
}

// Saves run one after another, so two quick changes (e.g. two settings clicked in a row) can't
// read the same old settings and overwrite each other.
let saving = Promise.resolve();
export function saveSettings(patch) {
  const run = saving.then(async () => {
    const next = { ...(await getSettings()), ...patch };
    await set('settings', next);
    return next;
  });
  saving = run.catch(() => {});
  return run;
}

export async function getHistory() {
  return get('history', []);
}

// History writes run one after another too, so two quick changes can't overwrite each other.
let writingHistory = Promise.resolve();
function changeHistory(change) {
  const run = writingHistory.then(async () => {
    const history = await getHistory();
    if (change(history) !== false) await set('history', history.slice(-1000));
  });
  writingHistory = run.catch(() => {});
  return run;
}

export function addSession(record) {
  return changeHistory((history) => { history.push(record); });
}

export function updateSession(id, patch) {
  return changeHistory((history) => {
    const i = history.findIndex((h) => h.id === id);
    if (i < 0) return false;
    history[i] = { ...history[i], ...patch };
    return true;
  });
}

// Changes one session record in place: change(record) gets the latest copy.
export function changeSession(id, change) {
  return changeHistory((history) => {
    const rec = history.find((h) => h.id === id);
    if (!rec) return false;
    change(rec);
    return true;
  });
}

// While a session runs, the workday bells stay quiet (service-worker.js reads this). 0 clears it.
export async function setSessionUntil(ms) {
  await set('sessionUntil', ms);
}

// Local calendar date (YYYY-MM-DD): the day a session counts for is the day it started.
export function localDate(d = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

// Certificates: { foundation: {date}, flow: {date} }. Never removed once awarded.
export async function getCertificates() {
  return get('certificates', {});
}

export async function awardCertificate(level, date) {
  const certs = await getCertificates();
  if (!certs[level]) {
    certs[level] = { date };
    await set('certificates', certs);
  }
  return certs;
}

// Developer test switch only: pretend `days` days have passed (moves every session back in time).
export async function shiftHistory(days) {
  const history = await getHistory();
  const move = (date) => {
    const [y, m, d] = date.split('-').map(Number);
    return localDate(new Date(y, m - 1, d - days));
  };
  await set('history', history.map((h) => ({ ...h, date: h.date ? move(h.date) : h.date })));
}

// Developer test switch only: forget all sessions and certificates.
export async function resetProgress() {
  await set('history', []);
  await set('certificates', {});
}

// Validate AI models runs (validate.html, the fixed clips in benchmark/): the last few, oldest first.
export const getBenchRuns = () => get('benchRuns', []);
export const setBenchRuns = (runs) => set('benchRuns', runs);

// Word Weave (quiz.html): the model, the way of answering and the mode chosen last. No scores or
// voice clips are ever saved.
export const getQuizChoices = () => get('quiz', {});
export const setQuizChoices = (choices) => set('quiz', choices);

/* ---------- The user's own Gemini API key (for Word Weave, quiz.html, and Validate AI models, validate.html) ---------- */
// The key is kept on its own, never inside settings, so it can't travel with them. It's sent only to
// Google's Gemini API (live.js, sound-compare.js, quiz-agent.js). Stored as { key, ok, audioModels, message, checkedAt }.
export const getLiveKey = () => get('liveKey', null);
export const setLiveKey = (record) => set('liveKey', record);
export async function removeLiveKey() {
  if (hasChromeStorage) return chrome.storage.local.remove('liveKey');
  try {
    localStorage.removeItem('tapause:liveKey');
  } catch {
    /* storage unavailable */
  }
  return undefined;
}

// Data left by removed features: retired settings, the Live AI conversation's cached voice list and
// daily minutes, and the sound clips kept while comparing models during sessions (IndexedDB).
export async function forgetRetiredData() {
  try {
    indexedDB.deleteDatabase('shhanti-clips');
  } catch {
    /* IndexedDB unavailable */
  }
  // Saved settings still holding retired values (above all the old safety answers) are rewritten
  // without them, in the settings queue so no save in progress puts them back.
  const clean = saving.then(async () => {
    const saved = await get('settings', null);
    if (!saved || !hasRetired(saved)) return;
    await set('settings', dropRetired(saved));
  });
  saving = clean.catch(() => {});
  await clean;
  const keys = ['liveVoices', 'liveUsage'];
  if (hasChromeStorage) return chrome.storage.local.remove(keys);
  try {
    for (const k of keys) localStorage.removeItem(`tapause:${k}`);
  } catch {
    /* storage unavailable */
  }
  return undefined;
}
