// Background sound (spec, "Background sound"): ambient loops bundled with the extension. The sound
// dips whenever the tutor speaks, fades in at the start and out at the end. Nothing streams from the
// internet. (A YouTube link and a file from the laptop were options until 1.2.0; they were removed
// because music and voices in them were heard by the microphone as sounds in the room.)

export const BUNDLED = [
  { id: 'rain', name: 'Rain', file: 'sounds/rain.ogg' },
  { id: 'ocean', name: 'Ocean waves', file: 'sounds/ocean.ogg' },
  { id: 'brown-noise', name: 'Brown noise', file: 'sounds/brown-noise.ogg' },
  { id: 'singing-bowl', name: 'Singing bowl', file: 'sounds/singing-bowl.ogg' },
];
// Bundled sounds that were removed → the closest one left, for anyone who had chosen them.
// (Forest went in 1.2.0: its birds made the tutor ignore real birds, and showed up as "Bird".)
// A saved YouTube link or laptop file falls back to the level's default instead (see room.js).
export const RETIRED = { forest: 'ocean' };

export const SOURCES = [
  { id: 'off', name: 'Off' },
  ...BUNDLED,
];

export const sourceName = (id) => SOURCES.find((s) => s.id === id)?.name ?? 'Off';
export const isSource = (id) => SOURCES.some((s) => s.id === id);

// Without headphones the microphone hears the background too, so these sounds are ignored while
// it plays (found by playing each bundled sound to the sound model: rain is heard as rain, the ocean
// and brown noise as wind).
export const IGNORE = {
  rain: ['rain'],
  ocean: ['wind'],
  'brown-noise': ['wind'],
  'singing-bowl': ['music nearby', 'bells'],
};
export const IGNORE_TEXT = {
  rain: 'rain',
  ocean: 'wind',
  'brown-noise': 'wind',
  'singing-bowl': 'music and bells',
};

const DUCK = 0.35; // the background drops to 35% while the tutor speaks

// Slider 0–1 → gain, on a curve that feels even to the ear.
export const volumeToGain = (v) => Math.max(0, Math.min(1, v)) ** 2;

/* ---------- the loop player: start(), setGain(g, sec), stop() ---------- */
const bufferCache = new Map();

class BufferLoop {
  constructor(ctx, url) {
    this.ctx = ctx;
    this.url = url;
  }

  async start(dest) {
    let buf = bufferCache.get(this.url);
    if (!buf) {
      const res = await fetch(this.url);
      if (!res.ok) throw new Error(`Could not load ${this.url}`);
      buf = await this.ctx.decodeAudioData(await res.arrayBuffer());
      bufferCache.set(this.url, buf);
    }
    this.gain = this.ctx.createGain();
    this.gain.gain.value = 0;
    this.gain.connect(dest);
    this.src = this.ctx.createBufferSource();
    this.src.buffer = buf;
    this.src.loop = true; // the files are built to loop with no seam
    this.src.connect(this.gain);
    this.src.start();
  }

  setGain(g, sec) {
    if (!this.gain) return;
    const p = this.gain.gain;
    const t = this.ctx.currentTime;
    p.cancelScheduledValues(t);
    p.setValueAtTime(p.value, t);
    p.linearRampToValueAtTime(g, t + Math.max(0.02, sec));
  }

  stop() {
    try { this.src?.stop(); } catch { /* already stopped */ }
    this.src?.disconnect();
    this.gain?.disconnect();
  }
}

/* ---------- the room's background sound ---------- */
export class BackgroundSound {
  // getCtx(): the shared AudioContext (created by a click); notice(text): shows a short message in the room.
  constructor({ getCtx, notice = () => {} }) {
    this.getCtx = getCtx;
    this.notice = notice;
    this.player = null;
    this.level = 0; // gain at full (not ducked)
    this.ducked = false;
    this.muted = false;
    this.source = 'off';
  }

  get active() { return Boolean(this.player); }

  // choice: {source, volume}. Resolves once playing (or failed quietly).
  async start(choice, { fadeSec = 3, voice = null } = {}) {
    await this.stop(0);
    const token = (this.token = (this.token || 0) + 1);
    this.source = choice.source;
    this.level = volumeToGain(choice.volume);
    this.muted = false;
    this.ducked = false;
    if (choice.source === 'off') return false;
    const ctx = this.getCtx();
    try {
      const b = BUNDLED.find((x) => x.id === choice.source);
      if (!b) throw new Error(`Unknown sound ${choice.source}`);
      this.player = new BufferLoop(ctx, new URL(`../${b.file}`, import.meta.url).href);
      await this.player.start(ctx.destination);
    } catch (err) {
      console.info('Background sound', err);
      if (token === this.token) {
        this.player?.stop();
        this.player = null;
        this.notice('The background sound couldn\'t start, so this session continues without it.');
      }
      return false;
    }
    if (token !== this.token) return false;
    this.player.setGain(this.target(), fadeSec);
    if (voice) this.follow(voice);
    return true;
  }

  target() {
    if (this.muted) return 0;
    return this.level * (this.ducked ? DUCK : 1);
  }

  // Dip under the tutor's voice: down quickly, back up gently once the sentence (and its echo) ends.
  follow(voice) {
    clearInterval(this.follower);
    this.follower = setInterval(() => {
      const speaking = voice.speakingNow;
      if (speaking === this.ducked) return;
      this.ducked = speaking;
      this.player?.setGain(this.target(), speaking ? 0.3 : 1.5);
    }, 100);
  }

  setVolume(v) {
    this.level = volumeToGain(v);
    this.player?.setGain(this.target(), 0.2);
  }

  setMuted(on) {
    this.muted = on;
    this.player?.setGain(this.target(), 0.6);
  }

  async stop(fadeSec = 2) {
    clearInterval(this.follower);
    this.token = (this.token || 0) + 1;
    const p = this.player;
    this.player = null;
    if (!p) return;
    if (fadeSec > 0) {
      p.setGain(0, fadeSec);
      await new Promise((r) => setTimeout(r, fadeSec * 1000 + 100));
    }
    p.stop();
  }
}
