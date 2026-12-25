// Word Weave's four tools (quiz.html). Gemini calls them; this code does what a language model can't do
// alone: play sound, record the player, and count every word exactly.
//
// Each tool does one job. A mistake comes back as { error }, one sentence that says how to fix it, so
// Gemini can correct itself on the next call.
//
// io, from the page. Spoken things are queued, and resolve when they have been said:
//   say(lines), sayPicked(opening, words), sayCounts(opening, counts, total), playBeats(beats), idle()
//   readWords(words)     shows the words on the screen and reads them aloud
//   settle()             "close your eyes", and three breaths
//   reply({ kind })      → { text } typed | { audio, seconds, noise } spoken | { onlyNoise: true } when the
//                        room was too loud to hear a voice | null when nothing was said
//   typing               true when the player types instead of speaking
import { WORDS, PATTERNS, MODES, ROUNDS, buildRound, wordsProblem, patternsProblem, schedule, scheduleSec } from './quiz-patterns.js';
import { LINES, REMARKS, HIGHEST_NUMBER, wordClip, wordsLine, findGoodbye } from './quiz-lines.js';

const WHY = { type: 'string', description: 'One short, plain sentence: why you are making this call now. The player reads it afterwards.' };
const PICK_REASONS = ['first_time', 'not_on_list', 'too_few', 'silence', 'unclear', 'noisy'];
const ASK_REASONS = ['first_time', 'missing', 'silence', 'unclear', 'noisy'];

export const DECLARATIONS = [
  {
    name: 'offer_words',
    description: 'Shows the ten available words on the screen, asks the player to pick, and records them saying their choice. Returns the player\'s spoken reply as audio (or typed text). Call it at the start, and again when the player has to pick again.',
    parameters: {
      type: 'object',
      properties: {
        reason: { type: 'string', enum: PICK_REASONS, description: 'first_time at the start of a game. Otherwise why the player must pick again: not_on_list, too_few, silence (nothing was heard), unclear (you couldn\'t make out the words), or noisy (background noise covered them). The player is told the reason.' },
        why: WHY,
      },
      required: ['reason', 'why'],
    },
  },
  {
    name: 'play_pattern',
    description: 'Builds the exact word pattern, counts it in code and plays it to the player. In round 1 it first repeats the chosen words back to the player and settles them with three breaths. Returns a round_id straight away, while the sound is still playing. The real counts stay hidden until check_count. Next, call ask_count.',
    parameters: {
      type: 'object',
      properties: {
        words: { type: 'array', items: { type: 'string' }, description: 'The words the player picked, in the order they said them, in lower case. Send what you heard, even if you are not sure it was on the list: the tool checks it. Keep the same words for all rounds.' },
        patterns: { type: 'array', items: { type: 'string', enum: PATTERNS }, description: '1 to 4 patterns, played one after another over all the words. krama is the shortest: 1-2, then 2-3. jata is three times as long: 1-2, 2-1, 1-2, then the next pair. ghana is longer still and needs 3 words or more: 1-2, 2-1, 1-2-3, 3-2-1, 1-2-3. Repeat or add patterns to make a round longer, such as ["krama", "krama"] and then ["jata", "krama"].' },
        remark: { type: 'string', enum: REMARKS, description: 'From round 2: a sentence for the player before the pattern, chosen to fit how the last round went. Leave it out in round 1.' },
        why: WHY,
      },
      required: ['words', 'patterns', 'why'],
    },
  },
  {
    name: 'ask_count',
    description: 'Waits for the pattern to finish, asks the player how many times they heard each word and how many words in total, and records the answer. Returns the player\'s spoken reply as audio (or typed text). Next, call check_count with the numbers you heard.',
    parameters: {
      type: 'object',
      properties: {
        round_id: { type: 'string', description: 'The round_id from play_pattern, such as "r1".' },
        reason: { type: 'string', enum: ASK_REASONS, description: 'first_time for the first question of a round. Otherwise why you ask again: missing (a number was left out), silence (nothing was heard), unclear (you couldn\'t make out a number), or noisy (background noise covered the answer). The player is told the reason.' },
        only: { type: 'array', items: { type: 'string' }, description: 'With reason missing: what to ask for again. Words from the round, or "total".' },
        why: WHY,
      },
      required: ['round_id', 'reason', 'why'],
    },
  },
  {
    name: 'check_count',
    description: 'Compares the player\'s numbers with the real counts and tells the player the result aloud. Returns which numbers were right, the real counts, and how many rounds are left.',
    parameters: {
      type: 'object',
      properties: {
        round_id: { type: 'string', description: 'The round_id from play_pattern, such as "r1".' },
        counts: {
          type: 'array',
          description: 'What the player said for each word. Only numbers the player really gave: never fill in or work out a number for them.',
          items: { type: 'object', properties: { word: { type: 'string' }, count: { type: 'integer' } }, required: ['word', 'count'] },
        },
        total: { type: 'integer', description: 'The total the player said. Leave it out if they gave none.' },
        skipped: { type: 'array', items: { type: 'string' }, description: 'Words (or "total") the player said they don\'t know.' },
        why: WHY,
      },
      required: ['round_id', 'counts', 'why'],
    },
  },
];

const END = 'Stop calling tools and end the game with one sentence from the goodbye list.';
const clean = (w) => (typeof w === 'string' ? w.trim().toLowerCase().replace(/[.,!?…]+$/, '') : w);
const cleanList = (v) => (Array.isArray(v) ? v.map(clean) : v);
const isCount = (n) => Number.isInteger(n) && n >= 0 && n <= 99;

// mode: 'easy' | 'medium' | 'difficult', chosen by the player on the page.
export function createTools(io, mode = 'easy') {
  const rounds = new Map(); // id → { id, words, patterns, parts, counts, total, done, silent, result }
  const need = MODES[mode].words;
  let silentPicks = 0;
  let toldNoise = false; // the player was told about the noise in their last reply

  const noRound = (id) => (rounds.size
    ? `There is no round ${id}. The latest is ${[...rounds.keys()].pop()}. Use the round_id that play_pattern returned.`
    : `There is no round ${id}. Call play_pattern first and use its round_id.`);
  const checkedAlready = (id) => (rounds.size < ROUNDS
    ? `Round ${id} is already checked. Start the next one with play_pattern.`
    : `Round ${id} is already checked, and it was the last. ${END}`);

  // Hands a reply to Gemini. When there was noise behind the voice, the player hears about it at once.
  const given = (r) => {
    if (r.text != null) return { result: { typed_reply: r.text } };
    const noisy = r.noise === 'some' || r.noise === 'strong';
    if (noisy && !toldNoise) io.say([LINES.noise]);
    toldNoise = noisy;
    return {
      result: { reply: 'the player\'s voice, attached as audio', seconds: r.seconds, background_noise: r.noise ?? 'none' },
      audio: r.audio,
    };
  };
  const sayNoise = () => (toldNoise ? [LINES.noiseAgain] : [LINES.noise, LINES.noiseAgain]);

  // Asked once more, then the game ends: nobody should have to answer a machine twice.
  const nothingHeard = (r, tool, times) => {
    const what = r?.onlyNoise ? 'I heard only background noise' : 'I heard nothing';
    return times < 2 ? `${what}. Call ${tool} once more with reason ${r?.onlyNoise ? 'noisy' : 'silence'}.` : `${what} again. ${END}`;
  };

  const tools = {
    async offer_words(args) {
      const reason = PICK_REASONS.includes(args.reason) ? args.reason : 'first_time';
      const pick = LINES[`pick${need}`];
      io.say({
        first_time: [pick],
        not_on_list: [LINES.notOnList, pick],
        too_few: [pick],
        silence: [LINES.notHeard, pick],
        unclear: [LINES.unclear, pick],
        noisy: sayNoise(),
      }[reason]);
      // The words stay on the screen, so they are read aloud only the first time.
      await io.readWords(WORDS, { aloud: reason === 'first_time', need });
      await io.say(io.typing || reason !== 'first_time' ? [] : [LINES.afterBeep]);
      const r = await io.reply({ kind: 'words' });
      if (!r || r.onlyNoise) {
        silentPicks += 1;
        return { error: nothingHeard(r, 'offer_words', silentPicks) };
      }
      silentPicks = 0;
      io.say([LINES.thanks]);
      return given(r);
    },

    async play_pattern(args) {
      const plan = { words: cleanList(args.words), patterns: cleanList(args.patterns) };
      const last = [...rounds.values()].pop();
      if (last && !last.result) return { error: `Round ${last.id} isn't checked yet. Call ask_count for it, then check_count.` };
      if (rounds.size >= ROUNDS) return { error: `All ${ROUNDS} rounds are played. ${END}` };
      const round = rounds.size + 1;
      const problem = wordsProblem(plan.words, mode) ?? patternsProblem({ ...plan, mode, round, lastTotal: last?.total });
      if (problem) return { error: problem };
      const built = buildRound(plan.words, plan.patterns);
      const beats = schedule(built.parts, MODES[mode].pace);
      const newWords = !last || last.words.join() !== plan.words.join();
      if (newWords) io.sayPicked(LINES.youChose, plan.words);
      if (!last) {
        io.settle();
        io.say([LINES.listen]);
      } else io.say([...(REMARKS.includes(args.remark) ? [args.remark] : []), LINES.next]);
      const id = `r${round}`;
      rounds.set(id, { id, ...plan, ...built, silent: 0, result: null, done: io.playBeats(beats) });
      return {
        result: {
          round_id: id, round: `${round} of ${ROUNDS}`, status: 'playing now', seconds: scheduleSec(beats), counts: 'hidden until check_count',
          ...(newWords ? { told_player: wordsLine(LINES.youChose, plan.words).text } : {}),
        },
      };
    },

    async ask_count(args) {
      const round = rounds.get(args.round_id);
      if (!round) return { error: noRound(args.round_id) };
      if (round.result) return { error: checkedAlready(round.id) };
      const reason = ASK_REASONS.includes(args.reason) ? args.reason : 'first_time';
      const only = cleanList(args.only) ?? [];
      const wrong = Array.isArray(only) ? only.find((w) => w !== 'total' && !round.words.includes(w)) : only;
      if (wrong !== undefined) return { error: `'${wrong}' was not in round ${round.id}. The words were ${round.words.join(', ')}. You can also ask for "total".` };
      await round.done;
      if (reason === 'silence') io.say([LINES.notHeard]);
      if (reason === 'unclear') io.say([LINES.unclear]);
      if (reason === 'noisy') io.say(sayNoise());
      const words = only.filter((w) => w !== 'total');
      if (words.length) io.say([LINES.askWord, ...words.map(wordClip)]);
      if (only.includes('total')) io.say([LINES.askTotalToo]);
      if (!only.length) io.say([LINES.ask, LINES.askTotalToo]);
      await io.idle();
      const r = await io.reply({ kind: 'count' });
      if (!r || r.onlyNoise) {
        round.silent += 1;
        return { error: nothingHeard(r, 'ask_count', round.silent) };
      }
      round.silent = 0;
      const out = given(r);
      io.say([LINES.see]);
      return out;
    },

    async check_count(args) {
      const round = rounds.get(args.round_id);
      if (!round) return { error: noRound(args.round_id) };
      if (round.result) return { error: checkedAlready(round.id) };
      if (!Array.isArray(args.counts)) return { error: 'counts must be a list such as [{"word": "moon", "count": 3}].' };
      const said = {};
      for (const c of args.counts) {
        const w = clean(c?.word);
        if (!round.words.includes(w)) return { error: `'${c?.word}' was not in round ${round.id}. The words were ${round.words.join(', ')}. Put the total in total, not in counts.` };
        if (!isCount(c.count)) return { error: `The count for ${w} must be a whole number from 0 to 99. If you didn't hear one, call ask_count with reason missing and only ["${w}"].` };
        said[w] = c.count;
      }
      const skipped = cleanList(args.skipped) ?? [];
      if (args.total != null && !isCount(args.total)) return { error: 'total must be a whole number from 0 to 99. If you didn\'t hear one, call ask_count with reason missing and only ["total"].' };
      const missing = round.words.filter((w) => !(w in said) && !skipped.includes(w));
      if (args.total == null && !skipped.includes('total')) missing.push('total');
      if (missing.length) {
        return { error: `There is no number for ${missing.join(' or ')}. Call ask_count with reason missing and only ${JSON.stringify(missing)}. If the player says they don't know, put it in skipped.` };
      }

      const total = args.total ?? null;
      const ordered = Object.fromEntries(round.words.filter((w) => w in said).map((w) => [w, said[w]]));
      const pairs = [...Object.entries(ordered).map(([w, n]) => [n, round.counts[w]]), ...(total == null ? [] : [[total, round.total]])];
      const full = pairs.length === round.words.length + 1;
      const allCorrect = full && pairs.every(([a, b]) => a === b);
      const nearly = pairs.length > 0 && pairs.every(([a, b]) => Math.abs(a - b) <= 1);
      round.result = { said: ordered, saidTotal: total, allCorrect, nearly };

      // First what Gemini heard, so the player notices a number that was misheard. Then the result.
      if (pairs.length && pairs.every(([a]) => a <= HIGHEST_NUMBER)) io.sayCounts(LINES.youSaid, ordered, total);
      if (allCorrect) io.say([LINES.allCorrect]);
      else {
        if (nearly) io.say([LINES.close]);
        io.sayCounts(LINES.thereWere, round.counts, round.total);
        if (!nearly) io.say([LINES.longOne]);
      }
      const left = ROUNDS - rounds.size;
      return {
        result: {
          all_correct: allCorrect,
          every_number_right_or_one_away: nearly,
          counts: round.words.map((w) => ({ word: w, player_said: said[w] ?? 'skipped', real: round.counts[w] })),
          total: { player_said: total ?? 'skipped', real: round.total },
          rounds_left: left,
          next: left ? 'play_pattern with a longer round' : `The game is over. ${END}`,
        },
      };
    },
  };

  return {
    declarations: DECLARATIONS,
    rounds: () => [...rounds.values()],
    // Gemini answered in words. Is the game really over? If not, what it should be told.
    unfinished(text) {
      const checked = [...rounds.values()].filter((r) => r.result).length;
      if (checked >= ROUNDS || findGoodbye(text)) return null;
      return `The player can't hear or see your words; only the tools reach them. The game isn't over: ${checked} of ${ROUNDS} rounds are done. Call the next tool. If the player asked to stop, reply with one sentence from the goodbye list.`;
    },
    async run(name, args = {}) {
      const tool = Object.hasOwn(tools, name) ? tools[name] : null;
      if (!tool) return { error: `There is no tool called ${name}. The tools are ${Object.keys(tools).join(', ')}.` };
      return tool(args ?? {});
    },
  };
}
