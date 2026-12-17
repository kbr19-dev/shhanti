// Plays a session plan: speech, pauses, breath cues and flexible rests that stretch so the
// session ends on time whatever the voice's real speaking speed.
// Noise lines from the room are "interjections": they wait for the current sentence to finish
// and their time comes out of the rests. An alarm (urgent) cuts in at once; an interruption or a
// loud, sudden sound (cut) fades the sentence out, is said, and the sentence is then said again.
import { sleep, abortError } from './clock.js';
import { estimateSpeechSec, splitSentences, SENTENCE_GAP_SEC } from './library.js';

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const STALE_MS = 15000; // a noise line that couldn't be said within this is dropped
const CUT_FADE_MS = 250; // a sentence cut by a sound fades out over this long

export class Player {
  constructor({ voice, orb, bell, ui, speed = 1, pauseScale = 1 }) {
    this.voice = voice;
    this.orb = orb;
    this.bell = bell;
    this.ui = ui;
    this.speed = speed; // developer fast-forward: shortens silences, not real speech
    this.pauseScale = pauseScale; // the listener's pause setting: sentence gaps and fixed pauses
    this.ratio = 1; // measured speech time / estimate
    this.reminderIdx = 0;
    this.t0 = 0;
    this.targetMs = 0;
    this.queue = []; // interjections waiting to be said
    this.cutByUrgent = false;
    this.cutByNoise = false;
    this.sentence = null; // the script sentence being said: {cut} (cut once already: not again)
    this.current = null; // the interjection being said
    this.holding = false; // stopping: say nothing more (see finishUrgent)
    this.wake = null;
    this.phase = 'idle'; // opening | practice | closing | done
  }

  now() { return performance.now(); }
  ms(sec) { return (sec * 1000) / this.speed; }
  gapMs() { return this.ms(SENTENCE_GAP_SEC * this.pauseScale); } // the breath between sentences
  get running() { return this.phase !== 'idle' && this.phase !== 'done' && !this.signal?.aborted; }

  // The built-in voice knows each clip's exact length; other voices use the estimate.
  estimateMs(text) {
    return (this.voice.durationSec?.(text) ?? estimateSpeechSec(text, this.voice.rate)) * 1000;
  }

  speechMs(text) {
    const base = this.estimateMs(text);
    return this.voice.available ? base * this.ratio : base / this.speed;
  }

  estMs(item) {
    switch (item.type) {
      case 'say': return this.speechMs(item.text);
      case 'pause': return this.ms(item.sec * this.pauseScale);
      case 'rest':
      case 'soundcheck': return this.ms(item.sec);
      case 'breathe': return this.ms((item.inSec + item.outSec) * item.count);
      default: return 0;
    }
  }

  get elapsedMs() { return this.t0 ? this.now() - this.t0 : 0; }

  async run(plan) {
    this.ac = new AbortController();
    this.signal = this.ac.signal;
    this.plan = plan;
    this.t0 = this.now();
    this.targetMs = this.ms(plan.targetSec);
    try {
      this.phase = 'opening';
      for (const it of plan.opening) await this.play(it);
      this.phase = 'practice';
      await this.playPractice(plan.practice);
      this.phase = 'closing';
      for (const it of plan.closing) await this.play(it);
      return { elapsedMs: this.elapsedMs };
    } finally {
      this.phase = 'done';
      for (const item of this.queue.splice(0)) item.resolve(false);
    }
  }

  stop() {
    this.ac?.abort();
    this.voice.cancel();
    this.orb.stop();
  }

  check() {
    if (this.signal.aborted) throw abortError();
  }

  /* ---------- interjections (noise lines) ---------- */
  // keep: never dropped for being late (interruption lines say why "I need to go" appeared).
  // cut: may cut the script sentence being said (faded out), which is then said again. A noise
  // line, a breath cue or a sentence that was already cut once is never cut.
  interject(text, { urgent = false, keep = false, cut = false } = {}) {
    let item = null;
    const done = new Promise((resolve) => {
      if (!this.running) return resolve(false);
      item = { text, urgent, keep, cut, resolve, queuedAt: this.now() };
      if (urgent) {
        this.queue.unshift(item);
        if (this.voice.active > 0) {
          this.cutByUrgent = true;
          this.voice.cancel();
        }
      } else if (cut) {
        const i = this.queue.findIndex((q) => !q.urgent); // first after any alarm lines
        this.queue.splice(i < 0 ? this.queue.length : i, 0, item);
        if (this.sentence && !this.sentence.cut && this.voice.active > 0) {
          this.sentence.cut = true;
          this.cutByNoise = true;
          this.voice.cancel({ fadeMs: CUT_FADE_MS });
        }
      } else {
        this.queue.push(item);
      }
      if (this.wake && (this.wakeMode === 'all' || urgent)) this.wake();
    });
    if (item) item.done = done;
    return done;
  }

  // The session is about to stop (e.g. an alarm kept sounding): let the urgent warning being said
  // finish first ("…Please check that you're safe."), so the stop line doesn't cut it off. Nothing
  // else is said meanwhile, and a breath follows. Gives up after maxMs. The caller then calls stop().
  async finishUrgent(maxMs = 12000) {
    const item = this.current?.urgent ? this.current : this.queue.find((q) => q.urgent);
    if (!item || !this.running) return false;
    this.holding = true;
    let timer;
    await Promise.race([item.done, new Promise((r) => { timer = setTimeout(r, maxMs); })]);
    clearTimeout(timer);
    await new Promise((r) => setTimeout(r, this.gapMs()));
    return true;
  }

  // Holds the session still until stop() ends it.
  hold() {
    return new Promise((_, reject) => {
      if (this.signal.aborted) return reject(abortError());
      this.signal.addEventListener('abort', () => reject(abortError()), { once: true });
    });
  }

  playable(mode) {
    return this.queue.length > 0 && (mode === 'all' || this.queue[0].urgent);
  }

  // Say queued interjections now. mode 'all' plays any; 'urgent' only urgent ones (e.g. during paced breathing).
  async drain(mode = 'all') {
    let played = false;
    while (this.playable(mode)) {
      // A breath after the last sentence first, unless it's urgent (an alarm cuts straight in).
      if (!this.queue[0].urgent) await this.breathAfterVoice();
      if (!this.playable(mode)) break;
      const item = this.queue.shift();
      if (!item.urgent && !item.keep && this.now() - item.queuedAt > STALE_MS) {
        item.resolve(false);
        continue;
      }
      this.cutByUrgent = false;
      this.current = item;
      try {
        await this.say(item.text, { interjection: true });
      } finally {
        this.current = null;
        item.resolve(!this.signal.aborted);
      }
      played = true;
      if (this.holding) await this.hold(); // the session is stopping: say nothing more
    }
    return played;
  }

  // Sleep that wakes early when an interjection arrives, says it, then sleeps the remainder.
  // Waits until the voice has been quiet for a sentence gap.
  async breathAfterVoice() {
    const left = this.gapMs() - (this.now() - this.voice.lastEnd);
    if (left > 1) await this.nap(left, 'urgent');
  }

  async wait(ms, mode = 'all') {
    const end = this.now() + ms;
    for (;;) {
      await this.drain(mode);
      const left = end - this.now();
      if (left <= 1) return;
      await this.nap(left, mode);
    }
  }

  async nap(ms, mode) {
    const child = new AbortController();
    const onMain = () => child.abort();
    this.signal.addEventListener('abort', onMain, { once: true });
    this.wake = () => child.abort();
    this.wakeMode = mode;
    try {
      await sleep(ms, child.signal);
    } catch (err) {
      if (this.signal.aborted) throw err; // the session itself stopped; otherwise we were woken
    } finally {
      this.wake = null;
      this.signal.removeEventListener('abort', onMain);
    }
  }

  /* ---------- script ---------- */
  // When practice must end so the closing finishes at the chosen length.
  practiceEnd() {
    const closing = this.plan.closing.reduce((a, it) => a + this.estMs(it), 0);
    return this.t0 + this.targetMs - closing;
  }

  async playPractice(items) {
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      if (it.type !== 'rest') {
        await this.play(it);
        continue;
      }
      // Share the remaining time among the rests still to come, after the speech still to come.
      let fixed = 0;
      let flex = 0;
      for (let j = i; j < items.length; j++) {
        if (items[j].type === 'rest') flex += this.ms(items[j].sec);
        else fixed += this.estMs(items[j]);
      }
      const scale = clamp((this.practiceEnd() - this.now() - fixed) / flex, 0.35, 4);
      await this.rest(this.ms(it.sec) * scale);
    }
    const left = this.practiceEnd() - this.now();
    if (left > 1000 / this.speed) await this.rest(left);
  }

  // A long silence is split by a short reminder so beginners aren't left alone too long.
  async rest(ms) {
    this.ui.resting(true);
    const maxMs = this.ms(this.plan.maxSilence);
    const reminders = this.plan.reminders;
    if (ms > maxMs * 1.15 && reminders.length) {
      const k = Math.ceil(ms / maxMs);
      const remMs = this.speechMs(reminders[0]);
      const end = this.now() + ms;
      for (let s = 0; s < k; s++) {
        if (s > 0) {
          await this.say(reminders[this.reminderIdx++ % reminders.length]);
          this.ui.resting(true);
        }
        const segEnd = s === k - 1 ? end : this.now() + Math.max(0, (end - this.now() - (k - 1 - s) * remMs) / (k - s));
        await this.wait(segEnd - this.now());
      }
    } else {
      await this.wait(ms);
    }
  }

  async say(text, { interjection = false } = {}) {
    this.check();
    this.ui.caption(text, interjection ? 'noise' : '');
    // Speak sentence by sentence, with a calm breath between them: noise lines can slot in
    // between sentences, and some Chrome voices cut off utterances longer than ~15 s.
    const sentences = splitSentences(text);
    const t = this.now();
    let measurable = true;
    const wasCut = new Set(); // sentences already cut once
    for (let i = 0; i < sentences.length; i++) {
      // A breath before each sentence after the first; an alarm line can still cut in. The first
      // sentence also waits if the voice has only just stopped (e.g. a noise line said in a pause).
      if (i > 0) await this.nap(this.gapMs(), 'urgent');
      else if (!interjection) await this.breathAfterVoice();
      if (!interjection && this.queue.length && (await this.drain('all'))) {
        measurable = false;
        this.ui.caption(text);
        await this.breathAfterVoice(); // and a breath before the script carries on
      }
      const t1 = this.now();
      if (!interjection) this.sentence = { cut: wasCut.has(i) };
      let spoken;
      try {
        spoken = await this.voice.speak(sentences[i], this.signal);
      } finally {
        this.sentence = null;
      }
      this.check();
      if (this.cutByNoise) {
        // A sound cut in: say its line (after a breath), then this sentence again, from the start.
        this.cutByNoise = false;
        measurable = false;
        wasCut.add(i);
        await this.drain('all');
        this.ui.caption(text);
        i -= 1;
        continue;
      }
      if (this.cutByUrgent) {
        // An alarm line cut in: an interrupted noise line is dropped; a script sentence is said again.
        measurable = false;
        if (interjection) return;
        await this.drain('urgent');
        this.ui.caption(text);
        i -= 1;
        continue;
      }
      if (!spoken) {
        // No working voice: keep the caption up for as long as it would have taken to say.
        measurable = false;
        await this.wait(this.estimateMs(sentences[i]) / this.speed - (this.now() - t1), 'urgent');
      }
    }
    if (measurable && this.voice.available) {
      const lo = this.speed > 1 ? 0.5 / this.speed : 0.5;
      this.ratio = clamp(0.7 * this.ratio + 0.3 * ((this.now() - t) / this.estimateMs(text)), lo, 2.5);
    }
  }

  async play(it) {
    this.check();
    switch (it.type) {
      case 'say':
        return this.say(it.text);
      case 'pause':
        if (it.sec >= 6) this.ui.resting(true);
        return this.wait(this.ms(it.sec * this.pauseScale));
      case 'rest':
        return this.rest(this.ms(it.sec));
      case 'orb':
        return this.orb.setMode(it.mode);
      case 'focus':
        return this.ui.focus(it.text);
      case 'bell':
        return this.bell.ring(it.volume); // the timer's interval bells are softer
      case 'breathe':
        return this.breathe(it);
      case 'soundcheck':
        return this.soundCheck(it.sec);
      default:
        return undefined;
    }
  }

  // The sound check at the start: listen for a while, naming each new sound as it's heard
  // (the room decides what to say through ui.soundCheck, and shows a countdown), then let the
  // last name finish. sec is session time; ms is how long it takes on screen.
  async soundCheck(sec) {
    const ms = this.ms(sec);
    this.ui.soundCheck?.(true, { sec, ms });
    try {
      await this.wait(ms);
    } finally {
      if (!this.signal.aborted) this.ui.soundCheck?.(false); // may queue "It's quiet around you…"
    }
    await this.drain('all');
  }

  // Paced breaths aren't interrupted by ordinary noise lines; those are said after an out-breath.
  async breathe({ inSec, outSec, count, say }) {
    for (let c = 0; c < count; c++) {
      const first = c === 0;
      this.orb.breatheIn(this.ms(inSec), inSec);
      this.ui.caption(first ? 'Breathe in…' : 'In…');
      if (say) this.voice.speak(first ? 'Breathe in…' : 'In…', this.signal);
      await this.wait(this.ms(inSec), 'urgent');
      this.orb.breatheOut(this.ms(outSec), outSec);
      this.ui.caption(first ? '…and out.' : 'Out…');
      if (say) this.voice.speak(first ? 'and out…' : 'Out…', this.signal);
      await this.wait(this.ms(outSec), 'urgent');
      if (await this.drain('all')) await this.breathAfterVoice(); // a waiting line, then a breath
    }
    this.orb.endPaced();
  }
}
