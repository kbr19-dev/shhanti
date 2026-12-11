// Makes Shhanti's built-in voices with ElevenLabs: every sentence the tutor can say becomes a short
// audio clip in voice/<name>/, listed in voice/<name>/clips.json, and the voice is added to
// voice/index.json. The extension then sounds the same on every computer, offline, with nothing to
// install. Chrome's own voices are only a fallback.
//
// Usage:
//   node dev/make-voice.mjs --sample <voiceId>[,<voiceId>...] [--out <dir>]
//       The same few lines in each voice, as one MP3 per voice, to choose between them.
//   node dev/make-voice.mjs --voice <voiceId> --name <Name> [--default] [--dry-run]
//       All sentences → voice/<name>/*.ogg + clips.json; <Name> is what the voice picker shows, and
//       --default makes it the voice new users get. Re-running only sends sentences that are new or
//       changed: each clip is named by a fingerprint of what was sent, so a clip already in
//       voice/<name>/ is kept. The ElevenLabs MP3s are also cached in ../shhanti-voice-cache.
//   --redo "<text>"   make the sentences containing this text again (e.g. a mispronounced word)
//   --model, --speed, --stability, --similarity, --style   ElevenLabs settings (defaults below)
//   --fake [--fake-speed 20]   stand-in tones instead of ElevenLabs, to test the app without
//                              spending credits (never ship these)
//
// The API key: set ELEVENLABS_API_KEY (in a Claude Code cloud session, the network proxy adds it).
// Needs curl and ffmpeg (with libopus) on the PATH.
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { collectSentences } from './voice-lines.mjs';
import { splitSentences, estimateSpeechSec } from '../js/library.js';
import { PREVIEW_LINE } from '../js/voice.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const API = 'https://api.elevenlabs.io/v1';
const KEY = process.env.ELEVENLABS_API_KEY || '';

const opt = parseArgs(process.argv.slice(2));
const MODEL = opt.model || 'eleven_multilingual_v2';
// Calm and steady: a little more stability than the default keeps 550 separate clips consistent.
const SETTINGS = {
  stability: num(opt.stability, 0.6),
  similarity_boost: num(opt.similarity, 0.75),
  style: num(opt.style, 0),
  use_speaker_boost: true,
  speed: num(opt.speed, 0.9),
};
const SEED = 7; // same text, same settings → the same take
const CACHE = path.resolve(opt.cache || path.join(ROOT, '..', 'shhanti-voice-cache'));
const VOICES = path.join(ROOT, 'voice');
const BITRATE = '32k'; // Opus, mono: clear speech at about 4 KB a second

// Words to spell differently for the voice only (captions keep the real spelling).
const SAY_AS = [];

// The sample: a welcome, a teaching line and a room-sound line.
const SAMPLE_LINES = [
  PREVIEW_LINE,
  'Now bring your attention to your breathing. You don\'t need to change it. Just notice the air moving in… and moving out.',
  'A dog barking in the distance… let it be part of the background.',
];

function parseArgs(argv) {
  const o = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith('--')) continue;
    const key = a.slice(2);
    const next = argv[i + 1];
    if (next === undefined || next.startsWith('--')) o[key] = true;
    else { o[key] = next; i++; }
  }
  return o;
}
function num(v, d) { const n = Number(v); return v === undefined || Number.isNaN(n) ? d : n; }
const sha = (s) => createHash('sha1').update(s).digest('hex');
const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function exec(cmd, args, { input } = {}) {
  return new Promise((resolve, reject) => {
    const p = spawn(cmd, args, { stdio: ['pipe', 'pipe', 'pipe'] });
    let stdout = '';
    let stderr = '';
    p.stdout.on('data', (d) => { stdout += d; });
    p.stderr.on('data', (d) => { stderr += d; });
    p.on('error', reject);
    p.on('close', (code) => (code === 0 ? resolve(stdout) : reject(new Error(`${cmd} failed (${code}): ${stderr.trim().slice(-400)}`))));
    if (input !== undefined) p.stdin.end(input);
    else p.stdin.end();
  });
}

async function pool(items, size, fn) {
  let next = 0;
  let done = 0;
  const workers = Array.from({ length: Math.min(size, items.length) }, async () => {
    while (next < items.length) {
      const i = next++;
      await fn(items[i], i);
      done++;
      if (items.length > 20 && done % 25 === 0) process.stdout.write(`  ${done}/${items.length}\n`);
    }
  });
  await Promise.all(workers);
}

/* ---------- ElevenLabs ---------- */
async function voiceName(id) {
  if (opt.fake) return 'Stand-in tones (test only)';
  try {
    const out = await exec('curl', ['-sS', '--max-time', '30', '-H', `xi-api-key: ${KEY}`, `${API}/voices/${encodeURIComponent(id)}`]);
    const v = JSON.parse(out);
    return v.name || id;
  } catch {
    return id;
  }
}

// A fingerprint of exactly what is sent to ElevenLabs (respellings included), so changing the
// voice settings, the model or SAY_AS makes the clip again.
function clipKey(voiceId, text) {
  return sha(JSON.stringify({ voiceId, MODEL, SETTINGS, SEED, text: sayAs(text), fake: opt.fake ? num(opt['fake-speed'], 1) : undefined }));
}
const cacheFile = (voiceId, text) => path.join(CACHE, voiceId, `${clipKey(voiceId, text).slice(0, 20)}.mp3`);
// The clip in the extension is named by the same fingerprint, so the extension folder itself
// records what has been made: re-running needs no cache and only pays for new or changed sentences.
const clipName = (voiceId, text) => `${clipKey(voiceId, text).slice(0, 16)}.ogg`;

const sayAs = (text) => SAY_AS.reduce((t, [from, to]) => t.replaceAll(from, to), text);

// One sentence → an MP3 in the cache. Retries when ElevenLabs is busy; stops on any other error.
async function tts(voiceId, text) {
  const file = cacheFile(voiceId, text);
  if (fs.existsSync(file)) return file;
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.part`;
  if (opt.fake) { // a soft tone as long as the sentence would take to say
    const sec = Math.max(0.3, estimateSpeechSec(text) / num(opt['fake-speed'], 1));
    const hz = 180 + (parseInt(sha(text).slice(0, 4), 16) % 160);
    await exec('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', `sine=f=${hz}:d=${sec.toFixed(3)}`, '-af', 'volume=0.3', '-c:a', 'libmp3lame', '-b:a', '64k', '-f', 'mp3', tmp]);
    fs.renameSync(tmp, file);
    return file;
  }
  const body = JSON.stringify({ text: sayAs(text), model_id: MODEL, voice_settings: SETTINGS, seed: SEED });
  for (let attempt = 1; ; attempt++) {
    const code = (await exec('curl', ['-sS', '--max-time', '120', '-X', 'POST',
      `${API}/text-to-speech/${encodeURIComponent(voiceId)}?output_format=mp3_44100_128`,
      '-H', `xi-api-key: ${KEY}`, '-H', 'Content-Type: application/json', '-H', 'Accept: audio/mpeg',
      '--data-binary', '@-', '-o', tmp, '-w', '%{http_code}'], { input: body })).trim();
    if (code === '200') {
      fs.renameSync(tmp, file);
      return file;
    }
    const detail = fs.existsSync(tmp) ? fs.readFileSync(tmp, 'utf8').slice(0, 400) : '';
    fs.rmSync(tmp, { force: true });
    if ((code === '429' || code.startsWith('5')) && attempt < 6) {
      await sleep(1500 * 2 ** attempt);
      continue;
    }
    throw new Error(`ElevenLabs said ${code} for "${text}": ${detail}`);
  }
}

/* ---------- audio ---------- */
// Trims the silence ElevenLabs leaves before and after the words; the player adds its own pauses.
const TRIM = 'silenceremove=start_periods=1:start_threshold=-50dB:start_silence=0.03,'
  + 'areverse,silenceremove=start_periods=1:start_threshold=-50dB:start_silence=0.15,areverse';

async function toOpus(mp3, out) {
  await exec('ffmpeg', ['-v', 'error', '-y', '-i', mp3, '-af', TRIM, '-ac', '1', '-ar', '48000',
    '-c:a', 'libopus', '-b:a', BITRATE, '-vbr', 'on', '-application', 'audio', out]);
}

async function duration(file) {
  const out = await exec('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=nw=1:nk=1', file]);
  return Math.round(Number(out.trim()) * 1000) / 1000;
}

/* ---------- --sample ---------- */
async function samples(ids) {
  const dir = path.resolve(opt.out || path.join(ROOT, '..', 'shhanti-voice-samples'));
  fs.mkdirSync(dir, { recursive: true });
  const tmp = fs.mkdtempSync(path.join(dir, '.work-'));
  const silence = async (sec) => {
    const f = path.join(tmp, `silence-${sec}.wav`);
    if (!fs.existsSync(f)) await exec('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', `anullsrc=r=44100:cl=mono`, '-t', String(sec), '-c:a', 'pcm_s16le', f]);
    return f;
  };
  const sentences = SAMPLE_LINES.map((l) => splitSentences(l));
  const chars = sentences.flat().reduce((a, s) => a + s.length, 0);
  console.log(`Samples: ${ids.length} voices × ${chars} characters (${MODEL}, speed ${SETTINGS.speed}).`);
  const made = [];
  for (const [n, id] of ids.entries()) {
    const name = await voiceName(id);
    const parts = [];
    for (const [li, line] of sentences.entries()) {
      for (const [si, s] of line.entries()) {
        const mp3 = await tts(id, s);
        const wav = path.join(tmp, `${n}-${li}-${si}.wav`);
        await exec('ffmpeg', ['-v', 'error', '-y', '-i', mp3, '-af', TRIM, '-ac', '1', '-ar', '44100', '-c:a', 'pcm_s16le', wav]);
        if (parts.length) parts.push(await silence(si === 0 ? 1.5 : 0.6));
        parts.push(wav);
      }
    }
    const list = path.join(tmp, `${n}.txt`);
    fs.writeFileSync(list, parts.map((p) => `file '${p.replaceAll("'", "'\\''")}'`).join('\n'));
    const out = path.join(dir, `${n + 1}-${slug(name)}.mp3`);
    await exec('ffmpeg', ['-v', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', list, '-c:a', 'libmp3lame', '-b:a', '128k', out]);
    made.push(out);
    console.log(`  ${out}  (${name}, ${id})`);
  }
  fs.rmSync(tmp, { recursive: true, force: true });
  return made;
}

/* ---------- --voice: all clips ---------- */
async function allClips(id) {
  const sentences = [...collectSentences().keys()];
  const label = String(opt.name || '').trim();
  if (!label || opt.name === true) throw new Error('Give the voice a name for the picker: --name Monika');
  const folder = slug(label);
  const OUT = path.join(VOICES, folder);
  if (typeof opt.redo === 'string') {
    const hits = sentences.filter((s) => s.includes(opt.redo));
    hits.forEach((s) => { fs.rmSync(cacheFile(id, s), { force: true }); fs.rmSync(path.join(OUT, clipName(id, s)), { force: true }); });
    console.log(`Making ${hits.length} sentence(s) again: ${hits.map((s) => `"${s}"`).join(', ')}`);
  }
  const made = (s) => fs.existsSync(path.join(OUT, clipName(id, s)));
  const todo = sentences.filter((s) => !made(s) && !fs.existsSync(cacheFile(id, s)));
  const chars = todo.reduce((a, s) => a + s.length, 0);
  const name = await voiceName(id);
  console.log(`${label} → voice/${folder}/: ${name} (${id}), ${MODEL}, speed ${SETTINGS.speed}`);
  console.log(`${sentences.length} sentences; ${todo.length} to send to ElevenLabs (${chars} characters), ${sentences.length - todo.length} already made.`);
  if (opt['dry-run']) return;

  await pool(todo, num(opt.concurrency, 2), (s) => tts(id, s));

  fs.mkdirSync(OUT, { recursive: true });
  const clips = {};
  let total = 0;
  console.log('Encoding clips…');
  await pool(sentences, 4, async (s) => {
    const file = clipName(id, s);
    if (!made(s)) await toOpus(cacheFile(id, s), path.join(OUT, file));
    const sec = await duration(path.join(OUT, file));
    clips[s] = [file, sec];
    total += sec;
  });
  // Keep the order of the sentence list, and drop clips for sentences that no longer exist.
  const ordered = Object.fromEntries(sentences.map((s) => [s, clips[s]]));
  const keep = new Set(Object.values(ordered).map(([f]) => f));
  for (const f of fs.readdirSync(OUT)) if (f.endsWith('.ogg') && !keep.has(f)) fs.rmSync(path.join(OUT, f));
  const manifest = {
    voice: { id, name, model: MODEL, settings: SETTINGS, seed: SEED, made: new Date().toISOString().slice(0, 10) },
    gapSec: 0.6,
    clips: ordered,
  };
  fs.writeFileSync(path.join(OUT, 'clips.json'), `${JSON.stringify(manifest, null, 1)}\n`);

  // voice/index.json: the voices the app offers, in picker order, one of them the default.
  const indexFile = path.join(VOICES, 'index.json');
  const index = fs.existsSync(indexFile) ? JSON.parse(fs.readFileSync(indexFile, 'utf8')) : {};
  const voices = (index.voices || []).filter((v) => v.folder !== folder);
  const isDefault = Boolean(opt.default) || !voices.some((v) => v.default);
  if (isDefault) voices.forEach((v) => { v.default = false; });
  const entry = { folder, name: label, elevenlabs: { id, name }, default: isDefault };
  if (isDefault) voices.unshift(entry);
  else voices.push(entry);
  fs.writeFileSync(indexFile, `${JSON.stringify({ ...index, voices }, null, 1)}\n`);

  const bytes = fs.readdirSync(OUT).reduce((a, f) => a + fs.statSync(path.join(OUT, f)).size, 0);
  console.log(`Done: ${sentences.length} clips, ${(total / 60).toFixed(1)} minutes of speech, ${(bytes / 1e6).toFixed(1)} MB in voice/${folder}/.${isDefault ? ' This is the default voice.' : ''}`);
}

const run = async () => {
  if (!KEY && !opt.fake && !opt['dry-run'] && (opt.sample || opt.voice)) {
    console.error('Set ELEVENLABS_API_KEY to your ElevenLabs API key first (or add --dry-run to only count characters).');
    process.exit(1);
  }
  if (opt.sample) await samples(String(opt.sample).split(',').map((s) => s.trim()).filter(Boolean));
  else if (opt.voice && opt.voice !== true) await allClips(opt.voice);
  else console.log('Usage: node dev/make-voice.mjs --sample <id>[,<id>…]   or   --voice <id> --name <Name> [--default] [--dry-run]');
};
run().catch((e) => { console.error(e.message); process.exit(1); });
