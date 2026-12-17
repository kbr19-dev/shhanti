// Workday bells: a gentle Chrome notification during working hours ("One breath, right here.").
// Settings live in chrome.storage.local under settings.workBells (room → Settings → Workday bells).
// The bell's sound plays from offscreen.html (js/offscreen.js); it can be switched off.
// Notifications are an optional permission, asked for only when the user turns the bells on.
// Nothing is sent anywhere: this only reads the settings and shows a local notification.

const ALARM = 'workday-bell';
const DEFAULTS = { on: false, every: 90, from: 9, to: 18, weekdays: true, sound: true };
const LINES = [
  'One breath, right here.',
  'Drop your shoulders. Feel your feet on the floor.',
  'Pause. Three slow breaths, longer on the way out.',
  'Listen for a moment: what can you hear right now?',
  'Soften your jaw and your hands. Then carry on.',
  'Notice how you are sitting. Let your back be tall and easy.',
  'Look away from the screen for one breath.',
];

async function bellSettings() {
  const { settings = {} } = await chrome.storage.local.get('settings');
  return { ...DEFAULTS, ...(settings.workBells || {}) };
}

async function schedule() {
  const wb = await bellSettings();
  await chrome.alarms.clear(ALARM);
  if (!wb.on) return;
  const every = Math.max(30, Number(wb.every) || DEFAULTS.every);
  await chrome.alarms.create(ALARM, { delayInMinutes: every, periodInMinutes: every });
}

const canNotify = () => chrome.permissions.contains({ permissions: ['notifications'] });

// Within the chosen hours and days, and not while a session is running.
async function shouldRing(wb, now = new Date()) {
  if (!wb.on) return false;
  const day = now.getDay();
  if (wb.weekdays && (day === 0 || day === 6)) return false;
  const hour = now.getHours() + now.getMinutes() / 60;
  if (hour < wb.from || hour >= wb.to) return false;
  const { sessionUntil = 0 } = await chrome.storage.local.get('sessionUntil');
  return Date.now() >= sessionUntil;
}

// The bell's sound plays in a hidden offscreen page (offscreen.html), because a service worker
// has no audio. Chrome closes that page by itself once it has been silent for a while.
let opening = null;
async function playBell(volume = 0.35) {
  if (!chrome.offscreen) return 'unavailable';
  const open = await chrome.runtime.getContexts({ contextTypes: ['OFFSCREEN_DOCUMENT'] });
  if (!open.length) {
    opening ??= chrome.offscreen.createDocument({
      url: 'offscreen.html',
      reasons: ['AUDIO_PLAYBACK'],
      justification: 'Plays the soft workday bell.',
    }).finally(() => { opening = null; });
    await opening;
  }
  const res = await chrome.runtime.sendMessage({ type: 'offscreen-bell', volume });
  return res?.state ?? 'no reply';
}

async function ring() {
  const wb = await bellSettings();
  let sound = 'off';
  if (wb.sound !== false) {
    sound = await playBell().catch((err) => `failed: ${err?.message || err}`);
  }
  let shown = false;
  if (await canNotify()) {
    const line = LINES[Math.floor(Math.random() * LINES.length)];
    await chrome.notifications.create(`${ALARM}-${Date.now()}`, {
      type: 'basic',
      iconUrl: chrome.runtime.getURL('icons/icon128.png'),
      title: 'A mindful moment',
      message: line,
      contextMessage: 'Shhanti · click for a 1-minute sit',
      priority: 0,
      silent: wb.sound !== false, // our own bell replaces the system's notification sound
    });
    shown = true;
  }
  // What happened at the last bell ("running" means the sound played), for troubleshooting.
  await chrome.storage.local.set({ workBellLast: { at: Date.now(), sound, shown } });
}

// Clicking a bell opens the room, ready for a silent 1-minute sit.
function onNotificationClick(id) {
  if (!id.startsWith(ALARM)) return;
  chrome.notifications.clear(id);
  chrome.tabs.create({ url: chrome.runtime.getURL('room.html?minute') });
}

let clickWired = false;
function wireClicks() {
  if (clickWired || !chrome.notifications) return;
  chrome.notifications.onClicked.addListener(onNotificationClick);
  clickWired = true;
}

chrome.runtime.onInstalled.addListener(schedule);
chrome.runtime.onStartup.addListener(schedule);
chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== 'local' || !changes.settings) return;
  const before = JSON.stringify(changes.settings.oldValue?.workBells ?? null);
  const after = JSON.stringify(changes.settings.newValue?.workBells ?? null);
  if (before !== after) schedule();
});
chrome.alarms.onAlarm.addListener(async (alarm) => {
  if (alarm.name !== ALARM) return;
  if (await shouldRing(await bellSettings())) await ring();
});
chrome.runtime.onMessage.addListener((msg) => {
  if (msg?.type === 'workday-bell-test') ring();
});
// The notifications API appears once the permission is granted.
chrome.permissions.onAdded.addListener(wireClicks);
wireClicks();
