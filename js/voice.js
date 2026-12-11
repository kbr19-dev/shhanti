// The tutor's voice. By default it is one of Shhanti's own voices: every sentence was recorded once
// (made with ElevenLabs, see dev/make-voice.mjs) and ships in voice/<name>/, so it sounds the same
// on every computer and works offline. Chrome's text-to-speech is the fallback: for a sentence without a
// clip, when the clips are missing, or when the user picks a voice from this computer.
import { estimateSpeechSec, splitSentences, SENTENCE_GAP_SEC } from './library.js';

// Indian English voices come first when the computer has one: Windows (English (India) speech
// pack), Mac (Spoken Content → English (India)) and Microsoft Edge's natural online voices.
const PREFERRED = [
  'Microsoft Neerja', 'Microsoft Prabhat', 'Isha', 'Rishi', 'Veena', 'Microsoft Heera', 'Microsoft Ravi',
  'Samantha', 'Karen', 'Moira', 'Tessa', 'Serena', 'Daniel', 'Kate',
  'Microsoft Aria', 'Microsoft Jenny', 'Microsoft Libby', 'Microsoft Sonia', 'Microsoft Hazel', 'Microsoft Zira',
  'Google UK English Female', 'Google US English',
];

// What "Hear this voice" says.
export const PREVIEW_LINE = 'Welcome to Shhanti. Let\'s take a few quiet minutes, just for you.';

export const BUILTIN_URI = 'shhanti-builtin'; // + ':<folder>' for each of Shhanti's own voices
// The clips were made at the tutor's natural calm pace, which the Speed slider's default stands for.
const CLIP_BASE_RATE = 0.85;

const synth = typeof window !== 'undefined' && 'speechSynthesis' in window ? window.speechSynthesis : null;

export const isIndianVoice = (v) => !v.builtin && (/^en[-_]IN$/i.test(v.lang) || /\bIndia\b/i.test(v.name));
// The newer, more lifelike voices say so in their names.
const isNatural = (v) => /\b(Natural|Neural|Premium|Enhanced)\b/i.test(v.name);

// Shhanti's own voices, listed in voice/index.json, the default one first. Empty when there are none.
export async function loadBuiltinVoices() {
  const root = new URL('../voice/', import.meta.url);
  let index;
  try {
    const res = await fetch(new URL('index.json', root));
    index = res.ok ? await res.json() : {};
  } catch {
    return [];
  }
  const voices = await Promise.all((index.voices || []).map(async (entry) => {
    try {
      const base = new URL(`${entry.folder}/`, root);
      const res = await fetch(new URL('clips.json', base));
      if (!res.ok) return null;
      const manifest = await res.json();
      const clips = new Map(Object.entries(manifest.clips || {}).filter(([, c]) => Array.isArray(c) && c[0]));
      if (!clips.size) return null;
      return {
        name: entry.name, voiceURI: `${BUILTIN_URI}:${entry.folder}`, lang: 'en-IN', localService: true,
        builtin: true, isDefault: Boolean(entry.default), clips, base, gapSec: manifest.gapSec ?? SENTENCE_GAP_SEC,
      };
    } catch {
      return null;
    }
  }));
  return voices.filter(Boolean).sort((a, b) => Number(b.isDefault) - Number(a.isDefault));
}

// The English voices on this computer (Chrome's text-to-speech).
export async function getEnglishVoices() {
  if (!synth) return [];
  let voices = synth.getVoices();
  if (!voices.length) {
    await new Promise((resolve) => {
      const t = setTimeout(resolve, 2000);
      synth.addEventListener('voiceschanged', () => { clearTimeout(t); resolve(); }, { once: true });
    });
    voices = synth.getVoices();
  }
  return voices
    .filter((v) => /^en([-_]|$)/i.test(v.lang))
    .sort((a, b) => Number(isIndianVoice(b)) - Number(isIndianVoice(a))
      || Number(b.localService) - Number(a.localService)
      || Number(isNatural(b)) - Number(isNatural(a))
      || a.name.localeCompare(b.name));
}

function rank(v) {
  const i = PREFERRED.findIndex((p) => v.name.startsWith(p));
  return i < 0 ? PREFERRED.length : i;
}

// Shhanti's own default voice when it's there. Otherwise an on-device voice so nothing leaves the laptop;
// among those, an Indian English voice, then a natural-sounding one; else any English voice.
export function pickDefaultVoice(voices) {
  const builtin = voices.find((v) => v.builtin && v.isDefault) || voices.find((v) => v.builtin);
  if (builtin) return builtin;
  const local = voices.filter((v) => v.localService);
  const pool = local.length ? local : voices;
  const score = (v) => [isIndianVoice(v) ? 0 : 1, isNatural(v) ? 0 : 1, rank(v)];
  return [...pool].sort((a, b) => {
    const [x, y] = [score(a), score(b)];
    return x[0] - y[0] || x[1] - y[1] || x[2] - y[2];
  })[0] || null;
}

export function voiceLabel(v) {
  if (v.builtin) return v.name;
  return `${v.name}${v.localService ? '' : ' (online)'}`;
}

export class Voice {
  constructor() {
    this.voice = null;
    this.fallback = null; // a voice on this computer, for a sentence the built-in voice has no clip for
    this.rate = 0.85;
    this.failures = 0;
    this.onTrouble = null; // called once the voice stops responding
    this._utterance = null; // keeps a reference so Chrome doesn't drop onend
    this.active = 0; // utterances or clips in progress
    this.lastEnd = 0;
    this.stopClips = new Set(); // stops each clip that is playing (breath cues can overlap a line)
    this.cancels = 0; // bumped by cancel(), so a multi-sentence line stops between sentences
  }

  // True while the tutor is talking and for a moment after (room echo).
  get speakingNow() {
    return this.active > 0 || performance.now() - this.lastEnd < 1500;
  }

  get builtin() {
    return Boolean(this.voice?.builtin);
  }

  get available() {
    if (!this.voice || this.failures >= 3) return false;
    return this.builtin || Boolean(synth);
  }

  get clipRate() {
    return Math.min(1.25, Math.max(0.75, this.rate / CLIP_BASE_RATE));
  }

  // Exact speaking time of a line in the built-in voice (clips and the breaths between them), or
  // null when some sentence has no clip and the estimate must do.
  durationSec(text) {
    if (!this.builtin) return null;
    const parts = splitSentences(text);
    let sec = 0;
    for (const s of parts) {
      const clip = this.voice.clips.get(s);
      if (!clip) return null;
      sec += clip[1] / this.clipRate;
    }
    return sec + Math.max(0, parts.length - 1) * this.voice.gapSec;
  }

  // Resolves true if the voice actually spoke, false if the caller should fall back to captions.
  speak(text, signal) {
    if (!this.available || signal?.aborted) return Promise.resolve(false);
    if (this.builtin) return this.speakBuiltin(text, signal);
    return this.speakSynth(text, signal, this.voice);
  }

  // The built-in voice, sentence by sentence (the player already passes one sentence at a time;
  // the stop lines arrive whole). A sentence without a clip uses the fallback voice.
  async speakBuiltin(text, signal) {
    const run = this.cancels;
    const parts = splitSentences(text);
    let ok = true;
    for (let i = 0; i < parts.length; i++) {
      if (i > 0) await new Promise((r) => setTimeout(r, this.voice.gapSec * 1000));
      if (signal?.aborted || run !== this.cancels) return false;
      const clip = this.voice.clips.get(parts[i]);
      if (clip) ok = (await this.playClip(clip, signal)) && ok;
      else if (this.fallback && synth) ok = (await this.speakSynth(parts[i], signal, this.fallback)) && ok;
      else ok = false;
    }
    return ok;
  }

  playClip([file, sec], signal) {
    return new Promise((resolve) => {
      const audio = new Audio(new URL(file, this.voice.base).href);
      audio.preservesPitch = true;
      audio.playbackRate = this.clipRate;
      let started = false;
      let settled = false;
      this.active += 1;
      const finish = (ok) => {
        if (settled) return;
        settled = true;
        this.active = Math.max(0, this.active - 1);
        this.lastEnd = performance.now();
        clearTimeout(guard);
        signal?.removeEventListener('abort', onAbort);
        this.stopClips.delete(stop);
        audio.pause();
        if (ok) this.failures = 0;
        resolve(ok);
      };
      // A cut fades the clip out quickly instead of stopping it dead.
      let fading = false;
      const stop = (fadeMs = 0) => {
        if (!fadeMs || settled) return finish(started);
        if (fading) return undefined;
        fading = true;
        const v0 = audio.volume;
        const t0 = performance.now();
        const step = () => {
          if (settled) return;
          const k = 1 - (performance.now() - t0) / fadeMs;
          if (k <= 0) finish(started);
          else {
            audio.volume = v0 * k;
            setTimeout(step, 20);
          }
        };
        step();
        return undefined;
      };
      const onAbort = () => finish(started);
      const fail = () => {
        this.failures += 1;
        if (this.failures >= 3 && this.onTrouble) this.onTrouble();
        finish(false);
      };
      audio.onplaying = () => { started = true; };
      audio.onended = () => finish(true);
      audio.onerror = fail;
      // A clip that never ends (a stuck audio device) mustn't hold up the session.
      const guard = setTimeout(() => finish(started), (sec / this.clipRate) * 2000 + 4000);
      signal?.addEventListener('abort', onAbort, { once: true });
      this.stopClips.add(stop);
      audio.play().catch(fail);
    });
  }

  // Chrome's text-to-speech.
  speakSynth(text, signal, voice) {
    return new Promise((resolve) => {
      if (!synth || signal?.aborted) return resolve(false);
      const u = new SpeechSynthesisUtterance(text);
      u.voice = voice;
      u.lang = voice.lang;
      u.rate = this.rate;
      u.pitch = 1;
      u.volume = 1;
      this._utterance = u;

      let started = false;
      let settled = false;
      this.active += 1;
      const est = estimateSpeechSec(text, this.rate) * 1000;
      const finish = (ok) => {
        if (settled) return;
        settled = true;
        this.active = Math.max(0, this.active - 1);
        this.lastEnd = performance.now();
        clearTimeout(startTimer);
        clearTimeout(endTimer);
        signal?.removeEventListener('abort', onAbort);
        if (ok) this.failures = 0;
        resolve(ok);
      };
      const onAbort = () => { synth.cancel(); finish(false); };
      const fail = () => {
        this.failures += 1;
        if (this.failures >= 3 && this.onTrouble) this.onTrouble();
        synth.cancel();
        finish(false);
      };

      u.onstart = () => { started = true; };
      u.onend = () => finish(true);
      u.onerror = (e) => {
        if (e.error === 'interrupted' || e.error === 'canceled') return finish(started);
        if (started) return finish(true);
        fail();
      };
      // Some voices never fire onstart; only treat silence as a failure if nothing is speaking.
      const startTimer = setTimeout(() => {
        if (started) return;
        if (synth.speaking) started = true;
        else fail();
      }, 5000);
      const endTimer = setTimeout(() => { synth.cancel(); finish(started); }, est * 3 + 6000);

      signal?.addEventListener('abort', onAbort, { once: true });
      synth.resume();
      synth.speak(u);
    });
  }

  // "Hear this voice": a line spoken the way a session speaks it, with a breath between sentences.
  async preview(text) {
    this.cancel();
    const ac = new AbortController();
    this.previewAc = ac;
    const parts = splitSentences(text);
    for (let i = 0; i < parts.length && !ac.signal.aborted; i++) {
      if (i > 0) await new Promise((r) => setTimeout(r, SENTENCE_GAP_SEC * 1000));
      if (!ac.signal.aborted) await this.speak(parts[i], ac.signal);
    }
  }

  // fadeMs: fade the built-in voice out over this long (a sound cutting in) instead of stopping at once.
  cancel({ fadeMs = 0 } = {}) {
    this.previewAc?.abort();
    this.cancels += 1;
    [...this.stopClips].forEach((stop) => stop(fadeMs));
    if (synth) synth.cancel();
  }
}
