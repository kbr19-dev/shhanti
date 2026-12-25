// Tests for Word Weave (quiz.html). They run in the browser: open dev/test-quiz.html through a local
// web server. Gemini, the voice and the microphone are replaced by scripted stand-ins here.
import { buildRound, wordsProblem, patternsProblem, shortestPlan, schedule, scheduleSec, WORDS, MODES, ROUNDS, MAX_TOTAL } from '../js/quiz-patterns.js';
import { numberWord, countLine, wordsLine, goodbyeLine, QUIZ_CLIPS, LINES, REMARKS, GOODBYES } from '../js/quiz-lines.js';
import { splitSentences } from '../js/library.js';
import { SpeechGate, encodeWav, noiseIn } from '../js/reply-recorder.js';
import { createTools, DECLARATIONS } from '../js/quiz-tools.js';
import { runAgent, toolReply, logText, askGemini, AgentError, SYSTEM_PROMPT } from '../js/quiz-agent.js';

let passed = 0;
const failures = [];
const same = (a, b, note = '') => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${note} expected ${JSON.stringify(b)}, got ${JSON.stringify(a)}`); };
const ok = (v, note = 'not true') => { if (!v) throw new Error(note); };
const match = (text, re) => { if (!re.test(text ?? '')) throw new Error(`${JSON.stringify(text)} doesn't match ${re}`); };
async function test(name, fn) {
  try { await fn(); passed += 1; } catch (err) { failures.push(`${name}: ${err.message}`); }
}

/* ---------- patterns: the 30 examples of the approved plan ---------- */
const examples = await (await fetch(new URL('./quiz-examples.json', import.meta.url))).json();
await test('30 examples', () => same(examples.length, 30));
for (const ex of examples) {
  await test(`example ${ex.no}`, () => {
    const r = buildRound(ex.words, ex.patterns);
    same(r.parts.map((p) => p.map((g) => g.join(' ')).join(', ')).join(' … '), ex.said);
    same(r.counts, ex.counts);
    same(r.total, ex.total);
    for (let i = 0; i < 20; i++) {
      const beats = schedule(r.parts, { basic: 'slow', medium: 'normal', advanced: 'changing' }[ex.level]);
      same(beats.map((b) => b.word), r.parts.flat(2));
      ok(beats.every((b) => b.next >= 600), 'words too close');
      ok(scheduleSec(beats) <= 45, `${scheduleSec(beats)} s`);
    }
  });
}
const allPatterns = [];
const grow = (l) => { if (l.length) allPatterns.push(l); if (l.length < 4) ['krama', 'jata', 'ghana'].forEach((p) => grow([...l, p])); };
grow([]);
await test('the three modes: 2, 3 and 5 words, three rounds each', () => same(Object.values(MODES).map((m) => [m.words, m.longest.length]), [[2, ROUNDS], [3, ROUNDS], [5, ROUNDS]]));
for (const [mode, m] of Object.entries(MODES)) {
  await test(`${mode}: every round is longer, and a longer round is always possible`, () => {
    const words = WORDS.slice(0, m.words);
    let games = 0;
    const play = (round, lastTotal) => {
      if (round > ROUNDS) { games += 1; return; }
      const plans = allPatterns.filter((patterns) => !patternsProblem({ words, patterns, mode, round, lastTotal }));
      ok(plans.length, `no plan for round ${round} after ${lastTotal} words`);
      same(patternsProblem({ words, patterns: shortestPlan(words, mode, round, lastTotal), mode, round, lastTotal }), null);
      for (const total of new Set(plans.map((patterns) => {
        const r = buildRound(words, patterns);
        same(Object.values(r.counts).reduce((a, b) => a + b, 0), r.total);
        ok(r.total > lastTotal && r.total <= MAX_TOTAL && r.total <= m.longest[round - 1]);
        ok(scheduleSec(schedule(r.parts, m.pace)) <= 45, 'longer than 45 s');
        return r.total;
      }))) play(round + 1, total);
    };
    play(1, 0);
    ok(games >= 4, `only ${games} different games`);
  });
}
await test('word errors teach', () => {
  match(wordsProblem(['books', 'moon'], 'easy'), /'books' is not on the list.*Call offer_words with reason not_on_list/);
  match(wordsProblem(['moon'], 'easy'), /only 1 word. Easy needs 2. Call offer_words with reason too_few/);
  match(wordsProblem([], 'medium'), /no words. Medium needs 3/);
  match(wordsProblem(WORDS.slice(0, 4), 'medium'), /4 words. Medium uses 3. Send only the first 3/);
  match(wordsProblem(['moon', 'moon'], 'easy'), /twice/);
  match(wordsProblem('moon river', 'easy'), /words must be a list/);
  same(wordsProblem(WORDS.slice(0, 5), 'difficult'), null);
});
await test('pattern errors teach, and never tell the last count', () => {
  const p = (n, patterns, mode, round, lastTotal) => patternsProblem({ words: WORDS.slice(0, n), patterns, mode, round, lastTotal });
  match(p(2, ['ghana'], 'easy', 1), /Ghana needs at least 3 words. You sent 2. Use jata./);
  match(p(5, ['jata'], 'difficult', 1), /too long for round 1 of Difficult.*For example: \["krama"\]/);
  match(p(2, ['krama'], 'easy', 1), /too short. For example: \["krama","krama"\]/);
  match(p(2, [], 'easy', 1), /patterns must be/);
  match(p(2, ['tango'], 'easy', 1), /'tango' is not a pattern/);
  match(p(2, Array(5).fill('krama'), 'easy', 3), /The most is 4/);
  const shorter = p(2, ['krama', 'krama'], 'easy', 2, 6);
  match(shorter, /Round 2 must be longer than round 1. Add a pattern, or use a longer one. For example: \["jata","krama"\]|\["krama","jata"\]|\["krama","krama","krama","krama"\]/);
  ok(!/\b6\b/.test(shorter), 'the last count leaked');
});

/* ---------- lines ---------- */
await test('numbers', () => same([0, 3, 13, 20, 30, 39, 40].map(numberWord), ['zero', 'three', 'thirteen', 'twenty', 'thirty', 'thirty-nine', 'forty']));
await test('each line is one sentence, so each has one recording', () => {
  for (const c of QUIZ_CLIPS) same(splitSentences(c).length, 1, c);
  same(new Set(QUIZ_CLIPS).size, QUIZ_CLIPS.length);
});
await test('count line', () => {
  const l = countLine(LINES.youSaid, { moon: 3, river: 3 }, 6);
  same(l.text, 'You said moon three, river three, total six.');
  ok(l.clips.every((c) => QUIZ_CLIPS.includes(c)));
});
await test('the chosen words are said back', () => {
  same([['moon', 'river'], ['bell', 'sky', 'drum']].map((w) => wordsLine(LINES.youChose, w).text), ['You chose moon and river.', 'You chose bell, sky and drum.']);
  ok(wordsLine(LINES.youChose, WORDS).clips.every((c) => QUIZ_CLIPS.includes(c)));
});
await test('every remark and goodbye Gemini can use has a recording', () => {
  ok([...REMARKS, ...GOODBYES].every((l) => QUIZ_CLIPS.includes(l)));
  same(DECLARATIONS.find((d) => d.name === 'play_pattern').parameters.properties.remark.enum, REMARKS);
  ok(GOODBYES.every((g) => SYSTEM_PROMPT.includes(`- ${g}`)));
});
await test('the goodbye is always a recorded line, and always true', () => {
  const [right, wrong] = [{ allCorrect: true }, { allCorrect: false }];
  same(goodbyeLine('You listened well today.', [right]), GOODBYES[1]);
  same(goodbyeLine('**That’s enough for today**', [wrong]), GOODBYES[4]);
  same(goodbyeLine('You counted every word today.', [right, wrong]), GOODBYES[1]);
  same(goodbyeLine('You counted every word today.', [right, right]), GOODBYES[0]);
  same(goodbyeLine('Fantastic job, champion!', [wrong]), GOODBYES[1]);
  same([goodbyeLine('', []), goodbyeLine(undefined, [])], [GOODBYES[5], GOODBYES[5]]);
});

/* ---------- noise behind the voice ---------- */
const reply = (voice, room, parts = 3) => Array.from({ length: parts }, () => [...Array(8).fill(voice), ...Array(5).fill(room)]).flat().concat(Array(20).fill(room));
await test('a quiet room is not noisy, even with a soft voice', () => { same(noiseIn(reply(-22, -62), -50), 'none'); same(noiseIn(reply(-42, -58), -49), 'none'); });
await test('a loud voice over a fan is not noisy', () => same(noiseIn(reply(-15, -42), -33), 'none'));
await test('some noise', () => same(noiseIn(reply(-24, -39), -30), 'some'));
await test('strong noise', () => same(noiseIn(reply(-22, -30), -25), 'strong'));
await test('noise that never stops', () => same(noiseIn(Array(150).fill(-18), -25), 'strong'));

/* ---------- when a spoken reply starts and ends ---------- */
const gateRun = (gate, levels) => { for (const [i, db] of levels.entries()) { const s = gate.push(db); if (s === 'done' || s === 'silent') return [s, (i + 1) / 10]; } return ['open', levels.length / 10]; };
const q = (sec, db = -60) => Array(Math.round(sec * 10)).fill(db);
await test('a reply with a thinking pause is kept whole', () => same(gateRun(new SpeechGate(), [...q(1), ...q(1, -20), ...q(1.8), ...q(1, -20), ...q(3)]), ['done', 6.8]));
await test('silence', () => same(gateRun(new SpeechGate(), q(10)), ['silent', 8]));
await test('one click is not a reply', () => same(gateRun(new SpeechGate(), [...q(1), ...q(0.1, -10), ...q(9)]), ['silent', 8]));
await test('a knock is not a reply', () => same(gateRun(new SpeechGate(), [...q(1), ...q(0.2, -10), ...q(9)])[0], 'silent'));
await test('the longest reply is 15 s', () => same(gateRun(new SpeechGate(), q(20, -20)), ['done', 15]));
await test('a noisy room: the fan is not speech, the voice is', () => same(gateRun(new SpeechGate({ floorDb: -40 }), [...q(1, -39), ...q(1, -20), ...q(3, -39)]), ['done', 4]));
await test('WAV file', () => {
  const w = encodeWav(new Float32Array([0, 1, -1]), 16000);
  same(w.length, 50);
  same(new TextDecoder().decode(w.subarray(0, 4)), 'RIFF');
  same([...w.subarray(46, 50)], [255, 127, 1, 128]);
});

/* ---------- tools, with a stand-in for the voice and the player ---------- */
function fakeIo(replies) {
  const said = [];
  const io = {
    said,
    say: async (lines) => { said.push(...lines); },
    sayPicked: async (opening, words) => { said.push(wordsLine(opening, words).text); },
    readWords: async (words, { aloud }) => { said.push(aloud ? '[words shown and read]' : '[words shown]'); },
    settle: async () => { said.push('[eyes closed, three breaths]'); },
    sayCounts: async (opening, counts, total) => { said.push(countLine(opening, counts, total).text); },
    playBeats: async (beats) => { said.push(`♪ ${beats.map((b) => b.word).join(' ')}`); },
    idle: async () => {},
    reply: async () => replies.shift() ?? null,
  };
  return io;
}
const jata = { words: ['moon', 'river'], patterns: ['jata'] };
const right = { counts: [{ word: 'moon', count: 3 }, { word: 'river', count: 3 }], total: 6 };
await test('a correct round, spoken as planned', async () => {
  const io = fakeIo([{ text: 'moon three river three total six' }]);
  const t = createTools(io);
  const p = await t.run('play_pattern', jata);
  same(p.result.round_id, 'r1');
  ok(!JSON.stringify(p).includes('"total"') && !/\b6\b/.test(JSON.stringify(p.result).replace(/"seconds":\d+/, '')), 'the count leaked');
  await t.run('ask_count', { round_id: 'r1' });
  const c = await t.run('check_count', { round_id: 'r1', counts: [{ word: 'moon', count: 3 }, { word: 'River', count: 3 }], total: 6 });
  same([c.result.all_correct, c.result.rounds_left, c.result.next], [true, 2, 'play_pattern with a longer round']);
  same(p.result.told_player, 'You chose moon and river.');
  same(io.said, ['You chose moon and river.', '[eyes closed, three breaths]', 'Listen, and count each word.', '♪ moon river river moon moon river', 'How many of each word?', 'And how many in total?', 'Let me see…',
    'You said moon three, river three, total six.', 'All correct.']);
});
await test('one away, and far away', async () => {
  for (const [n, line] of [[2, 'So close.'], [9, 'That was a long one.']]) {
    const io = fakeIo([]);
    const t = createTools(io);
    await t.run('play_pattern', jata);
    const c = await t.run('check_count', { round_id: 'r1', counts: [{ word: 'moon', count: n }, { word: 'river', count: 3 }], total: 6 });
    same(c.result.all_correct, false);
    ok(io.said.includes(line) && io.said.includes('There were moon three, river three, total six.'), io.said.join(' | '));
  }
});
await test('a missing word, then only that word is asked', async () => {
  const io = fakeIo([{ text: 'three' }]);
  const t = createTools(io);
  await t.run('play_pattern', jata);
  const miss = await t.run('check_count', { round_id: 'r1', counts: [{ word: 'moon', count: 3 }], total: 6 });
  match(miss.error, /no number for river. Call ask_count with reason missing and only \["river"\]/);
  await t.run('ask_count', { round_id: 'r1', reason: 'missing', only: ['river'] });
  same(io.said.slice(-3), ['How many times did you hear…', 'River.', 'Let me see…']);
  const c = await t.run('check_count', { round_id: 'r1', counts: [{ word: 'moon', count: 3 }], total: 6, skipped: ['river'] });
  same([c.result.all_correct, c.result.counts[1].player_said], [false, 'skipped']);
});
await test('a number above 40 is not read back', async () => {
  const io = fakeIo([]);
  const t = createTools(io);
  await t.run('play_pattern', jata);
  await t.run('check_count', { round_id: 'r1', counts: [{ word: 'moon', count: 60 }, { word: 'river', count: 3 }], total: 63 });
  ok(!io.said.some((s) => s.startsWith('You said')));
});
await test('silence: asked once more, then the game ends', async () => {
  const io = fakeIo([]);
  const t = createTools(io);
  match((await t.run('offer_words')).error, /once more/);
  match((await t.run('offer_words')).error, /Stop calling tools/);
  await t.run('play_pattern', jata);
  match((await t.run('ask_count', { round_id: 'r1' })).error, /once more/);
  match((await t.run('ask_count', { round_id: 'r1' })).error, /Stop calling tools/);
});
await test('tool errors teach', async () => {
  const t = createTools(fakeIo([]));
  match((await t.run('ask_count', { round_id: 'r9' })).error, /no round r9. Call play_pattern first/);
  match((await t.run('check_count', { round_id: 'r1', counts: [] })).error, /Call play_pattern first/);
  await t.run('play_pattern', jata);
  const c = (a) => t.run('check_count', { round_id: 'r1', ...a });
  match((await c({ counts: [{ word: 'tree', count: 2 }], total: 6 })).error, /'tree' was not in round r1. The words were moon, river/);
  match((await c({ counts: [{ word: 'moon', count: 'three' }], total: 6 })).error, /whole number from 0 to 99/);
  match((await c({ counts: [{ word: 'moon', count: 3 }, { word: 'river', count: 3 }] })).error, /no number for total/);
  match((await c({ counts: 'moon 3' })).error, /must be a list/);
  match((await t.run('play_pattern', { ...jata, patterns: ['jata', 'krama'] })).error, /Round r1 isn't checked yet. Call ask_count/);
  await c({ counts: [{ word: 'moon', count: 3 }, { word: 'river', count: 3 }], total: 6 });
  match((await c({ counts: [], total: 1 })).error, /already checked. Start the next one/);
  await t.run('play_pattern', { ...jata, patterns: ['jata', 'krama'] });
  match((await t.run('ask_count', { round_id: 'r2', only: ['bell'] })).error, /'bell' was not in round r2/);
  match((await t.run('make_tea')).error, /no tool called make_tea. The tools are offer_words, play_pattern/);
  match((await t.run('toString')).error, /no tool called/);
});
await test('three rounds, each longer, then the game ends', async () => {
  const io = fakeIo([]);
  const t = createTools(io, 'easy');
  const play = (patterns, extra = {}) => t.run('play_pattern', { words: ['moon', 'river'], patterns, ...extra });
  const check = async (id, n) => (await t.run('check_count', { round_id: id, counts: [{ word: 'moon', count: n }, { word: 'river', count: n }], total: n * 2 })).result;
  same((await play(['krama', 'krama'])).result.round, '1 of 3');
  same((await check('r1', 2)).rounds_left, 2);
  match((await play(['krama', 'krama'])).error, /Round 2 must be longer than round 1/);
  const from = io.said.length;
  const second = await play(['jata'], { remark: REMARKS[1] });
  same([second.result.round_id, second.result.told_player], ['r2', undefined]);
  same(io.said.slice(from), [REMARKS[1], LINES.next, '♪ moon river river moon moon river']);
  await check('r2', 3);
  await play(['jata', 'jata'], { remark: 'Gemini made this up.' });
  ok(!io.said.includes('Gemini made this up.'), 'an unrecorded line was said');
  const last = await check('r3', 6);
  same([last.all_correct, last.rounds_left], [true, 0]);
  match(last.next, /The game is over. Stop calling tools and end the game with one sentence/);
  match((await play(['jata', 'jata', 'krama'])).error, /All 3 rounds are played/);
});
await test('each mode asks for its own number of words', async () => {
  for (const [mode, line] of [['easy', LINES.pick2], ['medium', LINES.pick3], ['difficult', LINES.pick5]]) {
    const io = fakeIo([{ text: 'moon' }]);
    await createTools(io, mode).run('offer_words', { reason: 'first_time' });
    same(io.said, [line, '[words shown and read]', LINES.afterBeep, LINES.thanks]);
  }
});
await test('a wrong word is offered again kindly, without reading the list again', async () => {
  const io = fakeIo([{ text: 'moon' }]);
  const t = createTools(io);
  await t.run('play_pattern', { ...jata, words: ['books', 'moon'] });
  await t.run('offer_words', { reason: 'not_on_list' });
  same(io.said.slice(0, 3), [LINES.notOnList, LINES.pick2, '[words shown]']);
});
await test('noise is mentioned to the player and to Gemini', async () => {
  const audio = { data: 'QQ==', mimeType: 'audio/wav', seconds: 3 };
  const io = fakeIo([{ audio, seconds: 3, noise: 'strong' }, { audio, seconds: 3, noise: 'some' }, { audio, seconds: 3, noise: 'none' }]);
  const t = createTools(io);
  same((await t.run('offer_words', { reason: 'first_time' })).result.background_noise, 'strong');
  same(io.said.slice(-2), [LINES.thanks, LINES.noise]);
  await t.run('play_pattern', jata);
  const before = io.said.length;
  same((await t.run('ask_count', { round_id: 'r1', reason: 'first_time' })).result.background_noise, 'some');
  ok(!io.said.slice(before).includes(LINES.noise), 'told twice in a row');
  const again = io.said.length;
  same((await t.run('ask_count', { round_id: 'r1', reason: 'noisy' })).result.background_noise, 'none');
  same(io.said.slice(again), [LINES.noiseAgain, LINES.ask, LINES.askTotalToo, LINES.see]);
});
await test('only noise and no voice: the player is told, not blamed', async () => {
  const io = fakeIo([{ onlyNoise: true }, { onlyNoise: true }]);
  const t = createTools(io);
  match((await t.run('offer_words', { reason: 'first_time' })).error, /only background noise. Call offer_words once more with reason noisy/);
  match((await t.run('offer_words', { reason: 'noisy' })).error, /only background noise again. Stop calling tools/);
  same(io.said.filter((l) => l === LINES.noise).length, 1);
});
await test('Gemini hears noise that the meter missed: the player is told', async () => {
  const io = fakeIo([]);
  const t = createTools(io);
  await t.run('offer_words', { reason: 'noisy' });
  same(io.said.slice(0, 2), [LINES.noise, LINES.noiseAgain]);
});
await test('every tool is described, argument by argument', () => {
  same(DECLARATIONS.map((d) => d.name), ['offer_words', 'play_pattern', 'ask_count', 'check_count']);
  for (const d of DECLARATIONS) {
    ok(d.description.length > 60, d.name);
    for (const [k, v] of Object.entries(d.parameters.properties)) ok(v.description?.length > 20, `${d.name}.${k}`);
  }
});

/* ---------- the loop, with a scripted Gemini ---------- */
const call = (name, args, sig) => ({ content: { role: 'model', parts: [{ functionCall: { id: `id-${name}`, name, args }, ...(sig ? { thoughtSignature: sig } : {}) }] } });
await test('a whole game: full history on every query, replies sent back unchanged', async () => {
  const voice = { audio: { data: 'QUJD', mimeType: 'audio/wav', seconds: 2 }, seconds: 2 };
  const io = fakeIo([voice, voice]);
  const script = [
    call('offer_words', { why: 'The player must pick first.' }, 'sig-1'),
    call('play_pattern', { ...jata, why: 'Two words.' }, 'sig-2'),
    call('ask_count', { round_id: 'r1', why: 'Now the count.' }, 'sig-3'),
    call('check_count', { round_id: 'r1', counts: [{ word: 'moon', count: 3 }, { word: 'river', count: 3 }], total: 6, why: 'They gave all three.' }, 'sig-4'),
    { content: { role: 'model', parts: [{ text: GOODBYES[1] }] } },
  ];
  const seen = [];
  const steps = [];
  const answer = await runAgent({
    key: 'k', model: 'gemini-3.5-flash-lite', request: 'Play one round.', tools: createTools(io), onStep: (s) => steps.push(s),
    ask: async ({ contents }) => { seen.push(structuredClone(contents)); return script[seen.length - 1]; },
  });
  same(answer, GOODBYES[1]);
  same(seen.map((c) => c.length), [1, 3, 5, 7, 9]);
  for (let i = 1; i < seen.length; i++) same(seen[i].slice(0, seen[i - 1].length), seen[i - 1], `query ${i + 1}`);
  same(seen[4].filter((c) => c.role === 'model').map((c) => c.parts[0].thoughtSignature), ['sig-1', 'sig-2', 'sig-3', 'sig-4']);
  const fr = seen[1][2].parts[0].functionResponse;
  same([fr.id, fr.parts[0].inlineData.data], ['id-offer_words', 'QUJD']);
  same(steps.filter((s) => s.type === 'tool_call').map((s) => s.name), ['offer_words', 'play_pattern', 'ask_count', 'check_count']);
  ok(steps.filter((s) => s.type === 'thought').length === 4);
  const log = logText(steps, { model: 'm', version: '1' });
  ok(!log.includes('QUJD'), 'voice data in the log');
  match(log, /Query 5 \(sent with 9 earlier messages\)[\s\S]*FINAL ANSWER: You listened well today\./);
});
await test('the first query must use a tool; words in the middle of a game bring a reminder, and the game goes on', async () => {
  const io = fakeIo([{ text: 'moon river' }]);
  const forced = [];
  const steps = [];
  const script = [
    call('offer_words', { reason: 'first_time', why: 'x' }),
    { content: { role: 'model', parts: [{ text: 'Lovely choice! Shall we begin?' }] } },
    call('play_pattern', { ...jata, why: 'x' }),
    { content: { role: 'model', parts: [{ text: GOODBYES[4] }] } },
  ];
  const seen = [];
  const answer = await runAgent({
    key: 'k', model: 'm', request: 'Easy, please.', tools: createTools(io), onStep: (s) => steps.push(s),
    ask: async ({ contents, forceTool }) => { forced.push(forceTool); seen.push(structuredClone(contents)); return script[forced.length - 1]; },
  });
  same(answer, GOODBYES[4]);
  same(forced, [true, false, false, false]);
  match(seen[2].at(-1).parts[0].text, /The game isn't over: 0 of 3 rounds are done. Call the next tool/);
  same(steps.filter((s) => s.type === 'nudge').length, 1);
});
await test('Gemini that never uses a tool again: two reminders, then the game ends', async () => {
  let n = 0;
  const words = { content: { role: 'model', parts: [{ text: 'Hello there.' }] } };
  await runAgent({ key: 'k', model: 'm', request: 'x', tools: createTools(fakeIo([])), ask: async () => { n += 1; return words; } });
  same(n, 3);
});
await test('older models get the voice beside the result', () => {
  const out = { result: { a: 1 }, audio: { data: 'QQ==', mimeType: 'audio/wav' } };
  same(toolReply('gemini-2.5-flash', { name: 'x' }, out).length, 2);
  same(toolReply('gemini-helium', { name: 'x' }, out).length, 1);
  same(toolReply('gemini-3.8-flash', { name: 'x' }, out)[0].functionResponse.parts.length, 1);
});
const realFetch = globalThis.fetch;
const withFetch = async (answers, fn) => {
  const sent = [];
  globalThis.fetch = async (url, init) => { sent.push({ url, body: JSON.parse(init.body), headers: init.headers }); const [status, body] = answers.shift(); return new Response(JSON.stringify(body), { status }); };
  try { return await fn(sent); } finally { globalThis.fetch = realFetch; }
};
const good = [200, { candidates: [{ content: { role: 'model', parts: [{ text: 'hi' }] } }] }];
const askArgs = { key: 'secret-key', model: 'gemini-3.5-flash-lite', contents: [], declarations: DECLARATIONS };
const kindOf = async (p) => { try { await p; return 'none'; } catch (e) { return e instanceof AgentError ? e.kind : `other: ${e.message}`; } };
await test('Google busy once: asked again', () => withFetch([[503, {}], good], async (sent) => { same((await askGemini(askArgs)).content.parts[0].text, 'hi'); same(sent.length, 2); }));
await test('the key is in a header, never the address', () => withFetch([good], async (sent) => { await askGemini(askArgs); ok(!sent[0].url.includes('secret')); same(sent[0].headers['x-goog-api-key'], 'secret-key'); }));
await test('a model without thinking levels: asked again without', () => withFetch([[400, { error: { message: 'Thinking level is not supported' } }], good], async (sent) => {
  await askGemini({ ...askArgs, model: 'gemini-9-test' });
  same([Boolean(sent[0].body.generationConfig.thinkingConfig), Boolean(sent[1].body.generationConfig.thinkingConfig)], [true, false]);
}));
await test('errors are named', async () => {
  same(await withFetch([[429, {}]], () => kindOf(askGemini(askArgs))), 'quota');
  same(await withFetch([[403, {}]], () => kindOf(askGemini(askArgs))), 'key');
  same(await withFetch([[404, {}]], () => kindOf(askGemini(askArgs))), 'model');
  same(await withFetch([[200, { candidates: [{ finishReason: 'MALFORMED_FUNCTION_CALL' }] }], [200, {}]], () => kindOf(askGemini(askArgs))), 'reply');
});
await test('too slow: a timeout', async () => {
  globalThis.fetch = (url, { signal }) => new Promise((_, no) => { signal.addEventListener('abort', () => no(new DOMException('x', 'AbortError'))); });
  try { same(await kindOf(askGemini({ ...askArgs, limitMs: 60 })), 'timeout'); } finally { globalThis.fetch = realFetch; }
});

const summary = `${passed} passed, ${failures.length} failed`;
document.getElementById('out').textContent = [summary, ...failures.map((f) => `✗ ${f}`)].join('\n');
document.title = summary;
