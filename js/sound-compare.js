// Validate AI models (validate.html, for testing and R&D only: meditation sessions never use this):
// three models name the same sound clip, YAMNet on this computer and two Gemini models through the
// user's own key. Every answer has the same JSON shape and the same sound IDs (js/sound-ids.js):
//   {"sounds": [{"label": "dog", "confidence": 0.9, "detail": "small dog barking, close by"}]}
// Gemini streams its answer; the app checks it against the rules, asks once more with the exact
// errors when it fails, and records time to the first label and total time.
import { ALL_IDS, labelGuide, yamnetAnswer } from './sound-ids.js';
import { classify } from './classifier.js';

const API = 'https://generativelanguage.googleapis.com/v1beta';
export const DETAIL_MAX = 80;
const TIMEOUT_MS = 20000;

// Gemini's structured output: the answer can only use these fields and labels.
export const ANSWER_SCHEMA = {
  type: 'OBJECT',
  properties: {
    sounds: {
      type: 'ARRAY',
      minItems: 1,
      maxItems: 3,
      items: {
        type: 'OBJECT',
        properties: {
          label: { type: 'STRING', enum: ALL_IDS },
          confidence: { type: 'NUMBER', minimum: 0, maximum: 1 },
          detail: { type: 'STRING', maxLength: DETAIL_MAX },
        },
        required: ['label', 'confidence', 'detail'],
        propertyOrdering: ['label', 'confidence', 'detail'],
      },
    },
  },
  required: ['sounds'],
};

export const SYSTEM_PROMPT = `You identify sounds in short recordings from a room where someone is meditating, usually in India.
Listen to the clip and report up to three different sounds you can clearly hear, the most prominent first.

Use only these labels:
${labelGuide()}

Rules:
- "label" is exactly one of the labels above. Each label at most once.
- "confidence" is a number from 0 to 1.
- "detail" is always included: a few words on what you heard (at most ${DETAIL_MAX} characters). For "other" it must say what the sound was.
- "silence" is used alone, when nothing clear can be heard.
Reply with JSON only, in this shape: {"sounds": [{"label": "dog", "confidence": 0.9, "detail": "small dog barking, close by"}]}`;

const ASK = 'What sounds are in this clip?';

/* ---------- checking an answer ---------- */

// Returns the list of rule breaks (empty when the answer is valid).
export function checkAnswer(answer) {
  const errors = [];
  if (!answer || typeof answer !== 'object' || Array.isArray(answer)) return ['the reply must be a JSON object'];
  const { sounds } = answer;
  if (!Array.isArray(sounds)) return ['"sounds" must be a list'];
  if (sounds.length < 1 || sounds.length > 3) errors.push(`"sounds" must have 1 to 3 items, not ${sounds.length}`);
  const seen = new Set();
  sounds.forEach((s, i) => {
    const at = `sounds[${i}]`;
    if (!s || typeof s !== 'object') { errors.push(`${at} must be an object`); return; }
    if (!ALL_IDS.includes(s.label)) errors.push(`${at}.label "${s.label}" is not one of the allowed labels`);
    else if (seen.has(s.label)) errors.push(`${at}.label "${s.label}" appears twice`);
    seen.add(s.label);
    if (typeof s.confidence !== 'number' || !(s.confidence >= 0 && s.confidence <= 1)) errors.push(`${at}.confidence must be a number from 0 to 1`);
    // "detail" is required, as in ANSWER_SCHEMA (it may be empty, except for "other").
    if (typeof s.detail !== 'string') errors.push(`${at}.detail is required and must be text`);
    else if (s.detail.length > DETAIL_MAX) errors.push(`${at}.detail is longer than ${DETAIL_MAX} characters`);
    if (s.label === 'other' && !String(s.detail ?? '').trim()) errors.push(`${at}.detail must say what the sound was when the label is "other"`);
  });
  if (seen.has('silence') && sounds.length > 1) errors.push('"silence" must be the only sound');
  return errors;
}

// Strict: the reply text must be the JSON itself (a code fence or a sentence around it counts as a failure).
export function parseAnswer(text) {
  let answer;
  try {
    answer = JSON.parse(text);
  } catch (err) {
    return { answer: null, errors: [`the reply is not valid JSON (${err.message})`] };
  }
  const errors = checkAnswer(answer);
  if (!errors.length) answer.sounds.sort((a, b) => b.confidence - a.confidence);
  return { answer, errors };
}

/* ---------- Gemini ---------- */

const modelId = (m) => String(m).replace(/^models\//, '');

// Reads Google's server-sent events: calls onText(textSoFar) as pieces arrive; returns the final text and usage.
// trace (optional) notes how far the answer got: events received, when the first one and the first text came.
async function readStream(res, onText, signal, trace = {}, now = () => performance.now()) {
  const reader = res.body.getReader();
  const stop = () => reader.cancel().catch(() => {});
  signal?.addEventListener('abort', stop, { once: true });
  const decoder = new TextDecoder();
  let buf = '';
  let text = '';
  let usage = null;
  let finish = null;
  let blocked = null;
  const handle = (event) => {
    const data = event.split(/\r?\n/).filter((l) => l.startsWith('data:')).map((l) => l.slice(5).trim()).join('');
    if (!data) return;
    let msg;
    try { msg = JSON.parse(data); } catch { return; }
    trace.events = (trace.events ?? 0) + 1;
    trace.firstEventAt ??= now();
    const cand = msg.candidates?.[0];
    const piece = (cand?.content?.parts ?? []).filter((p) => !p.thought && typeof p.text === 'string').map((p) => p.text).join('');
    if (piece) {
      trace.firstTextAt ??= now();
      text += piece;
      onText(text);
    }
    if (cand?.finishReason) finish = trace.finish = cand.finishReason;
    if (msg.usageMetadata) usage = msg.usageMetadata;
    if (msg.promptFeedback?.blockReason) blocked = msg.promptFeedback.blockReason;
  };
  for (;;) {
    const { value, done } = await reader.read();
    if (signal?.aborted) throw new Error('aborted');
    if (done) break;
    buf += decoder.decode(value, { stream: true });
    const events = buf.split(/\r?\n\r?\n/);
    buf = events.pop();
    events.forEach(handle);
  }
  if (buf.trim()) handle(buf);
  signal?.removeEventListener('abort', stop);
  return { text, usage, finish, blocked };
}

function httpMessage(status, body) {
  const msg = body?.error?.message || '';
  if (status === 429) return 'rate limit or quota reached';
  if (status === 403) return 'the key was refused';
  if (status === 404) return 'this model is not available to your key';
  if (status === 503) return 'Google was busy, 503';
  if (status >= 500) return `Google had an error, ${status}`;
  return `HTTP ${status}${msg ? `: ${msg.trim().replace(/\.$/, '').slice(0, 160)}` : ''}`;
}

// Google's 5xx answers ("this model is currently experiencing high demand") are usually brief.
const BUSY = new Set([500, 502, 503, 504]);
const BUSY_PAUSE_MS = 1500;

function pause(ms, signal) {
  return new Promise((resolve, reject) => {
    const fail = () => { clearTimeout(t); reject({ kind: 'timeout', message: 'no answer in time' }); };
    const t = setTimeout(() => { signal.removeEventListener('abort', fail); resolve(); }, ms);
    signal.addEventListener('abort', fail, { once: true });
  });
}

/* ---------- thinking ----------
   Gemini 3 and later think before they answer, by default (medium or high on Flash). While they think
   the stream is silent, and thinking tokens count against maxOutputTokens: a long think can use up the
   whole budget, or the time limit, before any answer comes. Naming a short list of sounds needs little
   thought, so by default the app asks these models to think "low" (a level every Gemini 3 model
   accepts) and leaves room for the answer. thinking: 'low' (default) or 'default' (the model's own). */
export const THINKING = ['low', 'default'];
const THINKING_MODELS = /^gemini-([3-9]|\d\d)/; // Gemini 3 and later take thinkingLevel
const noThinkingLevel = new Set(); // models that refused thinkingLevel: asked again without it
const thinkingSent = (model, thinking) => thinking === 'low' && THINKING_MODELS.test(modelId(model)) && !noThinkingLevel.has(modelId(model));
// Room for the answer: about 120 tokens of JSON, plus the model's thinking.
const outputBudget = (model, thinking) => (thinkingSent(model, thinking) ? 2048 : thinking === 'default' ? 8192 : 1024);

// One streaming request. Returns {text, usage, finish} or throws {kind:'http'|'network'|'timeout', message}.
// trace (optional): filled in with how far it got, so a timeout can say where it stalled.
async function streamOnce({ key, model, contents, enforce, thinking = 'low', onText, signal, trace = {}, now = () => performance.now() }) {
  const low = thinkingSent(model, thinking);
  const body = {
    systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
    contents,
    generationConfig: {
      temperature: 0,
      maxOutputTokens: outputBudget(model, thinking),
      ...(low ? { thinkingConfig: { thinkingLevel: 'low' } } : {}),
      ...(enforce ? { responseMimeType: 'application/json', responseSchema: ANSWER_SCHEMA } : {}),
    },
  };
  trace.sentAt = now();
  trace.headersAt = null;
  let res;
  try {
    res = await fetch(`${API}/models/${encodeURIComponent(modelId(model))}:streamGenerateContent?alt=sse`, {
      method: 'POST',
      // The key goes in a header, never in the address.
      headers: { 'content-type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify(body),
      signal,
    });
  } catch (err) {
    throw { kind: signal?.aborted ? 'timeout' : 'network', message: signal?.aborted ? 'no answer in time' : 'could not reach Google' };
  }
  trace.headersAt = now();
  if (!res.ok) {
    const errBody = await res.json().catch(() => null);
    // A model that doesn't take thinkingLevel: remember it, and ask again without it.
    if (low && res.status === 400 && /thinking/i.test(errBody?.error?.message ?? '')) {
      noThinkingLevel.add(modelId(model));
      trace.thinkingRefused = true;
      return streamOnce({ key, model, contents, enforce, thinking, onText, signal, trace, now });
    }
    throw { kind: 'http', status: res.status, message: httpMessage(res.status, errBody) };
  }
  trace.thinkingLow = low;
  try {
    return await readStream(res, onText, signal, trace, now);
  } catch {
    throw { kind: signal?.aborted ? 'timeout' : 'network', message: signal?.aborted ? 'no answer in time' : 'the answer stream broke off' };
  }
}

const FIRST_LABEL = /"label"\s*:\s*"([a-z_]+)"/;

// What the app sends back when a reply fails the check: the exact errors, and the shape again.
export const retryPrompt = (errors) => `That reply broke the rules: ${errors.join('; ')}. Reply again with JSON only, in the required shape.`;

// Asks one Gemini model about one clip: stream, check, one retry with the errors. If Google says
// it's busy (5xx), it waits 1.5 s and asks once more; that doesn't count as a format retry.
// Result: {source, model, status: 'valid'|'retried'|'invalid'|'error', answer, errors, error,
//          firstLabel, firstLabelMs, totalMs, attempts, busyRetries, replies}
// signal: aborts the request from outside (e.g. the session ended and its answers are no longer awaited).
// firstLabel/firstLabelMs come from the reply that was accepted, timed from the first request: a label
// streamed in a reply that was then rejected (or one outside the allowed labels) never counts.
// thinking: 'low' (default) or 'default' (see THINKING). The result's trace says how the last request
// went: ms to Google's first reply (headers), to the first streamed event and the first text, the events
// received, the finish reason, and whether thinking was set low.
// onStream(textSoFar, attempt): the reply as it streams in. onChecked({attempt, text, errors, retry}):
// each finished reply's check (retry: the message sent back, when there is a retry).
// limitMs: the time limit named in a timeout's message (the whole limit, when this request has only part of it).
// out.tries: one entry per reply, {text, errors, events, firstTextMs, ms, finish, retry?}, ms from t0.
export async function askGemini({ key, model, wavBase64, enforce = true, thinking = 'low', onFirstLabel = () => {}, onRetry = () => {}, onStream = () => {}, onChecked = () => {}, timeoutMs = TIMEOUT_MS, now = () => performance.now(), signal, limitMs = timeoutMs }) {
  const t0 = now();
  const out = { source: 'gemini', model: modelId(model), status: 'error', answer: null, errors: [], error: null, firstLabel: null, firstLabelMs: null, totalMs: null, attempts: 0, busyRetries: 0, replies: [], tries: [], thinking, trace: null };
  let trace = {};
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  const cancel = () => ctrl.abort();
  if (signal?.aborted) ctrl.abort();
  else signal?.addEventListener('abort', cancel, { once: true });
  let seen = null; // this attempt's first allowed label: {label, ms}
  const onText = (text) => {
    onStream(text, out.attempts);
    if (seen) return;
    const m = FIRST_LABEL.exec(text);
    if (m && ALL_IDS.includes(m[1])) {
      seen = { label: m[1], ms: Math.round(now() - t0) };
      onFirstLabel(seen.label, seen.ms);
    }
  };
  const contents = [{ role: 'user', parts: [{ inlineData: { mimeType: 'audio/wav', data: wavBase64 } }, { text: ASK }] }];
  const once = () => {
    trace = {};
    return streamOnce({ key, model, contents, enforce, thinking, onText, signal: ctrl.signal, trace, now });
  };
  const ask = async () => {
    try {
      return await once();
    } catch (err) {
      if (err?.kind !== 'http' || !BUSY.has(err.status) || out.busyRetries) throw err;
      out.busyRetries = 1;
      onRetry([err.message]);
      await pause(BUSY_PAUSE_MS, ctrl.signal);
      return once();
    }
  };
  try {
    for (let attempt = 1; attempt <= 2; attempt += 1) {
      out.attempts = attempt;
      seen = null;
      const r = await ask();
      out.replies.push(r.text);
      const { answer, errors } = r.blocked ? { answer: null, errors: [`Google blocked the request (${r.blocked})`] }
        : !r.text && r.finish ? { answer: null, errors: [`empty reply (${r.finish})`] }
          : r.finish === 'MAX_TOKENS' ? { answer: null, errors: ['the reply was cut off: thinking and the answer used up its length limit'] }
            : parseAnswer(r.text);
      out.answer = errors.length ? null : answer;
      out.errors = errors;
      const retry = errors.length && !r.blocked && attempt === 1 ? retryPrompt(errors) : null;
      const at = (x) => (x == null ? null : Math.round(x - t0));
      out.tries.push({ text: r.text, errors, events: trace.events ?? 0, firstTextMs: at(trace.firstTextAt), ms: Math.round(now() - t0), finish: r.finish ?? null, ...(retry ? { retry } : {}) });
      onChecked({ attempt, text: r.text, errors, retry });
      if (!errors.length) {
        out.status = attempt === 1 ? 'valid' : 'retried';
        // The label as it streamed in; if the stream never showed one in a form the pattern catches,
        // the reply's first sound, timed at the end of the reply.
        out.firstLabel = seen?.label ?? answer.sounds[0].label;
        out.firstLabelMs = seen?.ms ?? Math.round(now() - t0);
        break;
      }
      out.status = 'invalid';
      if (r.blocked || attempt === 2) break;
      onRetry(errors);
      contents.push({ role: 'model', parts: [{ text: r.text || '(empty)' }] });
      contents.push({ role: 'user', parts: [{ text: retry }] });
    }
  } catch (err) {
    out.status = out.attempts > 1 ? 'invalid' : 'error'; // a failed retry still leaves the first reply invalid
    out.error = err?.kind === 'timeout' && !signal?.aborted ? stalled(trace, limitMs) : err?.message || String(err);
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', cancel);
    out.totalMs = Math.round(now() - t0);
    out.trace = traceSummary(trace);
  }
  return out;
}

// Where a request that ran out of time had got to.
function stalled(trace, timeoutMs) {
  const s = `${Math.round(timeoutMs / 1000)} s`;
  if (!trace.headersAt) return `no answer in ${s}: Google hadn't started replying`;
  if (!trace.events) return `no answer in ${s}: Google accepted it but sent nothing yet${trace.thinkingLow === false ? ' (probably still thinking)' : ''}`;
  if (!trace.firstTextAt) return `no answer in ${s}: still thinking, no answer text yet`;
  return `no answer in ${s}: the answer was still streaming in`;
}

const traceSummary = (t) => {
  if (!t?.sentAt) return null;
  const ms = (x) => (x == null ? null : Math.round(x - t.sentAt));
  return { headersMs: ms(t.headersAt), firstEventMs: ms(t.firstEventAt), firstTextMs: ms(t.firstTextAt), events: t.events ?? 0, finish: t.finish ?? null, thinkingLow: Boolean(t.thinkingLow), ...(t.thinkingRefused ? { thinkingRefused: true } : {}) };
};

/* ---------- YAMNet on the same clip ---------- */

export function askYamnet({ classifier, samples, sampleRate, now = () => performance.now() }) {
  const t0 = now();
  const out = { source: 'yamnet', model: 'YAMNet', status: 'valid', answer: null, errors: [], error: null, firstLabel: null, firstLabelMs: null, totalMs: null, attempts: 1, top: [] };
  try {
    const cats = classify(classifier, samples, sampleRate);
    out.top = cats.slice(0, 5).map((c) => ({ name: c.name, score: Math.round(c.score * 100) / 100 }));
    out.answer = yamnetAnswer(cats);
    out.firstLabel = out.answer.sounds[0].label;
  } catch (err) {
    out.status = 'error';
    out.error = err?.message || String(err);
  }
  out.totalMs = Math.round(now() - t0);
  out.firstLabelMs = out.totalMs;
  return out;
}

/* ---------- helpers for the Validate AI models page ---------- */

// Bytes → base64, for the clip sent to Gemini (in pieces: a whole clip at once overflows the call stack).
export function toBase64(bytes) {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

// What a saved run keeps of one answer: the answer, timings and the check's results, not the raw stream.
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

/* ---------- which models the key can use ---------- */

// A Gemini model that takes an audio clip and answers with text (generateContent).
export function isAudioModel(id, methods = []) {
  return methods.includes('generateContent') && /^gemini/.test(id) && !/(embed|image|tts|live|audio|vision|robotics|computer)/.test(id);
}

// Gemini models that take audio and answer with text through generateContent, best guesses first.
export async function listAudioModels(key, { timeoutMs = 12000 } = {}) {
  const names = [];
  let pageToken = '';
  const signal = AbortSignal.timeout(timeoutMs);
  do {
    const res = await fetch(`${API}/models?pageSize=1000${pageToken ? `&pageToken=${encodeURIComponent(pageToken)}` : ''}`, { headers: { 'x-goog-api-key': key }, signal })
      .catch(() => { throw new Error(signal.aborted ? 'Google didn\'t answer in time' : 'couldn\'t reach Google'); });
    const body = await res.json().catch(() => null);
    if (!res.ok) throw new Error(httpMessage(res.status, body));
    for (const m of body?.models ?? []) {
      const id = modelId(m.name);
      if (isAudioModel(id, m.supportedGenerationMethods)) names.push(id);
    }
    pageToken = body?.nextPageToken || '';
  } while (pageToken);
  return names;
}

// A default pair: the newest Flash and the newest Flash-Lite (stable names before previews).
export function pickPair(names) {
  const rank = (id) => {
    const v = parseFloat((/gemini-(\d+(?:\.\d+)?)/.exec(id) || [])[1] || '0');
    return v * 10 - (/preview|exp/.test(id) ? 1 : 0) - (/-\d{3}$|-\d{2}-\d{4}$/.test(id) ? 0.5 : 0);
  };
  const best = (test) => names.filter(test).sort((x, y) => rank(y) - rank(x))[0] ?? null;
  const lite = best((n) => /flash-lite/.test(n));
  const flash = best((n) => /flash/.test(n) && !/flash-lite/.test(n));
  return [flash, lite].filter(Boolean).length === 2 ? [flash, lite] : names.slice(0, 2);
}
