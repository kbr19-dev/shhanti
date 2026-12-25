// Every sentence the tutor can ever say, exactly as the player speaks it (one sentence at a time,
// split after ".", "!", "?" or "…"). dev/make-voice.mjs turns each one into an audio clip.
// Usage: node dev/voice-lines.mjs            → counts
//        node dev/voice-lines.mjs --list     → every sentence, one per line
import { readFileSync } from 'node:fs';
import { buildSession, splitSentences, GOAL_ORDER } from '../js/library.js';
import { SOUNDS } from '../js/sounds.js';
import { PREVIEW_LINE } from '../js/voice.js';
import { QUIZ_CLIPS } from '../js/quiz-lines.js';

const load = (name) => JSON.parse(readFileSync(new URL(`../data/${name}.json`, import.meta.url), 'utf8'));

// The breathing cues the player says during [breathe … say] (js/player.js).
export const BREATH_CUES = ['Breathe in…', 'In…', 'and out…', 'Out…'];

// Returns Map sentence → where it was first found (for the log), in a stable order.
export function collectSentences() {
  const found = new Map();
  const add = (text, where) => {
    for (const s of splitSentences(String(text).trim())) if (!found.has(s)) found.set(s, where);
  };

  // Session scripts: every day × goal × length × mood (none, unsettled, settled).
  for (const level of ['foundation', 'flow']) {
    const lib = load(level);
    const days = lib.days ? Object.keys(lib.days) : [null];
    for (const day of days) for (const goal of GOAL_ORDER) for (const length of Object.keys(lib.lengths)) for (const mood of [null, 1, 5]) {
      const plan = buildSession(lib, { day, goal, length, mood });
      for (const part of ['opening', 'practice', 'closing']) {
        for (const it of plan[part]) {
          if (it.type === 'say') add(it.text, `${level} ${part}`);
          if (it.type === 'breathe' && it.say) BREATH_CUES.forEach((c) => add(c, 'breath cue'));
        }
      }
      for (const r of plan.reminders) add(r, `${level} reminder`);
    }
  }

  // Room sounds (js/embrace.js compose): "<sound>… <tail>", with {it} → it / them.
  const lines = load('noise-lines');
  const groupOf = new Map([...SOUNDS.values()].map((s) => [s.name, s.group]));
  for (const [name, s] of Object.entries(lines.sounds)) {
    const group = groupOf.get(name);
    const it = (t) => t.replaceAll('{it}', s.plural ? 'them' : 'it');
    if (lines.tails?.[group]?.length) {
      add(`${s.say}…`, 'sound (Foundation)');
      lines.tails[group].forEach((t) => add(it(t), 'sound tail (Foundation)'));
    }
    if (lines.labelTails?.length) {
      add(`${s.say}…`, 'sound (Foundation Day 5)');
      lines.labelTails.forEach((t) => add(it(t), 'sound tail (Day 5)'));
    }
    if (lines.shortTails?.[group]?.length) {
      add(`${s.short}…`, 'sound (Flow)');
      lines.shortTails[group].forEach((t) => add(it(t), 'sound tail (Flow)'));
      // The same sound back during its cooldown (js/embrace.js composeAgain): "Barking again… let it be."
      if (lines.again) add(lines.again.replace('{short}', s.againShort ?? s.short).replace('{tail}', it(lines.shortTails[group][0])), 'sound again');
    }
  }
  for (const info of Object.values(lines.interruptions)) {
    for (const key of ['first', 'again', 'stop']) if (info[key]) add(info[key], 'interruption');
  }
  // Lines for sounds the guide will speak about once their clips exist ('pending' in noise-lines.json).
  for (const s of Object.values(lines.pending?.sounds ?? {})) {
    const it = (t) => t.replaceAll('{it}', s.plural ? 'them' : 'it');
    add(`${s.say}…`, 'pending sound');
    (lines.tails?.[s.group] ?? []).forEach((t) => add(it(t), 'pending sound'));
    add(`${s.short}…`, 'pending sound');
    const short = lines.shortTails?.[s.group]?.[0];
    if (lines.again && short) add(lines.again.replace('{short}', s.againShort ?? s.short).replace('{tail}', it(short)), 'pending sound');
  }
  const crying = lines.pending?.crying;
  if (crying) for (const key of ['name', 'first', 'again']) if (crying[key]) add(key === 'name' ? `${crying.name}…` : crying[key], 'pending crying');
  // The sound check at the start (js/embrace.js checkName): each sound's name, then "quiet" if none.
  for (const s of Object.values(lines.sounds)) add(`${s.say}…`, 'sound check');
  for (const info of Object.values(lines.interruptions)) if (info.name) add(`${info.name}…`, 'sound check');
  if (lines.soundCheck?.quiet) add(lines.soundCheck.quiet, 'sound check');
  add(lines.tooNoisy, 'too noisy');
  add(PREVIEW_LINE, 'voice preview');
  // Word Weave (quiz.html): its lines, the ten words and the numbers.
  for (const line of QUIZ_CLIPS) add(line, 'word weave');
  return found;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const all = collectSentences();
  if (process.argv.includes('--list')) {
    for (const [s, where] of all) console.log(`${where.padEnd(26)} ${s}`);
  } else {
    const chars = [...all.keys()].reduce((a, s) => a + s.length, 0);
    const bySource = {};
    for (const where of all.values()) bySource[where] = (bySource[where] || 0) + 1;
    console.log({ sentences: all.size, characters: chars, bySource });
  }
}
