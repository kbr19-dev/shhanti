// Checks that every session in the library fits its chosen length.
// Usage: node dev/check-scripts.mjs   (estimates assume the default 0.85 voice speed)
// With Shhanti's own voices (voice/index.json), spoken lines use the clips' real lengths: the default
// voice, or another with  node dev/check-scripts.mjs <folder>  (e.g. viraj).
import { readFileSync, existsSync } from 'node:fs';
import { buildSession, estimateSpeechSec, splitSentences, GOAL_ORDER } from '../js/library.js';

const libs = ['foundation', 'flow'].map((l) => JSON.parse(readFileSync(new URL(`../data/${l}.json`, import.meta.url))));
const rate = 0.85;
const indexFile = new URL('../voice/index.json', import.meta.url);
const voices = existsSync(indexFile) ? JSON.parse(readFileSync(indexFile, 'utf8')).voices || [] : [];
const pick = voices.find((v) => v.folder === process.argv[2]) || voices.find((v) => v.default) || voices[0];
const clipsFile = pick && new URL(`../voice/${pick.folder}/clips.json`, import.meta.url);
const voice = clipsFile && existsSync(clipsFile) ? JSON.parse(readFileSync(clipsFile, 'utf8')) : null;
const clips = new Map(Object.entries(voice?.clips || {}));
let missing = 0;
const speechSec = (text) => {
  const parts = splitSentences(text);
  if (clips.size && parts.every((p) => clips.has(p))) return parts.reduce((a, p) => a + clips.get(p)[1], 0) + (parts.length - 1) * (voice.gapSec ?? 0.6);
  if (clips.size) missing++;
  return estimateSpeechSec(text, rate);
};
console.log(clips.size ? `Using the real lengths of ${clips.size} clips (${pick.name}).` : 'No voice clips: using estimated speaking times.');
const est = (it) => (it.type === 'say' ? speechSec(it.text)
  : it.type === 'pause' || it.type === 'rest' || it.type === 'soundcheck' ? it.sec
  : it.type === 'breathe' ? (it.inSec + it.outSec) * it.count : 0);
const sum = (items, pred = () => true) => items.filter(pred).reduce((a, it) => a + est(it), 0);
const fmt = (sec) => { const s = Math.round(sec); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

let problems = 0;
for (const lib of libs) for (const day of lib.days ? Object.keys(lib.days) : [null]) {
  for (const goal of GOAL_ORDER) {
    for (const length of Object.keys(lib.lengths)) {
      // Check with no mood, and with "unsettled" (the longest opening: three extra slow breaths).
      const fit = (mood) => {
        const p = buildSession(lib, { day, goal, length, mood });
        const opening = sum(p.opening);
        const closing = sum(p.closing);
        const speech = sum(p.practice, (it) => it.type !== 'rest');
        const restBase = sum(p.practice, (it) => it.type === 'rest');
        const practice = p.targetSec - opening - closing;
        const restCount = p.practice.filter((it) => it.type === 'rest').length;
        return { opening, closing, practice, scale: (practice - speech) / restBase, avgRest: (practice - speech) / restCount };
      };
      const { opening, closing, practice, scale, avgRest } = fit(null);
      const unsettled = fit(1).scale;
      const ok = [scale, unsettled].every((x) => x >= 0.6 && x <= 3);
      if (!ok) problems++;
      console.log(`${ok ? 'ok ' : 'BAD'} ${day ? `day ${day}` : lib.level.padEnd(5)} ${goal.padEnd(13)} ${length} min | opening ${fmt(opening)} practice ${fmt(practice)} closing ${fmt(closing)} | rests ×${scale.toFixed(2)} (avg ${Math.round(avgRest)} s), unsettled ×${unsettled.toFixed(2)}`);
    }
  }
}
if (missing) console.log(`Note: ${missing} spoken lines have no clip yet (estimated). Run dev/make-voice.mjs again.`);
process.exit(problems ? 1 : 0);
