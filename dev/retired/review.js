// "What did we hear?": after a session with "Compare sound models" on, the user listens to each kept
// clip and picks what was really in it. That label is the true answer the models are scored against
// (the scorecard reads clip.label). The user picks first, without seeing who said what; only after
// saving are YAMNet's and the two Gemini models' answers shown.
//
// The choices offered are the sounds any of the three models named (in alphabetical order, not by
// model), "Nothing clear", and the full list of 52 sounds under "Something else".
import { getHistory, changeSession } from './store.js';
import { getClip, deleteClips } from './clip-store.js';
import { GROUPS, SOUND_IDS, nameOf } from './sound-ids.js';

export const MAX_LABELS = 3;
const GROUP_NAMES = { animals: 'Animals', traffic: 'Traffic', household: 'Around the home', voices: 'Voices', body: 'Body sounds', weather: 'Weather', interruptions: 'Interruptions' };

// A label: { sounds: [ids], detail? (for "other"), at } or { skipped: true, at }.
export function checkLabel(sounds, detail = '') {
  if (!sounds.length) return 'Pick at least one sound, or "Nothing clear".';
  if (sounds.length > MAX_LABELS) return `Pick at most ${MAX_LABELS}.`;
  if (sounds.includes('silence') && sounds.length > 1) return '"Nothing clear" goes on its own.';
  if (sounds.includes('other') && !detail.trim()) return 'Say in a few words what the other sound was.';
  return '';
}

// The kept clips whose audio is still on this computer, waiting for a label (all: labelled ones too),
// from every session or just one. Newest session first, clips in session order.
export async function reviewItems({ sessionId = null, all = false } = {}) {
  const history = await getHistory();
  const sessions = history.filter((h) => h.compare?.clips?.length && (!sessionId || h.id === sessionId)).reverse();
  const items = [];
  for (const s of sessions) {
    for (const clip of s.compare.clips) {
      if (!clip.kept || (!all && clip.label)) continue;
      let stored = null;
      try {
        stored = await getClip(clip.id);
      } catch {
        /* IndexedDB unavailable */
      }
      if (stored?.wav) items.push({ sessionId: s.id, startedAt: s.startedAt, models: s.compare.models, clip, wav: stored.wav });
    }
  }
  return items;
}

export async function pendingCount() {
  return (await reviewItems()).length;
}

// Saves one clip's label into its session's history record.
function saveLabel(sessionId, clipId, label) {
  return changeSession(sessionId, (s) => {
    const clip = s.compare?.clips?.find((c) => c.id === clipId);
    if (clip) clip.label = label;
  });
}

// The sounds the three models named for a clip, without saying who named them.
function suggestions(clip) {
  const ids = new Set();
  for (const slot of ['yamnet', 'a', 'b']) {
    for (const s of clip.results?.[slot]?.answer?.sounds ?? []) if (s.label !== 'silence' && s.label !== 'other') ids.add(s.label);
  }
  return [...ids].sort((x, y) => nameOf(x).localeCompare(nameOf(y)));
}

function sessionWhen(startedAt) {
  if (!startedAt) return 'a session';
  const d = new Date(startedAt);
  const days = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(d).setHours(0, 0, 0, 0)) / 86400000);
  const time = d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  if (days === 0) return `today's ${time} session`;
  if (days === 1) return `yesterday's ${time} session`;
  return `the ${d.toLocaleDateString([], { weekday: 'long' })} ${time} session`;
}

const atTime = (t) => (t < 60 ? `${t} s` : `${Math.floor(t / 60)} min ${t % 60} s`);

// The review screen. el: the #review element; onClose() when the user leaves.
export class ClipReview {
  constructor(el, { onClose = () => {}, onScore = null } = {}) {
    this.el = el;
    this.onClose = onClose;
    this.q = (sel) => el.querySelector(sel);
    this.audio = null;
    this.q('[data-act="play"]').addEventListener('click', () => this.play());
    this.q('[data-act="save"]').addEventListener('click', () => this.primary());
    this.q('[data-act="skip"]').addEventListener('click', () => this.skip());
    this.q('[data-act="later"]').addEventListener('click', () => this.close());
    this.q('[data-act="done"]').addEventListener('click', () => this.close());
    this.q('[data-act="delete"]').addEventListener('click', () => this.deleteClips());
    this.q('[data-act="score"]').hidden = !onScore;
    this.q('[data-act="score"]').addEventListener('click', () => { this.stopAudio(); onScore?.(); });
    const all = this.q('[data-role="all"]');
    all.append(new Option('Choose a sound…', ''));
    for (const g of GROUPS) {
      const og = document.createElement('optgroup');
      og.label = GROUP_NAMES[g];
      for (const s of SOUND_IDS.filter((x) => x.group === g)) og.append(new Option(s.name, s.id));
      all.append(og);
    }
    all.append(new Option('Something not on this list…', 'other'));
    all.addEventListener('change', () => {
      if (all.value) this.pick(all.value, true);
      all.value = '';
    });
    this.q('[data-role="detail"]').addEventListener('input', () => this.showError(''));
  }

  // items from reviewItems(); returns false if there is nothing to label.
  open(items) {
    this.items = items;
    this.i = 0;
    this.labelled = 0;
    this.skipped = 0;
    this.sessionIds = [...new Set(items.map((it) => it.sessionId))];
    if (!items.length) return false;
    this.q('[data-role="clip"]').hidden = false;
    this.q('[data-role="end"]').hidden = true;
    this.render();
    return true;
  }

  get item() {
    return this.items[this.i];
  }

  render() {
    const { clip, startedAt } = this.item;
    this.saved = false;
    const prev = clip.label?.sounds ? clip.label : null; // reviewing a session again
    this.chosen = prev ? [...prev.sounds] : [];
    this.offered = [...new Set([...suggestions(clip), ...this.chosen.filter((id) => id !== 'silence')])];
    this.q('[data-role="count"]').textContent = `Clip ${this.i + 1} of ${this.items.length}`;
    const steps = this.q('[data-role="steps"]');
    if (steps) steps.replaceChildren(...this.items.map((_, k) => Object.assign(document.createElement('i'), { className: k <= this.i ? 'on' : '' })));
    const louder = clip.peakDb != null && clip.baseDb != null ? ` · ${Math.round(clip.peakDb - clip.baseDb)} dB louder than the room` : '';
    this.q('[data-role="when"]').textContent = `${atTime(clip.t ?? 0)} into ${sessionWhen(startedAt)}${louder}${clip.cut ? ' · cut short when the guide spoke' : ''}.`;
    this.q('[data-role="detail"]').value = prev?.detail ?? '';
    this.q('[data-role="answers"]').hidden = true;
    this.q('[data-act="skip"]').hidden = false;
    this.q('[data-act="save"]').textContent = 'Save';
    this.showError('');
    this.renderChips();
    this.loadAudio();
    this.play();
  }

  renderChips() {
    const box = this.q('[data-role="picks"]');
    const make = (id, label) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = label;
      b.setAttribute('aria-pressed', String(this.chosen.includes(id)));
      b.disabled = this.saved;
      b.addEventListener('click', () => this.pick(id));
      return b;
    };
    const ids = this.offered.filter((id) => id !== 'other');
    box.replaceChildren(
      ...ids.map((id) => make(id, nameOf(id))),
      ...(this.offered.includes('other') ? [make('other', 'something else')] : []),
      make('silence', 'Nothing clear'),
    );
    this.q('[data-role="detailRow"]').hidden = !this.chosen.includes('other');
    this.q('[data-role="all"]').disabled = this.saved;
  }

  // fromList: picked under "Something else" (always turns it on).
  pick(id, fromList = false) {
    if (this.saved) return;
    if (!this.offered.includes(id) && id !== 'silence') this.offered.push(id);
    const on = fromList || !this.chosen.includes(id);
    if (!on) this.chosen = this.chosen.filter((x) => x !== id);
    else if (id === 'silence') this.chosen = ['silence'];
    else {
      this.chosen = this.chosen.filter((x) => x !== 'silence' && x !== id);
      if (this.chosen.length >= MAX_LABELS) return this.showError(`Pick at most ${MAX_LABELS}: turn one off first.`);
      this.chosen.push(id);
    }
    this.showError('');
    this.renderChips();
    if (id === 'other' && on) this.q('[data-role="detail"]').focus();
    return undefined;
  }

  showError(text) {
    this.q('[data-role="error"]').textContent = text;
  }

  loadAudio() {
    this.stopAudio();
    this.url = URL.createObjectURL(this.item.wav);
    this.audio = new Audio(this.url);
    this.audio.onended = () => { this.q('[data-act="play"]').textContent = 'Play again'; this.playing(false); };
  }

  stopAudio() {
    if (this.audio) this.audio.pause();
    this.playing(false);
    if (this.url) URL.revokeObjectURL(this.url);
    this.audio = null;
    this.url = null;
  }

  play() {
    if (!this.audio) return;
    this.audio.currentTime = 0;
    this.q('[data-act="play"]').textContent = 'Playing…';
    this.playing(true);
    this.audio.play().catch(() => { this.q('[data-act="play"]').textContent = 'Play'; this.playing(false); });
  }

  // The player's wave moves only while the clip plays.
  playing(on) {
    this.q('[data-role="player"]')?.classList.toggle('playing', on);
  }

  // "Save", then "Next clip" once the answers are showing.
  async primary() {
    if (this.saved) return this.next();
    const detail = this.q('[data-role="detail"]').value.trim().slice(0, 80);
    const error = checkLabel(this.chosen, detail);
    if (error) return this.showError(error);
    const label = { sounds: [...this.chosen], ...(this.chosen.includes('other') ? { detail } : {}), at: Date.now() };
    await saveLabel(this.item.sessionId, this.item.clip.id, label);
    this.item.clip.label = label;
    this.labelled += 1;
    this.saved = true;
    this.renderChips();
    this.showAnswers(label);
    this.q('[data-act="skip"]').hidden = true;
    this.q('[data-act="save"]').textContent = this.i + 1 < this.items.length ? 'Next clip' : 'Finish';
    return undefined;
  }

  async skip() {
    const label = { skipped: true, at: Date.now() };
    await saveLabel(this.item.sessionId, this.item.clip.id, label);
    this.item.clip.label = label;
    this.skipped += 1;
    this.next();
  }

  // What each model said, with the sounds that match the user's label marked.
  showAnswers(label) {
    const { clip, models } = this.item;
    const rows = [['yamnet', 'YAMNet (this computer)'], ['a', models?.[0] ?? 'Model A'], ['b', models?.[1] ?? 'Model B']];
    const list = this.q('[data-role="answerList"]');
    list.replaceChildren(...rows.map(([slot, who]) => {
      const r = clip.results?.[slot];
      const li = document.createElement('li');
      const name = document.createElement('b');
      name.textContent = who;
      li.append(name);
      const sounds = r?.answer?.sounds;
      if (!sounds?.length) {
        li.append(document.createTextNode(r?.status === 'error' ? 'no answer (Google refused or was too slow)' : r?.status === 'invalid' ? 'no usable answer (broke the format twice)' : 'no answer'));
        li.className = 'none';
        return li;
      }
      sounds.forEach((s, k) => {
        const span = document.createElement('span');
        span.textContent = s.label === 'other' && s.detail ? `something else (${s.detail})` : nameOf(s.label);
        if (label.sounds.includes(s.label)) span.className = 'match';
        li.append(span);
        if (k < sounds.length - 1) li.append(document.createTextNode(', '));
      });
      return li;
    }));
    this.q('[data-role="answers"]').hidden = false;
  }

  next() {
    if (this.i + 1 < this.items.length) {
      this.i += 1;
      this.render();
    } else {
      this.finish();
    }
  }

  finish() {
    this.stopAudio();
    this.q('[data-role="clip"]').hidden = true;
    this.q('[data-role="end"]').hidden = false;
    const n = this.labelled;
    this.q('[data-role="endText"]').textContent = `You labelled ${n} ${n === 1 ? 'clip' : 'clips'}${this.skipped ? ` and skipped ${this.skipped}` : ''}. The labels are saved with ${this.sessionIds.length === 1 ? 'the session' : 'their sessions'}; the clips themselves are deleted from this computer after 7 days.`;
    this.q('[data-act="delete"]').hidden = false;
    this.q('[data-role="deleted"]').textContent = '';
  }

  async deleteClips() {
    const ids = this.items.map((it) => it.clip.id);
    await deleteClips(ids);
    this.q('[data-act="delete"]').hidden = true;
    this.q('[data-role="deleted"]').textContent = 'Deleted. The labels and the models\' answers stay in your history.';
  }

  close() {
    this.stopAudio();
    this.onClose();
  }
}
