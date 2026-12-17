// "Embrace" responses: decides what the tutor does about each sound, in the spec's order:
//   confident match (done by the detector) → interrupting sound? → too noisy lately? →
//   responded recently? (the same sound back: one short "again" line) → wait for the sentence to
//   end, or cut in for an interruption or a loud, sudden sound → speak.
// Pure logic: speaking, stopping and the "I need to go" button are callbacks from the room.

const SEC = 1000;
const bare = (name) => name.replace(/^(a|an|the) /, '');

export const RULES = {
  groupCooldownMs: 45 * SEC, // stay silent about a sound group after mentioning it
  lineGapMs: 30 * SEC, // at most one noise line this often (counted from when a line was said)
  episodeGapMs: 10 * SEC, // an interruption heard again within this is the same one (a phone's next ring)
  interruptionsToStop: 3,
  noisyCount: 6, // this many separate sounds…
  noisyWindowMs: 180 * SEC, // …within this window stops the session
  sameSoundMergeMs: 30 * SEC, // repeats of one sound within this count once toward "too noisy"
  loudOverDb: 15, // "loud" means this far above the room's normal level…
  loudFloorDb: -50, // …and at least this loud
  loudForMs: 60 * SEC, // loud for this long stops the session
  loudResetMs: 5 * SEC, // this much quiet resets the loud timer
  exitOfferMs: 60 * SEC, // how long the "I need to go" button stays up
  // These cut in mid-sentence (the sentence is then said again), with interruptions, when the
  // sound model is at least this sure; other sounds wait for the sentence to end.
  cutInSounds: ['a dog barking', 'a horn', 'a bang', 'fireworks', 'thunder', 'construction work', 'a whistle'],
  cutInScore: 0.5,
};

// The silence budget: how often the guide may mention everyday sounds in one session. Interruptions,
// alarms and the sound check are never limited. Flow, with its longer silences, says less; Foundation
// Day 5 (sounds as practice) a little more.
//   often     the original rules: a line at most every 30 s, no limit per session
//   balanced  at most every 45 s, about one line per 2.5 minutes of session
//   rarely    at most every 90 s, about one line per 5 minutes
export function budgetFor(setting = 'balanced', { level = 'foundation', length = 10, style = 'default' } = {}) {
  const base = {
    often: { gap: RULES.lineGapMs, perMin: Infinity },
    balanced: { gap: 45 * SEC, perMin: 1 / 2.5 },
    rarely: { gap: 90 * SEC, perMin: 1 / 5 },
  }[setting] || { gap: 45 * SEC, perMin: 1 / 2.5 };
  let lineGapMs = base.gap;
  let maxLines = Number.isFinite(base.perMin) ? Math.max(1, Math.ceil(length * base.perMin)) : Infinity;
  if (level === 'flow') {
    lineGapMs *= 1.5;
    maxLines = Number.isFinite(maxLines) ? Math.max(1, Math.ceil(maxLines / 2)) : maxLines;
  } else if (style === 'label' && Number.isFinite(maxLines)) {
    maxLines += 2; // Day 5 practises labelling sounds, so it mentions a few more
  }
  return { lineGapMs, maxLines };
}

export async function loadNoiseLines() {
  const res = await fetch(new URL('../data/noise-lines.json', import.meta.url));
  if (!res.ok) throw new Error('Could not load the noise lines');
  return res.json();
}

export class Embrace {
  // say(text, {urgent, keep}) queues a line and returns a promise of whether it was said;
  // stop(reason, line, soundName) ends the session; offerExit(soundName, ms) shows "I need to go";
  // canSpeak() is false during the closing; onLineResult(ev, said) reports a line said or dropped.
  // silent: the timer, where the guide says nothing (interruptions only show "I need to go", and only
  // a smoke or fire alarm stops the session). budget: see budgetFor.
  constructor({ lines, level = 'foundation', style = 'default', speed = 1, silent = false, budget = budgetFor('often', { level }), say, stop, offerExit, canSpeak = () => true, onLineResult = () => {}, clock = () => performance.now() }) {
    this.lines = lines;
    this.level = level;
    this.style = style; // 'label' on Foundation Day 5: "…label it: hearing. And back to the breath."
    this.speed = speed; // developer fast-forward shortens the time windows too
    this.silent = silent;
    this.budget = budget;
    this.linesSaid = 0; // everyday-sound lines said this session, counted against the budget
    this.say = say;
    this.stop = stop;
    this.offerExit = offerExit;
    this.canSpeak = canSpeak;
    this.onLineResult = onLineResult;
    this.clock = clock;
    this.pending = 0; // lines queued but not yet said
    this.checking = false; // the sound check at the start: name each new sound
    this.checkNamed = new Set();
    this.groupLast = {}; // group → {at, name, again} of the last line said about it
    this.lastLineAt = -Infinity;
    this.recent = []; // [{name, at}] for the too-noisy rule
    this.interrupts = new Map(); // sound name → {count, last}
    this.tailIndex = {};
    this.baseline = null;
    this.loudMs = 0;
    this.quietMs = 0;
    this.stopped = false;
  }

  ms(key) {
    return RULES[key] / this.speed;
  }

  // Session seconds since a time (the developer fast-forward runs the session clock faster).
  ago(now, at) {
    return Math.max(0, Math.round(((now - at) * this.speed) / SEC));
  }

  // Queue a line. The cooldowns start once it has actually been said; a line dropped because
  // its moment passed (see the player) doesn't hold back the next one.
  // again: the short line for a sound back during its cooldown; the cooldown restarts from it,
  // and there's no second "again" until a full line has been said.
  // budget: an everyday-sound line, counted against the silence budget once it's said.
  speak(line, ev, { urgent = false, keep = false, cut = false, again = false, budget = false } = {}) {
    this.pending += 1;
    Promise.resolve(this.say(line, { urgent, keep, cut })).then((said) => {
      this.pending -= 1;
      if (said) {
        if (budget) this.linesSaid += 1;
        const t = this.clock();
        this.lastLineAt = t;
        if (ev && ev.group !== 'interruptions') this.groupLast[ev.group] = { at: t, name: ev.name, again };
      }
      if (ev) this.onLineResult(ev, Boolean(said));
    });
  }

  /* ---------- the sound check at the start: name each new sound once ---------- */
  startCheck() {
    this.checking = true;
    this.checkNamed = new Set();
  }

  // Ends the check; says the "quiet" line if nothing was named (only when the microphone was
  // actually listening). Returns how many sounds were named.
  endCheck(listening = true) {
    this.checking = false;
    const quiet = this.lines.soundCheck?.quiet;
    if (listening && !this.checkNamed.size && quiet && !this.stopped) this.speak(quiet, null);
    return this.checkNamed.size;
  }

  checkName(ev) {
    if (ev.repeat || this.checkNamed.has(ev.name)) return 'already named';
    const name = ev.group === 'interruptions' ? this.lines.interruptions[ev.name]?.name : this.lines.sounds[ev.name]?.say;
    if (!name) return 'sound check';
    this.checkNamed.add(ev.name);
    this.speak(`${name}…`, ev);
    return 'named in sound check';
  }

  // Returns what happened, for the "Sounds heard" panel and the history.
  onSound(ev, now = performance.now()) {
    if (this.stopped) return 'after stop';

    // 0. The sound check: every new sound is named; nothing counts toward stopping, except a
    //    smoke or fire alarm, which is handled as always.
    if (this.checking && this.lines.interruptions[ev.name]?.stopReason !== 'alarm') return this.checkName(ev);

    // 1. Interrupting sounds: counted per sound; the third time stops the session.
    if (ev.group === 'interruptions') return this.interruption(ev, now);
    if (ev.repeat) return 'still sounding';
    if (this.silent) return 'heard'; // the timer: everyday sounds are only noted

    // 2. Too noisy lately?
    const last = [...this.recent].reverse().find((r) => r.name === ev.name);
    if (last && now - last.at <= this.ms('sameSoundMergeMs')) last.at = now;
    else this.recent.push({ name: ev.name, at: now });
    this.recent = this.recent.filter((r) => now - r.at <= this.ms('noisyWindowMs'));
    if (this.recent.length >= RULES.noisyCount) {
      this.halt('too-noisy', this.lines.tooNoisy, ev.name);
      return 'too noisy: stopped';
    }

    // 3. Responded recently? Logged, but not spoken about again, except once, briefly, when the
    //    same sound comes back ("Barking again… let it be."), if a line may be said now.
    const g = this.groupLast[ev.group];
    const gapMs = this.budget.lineGapMs / this.speed;
    const spent = this.linesSaid >= this.budget.maxLines;
    const ready = () => !spent && now - this.lastLineAt >= gapMs && this.pending === 0 && this.canSpeak();
    if (g && now - g.at < this.ms('groupCooldownMs')) {
      const line = g.name === ev.name && !g.again && ready() && this.composeAgain(ev);
      if (!line) return `not mentioned · ${bare(g.name)} named ${this.ago(now, g.at)} s ago`;
      this.speak(line, ev, { again: true, cut: this.cutsIn(ev), budget: true });
      return 'spoke again';
    }
    if (spent) return 'not mentioned · silence budget';
    if (now - this.lastLineAt < gapMs) return `not mentioned · spoke ${this.ago(now, this.lastLineAt)} s ago`;
    if (this.pending > 0) return 'not mentioned · another line first';
    if (!this.canSpeak()) return 'not mentioned · closing';

    // 4 & 5. Wait for the sentence to end (the player does this), or cut in if the sound is loud
    //        and sudden, then speak.
    const line = this.compose(ev);
    if (!line) return 'not mentioned';
    this.speak(line, ev, { cut: this.cutsIn(ev), budget: true });
    return 'spoke';
  }

  // A loud, sudden sound the model is sure of cuts in mid-sentence.
  cutsIn(ev) {
    return RULES.cutInSounds.includes(ev.name) && (ev.score ?? 0) >= RULES.cutInScore;
  }

  interruption(ev, now) {
    const info = this.lines.interruptions[ev.name];
    if (!info) return 'quiet';
    const st = this.interrupts.get(ev.name) || { count: 0, last: -Infinity };
    if (!info.everyDetection && now - st.last < RULES.episodeGapMs) {
      st.last = now; // still the same ring or cry
      this.interrupts.set(ev.name, st);
      return 'same interruption';
    }
    if (!info.everyDetection && ev.repeat) return 'still sounding';
    st.count += 1;
    st.last = now;
    this.interrupts.set(ev.name, st);

    if (this.silent && info.stopReason !== 'alarm') {
      // The timer: no words and no third-time stop, just the "I need to go" button.
      this.offerExit(ev.name, this.ms('exitOfferMs'));
      return 'offered "I need to go"';
    }
    if (st.count >= RULES.interruptionsToStop) {
      this.halt(info.stopReason || 'interrupted', info.stop, ev.name);
      return `${st.count} of ${RULES.interruptionsToStop}: stopped`;
    }
    if (this.silent) {
      this.offerExit(ev.name, this.ms('exitOfferMs')); // an alarm in the timer: shown, not said
    } else if (st.count === 1 || !info.everyDetection) {
      // Never dropped: the tutor always says why "I need to go" appeared.
      this.speak(st.count === 1 ? info.first : info.again || info.first, ev, { urgent: Boolean(info.urgent), keep: true, cut: true });
      this.offerExit(ev.name, this.ms('exitOfferMs'));
    }
    return `${st.count} of ${RULES.interruptionsToStop}`;
  }

  compose(ev) {
    const s = this.lines.sounds[ev.name];
    if (!s) return null;
    const flow = this.level === 'flow';
    const label = !flow && this.style === 'label' && this.lines.labelTails?.length;
    const tails = label ? this.lines.labelTails : (flow ? this.lines.shortTails : this.lines.tails)[ev.group];
    if (!tails?.length) return null;
    const key = label ? 'label' : ev.group;
    const i = this.tailIndex[key] ?? 0;
    this.tailIndex[key] = i + 1;
    const tail = tails[i % tails.length].replaceAll('{it}', s.plural ? 'them' : 'it');
    return `${flow ? s.short : s.say}… ${tail}`;
  }

  // "Barking again… let it be.": the sound's short name + "again" + its group's short tail.
  composeAgain(ev) {
    const s = this.lines.sounds[ev.name];
    const tail = this.lines.shortTails?.[ev.group]?.[0];
    const template = this.lines.again;
    if (!s || !tail || !template) return null;
    return template.replace('{short}', s.againShort ?? s.short).replace('{tail}', tail.replaceAll('{it}', s.plural ? 'them' : 'it'));
  }

  setBaseline(db) {
    this.baseline = db;
  }

  // Called for every 0.1 s level block while the tutor is silent.
  onLevel(db, blockMs) {
    if (this.stopped || this.baseline == null || this.silent) return; // the timer doesn't stop for noise
    const loud = db > Math.max(this.baseline + RULES.loudOverDb, RULES.loudFloorDb);
    if (loud) {
      this.loudMs += blockMs;
      this.quietMs = 0;
      if (this.loudMs >= this.ms('loudForMs')) this.halt('too-noisy', this.lines.tooNoisy, 'loud noise');
    } else {
      this.quietMs += blockMs;
      if (this.quietMs >= this.ms('loudResetMs')) this.loudMs = 0;
    }
  }

  halt(reason, line, soundName) {
    if (this.stopped) return;
    this.stopped = true;
    this.stop(reason, line, soundName);
  }
}
