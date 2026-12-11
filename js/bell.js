// A singing-bowl bell synthesised with Web Audio, so no sound file is needed.
export class Bell {
  constructor() {
    this.ctx = null;
    this.onRing = null;
  }

  // Must be called from a click, because browsers only start audio after a user gesture.
  unlock() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!this.ctx && AC) this.ctx = new AC();
    this.ctx?.resume?.();
  }

  ring(volume = 0.45) {
    const ctx = this.ctx;
    if (!ctx) return;
    this.onRing?.();
    const t = ctx.currentTime + 0.03;
    const master = ctx.createGain();
    master.gain.value = volume;
    const comp = ctx.createDynamicsCompressor();
    master.connect(comp);
    comp.connect(ctx.destination);

    const f0 = 216;
    // [frequency ratio, amplitude, decay seconds]; the near-unison pair gives the bowl its slow "wah".
    const partials = [[1, 0.9, 10], [1.0045, 0.45, 9], [2.71, 0.32, 6], [5.15, 0.14, 3.5], [8.43, 0.06, 2]];
    for (const [ratio, amp, decay] of partials) {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = f0 * ratio;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(amp, t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t + decay);
      osc.connect(g);
      g.connect(master);
      osc.start(t);
      osc.stop(t + decay + 0.1);
    }

    // A soft mallet tap at the start.
    const len = Math.floor(ctx.sampleRate * 0.03);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1600;
    const ng = ctx.createGain();
    ng.gain.value = 0.06;
    src.connect(bp);
    bp.connect(ng);
    ng.connect(master);
    src.start(t);
  }
}
