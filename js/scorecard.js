// The scorecard on the Validate AI models page (validate.html, testing and R&D only): how YAMNet and
// each Gemini model did on clips whose right answer is known. Computed on this computer.
//
// Per clip, a model's answer is:
//   right   its first guess is the clip's known sound
//   later   one of its other guesses is (but not the first)
//   close   none is, but its first guess is in the same group (e.g. "traffic" for a horn)
//   wrong   none of these, or no answer at all (a failed reply counts against the model)
// Score: right 1, later or close 0.5, wrong 0, averaged over the clips, out of 100.
import { groupOf, nameOf } from './sound-ids.js';

export const SLOTS = ['yamnet', 'a', 'b'];
const ANSWERED = ['valid', 'retried'];

// The model a slot's answer came from.
export function modelName(compare, slot, result) {
  if (slot === 'yamnet') return 'YAMNet';
  return result?.model || compare.models?.[slot === 'a' ? 0 : 1] || (slot === 'a' ? 'Model A' : 'Model B');
}

// How one answer did against the user's label. Returns null if the clip has no usable label.
export function scoreAnswer(result, label) {
  const truth = label?.sounds;
  if (!truth?.length) return null;
  const said = ANSWERED.includes(result?.status) ? (result.answer?.sounds ?? []).map((s) => s.label) : [];
  if (!said.length) return { verdict: 'wrong', points: 0, said };
  if (truth.includes(said[0])) return { verdict: 'right', points: 1, said };
  if (said.some((id) => truth.includes(id))) return { verdict: 'later', points: 0.5, said };
  const g = groupOf(said[0]);
  if (g && truth.some((id) => groupOf(id) === g)) return { verdict: 'close', points: 0.5, said };
  return { verdict: 'wrong', points: 0, said };
}

const median = (xs) => {
  const v = xs.filter((x) => Number.isFinite(x)).sort((a, b) => a - b);
  if (!v.length) return null;
  const m = Math.floor(v.length / 2);
  return v.length % 2 ? v[m] : Math.round((v[m - 1] + v[m]) / 2);
};

// One summary per model (YAMNet first, then the Gemini models in the order they first appear).
export function summarize(rows) {
  const by = new Map();
  const get = (name, slot) => {
    if (!by.has(name)) by.set(name, { model: name, gemini: slot !== 'yamnet', asked: 0, valid: 0, retried: 0, invalid: 0, error: 0, labelled: 0, right: 0, later: 0, close: 0, wrong: 0, points: 0, firstMs: [], totalMs: [], mistakes: new Map() });
    return by.get(name);
  };
  get('YAMNet', 'yamnet');
  for (const { session, clip } of rows) {
    for (const slot of SLOTS) {
      const r = clip.results?.[slot];
      if (!r) continue;
      const m = get(modelName(session.compare, slot, r), slot);
      m.asked += 1;
      if (r.status in { valid: 1, retried: 1, invalid: 1, error: 1 }) m[r.status] += 1;
      if (ANSWERED.includes(r.status)) {
        m.firstMs.push(r.firstLabelMs);
        m.totalMs.push(r.totalMs);
      }
      const sc = scoreAnswer(r, clip.label);
      if (!sc) continue;
      m.labelled += 1;
      m[sc.verdict] += 1;
      m.points += sc.points;
      if (sc.verdict !== 'right') {
        const key = `${clip.label.sounds.map(nameOf).join(' + ')} → ${sc.said.length ? nameOf(sc.said[0]) : 'no answer'}`;
        m.mistakes.set(key, (m.mistakes.get(key) ?? 0) + 1);
      }
    }
  }
  return [...by.values()].filter((m) => m.asked).map((m) => ({
    ...m,
    score: m.labelled ? Math.round((m.points / m.labelled) * 100) : null,
    medianFirstMs: median(m.firstMs),
    medianTotalMs: median(m.totalMs),
    mistakes: [...m.mistakes.entries()].sort((x, y) => y[1] - x[1]).slice(0, 3),
  }));
}

/* ---------- export ---------- */

const csvCell = (v) => {
  if (v == null) return '';
  const s = String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

// One row per clip: the clip, the user's label, and each model's answer and how it did.
export function toCsv(rows) {
  const head = ['session_id', 'session_start', 'clip_id', 'at_sec', 'seconds', 'cut', 'peak_db', 'base_db', 'your_label', 'your_detail'];
  for (const slot of SLOTS) head.push(...['model', 'status', 'labels', 'verdict', 'first_label_ms', 'total_ms'].map((c) => `${slot}_${c}`));
  const lines = [head.join(',')];
  for (const { session, clip } of rows) {
    const label = clip.label?.skipped ? 'skipped' : clip.label?.sounds?.join('+') ?? '';
    const row = [session.id, session.startedAt, clip.id, clip.t, clip.seconds, clip.cut ? 'yes' : '', clip.peakDb, clip.baseDb, label, clip.label?.detail ?? ''];
    for (const slot of SLOTS) {
      const r = clip.results?.[slot];
      const sc = r ? scoreAnswer(r, clip.label) : null;
      row.push(r ? modelName(session.compare, slot, r) : '', r?.status ?? '', (r?.answer?.sounds ?? []).map((s) => s.label).join('+'), sc?.verdict ?? '', r?.firstLabelMs, r?.totalMs);
    }
    lines.push(row.map(csvCell).join(','));
  }
  return `${lines.join('\n')}\n`;
}

// Older records also hold Google's token counts: they're left out of exports.
export function withoutTokens(compare) {
  if (!compare?.clips) return compare;
  return { ...compare, clips: compare.clips.map((c) => ({ ...c, results: Object.fromEntries(Object.entries(c.results ?? {}).map(([k, r]) => [k, r && (({ tokens, ...rest }) => rest)(r)])) })) };
}

export function toJson(sessions, summary) {
  return JSON.stringify({
    exported: new Date().toISOString(),
    scoring: 'right 1, later or close 0.5, wrong 0 (no answer counts as wrong); skipped clips not scored',
    summary: summary.map(({ firstMs, totalMs, ...m }) => m),
    sessions: sessions.map((s) => ({ id: s.id, startedAt: s.startedAt, level: s.level, minutes: s.minutes, compare: withoutTokens(s.compare) })),
  }, null, 2);
}

/* ---------- shown on the screen ---------- */

export const pct = (n, of) => (of ? `${Math.round((n / of) * 100)}%` : '—');
const secs = (ms) => (ms == null ? '—' : ms < 1000 ? `${ms} ms` : `${(ms / 1000).toFixed(1)} s`);

// The table's rows: [label, value per model, note?]. Used on the screen and in "Copy as text".
export function tableRows(summary) {
  const g = (m, fn) => (m.gemini ? fn() : 'n/a');
  const l = (fn) => (m) => (m.labelled ? fn(m) : '—'); // accuracy needs labelled clips
  return [
    ['Score (out of 100)', l((m) => String(m.score)), 'right = 1, later guess or same group = ½, wrong or no answer = 0'],
    ['First guess right', l((m) => `${pct(m.right, m.labelled)} (${m.right} of ${m.labelled})`)],
    ['Right in a later guess', l((m) => pct(m.later, m.labelled))],
    ['Same group only', l((m) => pct(m.close, m.labelled))],
    ['Wrong or no answer', l((m) => pct(m.wrong, m.labelled))],
    ['Clips heard', (m) => String(m.asked)],
    ['Valid JSON, first try', (m) => g(m, () => pct(m.valid, m.asked - m.error))],
    ['Valid after one retry', (m) => g(m, () => pct(m.valid + m.retried, m.asked - m.error))],
    ['No answer (error, timeout)', (m) => g(m, () => `${m.error} of ${m.asked}`)],
    ['Time to first label (median)', (m) => secs(m.medianFirstMs)],
    ['Total time (median)', (m) => secs(m.medianTotalMs)],
  ].map(([label, fn, note]) => ({ label, values: summary.map(fn), note }));
}

// A plain-text (Markdown) table, for pasting into a note or a message.
export function toMarkdown(summary, { sessions, clips, labelled }) {
  const rows = tableRows(summary);
  const head = `| | ${summary.map((m) => m.model).join(' | ')} |`;
  const sep = `|---|${summary.map(() => '---').join('|')}|`;
  const body = rows.map((r) => `| ${r.label} | ${r.values.join(' | ')} |`);
  return [`Shhanti · Compare sound models · ${sessions} ${sessions === 1 ? 'session' : 'sessions'}, ${clips} clips, ${labelled} labelled`, '', head, sep, ...body, '', 'Score: right first guess = 1, right in a later guess or same group = ½, wrong or no answer = 0.'].join('\n');
}
