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
  voiceURI: null, rate: 0.85, captions: true, soundsPanel: true, goal: 'calm',
  voiceV: 0, // 1 once Shhanti's own voice has been made the default (it replaces an earlier choice once)
  length: 10, // Foundation length
  flowLength: 20,
  level: null, // the level chosen last; null = Flow once it's unlocked, Foundation before
  certName: '', // optional name printed on certificates
  tourSeen: 0, // the welcome tour version last seen (see tour.js)
  fullscreen: 'ask', // 'ask': offer full screen when a session starts; 'never': don't offer
  // Background sound per level: Foundation keeps it off or very soft; Flow defaults to rain.
  bg: { foundation: { source: 'off', volume: 0.35 }, flow: { source: 'rain', volume: 0.55 } },
};

// Settings that are no longer used; dropped the next time settings are saved.
const RETIRED_SETTINGS = ['youtubeUrl', 'youtubeMode']; // the YouTube background, removed in 1.2.0

export async function getSettings() {
  const saved = { ...(await get('settings', {})) };
  for (const k of RETIRED_SETTINGS) delete saved[k];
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

export async function saveSettings(patch) {
  const next = { ...(await getSettings()), ...patch };
  await set('settings', next);
  return next;
}

export async function getHistory() {
  return get('history', []);
}

export async function addSession(record) {
  const history = await getHistory();
  history.push(record);
  await set('history', history.slice(-1000));
}

export async function updateSession(id, patch) {
  const history = await getHistory();
  const i = history.findIndex((h) => h.id === id);
  if (i >= 0) {
    history[i] = { ...history[i], ...patch };
    await set('history', history);
  }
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
