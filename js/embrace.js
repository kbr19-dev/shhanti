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

export async function loadNoiseLines() {
  const res = await fetch(new URL('../data/noise-lines.json', import.meta.url));
  if (!res.ok) throw new Error('Could not load the noise lines');
  return res.json();
}

export class Embrace {
  // say(text, {urgent, keep}) queues a line and returns a promise of whether it was said;
  // stop(reason, line, soundName) ends the session; offerExit(soundName, ms) shows "I need to go";
  // canSpeak() is false during the closing; onLineResult(ev, said) reports a line said or dropped.
  constructor({ lines, level = 'foundation', style = 'default', speed = 1, say, stop, offerExit, canSpeak = () => true, onLineResult = () => {}, clock = () => performance.now() }) {
    this.lines = lines;
    this.level = level;
    this.style = style; // 'label' on Foundation Day 5: "…label it: hearing. And back to the breath."
    this.speed = speed; // developer fast-forward shortens the time windows too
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
  speak(line, ev, { urgent = false, keep = false, cut = false, again = false } = {}) {
    this.pending += 1;
    Promise.resolve(this.say(line, { urgent, keep, cut })).then((said) => {
      this.pending -= 1;
      if (said) {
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
    const ready = () => now - this.lastLineAt >= this.ms('lineGapMs') && this.pending === 0 && this.canSpeak();
    if (g && now - g.at < this.ms('groupCooldownMs')) {
      const line = g.name === ev.name && !g.again && ready() && this.composeAgain(ev);
      if (!line) return `not mentioned · ${bare(g.name)} named ${this.ago(now, g.at)} s ago`;
      this.speak(line, ev, { again: true, cut: this.cutsIn(ev) });
      return 'spoke again';
    }
    if (now - this.lastLineAt < this.ms('lineGapMs')) return `not mentioned · spoke ${this.ago(now, this.lastLineAt)} s ago`;
    if (this.pending > 0) return 'not mentioned · another line first';
    if (!this.canSpeak()) return 'not mentioned · closing';

    // 4 & 5. Wait for the sentence to end (the player does this), or cut in if the sound is loud
    //        and sudden, then speak.
    const line = this.compose(ev);
    if (!line) return 'not mentioned';
    this.speak(line, ev, { cut: this.cutsIn(ev) });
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

    if (st.count >= RULES.interruptionsToStop) {
      this.halt(info.stopReason || 'interrupted', info.stop, ev.name);
      return `${st.count} of ${RULES.interruptionsToStop}: stopped`;
    }
    if (st.count === 1 || !info.everyDetection) {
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
    if (this.stopped || this.baseline == null) return;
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
