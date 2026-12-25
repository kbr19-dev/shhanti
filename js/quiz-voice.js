// Speaks for Word Weave (quiz.html): one thing at a time, in order, so a tool can hand over a line and
// go straight back to Gemini while Monika is still talking.
import { Voice, loadBuiltinVoices, getEnglishVoices, pickDefaultVoice } from './voice.js';
import { getSettings } from './store.js';
import { estimateSpeechSec } from './library.js';
import { QUIZ_CLIPS, wordClip, countLine, wordsLine } from './quiz-lines.js';

const JOIN_MS = 90; // between a word and its number
const LINE_MS = 450; // between two sentences

export const wait = (ms, signal) => new Promise((resolve) => {
  if (signal?.aborted) return resolve();
  const done = () => { clearTimeout(t); signal?.removeEventListener('abort', done); resolve(); };
  const t = setTimeout(done, ms);
  signal?.addEventListener('abort', done, { once: true });
  return undefined;
});

export class QuizVoice {
  constructor() {
    this.voice = new Voice();
    this.recorded = false; // true once every quiz line has a recording of Monika
    this.weaving = false; // a pattern is playing
    this.joining = false; // clips are being joined, so they don't change the caption
    this.tail = Promise.resolve();
    this.waiting = 0; // things queued or being said
    this.onLine = () => {}; // (text) as each line starts, '' when it ends
  }

  async load() {
    const [own, english, settings] = await Promise.all([loadBuiltinVoices(), getEnglishVoices(), getSettings()]);
    const monika = pickDefaultVoice(own);
    this.recorded = Boolean(monika) && QUIZ_CLIPS.every((c) => monika.clips.has(c));
    // One voice for the whole quiz: until all the lines are recorded, Chrome's own voice says them all.
    this.voice.voice = this.recorded ? monika : pickDefaultVoice(english);
    this.voice.rate = settings.rate;
    return this;
  }

  get name() {
    return this.voice.voice?.name ?? '';
  }

  // Runs a task after everything already queued. Resolves when that task ends.
  queue(task, signal) {
    this.waiting += 1;
    const run = this.tail.then(() => (signal?.aborted ? undefined : task()));
    this.tail = run.catch(() => {}).then(() => { this.waiting -= 1; });
    return run;
  }

  get busy() {
    return this.waiting > 0;
  }

  idle() {
    return this.tail;
  }

  // Speaks now. Without a working voice the line is only shown, for as long as it would take to say.
  async speak(text, signal) {
    if (signal?.aborted) return;
    if (!this.joining) this.onLine(text);
    if (!await this.voice.speak(text, signal)) await wait(estimateSpeechSec(text, this.voice.rate) * 1000, signal);
    if (!this.joining) this.onLine('');
  }

  say(lines, signal) {
    return this.queue(async () => {
      for (const line of lines) {
        await this.speak(line, signal);
        await wait(LINE_MS, signal);
      }
    }, signal);
  }

  // "You said moon three, river three, total six."
  sayCounts(opening, counts, total, signal) {
    return this.sayJoined(countLine(opening, counts, total), signal);
  }

  // "You chose moon and river."
  sayPicked(opening, words, signal) {
    return this.sayJoined(wordsLine(opening, words), signal);
  }

  // Monika's clips one after another, with the whole sentence on the screen. Chrome's voice says it whole.
  sayJoined({ clips, text }, signal) {
    return this.queue(async () => {
      if (!this.recorded) await this.speak(text, signal);
      else {
        this.onLine(text);
        this.joining = true;
        for (const c of clips) {
          await this.speak(c, signal);
          await wait(JOIN_MS, signal);
        }
        this.joining = false;
        this.onLine('');
      }
      await wait(LINE_MS, signal);
    }, signal);
  }

  // The words of a list, slowly: "Moon. River. Tree…" onWord(w) lets the page light up each one.
  sayWords(words, signal, onWord = () => {}) {
    return this.queue(async () => {
      this.joining = true;
      for (const w of words) {
        if (signal?.aborted) break;
        onWord(w);
        await this.speak(wordClip(w), signal);
        await wait(420, signal);
      }
      onWord('');
      this.joining = false;
    }, signal);
  }

  // A woven pattern: each word starts on its beat (or once the word before has ended).
  playBeats(beats, signal) {
    return this.queue(async () => {
      this.weaving = true; // the page doesn't show the words of a pattern
      for (const { word, next } of beats) {
        if (signal?.aborted) break;
        await Promise.all([this.speak(wordClip(word), signal), wait(next, signal)]);
      }
      this.weaving = false;
      this.onLine('');
    }, signal);
  }

  stop() {
    this.voice.cancel();
  }
}
