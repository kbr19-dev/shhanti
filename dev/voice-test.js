// The voice test (dev/voice-test.html): the quiz's own recorder and its check_count tool, with the real
// Gemini. Nothing is saved; "Copy the results" copies numbers and times only.
import { KeyForm } from '../js/live.js';
import { getLiveKey } from '../js/store.js';
import { ReplyRecorder } from '../js/reply-recorder.js';
import { DECLARATIONS } from '../js/quiz-tools.js';
import { askGemini } from '../js/quiz-agent.js';
import { numberWord } from '../js/quiz-lines.js';

const $ = (id) => document.getElementById(id);
const LINES = [4, 9, 10, 13, 16, 14, 18, 23, 24, 29]; // examples from the plan, short to long
const CHECK = DECLARATIONS.filter((d) => d.name === 'check_count');
const recorder = new ReplyRecorder();
let results = [];

const examples = await (await fetch(new URL('./quiz-examples.json', import.meta.url))).json();
const said = (counts, total, word = String) => [...Object.entries(counts).map(([w, n]) => `${w} ${word(n)}`), `total ${total == null ? '—' : word(total)}`].join(', ');

async function refresh() {
  const rec = await getLiveKey();
  const models = rec?.ok ? rec.audioModels : [];
  $('model').replaceChildren(...models.map((m) => new Option(m, m, false, m === 'gemini-3.5-flash-lite')));
  $('go').disabled = !models.length;
}

function beep(ctx) {
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.15, ctx.currentTime);
  g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.25);
  osc.frequency.value = 660;
  osc.connect(g).connect(ctx.destination);
  osc.start();
  osc.stop(ctx.currentTime + 0.26);
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function hear(ex, key, model) {
  $('now').textContent = 'Speak now';
  $('now').className = 'on';
  const audio = await recorder.record({ startSec: 10 });
  $('now').className = '';
  if (!audio) return { ex, note: 'nothing heard' };
  $('now').textContent = 'Gemini is listening…';
  const t = performance.now();
  try {
    const { content } = await askGemini({
      key, model, declarations: CHECK, forceTool: true,
      contents: [{ role: 'user', parts: [
        { text: `Round r1. The words were ${ex.words.join(', ')}. This is the player's answer. Call check_count with exactly the numbers you hear. Leave out any you don't hear.` },
        { inlineData: { mimeType: audio.mimeType, data: audio.data } }] }],
    });
    const wait = (performance.now() - t) / 1000;
    const args = content.parts.find((p) => p.functionCall)?.functionCall.args ?? {};
    const counts = Object.fromEntries((args.counts ?? []).map((c) => [String(c.word).toLowerCase(), c.count]));
    const right = args.total === ex.total && ex.words.every((w) => counts[w] === ex.counts[w]);
    return { ex, counts, total: args.total ?? null, wait, right };
  } catch (err) {
    return { ex, note: err.message, wait: (performance.now() - t) / 1000 };
  }
}

function render() {
  $('resultCard').hidden = !results.length;
  $('rows').replaceChildren(...results.map((r) => {
    const tr = document.createElement('tr');
    const cells = [said(r.ex.counts, r.ex.total), r.note ?? `${r.right ? '✓' : '✗'} ${said(r.counts, r.total)}`, r.wait ? `${r.wait.toFixed(1)} s` : ''];
    for (const [i, text] of cells.entries()) {
      const td = document.createElement('td');
      td.textContent = text;
      if (i === 1) td.className = r.right ? 'right' : 'wrong';
      tr.append(td);
    }
    return tr;
  }));
  const waits = results.filter((r) => r.right != null).map((r) => r.wait).sort((a, b) => a - b);
  $('summary').textContent = `${results.filter((r) => r.right).length} of ${results.length} fully right${waits.length ? `. Middle wait ${waits[Math.floor(waits.length / 2)].toFixed(1)} s, longest ${waits.at(-1).toFixed(1)} s` : ''}`;
}

async function run() {
  $('go').disabled = true;
  $('copy').hidden = true;
  results = [];
  render();
  const { key } = await getLiveKey();
  const model = $('model').value;
  try {
    await recorder.open();
  } catch {
    $('now').textContent = 'The microphone is blocked. Allow it from the icon in the address bar, then press Start.';
    $('go').disabled = false;
    return;
  }
  for (const no of LINES) {
    const ex = examples.find((e) => e.no === no);
    const text = said(ex.counts, ex.total, numberWord);
    $('line').textContent = `${text[0].toUpperCase()}${text.slice(1)}.`;
    $('now').textContent = `Answer ${results.length + 1} of ${LINES.length}. Wait for the beep.`;
    await sleep(2500);
    beep(recorder.ctx);
    await sleep(400);
    results.push(await hear(ex, key, model));
    render();
  }
  recorder.close();
  $('now').textContent = 'Done. The microphone is off.';
  $('copy').hidden = false;
  $('go').disabled = false;
  $('go').textContent = 'Start again';
}

$('go').addEventListener('click', run);
$('copy').addEventListener('click', async () => {
  const rows = results.map((r) => `${said(r.ex.counts, r.ex.total)} | ${r.note ?? `${r.right ? 'right' : 'WRONG'}: ${said(r.counts, r.total)}`} | ${r.wait ? `${r.wait.toFixed(1)} s` : ''}`);
  await navigator.clipboard.writeText([`Voice test, ${$('model').value}: ${$('summary').textContent}`, ...rows].join('\n'));
  $('copy').textContent = 'Copied';
});
new KeyForm($('keyForm'), { onChange: refresh }); // eslint-disable-line no-new
await refresh();
