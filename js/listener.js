// Microphone capture for sound recognition. Audio is analysed in memory and never recorded or sent.
import { loadClassifier, classify } from './classifier.js';

const WINDOW_SEC = 1.0; // YAMNet looks at ~0.96 s of sound
const HOP_SEC = 0.5; // classify twice a second, on overlapping windows
const BLOCK_SEC = 0.1; // level meter updates ten times a second

export class MicError extends Error {
  constructor(kind, cause) {
    super(kind);
    this.kind = kind; // 'denied' | 'no-device' | 'busy' | 'unsupported' | 'model' | 'other'
    this.cause = cause;
  }
}

export async function micPermission() {
  try {
    const p = await navigator.permissions.query({ name: 'microphone' });
    return p;
  } catch {
    return null;
  }
}

export class Listener {
  constructor() {
    this.running = false;
    this.onLevel = () => {}; // (dbfs) ten times a second
    this.onFrame = () => {}; // ([{name, score}], now) twice a second
    this.levels = []; // recent dBFS values for the room baseline
  }

  async start() {
    if (this.running) return;
    if (!navigator.mediaDevices?.getUserMedia) throw new MicError('unsupported');

    // Load the model in parallel with the permission prompt.
    const modelPromise = loadClassifier();
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          // The browser's own clean-up would remove the very sounds Shhanti needs to hear.
          noiseSuppression: false,
          echoCancellation: false,
          autoGainControl: false,
          channelCount: 1,
        },
      });
    } catch (err) {
      modelPromise.catch(() => {});
      const kind = err.name === 'NotAllowedError' || err.name === 'SecurityError' ? 'denied'
        : err.name === 'NotFoundError' || err.name === 'OverconstrainedError' ? 'no-device'
          : err.name === 'NotReadableError' || err.name === 'AbortError' ? 'busy' : 'other';
      throw new MicError(kind, err);
    }

    try {
      this.classifier = await modelPromise;
    } catch (err) {
      this.stopTracks();
      throw new MicError('model', err);
    }

    const AC = window.AudioContext || window.webkitAudioContext;
    this.ctx = new AC();
    await this.ctx.resume();
    await this.ctx.audioWorklet.addModule(new URL('./tap-worklet.js', import.meta.url));
    const sr = this.ctx.sampleRate;
    this.sampleRate = sr;
    const block = Math.round(sr * BLOCK_SEC);
    const windowLen = Math.round(sr * WINDOW_SEC);
    const blocksPerHop = Math.round(HOP_SEC / BLOCK_SEC);
    this.ring = new Float32Array(windowLen);
    this.filled = 0;
    let blocks = 0;

    this.source = this.ctx.createMediaStreamSource(this.stream);
    this.tap = new AudioWorkletNode(this.ctx, 'shhanti-tap', { processorOptions: { size: block }, numberOfOutputs: 1 });
    this.sink = this.ctx.createGain();
    this.sink.gain.value = 0; // keeps the graph running without playing the mic back
    this.source.connect(this.tap).connect(this.sink).connect(this.ctx.destination);

    this.tap.port.onmessage = (e) => {
      const chunk = e.data;
      // Slide the 1-second window along.
      this.ring.copyWithin(0, chunk.length);
      this.ring.set(chunk, this.ring.length - chunk.length);
      this.filled = Math.min(this.ring.length, this.filled + chunk.length);

      let sum = 0;
      for (let i = 0; i < chunk.length; i++) sum += chunk[i] * chunk[i];
      const db = 20 * Math.log10(Math.sqrt(sum / chunk.length) + 1e-9);
      this.levels.push(db);
      if (this.levels.length > 600) this.levels.shift();
      this.onLevel(db);

      blocks += 1;
      if (blocks % blocksPerHop === 0 && this.filled === this.ring.length && !this.busy) {
        this.busy = true;
        try {
          this.onFrame(classify(this.classifier, this.ring, sr), performance.now());
        } catch (err) {
          console.warn('Sound classification failed', err);
        } finally {
          this.busy = false;
        }
      }
    };
    this.running = true;
  }

  // Median level over the last `sec` seconds: the room's normal noise floor.
  baselineDb(sec = 10) {
    const recent = this.levels.slice(-Math.round(sec / BLOCK_SEC)).sort((a, b) => a - b);
    return recent.length ? recent[Math.floor(recent.length / 2)] : null;
  }

  stopTracks() {
    this.stream?.getTracks().forEach((t) => t.stop());
    this.stream = null;
  }

  stop() {
    this.running = false;
    try {
      this.source?.disconnect();
      this.tap?.disconnect();
      if (this.tap) this.tap.port.onmessage = null;
    } catch {
      /* already disconnected */
    }
    this.ctx?.close().catch(() => {});
    this.ctx = null;
    this.stopTracks();
    this.levels = [];
  }
}
