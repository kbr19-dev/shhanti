// Records one short spoken reply at a time for Word Weave (quiz.html). It keeps sound only between the
// soft beep and the end of the reply; before that it only measures how loud the room is. The reply stays
// in memory and goes to Google's Gemini with the user's own key. It is never saved to disk. Meditation
// sessions don't use this file (they use listener.js, which never sends anything).
import { toBase64 } from './sound-compare.js';

const BLOCK_SEC = 0.1;
const RATE = 16000; // enough for speech, and small to send

// Decides from the loudness alone when a reply starts and ends.
export class SpeechGate {
  constructor({ floorDb = -60, startSec = 8, endSec = 2, maxSec = 15 } = {}) {
    // Speech stands clearly above the room: 9 dB over its quiet moments, within sensible limits.
    this.threshold = Math.min(-25, Math.max(-50, floorDb + 9));
    Object.assign(this, { startSec, endSec, maxSec });
    this.blocks = 0;
    this.loud = 0; // blocks with speech
    this.run = 0; // loud blocks in a row
    this.quiet = 0; // quiet blocks in a row
    this.started = false;
  }

  // One loudness value every tenth of a second → 'waiting' | 'speaking' | 'done' | 'silent'
  push(db) {
    this.blocks += 1;
    if (db > this.threshold) {
      this.loud += 1;
      this.run += 1;
      this.quiet = 0;
      if (this.run >= 2) this.started = true;
    } else {
      this.run = 0;
      this.quiet += 1;
    }
    const sec = this.blocks * BLOCK_SEC;
    if (!this.started) return sec >= this.startSec ? 'silent' : 'waiting';
    if (this.quiet * BLOCK_SEC < this.endSec - 0.001 && sec < this.maxSec) return 'speaking';
    return this.loud >= 3 ? 'done' : 'silent'; // a click or a knock isn't a reply
  }
}

const middle = (list) => [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)];

// How much noise there is behind a reply, from its loudness values: 'none' | 'some' | 'strong'.
// It compares the voice with the moments between the words. A quiet room is never called noisy.
export function noiseIn(levels, threshold) {
  const voice = levels.filter((db) => db > threshold);
  const between = levels.filter((db) => db <= threshold);
  if (!voice.length) return 'none';
  if (between.length < levels.length * 0.08) return 'strong'; // never quiet, not even after the reply
  const noise = middle(between);
  const gap = middle(voice) - noise;
  if (noise < -50 || gap >= 20) return 'none';
  return gap < 10 ? 'strong' : 'some';
}

// Mono samples → a 16-bit WAV file.
export function encodeWav(samples, rate) {
  const out = new DataView(new ArrayBuffer(44 + samples.length * 2));
  const text = (at, s) => [...s].forEach((c, i) => out.setUint8(at + i, c.charCodeAt(0)));
  text(0, 'RIFF'); out.setUint32(4, 36 + samples.length * 2, true); text(8, 'WAVEfmt ');
  out.setUint32(16, 16, true); out.setUint16(20, 1, true); out.setUint16(22, 1, true);
  out.setUint32(24, rate, true); out.setUint32(28, rate * 2, true); out.setUint16(32, 2, true); out.setUint16(34, 16, true);
  text(36, 'data'); out.setUint32(40, samples.length * 2, true);
  for (let i = 0; i < samples.length; i++) out.setInt16(44 + i * 2, Math.max(-1, Math.min(1, samples[i])) * 32767, true);
  return new Uint8Array(out.buffer);
}

async function resample(samples, from) {
  if (from === RATE) return samples;
  const off = new OfflineAudioContext(1, Math.ceil((samples.length / from) * RATE), RATE);
  const buf = off.createBuffer(1, samples.length, from);
  buf.copyToChannel(samples, 0);
  const src = off.createBufferSource();
  src.buffer = buf;
  src.connect(off.destination);
  src.start();
  return (await off.startRendering()).getChannelData(0);
}

export class ReplyRecorder {
  constructor() {
    this.levels = [];
    this.onBlock = null;
    this.onLevel = () => {}; // (dB) while a reply is being recorded
  }

  // Asks for the microphone. Throws the browser's error when it's refused or missing.
  async open() {
    if (this.stream) return;
    const stream = await navigator.mediaDevices.getUserMedia({
      // For speech the browser's clean-up helps, and it keeps the quiz's own voice out of the reply.
      audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true },
    });
    try {
      this.ctx = new AudioContext();
      await this.ctx.resume();
      await this.ctx.audioWorklet.addModule(new URL('./tap-worklet.js', import.meta.url));
      this.source = this.ctx.createMediaStreamSource(stream);
      this.tap = new AudioWorkletNode(this.ctx, 'shhanti-tap', { processorOptions: { size: Math.round(this.ctx.sampleRate * BLOCK_SEC) } });
      const sink = this.ctx.createGain();
      sink.gain.value = 0; // keeps the graph running without playing the microphone back
      this.source.connect(this.tap).connect(sink).connect(this.ctx.destination);
      this.tap.port.onmessage = (e) => this.block(e.data);
      this.stream = stream;
    } catch (err) {
      stream.getTracks().forEach((t) => t.stop());
      throw err;
    }
  }

  block(samples) {
    let sum = 0;
    for (const x of samples) sum += x * x;
    const db = 20 * Math.log10(Math.sqrt(sum / samples.length) + 1e-9);
    this.levels.push(db);
    if (this.levels.length > 50) this.levels.shift();
    this.onBlock?.(samples, db);
  }

  // How loud the room is in its quieter moments, over the last five seconds.
  floorDb() {
    const s = [...this.levels].sort((a, b) => a - b);
    return s.length ? s[Math.floor(s.length * 0.2)] : -60;
  }

  // Too loud a room to tell a voice from it.
  noisyRoom() {
    return this.floorDb() > -38;
  }

  // Records one reply. → { data (base64 WAV), mimeType, seconds, noise } or null when nothing was said.
  record({ signal, ...limits } = {}) {
    const gate = new SpeechGate({ floorDb: this.floorDb(), ...limits });
    const kept = [];
    const levels = [];
    return new Promise((resolve, reject) => {
      const finish = (heard) => {
        this.onBlock = null;
        signal?.removeEventListener('abort', cancel);
        if (!heard) return resolve(null);
        return this.pack(kept).then((audio) => resolve({ ...audio, noise: noiseIn(levels, gate.threshold) }), reject);
      };
      const cancel = () => finish(false);
      if (signal?.aborted) { resolve(null); return; }
      signal?.addEventListener('abort', cancel, { once: true });
      this.onBlock = (samples, db) => {
        kept.push(samples);
        levels.push(db);
        this.onLevel(db);
        const state = gate.push(db);
        if (state === 'done') finish(true);
        else if (state === 'silent') finish(false);
      };
    });
  }

  async pack(blocks) {
    const all = new Float32Array(blocks.reduce((n, b) => n + b.length, 0));
    let at = 0;
    for (const b of blocks) { all.set(b, at); at += b.length; }
    const samples = await resample(all, this.ctx.sampleRate);
    return { data: toBase64(encodeWav(samples, RATE)), mimeType: 'audio/wav', seconds: Math.round((samples.length / RATE) * 10) / 10 };
  }

  close() {
    this.onBlock = null;
    if (this.tap) this.tap.port.onmessage = null;
    this.stream?.getTracks().forEach((t) => t.stop());
    this.ctx?.close().catch(() => {});
    this.stream = null;
    this.ctx = null;
  }
}
