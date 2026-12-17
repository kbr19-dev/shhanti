// The hidden page behind the workday bell's sound (offscreen.html). The service worker opens it,
// asks it to ring Shhanti's singing-bowl bell, and Chrome closes it again once the audio has ended.
import { Bell } from './bell.js';

const bell = new Bell();

chrome.runtime.onMessage.addListener((msg, _sender, reply) => {
  if (msg?.type !== 'offscreen-bell') return undefined;
  bell.unlock();
  bell.ring(msg.volume ?? 0.35);
  // Report whether the audio actually started, so the service worker can note it.
  // (If Chrome holds the audio back, resume() never settles: give up waiting after a second.)
  const wait = new Promise((done) => { setTimeout(done, 1000); });
  Promise.race([Promise.resolve(bell.ctx?.resume?.()).catch(() => {}), wait])
    .then(() => reply({ state: bell.ctx?.state ?? 'none' }));
  return true; // reply is sent asynchronously
});
