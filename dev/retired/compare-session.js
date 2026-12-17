// "Compare sound models" during a session: clips of the room (clip-capture.js) go, one at a time, to
// YAMNet and two Gemini models (sound-compare.js), in the background. Nothing here changes the
// session: the guide keeps responding to sounds exactly as before. If Google is slow or refuses, the
// clip is marked and the session carries on.
import { ClipCapture } from './clip-capture.js';
import { compareClip } from './sound-compare.js';
import { saveClip } from './clip-store.js';

const MAX_WAITING = 3; // clips waiting for their turn; more than this and new clips are dropped
const DRAIN_MS = 30000; // after the session, wait at most this long for answers still on their way

// Keeps what the history needs: the answers, timings and JSON results, not the raw stream.
// Also used by the benchmark page (dev/bench.js), so its runs are saved the same way.
export function slim(r) {
  if (!r) return null;
  const out = { model: r.model, status: r.status, answer: r.answer, firstLabelMs: r.firstLabelMs, totalMs: r.totalMs, attempts: r.attempts };
  if (r.trace) out.trace = r.trace; // how the last request went (ms to Google's reply, first event, first text)
  if (r.thinking) out.thinking = r.thinking;
  if (r.top) out.top = r.top;
  if (r.errors?.length) out.errors = r.errors;
  if (r.error) out.error = r.error;
  if (r.status === 'invalid' && r.replies) out.replies = r.replies.map((t) => String(t).slice(0, 400));
  return out;
}

export class CompareSession {
  // key: the Gemini key; models: [A, B]; getClassifier(): YAMNet (null if not loaded);
  // isAppPlaying(): Shhanti's own voice or bell is sounding; sessionSec(): seconds into the session;
  // onChange(summary) after every change, for the indicator.
  constructor({ sessionId, key, models, getClassifier, isAppPlaying, sessionSec, maxClips = 20, keepClips = true, startAfterMs = 0, onChange = () => {} }) {
    Object.assign(this, { sessionId, key, models, getClassifier, isAppPlaying, sessionSec, maxClips, keepClips, onChange });
    this.startAt = performance.now() + startAfterMs; // e.g. let a background sound fade in first
    this.capture = null;
    this.clips = []; // records, in order
    this.queue = [];
    this.working = null; // the promise of the clip being compared
    this.dropped = 0;
    this.ended = false;
    this.cancel = new AbortController(); // aborted when the session stops waiting for answers
  }

  // Listener.onChunk: the microphone's 0.1 s blocks.
  feed(block, sampleRate) {
    if (this.ended || performance.now() < this.startAt) return;
    if (!this.capture) {
      this.capture = new ClipCapture({
        sampleRate,
        isAppPlaying: this.isAppPlaying,
        options: { maxClips: this.maxClips },
        onClip: (clip) => this.add(clip),
        onSkip: () => this.changed(),
      });
    }
    this.capture.feed(block);
  }

  add(clip) {
    const rec = { id: crypto.randomUUID(), t: Math.round(this.sessionSec()), seconds: Math.round((clip.samples.length / clip.sampleRate) * 10) / 10, cut: clip.cut || undefined, peakDb: clip.peakDb, baseDb: clip.baseDb, status: 'waiting', results: {}, label: null };
    this.clips.push(rec);
    if (this.queue.length >= MAX_WAITING) {
      rec.status = 'dropped';
      this.dropped += 1;
    } else {
      this.queue.push({ rec, clip });
      this.next();
    }
    this.changed();
  }

  next() {
    if (this.working || !this.queue.length || this.cancel.signal.aborted) return;
    const { rec, clip } = this.queue.shift();
    rec.status = 'asking';
    this.working = (async () => {
      try {
        const { record, wav } = await compareClip({
          clip,
          classifier: this.getClassifier(),
          key: this.key,
          models: this.models,
          signal: this.cancel.signal,
          onUpdate: (slot, r) => {
            // Live progress for the panel (not saved): the first label as it streams in, a retry.
            // A retry clears the rejected reply's first label; the new reply's label replaces it.
            if (r.first) rec.live = { ...rec.live, [slot]: { ...rec.live?.[slot], first: r.label, ms: r.ms } };
            else if (r.retrying) rec.live = { ...rec.live, [slot]: { retrying: true } };
            else rec.results[slot] = slim(r);
            this.changed();
          },
        });
        // The session already stopped waiting: its record is saved without this clip's answers,
        // so the clip isn't kept either (it could never be labelled).
        if (this.cancel.signal.aborted) return;
        for (const [slot, r] of Object.entries(record.results)) rec.results[slot] = slim(r);
        const answered = ['a', 'b'].some((s) => ['valid', 'retried', 'invalid'].includes(rec.results[s]?.status));
        rec.status = answered ? 'done' : 'no-answer';
        if (this.keepClips) {
          try {
            await saveClip({ id: rec.id, sessionId: this.sessionId, at: Date.now(), wav });
            rec.kept = true;
          } catch (err) {
            console.info('Could not keep the clip', err);
          }
        }
      } catch (err) {
        console.warn('Comparing a clip failed', err);
        rec.status = 'no-answer';
        rec.error = err?.message || String(err);
      }
    })().finally(() => {
      this.working = null;
      this.changed();
      this.next();
    });
  }

  changed() {
    this.onChange(this.summary());
  }

  // The trigger's live state, for the panel's "why no clips" line.
  trigger() {
    return this.capture ? this.capture.status() : null;
  }

  summary() {
    const by = (s) => this.clips.filter((c) => c.status === s).length;
    const last = [...this.clips].reverse().find((c) => c.status === 'done');
    return {
      clips: this.clips.length,
      done: by('done'),
      waiting: by('waiting') + by('asking'),
      noAnswer: by('no-answer'),
      dropped: this.dropped,
      skipped: this.capture ? { ...this.capture.skipped } : { app: 0, gap: 0, max: 0 },
      last: last ? Object.fromEntries(['yamnet', 'a', 'b'].map((s) => [s, last.results[s]?.answer?.sounds?.[0]?.label ?? null])) : null,
    };
  }

  // What the session record keeps.
  snapshot() {
    return {
      models: [...this.models],
      clips: this.clips.map(({ live, ...c }) => ({ ...c, results: { ...c.results } })),
      ...(({ dropped, skipped }) => ({ dropped, skipped }))(this.summary()),
    };
  }

  // Ends capture; resolves once the clips already made have their answers (or after DRAIN_MS).
  // After DRAIN_MS the clips still waiting are never sent, and the requests on their way are cancelled,
  // so nothing goes to Google once the session has stopped waiting.
  async end() {
    this.ended = true;
    const settle = async () => {
      while (this.working) await this.working; // next() runs in its finally, so the queue drains too
    };
    let timer;
    const timedOut = await Promise.race([settle().then(() => false), new Promise((r) => { timer = setTimeout(() => r(true), DRAIN_MS); })]);
    clearTimeout(timer);
    if (timedOut) {
      this.queue.length = 0;
      this.cancel.abort();
    }
    for (const c of this.clips) if (c.status === 'waiting' || c.status === 'asking') c.status = 'no-answer';
    return this.snapshot();
  }
}
