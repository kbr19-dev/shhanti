// Cuts short clips of the room when it gets clearly louder, for comparing sound models.
// The trigger is loudness only (never YAMNet), so a sound YAMNet misses still becomes a clip.
// Clips are skipped while Shhanti itself is making sound (the guide's voice, a bell) and shortly
// after, so the models are never asked to identify the app's own audio.
//
// Feed it the microphone's 0.1 s blocks (Listener.onChunk). Pure logic: no audio graph, no timers.

export const CLIP = {
  preSec: 0.5, // sound kept from before the trigger
  postSec: 2.5, // and after it: 3 s in all
  overDb: 10, // "clearly louder": this far above the room's normal level…
  floorDb: -55, // …and at least this loud
  holdBlocks: 2, // for this many 0.1 s blocks in a row (0.2 s)
  gapSec: 5, // at least this long between the starts of two clips
  baselineSec: 10, // the room's normal level: median of the last 10 s
  minBaselineSec: 3, // no clips until this much of the room has been heard
  appTailSec: 0.7, // after Shhanti's own sound stops, wait this long (echo, a bell's ring-out)
  // When Shhanti starts speaking mid-clip (often: the guide reacting to that very sound), the clip
  // ends just before, if it already holds this much of the sound; otherwise it's dropped.
  minPostSec: 1.0,
  cutMarginSec: 0.2,
  maxClips: 20,
  outRate: 16000,
};

const dbOf = (block) => {
  let sum = 0;
  for (let i = 0; i < block.length; i++) sum += block[i] * block[i];
  return 20 * Math.log10(Math.sqrt(sum / block.length) + 1e-9);
};

export class ClipCapture {
  // isAppPlaying(): true while Shhanti's own voice or bell is sounding.
  // onClip({samples, sampleRate, peakDb, baseDb, atSec}): a finished clip, resampled to 16 kHz.
  constructor({ sampleRate, isAppPlaying = () => false, onClip = () => {}, onSkip = () => {}, options = {} }) {
    this.o = { ...CLIP, ...options };
    this.rate = sampleRate;
    this.isAppPlaying = isAppPlaying;
    this.onClip = onClip;
    this.onSkip = onSkip; // (reason) a trigger that didn't become a clip
    const keepSec = this.o.preSec + this.o.postSec + 1;
    this.ring = new Float32Array(Math.ceil(keepSec * sampleRate));
    this.total = 0; // samples fed so far
    this.levels = []; // recent quiet-room block levels, for the baseline
    this.loudRun = 0;
    this.capture = null; // {start, end, peakDb, baseDb} while a clip is being collected
    this.nextAllowed = 0; // sample index before which no new clip starts
    this.appUntil = -1; // sample index until which Shhanti's own sound counts as present
    this.clips = 0;
    this.skipped = { app: 0, gap: 0, max: 0 };
    this.lastDb = null;
  }

  // For the live panel: the room's normal level, the level a clip needs, the level now, and whether
  // Shhanti's own sound is blocking clips right now.
  status() {
    const base = this.baseDb;
    return {
      baseDb: base,
      triggerDb: base == null ? null : Math.max(base + this.o.overDb, this.o.floorDb),
      nowDb: this.lastDb,
      appNow: this.total <= this.appUntil,
      recording: Boolean(this.capture),
      clips: this.clips,
      maxClips: this.o.maxClips,
      skipped: { ...this.skipped },
    };
  }

  get baseDb() {
    const need = Math.round(this.o.minBaselineSec * 10);
    if (this.levels.length < need) return null;
    const s = [...this.levels].sort((a, b) => a - b);
    return s[Math.floor(s.length / 2)];
  }

  feed(block) {
    const n = block.length;
    // Keep the most recent samples in a ring.
    for (let i = 0; i < n; i++) this.ring[(this.total + i) % this.ring.length] = block[i];
    const blockStart = this.total;
    this.total += n;
    const db = dbOf(block);
    this.lastDb = db;

    if (this.isAppPlaying()) this.appUntil = this.total + Math.round(this.o.appTailSec * this.rate);
    const appNow = this.total <= this.appUntil;

    if (this.capture) {
      if (appNow) {
        // Shhanti started speaking or ringing during the clip. Keep the part before it, if it's long
        // enough; otherwise drop the clip, so the models never hear the app.
        const cutAt = blockStart - Math.round(this.o.cutMarginSec * this.rate);
        if (cutAt - this.capture.onset >= this.o.minPostSec * this.rate) {
          this.capture.end = cutAt;
          this.capture.cut = true;
          this.finish();
          return;
        }
        this.capture = null;
        this.skipped.app += 1;
        this.onSkip('app');
      } else {
        this.capture.peakDb = Math.max(this.capture.peakDb, db);
        if (this.total >= this.capture.end) this.finish();
        return;
      }
    }

    const base = this.baseDb;
    const loud = base != null && db > Math.max(base + this.o.overDb, this.o.floorDb);
    // Quiet blocks set the room's normal level; a sound that goes on for over 10 s (a fan switched
    // on) becomes the new normal instead of triggering clip after clip.
    if ((!loud || this.loudRun > 100) && !appNow) {
      this.levels.push(db);
      const max = Math.round(this.o.baselineSec * 10);
      if (this.levels.length > max) this.levels.splice(0, this.levels.length - max);
    }
    this.loudRun = loud ? this.loudRun + 1 : 0;
    if (this.loudRun !== this.o.holdBlocks) return; // fire once, when the hold is first reached

    const onset = blockStart - (this.o.holdBlocks - 1) * n; // start of the first loud block
    const start = onset - Math.round(this.o.preSec * this.rate);
    const why = this.total <= this.appUntil || start <= this.appUntil ? 'app'
      : onset < this.nextAllowed ? 'gap'
        : this.clips >= this.o.maxClips ? 'max' : null;
    if (why) {
      this.skipped[why] += 1;
      this.onSkip(why);
      return;
    }
    this.capture = { start: Math.max(0, start), onset, end: onset + Math.round(this.o.postSec * this.rate), peakDb: db, baseDb: base, cut: false };
    this.nextAllowed = onset + Math.round(this.o.gapSec * this.rate);
  }

  finish() {
    const { start, end, peakDb, baseDb, cut } = this.capture;
    this.capture = null;
    const len = end - start;
    const raw = new Float32Array(len);
    for (let i = 0; i < len; i++) raw[i] = this.ring[(start + i) % this.ring.length];
    this.clips += 1;
    this.onClip({
      samples: resample(raw, this.rate, this.o.outRate),
      sampleRate: this.o.outRate,
      peakDb: Math.round(peakDb),
      baseDb: Math.round(baseDb),
      atSec: start / this.rate, // seconds since capture began
      cut, // ended early because Shhanti started speaking
    });
  }
}

// Downsample by averaging each output sample's span of input (a simple low-pass, enough for speech
// and room sounds at 16 kHz).
export function resample(input, from, to) {
  if (from === to) return input;
  const ratio = from / to;
  const out = new Float32Array(Math.floor(input.length / ratio));
  for (let i = 0; i < out.length; i++) {
    const a = Math.floor(i * ratio);
    const b = Math.min(input.length, Math.max(a + 1, Math.floor((i + 1) * ratio)));
    let s = 0;
    for (let j = a; j < b; j++) s += input[j];
    out[i] = s / (b - a);
  }
  return out;
}

// 16-bit mono PCM WAV.
export function toWav(samples, sampleRate) {
  const buf = new ArrayBuffer(44 + samples.length * 2);
  const v = new DataView(buf);
  const str = (o, s) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  str(0, 'RIFF');
  v.setUint32(4, 36 + samples.length * 2, true);
  str(8, 'WAVE');
  str(12, 'fmt ');
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true); // PCM
  v.setUint16(22, 1, true); // mono
  v.setUint32(24, sampleRate, true);
  v.setUint32(28, sampleRate * 2, true);
  v.setUint16(32, 2, true);
  v.setUint16(34, 16, true);
  str(36, 'data');
  v.setUint32(40, samples.length * 2, true);
  for (let i = 0; i < samples.length; i++) {
    const x = Math.max(-1, Math.min(1, samples[i]));
    v.setInt16(44 + i * 2, x < 0 ? x * 0x8000 : x * 0x7fff, true);
  }
  return new Uint8Array(buf);
}

export function toBase64(bytes) {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}
