// The agent loop behind Word Weave (quiz.html).
//
//   request → Gemini → tool call → tool result → Gemini → … → final answer
//
// Every query carries the whole conversation so far: the request, each of Gemini's replies exactly as it
// came (its thought signatures must go back unchanged) and each tool's result. onStep reports every step,
// which is what the page shows as "Gemini's steps" and what "Copy the log" copies.

import { GOODBYES } from './quiz-lines.js';

const API = 'https://generativelanguage.googleapis.com/v1beta';
const ANSWER_LIMIT_MS = 20000; // a longer silence would break the game: it ends kindly instead
const MAX_NUDGES = 2; // how often Gemini is told to carry on when it stops in the middle of a game
const MAX_QUERIES = 40; // far more than a normal game needs (11 for three rounds)
const BUSY = new Set([500, 502, 503, 504]);

export const SYSTEM_PROMPT = `You run Word Weave, a calm listening quiz inside a meditation app. The player picks words from a list on the screen, then closes their eyes and hears only what the tools play. You act only through the tools.

One game:
1. offer_words, so the player can pick. The request says how many words.
2. play_pattern with the words they picked.
3. ask_count for the same round. Call it right after play_pattern: it waits for the sound to finish.
4. check_count with the numbers the player said.
5. For the next round, go back to step 2 with the same words. Don't offer the words again unless the player asks to change them.

A game has three rounds, and each must be longer than the one before. You choose how:
- All correct: make a big step. Add a longer pattern, such as jata.
- Every number right or one away: make a small step. Add one krama.
- Further away: make the smallest step you can.
- Round 1 is short: one or two kramas.
From round 2, also choose the remark that fits how the last round went.

Listening to the player:
- Their replies are attached as audio, usually in Indian English, and may include "umm", "and" or "or". Work out what they meant.
- Never guess a number they didn't say, and never correct their numbers. If one is missing, check_count tells you what to do.
- Each spoken reply comes with background_noise. If noise or unclear speech means you can't be sure of a word or a number, don't guess: call the same tool again with reason noisy or unclear. If you can hear them well enough, carry on.
- If the player says stop, or asks to end, stop calling tools.

When a tool returns an error, read it and fix that one thing.

Call one tool at a time. When the game is over, reply with exactly one of these sentences and nothing else. A recorded voice says it to the player, so don't change a word:
${GOODBYES.map((g) => `- ${g}`).join('\n')}
Use the first only if every round was all correct.`;

export class AgentError extends Error {
  constructor(kind, message) {
    super(message);
    this.kind = kind; // 'key' | 'quota' | 'model' | 'busy' | 'timeout' | 'network' | 'reply' | 'stopped'
  }
}

function httpError(status, body) {
  const detail = body?.error?.message?.trim() ?? '';
  const reason = body?.error?.details?.find((d) => d.reason)?.reason;
  if (reason === 'API_KEY_INVALID' || status === 401 || status === 403) return new AgentError('key', 'Google refused your key. Press “Check again” next to the key, or paste a new one.');
  if (status === 429) return new AgentError('quota', 'Your key has reached Google\'s limit for now. Wait a minute and try again, or choose another model.');
  if (status === 404) return new AgentError('model', 'This model isn\'t available to your key. Choose another one.');
  if (status >= 500) return new AgentError('busy', 'Google is busy at the moment. Try again in a minute.');
  return new AgentError('reply', `Google couldn't use the request (${status}${detail ? `: ${detail.slice(0, 200)}` : ''}).`);
}

const pause = (ms, signal) => new Promise((resolve) => {
  const t = setTimeout(resolve, ms);
  signal?.addEventListener('abort', () => { clearTimeout(t); resolve(); }, { once: true });
});

// Gemini 3 and later take sound inside a tool's result. Older models need it beside the result.
const soundInside = (model) => !/^gemini-[12](\D|$)/.test(model);
const thinksByLevel = (model) => !/^gemini-[12](\D|$)/.test(model);
const refusedLevel = new Set(); // models that refused thinkingLevel: asked again without it

// One query. → Gemini's reply content { role: 'model', parts }, unchanged.
export async function askGemini({ key, model, contents, declarations, system = SYSTEM_PROMPT, forceTool = false, signal, limitMs = ANSWER_LIMIT_MS }) {
  const until = performance.now() + limitMs;
  for (let attempt = 1; ; attempt++) {
    const low = thinksByLevel(model) && !refusedLevel.has(model);
    const ctrl = new AbortController();
    const stop = () => ctrl.abort();
    signal?.addEventListener('abort', stop, { once: true });
    const timer = setTimeout(stop, Math.max(0, until - performance.now()));
    let res;
    let body;
    try {
      res = await fetch(`${API}/models/${encodeURIComponent(model)}:generateContent`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-goog-api-key': key }, // the key is never in the address
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: system }] },
          contents,
          tools: [{ functionDeclarations: declarations }],
          toolConfig: { functionCallingConfig: { mode: forceTool ? 'ANY' : 'AUTO' } },
          generationConfig: { maxOutputTokens: 4096, ...(low ? { thinkingConfig: { thinkingLevel: 'low' } } : {}) },
        }),
        signal: ctrl.signal,
      });
      body = await res.json().catch(() => null);
    } catch {
      if (signal?.aborted) throw new AgentError('stopped', 'The game was stopped.');
      if (ctrl.signal.aborted) throw new AgentError('timeout', 'Gemini took too long to answer.');
      throw new AgentError('network', 'Couldn\'t reach Google. Check your internet connection.');
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener('abort', stop);
    }
    if (res.ok) {
      const cand = body?.candidates?.[0];
      if (cand?.content?.parts?.length) return { content: cand.content, usage: body.usageMetadata ?? null };
      if (body?.promptFeedback?.blockReason) throw new AgentError('reply', 'Google blocked this request.');
      if (attempt >= 2) throw new AgentError('reply', `Gemini sent an empty reply${cand?.finishReason ? ` (${cand.finishReason})` : ''}.`);
      continue;
    }
    if (low && res.status === 400 && /thinking/i.test(body?.error?.message ?? '')) { refusedLevel.add(model); continue; }
    if (BUSY.has(res.status) && attempt < 3 && until - performance.now() > 3000) { await pause(1500, signal); continue; }
    throw httpError(res.status, body);
  }
}

// What goes back to Gemini for one tool call: the result, with the player's voice if there is one.
export function toolReply(model, call, out) {
  const fr = { name: call.name, response: out.error ? { error: out.error } : out.result };
  if (call.id) fr.id = call.id;
  const parts = [{ functionResponse: fr }];
  if (out.audio) {
    const sound = { inlineData: { mimeType: out.audio.mimeType, data: out.audio.data } };
    if (soundInside(model)) fr.parts = [sound];
    else parts.push(sound);
  }
  return parts;
}

// Plays one game. onStep({ type, query, … }) with type: 'request' | 'query' | 'reply' | 'thought' |
// 'tool_call' | 'tool_result' | 'nudge' | 'answer'. Resolves with Gemini's final sentence; throws AgentError.
export async function runAgent({ key, model, request, tools, onStep = () => {}, signal, ask = askGemini }) {
  const contents = [{ role: 'user', parts: [{ text: request }] }];
  onStep({ type: 'request', text: request });
  let nudges = 0;
  for (let query = 1; query <= MAX_QUERIES; query++) {
    const sentAt = performance.now();
    onStep({ type: 'query', query, messages: contents.length });
    // A game always starts with a tool. After that Gemini may also answer in words, to say goodbye.
    const { content } = await ask({ key, model, contents, declarations: tools.declarations, signal, forceTool: query === 1 });
    if (signal?.aborted) throw new AgentError('stopped', 'The game was stopped.');
    const ms = Math.round(performance.now() - sentAt);
    onStep({ type: 'reply', query, ms });
    contents.push(content);
    const text = content.parts.filter((p) => typeof p.text === 'string' && !p.thought).map((p) => p.text).join('').trim();
    const calls = content.parts.filter((p) => p.functionCall).map((p) => p.functionCall);
    if (!calls.length) {
      // Words in the middle of a game would leave the player in silence: Gemini is told to carry on.
      const nudge = nudges < MAX_NUDGES ? tools.unfinished(text) : null;
      if (nudge) {
        nudges += 1;
        if (text) onStep({ type: 'thought', query, text, ms });
        onStep({ type: 'nudge', query, text: nudge });
        contents.push({ role: 'user', parts: [{ text: nudge }] });
        continue;
      }
      onStep({ type: 'answer', query, text, ms });
      return text;
    }
    if (text) onStep({ type: 'thought', query, text, ms });
    const replies = [];
    for (const call of calls) {
      const { why, ...args } = call.args ?? {};
      if (why) onStep({ type: 'thought', query, text: why, ms });
      onStep({ type: 'tool_call', query, name: call.name, args, ms });
      const out = await tools.run(call.name, args);
      if (signal?.aborted) throw new AgentError('stopped', 'The game was stopped.');
      onStep({ type: 'tool_result', query, name: call.name, error: out.error ?? null, result: out.result ?? null, voiceSec: out.audio?.seconds ?? null, noise: out.result?.background_noise ?? null });
      replies.push(...toolReply(model, call, out));
    }
    contents.push({ role: 'user', parts: replies });
  }
  throw new AgentError('reply', 'The game went on for too long.');
}

/* ---------- the log: every query, reply, tool call and result, as text ---------- */

export function logText(steps, { model, version, date = new Date() } = {}) {
  const out = [`Word Weave log · Shhanti ${version ?? ''} · ${model} · ${date.toISOString().slice(0, 16).replace('T', ' ')} UTC`,
    'Every query carries the whole conversation before it. Voice replies are sent to Gemini but are never kept in this log.', ''];
  for (const s of steps) {
    if (s.type === 'request') out.push(`PLAYER'S REQUEST: ${s.text}`, '');
    else if (s.type === 'query') out.push(`--- Query ${s.query} (sent with ${s.messages} earlier message${s.messages === 1 ? '' : 's'}) ---`);
    else if (s.type === 'thought') out.push(`THOUGHT: ${s.text}`);
    else if (s.type === 'nudge') out.push(`REMINDER TO GEMINI: ${s.text}`, '');
    else if (s.type === 'tool_call') out.push(`TOOL CALL: ${s.name}(${JSON.stringify(s.args)})  [Gemini took ${(s.ms / 1000).toFixed(1)} s]`);
    else if (s.type === 'tool_result') {
      out.push(`TOOL RESULT: ${s.error ? `ERROR: ${s.error}` : JSON.stringify(s.result)}${s.voiceSec ? `  [voice reply, ${s.voiceSec} s]` : ''}`, '');
    } else if (s.type === 'answer') out.push(`FINAL ANSWER: ${s.text}`);
    else if (s.type === 'stopped') out.push(`GAME ENDED: ${s.text}`);
  }
  return `${out.join('\n')}\n`;
}
