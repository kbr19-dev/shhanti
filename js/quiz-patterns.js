// Word Weave (quiz.html): builds the spoken patterns and counts every word in them. No AI here:
// Gemini only chooses the pattern, so the right answer never depends on a model's counting.
//
// The patterns are the ones Vedic students use to protect a text (krama, jata, ghana), with everyday
// words. No mantra is ever used.

export const WORDS = ['moon', 'river', 'tree', 'bell', 'lamp', 'cloud', 'mango', 'peacock', 'drum', 'sky'];
export const PATTERNS = ['krama', 'jata', 'ghana'];
export const MAX_PATTERNS = 4;
export const ROUNDS = 3;

// The three modes. Every round must be longer than the one before; longest is the most words round 1,
// 2 and 3 may have, so that a longer round is always still possible.
export const MODES = {
  easy: { title: 'Easy', words: 2, pace: 'slow', longest: [6, 10, 16] },
  medium: { title: 'Medium', words: 3, pace: 'normal', longest: [12, 20, 32] },
  difficult: { title: 'Difficult', words: 5, pace: 'changing', longest: [16, 32, 40] },
};
export const MIN_TOTAL = 4;
export const MAX_TOTAL = 40;

// One pattern over the words, as groups said in one breath.
export function weave(pattern, words) {
  const groups = [];
  if (pattern === 'krama') {
    for (let i = 0; i + 1 < words.length; i++) groups.push([words[i], words[i + 1]]);
  } else if (pattern === 'jata') {
    for (let i = 0; i + 1 < words.length; i++) {
      const [a, b] = [words[i], words[i + 1]];
      groups.push([a, b], [b, a], [a, b]);
    }
  } else if (pattern === 'ghana') {
    for (let i = 0; i + 2 < words.length; i++) {
      const [a, b, c] = words.slice(i, i + 3);
      groups.push([a, b], [b, a], [a, b, c], [c, b, a], [a, b, c]);
    }
  } else {
    throw new Error(`Unknown pattern: ${pattern}`);
  }
  return groups;
}

// A whole round: the groups of each pattern in turn, and the exact count of every word.
export function buildRound(words, patterns) {
  const parts = patterns.map((p) => weave(p, words));
  const said = parts.flat(2);
  const counts = Object.fromEntries(words.map((w) => [w, 0]));
  for (const w of said) counts[w] += 1;
  return { parts, counts, total: said.length };
}

// The shortest choice of patterns that is longer than lastTotal and fits this round, for error messages.
export function shortestPlan(words, mode, round, lastTotal = 0) {
  let best = null;
  const grow = (patterns) => {
    if (patterns.length) {
      const { total } = buildRound(words, patterns);
      if (total > MODES[mode].longest[round - 1]) return;
      if (total >= MIN_TOTAL && total > lastTotal && (!best || total < best.total)) best = { patterns, total };
    }
    if (patterns.length < MAX_PATTERNS) for (const p of PATTERNS) if (p !== 'ghana' || words.length >= 3) grow([...patterns, p]);
  };
  grow([]);
  return best?.patterns ?? null;
}

// Why the words can't be used, as a sentence that says how to fix it, or null when they're fine.
export function wordsProblem(words, mode) {
  const { title, words: need } = MODES[mode];
  if (!Array.isArray(words) || words.some((w) => typeof w !== 'string')) return 'words must be a list, such as ["moon", "river"].';
  const unknown = words.find((w) => !WORDS.includes(w));
  if (unknown !== undefined) return `'${unknown}' is not on the list. Use only: ${WORDS.join(', ')}. Call offer_words with reason not_on_list so the player can pick again.`;
  const twice = words.find((w, i) => words.indexOf(w) !== i);
  if (twice) return `You sent '${twice}' twice. Send each word once; the pattern repeats them.`;
  if (words.length < need) return `You sent ${words.length === 1 ? 'only 1 word' : words.length ? `${words.length} words` : 'no words'}. ${title} needs ${need}. Call offer_words with reason too_few so the player can pick again.`;
  if (words.length > need) return `You sent ${words.length} words. ${title} uses ${need}. Send only the first ${need} the player said.`;
  return null;
}

// The same for the patterns of round 1, 2 or 3. It never says how long the last round was, so the real
// counts can't sway what Gemini hears.
export function patternsProblem({ words, patterns, mode, round, lastTotal = 0 }) {
  if (!Array.isArray(patterns) || !patterns.length) return `patterns must be a list of 1 to ${MAX_PATTERNS}, such as ["krama", "krama"].`;
  const odd = patterns.find((p) => !PATTERNS.includes(p));
  if (odd !== undefined) return `'${odd}' is not a pattern. Use krama, jata or ghana.`;
  if (patterns.length > MAX_PATTERNS) return `You sent ${patterns.length} patterns. The most is ${MAX_PATTERNS}.`;
  if (patterns.includes('ghana') && words.length < 3) return `Ghana needs at least 3 words. You sent ${words.length}. Use jata.`;
  const { total } = buildRound(words, patterns);
  const example = `For example: ${JSON.stringify(shortestPlan(words, mode, round, lastTotal))}.`;
  if (total > MODES[mode].longest[round - 1]) return `That is too long for round ${round} of ${MODES[mode].title}. Use fewer or shorter patterns. ${example}`;
  if (total <= lastTotal) return `Round ${round} must be longer than round ${round - 1}. Add a pattern, or use a longer one. ${example}`;
  if (total < MIN_TOTAL) return `That is too short. ${example}`;
  return null;
}

// Milliseconds from the start of one word to the start of the next.
// Normal leaves room for Monika's longest word ("cloud", 1.1 s), so the beat stays even.
const SPACING = { slow: 1600, normal: 1350, quick: 1100, fast: 800 };
const BETWEEN_PATTERNS = 600;

// When each word is said: [{ word, next }], next = ms until the following word starts.
// Slow and normal keep an even beat, a little closer inside a group. Changing switches between quick
// and fast, with uneven pauses that ignore the groups, so the words can't be counted in pairs.
export function schedule(parts, pace, random = Math.random) {
  const beats = [];
  const total = parts.flat(2).length;
  // Changing: the speed changes once, somewhere in the middle; which half is fast is a coin toss.
  const turn = Math.round(total * (0.4 + random() * 0.2));
  const fastFirst = random() < 0.5;
  for (const [p, groups] of parts.entries()) {
    for (const [g, group] of groups.entries()) {
      for (const [i, word] of group.entries()) {
        const groupEnds = i === group.length - 1;
        let next;
        if (pace === 'changing') {
          const speed = (beats.length < turn) === fastFirst ? SPACING.fast : SPACING.quick;
          next = speed * (0.8 + random() * 0.4);
        } else {
          next = SPACING[pace] * (groupEnds ? 1.15 : 0.85);
          if (groupEnds && g === groups.length - 1 && p < parts.length - 1) next += BETWEEN_PATTERNS;
        }
        beats.push({ word, next: Math.round(next) });
      }
    }
  }
  return beats;
}

export const scheduleSec = (beats) => Math.round(beats.reduce((ms, b) => ms + b.next, 0) / 1000);
