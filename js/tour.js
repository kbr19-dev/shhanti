// The welcome tour: six short steps that run before the first session and set expectations,
// above all the streak rule. It can be replayed from the Settings page (Tour and help).
import { HELP_VIDEO_URL, TOUR_VERSION } from './config.js';
import { micPermission } from './listener.js';

export { TOUR_VERSION };

const $ = (id) => document.getElementById(id);

export const hasHelpVideo = () => /^https:\/\//.test(HELP_VIDEO_URL);

// Points a "Watch the video" link at the help video, or shows that it is coming soon.
export function wireHelpVideo(link, note) {
  if (hasHelpVideo()) {
    link.href = HELP_VIDEO_URL;
    return;
  }
  link.removeAttribute('href');
  link.classList.add('disabled');
  link.setAttribute('aria-disabled', 'true');
  link.textContent = 'Coming soon';
  if (note) note.textContent = 'The video walk-through is coming soon.';
}

export class Tour {
  constructor() {
    this.steps = [...document.querySelectorAll('#tour .tour-step')];
    this.i = 0;
    this.firstRun = true;
    this.onDone = null;
    $('tourDots').replaceChildren(...this.steps.map(() => document.createElement('li')));
    $('tourBack').addEventListener('click', () => this.go(this.i - 1));
    $('tourNext').addEventListener('click', () => (this.i < this.steps.length - 1 ? this.go(this.i + 1) : this.finish()));
    $('tourClose').addEventListener('click', () => this.finish());
    $('tourMicBtn').addEventListener('click', () => this.askMic());
    document.addEventListener('keydown', (e) => {
      if ($('tour').hidden || e.altKey || e.ctrlKey || e.metaKey || e.target.closest('input, select, textarea')) return;
      if (e.key === 'ArrowRight' && this.i < this.steps.length - 1) this.go(this.i + 1);
      else if (e.key === 'ArrowLeft') this.go(this.i - 1);
      else if (e.key === 'Escape' && !this.firstRun) this.finish();
    });
    wireHelpVideo($('tourVideo'), $('tourVideoNote'));
    $('tourHelp').hidden = !hasHelpVideo(); // shown once there is a video
  }

  // firstRun: shown before the first session, so there's no Close button.
  start({ firstRun, onDone }) {
    this.firstRun = firstRun;
    this.onDone = onDone;
    $('tourClose').hidden = firstRun;
    $('tourEndFirst').hidden = !firstRun;
    $('tourEndReplay').hidden = firstRun;
    this.go(0, false);
    this.showMic();
  }

  go(i, focus = true) {
    if (i < 0 || i >= this.steps.length) return;
    this.i = i;
    this.steps.forEach((s, k) => { s.hidden = k !== i; });
    // Done steps fill in sage; the two streak steps in clay.
    [...$('tourDots').children].forEach((d, k) => {
      d.classList.toggle('on', k <= i);
      d.classList.toggle('clay', this.steps[k].classList.contains('clay'));
    });
    $('tourCount').textContent = `${i + 1} of ${this.steps.length}`;
    $('tourBack').hidden = i === 0;
    const last = i === this.steps.length - 1;
    $('tourNext').textContent = !last ? 'Next' : this.firstRun ? 'Go to Settings' : 'Done';
    window.scrollTo(0, 0);
    if (focus) this.steps[i].querySelector('h1').focus({ preventScroll: true });
  }

  finish() {
    this.onDone?.();
  }

  /* ---------- the microphone step ---------- */
  async showMic(known) {
    const st = known || (await micPermission())?.state || 'prompt';
    const btn = $('tourMicBtn');
    const status = $('tourMicStatus');
    btn.hidden = st === 'granted';
    btn.textContent = st === 'failed' ? 'Try again' : 'Allow the microphone';
    status.className = 'tour-mic-status';
    if (st === 'granted') {
      status.textContent = '✓ Microphone allowed. Thank you.';
      status.classList.add('ok');
    } else if (st === 'denied') {
      status.textContent = 'Chrome is blocking the microphone for Shhanti. Sessions still run, without listening. Settings → Listening to the room shows how to allow it.';
      status.classList.add('warn');
      btn.hidden = true;
    } else if (st === 'dismissed') {
      status.textContent = 'Not allowed yet. You can allow it now, or later from the check-in screen.';
    } else if (st === 'failed') {
      status.textContent = 'The microphone could not start. You can test it later in Settings.';
      status.classList.add('warn');
    } else {
      status.textContent = 'Chrome will ask you to allow it.';
    }
  }

  async askMic() {
    const btn = $('tourMicBtn');
    btn.disabled = true;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      stream.getTracks().forEach((t) => t.stop()); // only asking for permission here; nothing is heard
      await this.showMic('granted');
    } catch (err) {
      const st = (await micPermission())?.state;
      await this.showMic(err?.name === 'NotAllowedError' ? (st === 'denied' ? 'denied' : 'dismissed') : 'failed');
    } finally {
      btn.disabled = false;
    }
  }
}
