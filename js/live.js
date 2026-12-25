// The user's own Gemini key, for two pages: Word Weave (quiz.html), where Gemini runs the quiz and hears
// the player's replies, and Validate AI models (validate.html, testing and R&D only), where Gemini models
// name the sounds in fixed clips. Meditation sessions never use the key. This file holds the key setup:
// checking a key with Google, and the key form on those pages.
// The key is stored only in this browser (store.js getLiveKey) and is sent only to Google's Gemini
// API, never anywhere else.
import { getLiveKey, setLiveKey, removeLiveKey } from './store.js';
import { LIVE_KEY_URL } from './config.js';
import { isAudioModel } from './sound-compare.js';

const GEMINI_API = 'https://generativelanguage.googleapis.com/v1beta';

// Only a light check: Google's key formats change (older keys start with "AIza", newer ones don't),
// so whether a key is real is left to Google (checkKey). This just catches a stray paste:
// one piece of text with no spaces, of a plausible length.
export const keyLooksRight = (key) => /^\S{20,200}$/.test(key);
export const maskKey = (key) => (key ? `…${key.slice(-4)}` : '');

// Asks Google which models this key can use. It's free and sends nothing but the key.
// Returns { ok, audioModels, message }: the Gemini models that can classify a sound clip.
export async function checkKey(key) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 12000);
  try {
    const audioModels = [];
    let pageToken = '';
    let total = 0;
    do {
      const url = `${GEMINI_API}/models?pageSize=1000${pageToken ? `&pageToken=${encodeURIComponent(pageToken)}` : ''}`;
      // The key goes in a header, not the address, so it doesn't end up in logs or history.
      const res = await fetch(url, { headers: { 'x-goog-api-key': key }, signal: ctrl.signal });
      const body = await res.json().catch(() => null);
      if (!res.ok) return { ok: false, audioModels: [], message: explainError(res.status, body) };
      for (const m of body?.models || []) {
        total += 1;
        const id = m.name.replace(/^models\//, '');
        if (isAudioModel(id, m.supportedGenerationMethods)) audioModels.push(id);
      }
      pageToken = body?.nextPageToken || '';
    } while (pageToken);
    if (audioModels.length < 2) {
      return { ok: false, audioModels, message: `The key works (${total} ${total === 1 ? 'model' : 'models'}), but ${audioModels.length ? 'only one Gemini model' : 'no Gemini model'} can listen to a sound clip, and comparing needs two. Check that the Gemini API is enabled for this key's project.` };
    }
    return { ok: true, audioModels, message: '' };
  } catch (err) {
    if (err?.name === 'AbortError') return { ok: false, audioModels: [], message: 'Google didn\'t answer in time. Check your internet connection and try again.' };
    return { ok: false, audioModels: [], message: 'Couldn\'t reach Google. Check your internet connection and try again.' };
  } finally {
    clearTimeout(timer);
  }
}

function explainError(status, body) {
  const reason = body?.error?.details?.find((d) => d.reason)?.reason || body?.error?.status || '';
  if (reason === 'API_KEY_INVALID' || status === 400) return 'Google says this key isn\'t valid. Copy it again from Google AI Studio.';
  if (status === 403) return 'Google refused this key. The Gemini API may not be enabled for its project, or the key is restricted to other APIs.';
  if (status === 429) return 'This key has hit Google\'s usage limit for now. Try again later, or check its quota in Google AI Studio.';
  return `Google returned an error (${status}${reason ? `, ${reason}` : ''}).`;
}

// The key form: a password field, Save and check, Remove, and the status of the saved key.
// onChange runs after the saved key changes; label and tag name the field.
export class KeyForm {
  constructor(container, { onChange, label = 'Your Gemini API key', tag = '' } = {}) {
    this.onChange = onChange;
    this.el = container;
    container.classList.add('key-form');
    container.innerHTML = `
      <label class="key-label">${label}${tag ? ` <span class="optional">${tag}</span>` : ''}</label>
      <div class="key-row">
        <input type="password" autocomplete="off" spellcheck="false" placeholder="Paste your key here" aria-label="Your Gemini API key">
        <button class="btn small" type="button" data-act="save">Save and check</button>
      </div>
      <div class="key-saved" hidden>
        <span class="key-mask"></span>
        <button class="btn ghost small" type="button" data-act="recheck">Check again</button>
        <button class="btn ghost small" type="button" data-act="remove">Remove key</button>
      </div>
      <p class="key-status" aria-live="polite"></p>
      <p class="note key-help">No key yet? <a href="${LIVE_KEY_URL}" target="_blank" rel="noopener">Get a free key from Google AI Studio</a>: sign in with a Google account, choose "Create API key", and copy it here.</p>`;
    this.input = container.querySelector('input');
    this.status = container.querySelector('.key-status');
    container.querySelector('[data-act="save"]').addEventListener('click', () => this.save());
    container.querySelector('[data-act="recheck"]').addEventListener('click', () => this.recheck());
    container.querySelector('[data-act="remove"]').addEventListener('click', () => this.remove());
    this.input.addEventListener('keydown', (e) => { if (e.key === 'Enter') this.save(); });
    this.refresh();
  }

  async refresh() {
    const rec = await getLiveKey();
    const saved = this.el.querySelector('.key-saved');
    saved.hidden = !rec?.key;
    this.el.querySelector('.key-row').hidden = Boolean(rec?.key);
    this.el.querySelector('.key-help').hidden = Boolean(rec?.key);
    if (!rec?.key) return this.show('', '');
    this.el.querySelector('.key-mask').textContent = `Key ending ${maskKey(rec.key)}`;
    const n = rec.audioModels?.length ?? 0;
    if (rec.ok && n) return this.show(`Ready: this key can use ${n} Gemini ${n === 1 ? 'model' : 'models'} that can listen to sounds.`, 'ok');
    if (rec.ok) return this.show('Saved before this version: press "Check again" to see which models it can use.', 'warn');
    return this.show(rec.message || 'This key didn\'t pass the check.', 'warn');
  }

  show(text, kind) {
    this.status.textContent = text;
    this.status.className = `key-status${kind ? ` ${kind}` : ''}`;
  }

  async save() {
    const key = this.input.value.trim();
    if (!key) return this.show('Paste your key first.', 'warn');
    if (!keyLooksRight(key)) return this.show('That doesn\'t look like a whole API key: it should be one long piece of text with no spaces. Copy it again from Google AI Studio.', 'warn');
    return this.check(key, { clearInput: true });
  }

  async recheck() {
    const rec = await getLiveKey();
    if (rec?.key) await this.check(rec.key);
  }

  async check(key, { clearInput = false } = {}) {
    this.busy(true);
    this.show('Checking the key with Google…', '');
    const result = await checkKey(key);
    this.busy(false);
    // A key that fails the check is kept only if it was already saved (e.g. a temporary quota limit),
    // so a mistyped key is never stored.
    const prev = await getLiveKey();
    if (result.ok || prev?.key === key) {
      await setLiveKey({ key, ...result, checkedAt: Date.now() });
      if (clearInput) this.input.value = '';
      await this.refresh();
      this.onChange?.();
    } else {
      this.show(result.message, 'warn');
    }
  }

  async remove() {
    await removeLiveKey();
    this.input.value = '';
    await this.refresh();
    this.show('Key removed from this browser.', '');
    this.onChange?.();
  }

  busy(on) {
    for (const b of this.el.querySelectorAll('button')) b.disabled = on;
    this.input.disabled = on;
  }
}
