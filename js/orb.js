// The breathing orb. "still" and "natural" loop on their own; paced breaths are driven by the player.
const EASE = 'cubic-bezier(.45,0,.55,1)';
const MODES = {
  still: { hi: 1.0, lo: 0.93, inSec: 6, outSec: 6 },
  natural: { hi: 1.08, lo: 0.86, inSec: 4, outSec: 5 },
};

export class Orb {
  constructor(el, wordEl, countEl) {
    this.el = el;
    this.wordEl = wordEl;
    this.countEl = countEl;
    this.mode = 'still';
    this.showCount = true; // Flow shows "in"/"out" without numbers
    this.loopTimer = null;
    this.countTimer = null;
    this.reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    this.stage = el.closest('.stage'); // breath glow on the halo, and the breath ring
    this.ring = this.stage?.querySelector('.breath-ring');
  }

  // ring: also send a faint ring outward on the in-breath (guided and natural breathing, not "still").
  scale(s, sec, ring = false) {
    const amp = this.reduced ? 0.4 : 1;
    const v = 1 + (s - 1) * amp;
    this.el.style.transition = `transform ${sec}s ${EASE}`;
    this.el.style.transform = `scale(${v})`;
    if (!this.stage) return;
    const up = s >= 1;
    this.stage.style.setProperty('--breath-sec', `${sec}s`);
    this.stage.classList.toggle('inhale', up);
    this.stage.classList.toggle('exhale', !up);
    if (up && ring && this.ring && !this.reduced) {
      this.ring.classList.remove('go');
      void this.ring.offsetWidth; // restart the animation
      this.ring.classList.add('go');
    }
  }

  // Modes: "still", "natural", or "paced IN OUT" (keeps a counted rhythm going, e.g. "paced 4 6").
  setMode(mode = 'still') {
    const [name, a, b] = String(mode).trim().split(/\s+/);
    this.stopLoop();
    this.label('', '');
    if (name === 'paced') {
      this.mode = mode;
      const inSec = Number(a) || 4;
      const outSec = Number(b) || 6;
      const step = (up) => {
        if (up) this.phase('in', 1.16, inSec * 1000, inSec);
        else this.phase('out', 0.8, outSec * 1000, outSec);
        this.loopTimer = setTimeout(() => step(!up), (up ? inSec : outSec) * 1000);
      };
      step(true);
      return;
    }
    this.mode = MODES[name] ? name : 'still';
    const m = MODES[this.mode];
    const step = (up) => {
      this.scale(up ? m.hi : m.lo, up ? m.inSec : m.outSec, this.mode === 'natural');
      this.loopTimer = setTimeout(() => step(!up), (up ? m.inSec : m.outSec) * 1000);
    };
    step(true);
  }

  stopLoop() {
    clearTimeout(this.loopTimer);
    clearInterval(this.countTimer);
    this.loopTimer = null;
    this.countTimer = null;
  }

  // Paced breath phase: ms is real time on screen, beats is the count shown (4 for "in 4").
  phase(word, s, ms, beats) {
    clearInterval(this.countTimer);
    this.scale(s, ms / 1000, true);
    let n = 1;
    this.label(word, n);
    const tick = ms / beats;
    this.countTimer = setInterval(() => {
      n += 1;
      if (n > beats) return clearInterval(this.countTimer);
      this.label(word, n);
    }, tick);
  }

  breatheIn(ms, beats) { this.stopLoop(); this.phase('in', 1.16, ms, beats); }
  breatheOut(ms, beats) { this.stopLoop(); this.phase('out', 0.8, ms, beats); }
  endPaced() { this.setMode(this.mode); }

  label(word, count) {
    this.wordEl.textContent = word;
    this.countEl.textContent = this.showCount ? count : '';
  }

  stop() {
    this.stopLoop();
    this.label('', '');
    this.scale(0.93, 2);
    this.stage?.classList.remove('inhale', 'exhale');
  }
}
