// Script library: parses the marker format and builds a session plan.
// Pure module (no browser APIs at import time) so dev/check-scripts.mjs can reuse it.

export const GOAL_ORDER = ['calm', 'focus', 'work-stress', 'restless-mind'];

export async function loadLibrary(level = 'foundation') {
  const res = await fetch(new URL(`../data/${level}.json`, import.meta.url));
  if (!res.ok) throw new Error(`Could not load the ${level} script library`);
  return res.json();
}

// "[pause 8]" → {type:'pause', sec:8}; plain text → {type:'say', text}.
export function parseItem(raw) {
  const s = String(raw).trim();
  const m = /^\[(\w+)\s*([^\]]*)\]$/.exec(s);
  if (!m) return { type: 'say', text: s };
  const [, tag, arg] = m;
  switch (tag) {
    case 'pause':
    case 'rest': {
      const sec = parseFloat(arg);
      if (!(sec >= 0)) throw new Error(`Bad duration in ${s}`);
      return { type: tag, sec };
    }
    case 'orb':
      return { type: 'orb', mode: arg.trim() || 'still' };
    case 'focus':
      return { type: 'focus', text: arg.trim() };
    case 'bell':
      return { type: 'bell' };
    case 'soundcheck': { // "[soundcheck 15]": listen and name the sounds around for 15 s
      const sec = parseFloat(arg);
      if (!(sec > 0)) throw new Error(`Bad duration in ${s}`);
      return { type: 'soundcheck', sec };
    }
    case 'breathe': {
      const parts = arg.trim().split(/\s+/);
      const inSec = parseFloat(parts[0]);
      const outSec = parseFloat(parts[1]);
      const countPart = parts.find((p) => /^x\d+$/.test(p));
      if (!(inSec > 0 && outSec > 0)) throw new Error(`Bad breath timing in ${s}`);
      return { type: 'breathe', inSec, outSec, count: countPart ? parseInt(countPart.slice(1), 10) : 1, say: parts.includes('say') };
    }
    default:
      throw new Error(`Unknown script marker ${s}`);
  }
}

// Rough speaking time for a line at a given TTS rate. The player corrects this
// with the real measured speed once the voice has spoken a few lines.
// The tutor speaks a line one sentence at a time, with a calm breath between sentences
// (after ".", "!", "?" or "…"), the way a teacher pauses rather than reading straight on.
export const SENTENCE_GAP_SEC = 0.6;

export function splitSentences(text) {
  return text.split(/(?<=[.!?…])\s+/).filter(Boolean);
}

export function estimateSpeechSec(text, rate = 0.85) {
  const words = text.split(/\s+/).filter(Boolean).length;
  const stops = (text.match(/[.!?…,;:]/g) || []).length;
  const gaps = Math.max(0, splitSentences(text).length - 1);
  return words / (2.6 * rate) + stops * 0.22 + 0.3 + gaps * SENTENCE_GAP_SEC;
}

// Two spoken lines in a row (or a line and a spoken breathing cue) get the same short breath as
// two sentences within a line, so the guidance never runs straight on, also across sections.
function withBreaths(sections) {
  const out = sections.map(() => []);
  let lastSay = false;
  sections.forEach((items, k) => {
    for (const it of items) {
      const speaks = it.type === 'say' || (it.type === 'breathe' && it.say);
      if (speaks && lastSay) out[k].push({ type: 'pause', sec: SENTENCE_GAP_SEC });
      out[k].push(it);
      lastSay = it.type === 'say';
    }
  });
  return out;
}

export function dayIsReady(lib, day) {
  return Boolean(lib.days?.[String(day)]);
}

// Foundation has course days; Flow has one 'session' part used every day.
// The check-in mood shapes the start: 1-2 = unsettled, 4-5 = settled, 3 or no answer = no change.
export function moodKind(mood) {
  if (!mood) return null;
  return mood <= 2 ? 'unsettled' : mood >= 4 ? 'settled' : null;
}

export function buildSession(lib, { day, goal, length, mood = null }) {
  const d = lib.days ? lib.days[String(day)] : lib.session;
  const g = lib.goals[goal];
  const len = lib.lengths[String(length)];
  if (!d) throw new Error(`Day ${day} is not written yet`);
  if (!g) throw new Error(`Unknown goal ${goal}`);
  if (!len) throw new Error(`Unsupported length ${length}`);

  const parts = []; // practice blocks, each a list of items
  if (d.plan) {
    // A day can list its own named blocks per length (the body scan must reach the toes at every length).
    const names = d.plan[String(length)];
    if (!names) throw new Error(`Day ${day} has no plan for ${length} minutes`);
    for (const name of names) {
      if (!d.blocks[name]) throw new Error(`Day ${day} plan uses unknown block "${name}"`);
      parts.push(d.blocks[name]);
    }
  } else {
    // Otherwise take blocks in order; if a length needs more than written, cycle through
    // them again, skipping the first (introductory) block.
    const n = d.practice.length;
    for (let i = 0; i < len.blocks; i++) {
      const idx = i < n ? i : 1 + ((i - n) % Math.max(1, n - 1));
      parts.push(d.practice[idx]);
    }
  }
  // The goal's own practice lines, spread evenly between blocks (never just before the closing).
  const goalLines = (g.practice || []).slice(0, len.goalLines || 0);
  const after = new Map();
  goalLines.forEach((line, j) => {
    let at = Math.round((parts.length * (j + 1)) / (goalLines.length + 1)) - 1;
    at = Math.min(Math.max(at, 0), parts.length - 2);
    while (after.has(at) && at < parts.length - 2) at++;
    after.set(at, [line, `[rest ${lib.level === 'flow' ? 40 : 25}]`]);
  });
  const blocks = parts.flatMap((part, i) => (after.has(i) ? [...part, ...after.get(i)] : part));
  const moodLines = (lib.moods || {})[moodKind(mood)] || [];

  const info = (lib.course || []).find((c) => c.day === Number(day)) || {};
  const hasDays = Boolean(lib.days);

  const [opening, practice, closing] = withBreaths([
    [...lib.start, ...lib.listen, ...g.opening, ...moodLines, ...d.teaching].map(parseItem), // the sound check first
    blocks.map(parseItem),
    g.closing.map(parseItem),
  ]);

  return {
    targetSec: Number(length) * 60,
    maxSilence: lib.maxSilence || 75,
    reminders: d.reminders || [],
    opening,
    practice,
    closing,
    meta: {
      level: lib.level,
      levelName: lib.levelName,
      day: hasDays ? Number(day) : null,
      dayTitle: hasDays ? info.title || `Day ${day}` : lib.levelName,
      goal,
      goalName: g.name,
      mood: moodKind(mood),
      length: Number(length),
      noiseStyle: d.noiseStyle || 'default', // Day 5 labels sounds "hearing"
    },
  };
}
