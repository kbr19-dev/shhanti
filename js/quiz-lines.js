// Everything Monika says in Word Weave (quiz.html). dev/voice-lines.mjs reads this list too, so each
// line here becomes a recording. The words and numbers are single clips, joined into sentences such as
// "You said… moon, three, river, three, total, six."
//
// Gemini never speaks for itself: it picks its remarks and its goodbye from REMARKS and GOODBYES, so
// Monika has a recording for every one of them.
import { WORDS, MAX_TOTAL } from './quiz-patterns.js';

const ONES = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen',
  'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
const TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
export function numberWord(n) {
  if (n < 20) return ONES[n];
  return TENS[Math.floor(n / 10)] + (n % 10 ? `-${ONES[n % 10]}` : '');
}

const cap = (s) => s[0].toUpperCase() + s.slice(1);
export const wordClip = (w) => `${cap(w)}.`;
export const numberClip = (n) => `${cap(numberWord(n))}.`;
export const HIGHEST_NUMBER = MAX_TOTAL; // the highest number with a recording

export const LINES = {
  welcome: 'Welcome to Word Weave.',
  pick2: 'Pick two words from my list.',
  pick3: 'Pick three words from my list.',
  pick5: 'Pick five words from my list.',
  notOnList: 'That word isn\'t on my list.',
  afterBeep: 'After the soft beep, say the words you like.',
  thanks: 'Thank you.',
  youChose: 'You chose…',
  closeEyes: 'Sit comfortably, and close your eyes.',
  breaths: 'Let\'s take three slow breaths.',
  breatheIn: 'Breathe in…',
  breatheOut: 'and out…',
  listen: 'Listen, and count each word.',
  next: 'Here is the next one.',
  ask: 'How many of each word?',
  askTotalToo: 'And how many in total?',
  askWord: 'How many times did you hear…',
  notHeard: 'I didn\'t hear you.',
  unclear: 'I didn\'t catch that.',
  noise: 'I can hear some noise around you.',
  noiseAgain: 'Please say it once more, a little louder.',
  see: 'Let me see…',
  youSaid: 'You said…',
  thereWere: 'There were…',
  total: 'Total…',
  allCorrect: 'All correct.',
  close: 'So close.',
  longOne: 'That was a long one.',
  rest: 'Let\'s rest in the quiet for one minute.',
  lost: 'I\'ve lost the connection.',
  open: 'Open your eyes whenever you\'re ready.',
};

// What Gemini may have Monika say before round 2 or 3. Each is true whatever the last answer was.
export const REMARKS = [
  'This one is a little longer.',
  'You\'re listening well.',
  'Take your time with this one.',
  'Listen for the busiest word.',
  'Stay close to the sound.',
  'Let the last one go, and listen again.',
];

// How a game may end. The first needs every round to be all correct.
export const GOODBYES = [
  'You counted every word today.',
  'You listened well today.',
  'Those were long, and you kept listening.',
  'It was noisy around you, and you still listened.',
  'That\'s enough for today.',
  'Come back whenever you like.',
];

const plain = (s) => (s ?? '').toLowerCase().replace(/[’']/g, '').replace(/[^a-z]+/g, ' ').trim();
export const findGoodbye = (text) => GOODBYES.find((g) => plain(text).includes(plain(g)));

// Gemini's last sentence → the recorded line Monika says. checked = the results of the rounds played.
export function goodbyeLine(text, checked) {
  const perfect = checked.length > 0 && checked.every((r) => r.allCorrect);
  const line = findGoodbye(text);
  if (line && (line !== GOODBYES[0] || perfect)) return line;
  return checked.length ? GOODBYES[perfect ? 0 : 1] : GOODBYES[5];
}

// Every sentence that needs a recording.
export const QUIZ_CLIPS = [
  ...Object.values(LINES),
  ...REMARKS,
  ...GOODBYES,
  ...WORDS.map(wordClip),
  ...Array.from({ length: HIGHEST_NUMBER + 1 }, (_, n) => numberClip(n)),
];

// "moon three, river three, total six": the clips to join, and the same as one sentence.
export function countLine(opening, counts, total) {
  const items = Object.entries(counts);
  const clips = [opening];
  for (const [w, n] of items) clips.push(wordClip(w), numberClip(n));
  if (total != null) clips.push(LINES.total, numberClip(total));
  const said = items.map(([w, n]) => `${w} ${numberWord(n)}`);
  if (total != null) said.push(`total ${numberWord(total)}`);
  return { clips, text: `${opening.replace('…', '')} ${said.join(', ')}.` };
}

// "You chose moon and river": the same for a list of words.
export function wordsLine(opening, words) {
  const list = words.length > 1 ? `${words.slice(0, -1).join(', ')} and ${words.at(-1)}` : words[0];
  return { clips: [opening, ...words.map(wordClip)], text: `${opening.replace('…', '')} ${list}.` };
}
