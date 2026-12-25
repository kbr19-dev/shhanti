// Toolbar popup: a launcher only. Sessions run in their own tab because popups close on blur.
import { getHistory, getCertificates, getSettings } from './store.js';
import { loadLibrary } from './library.js';
import { courseStatus, nextDay } from './course.js';
import { LEVELS, LEVEL_NAMES, streakInfo, mergeCertificates, flowUnlocked, streakCourseDays, showReset } from './progress.js';
import { HELP_VIDEO_URL, TEST_SWITCH, TOUR_VERSION, FLOW_SKILL } from './config.js';

const $ = (id) => document.getElementById(id);
const ROOM_URL = chrome.runtime.getURL('room.html');

async function findRoomTab() {
  try {
    const contexts = await chrome.runtime.getContexts({ contextTypes: ['TAB'] });
    return contexts.find((c) => c.documentUrl?.startsWith(ROOM_URL)) || null;
  } catch {
    return null;
  }
}

// settings: open the check-in screen at Settings. In a room tab that's already open this changes
// only the address's #settings, which the room notices without reloading (and ignores mid-session).
async function openRoom({ settings = false } = {}) {
  const url = settings ? `${ROOM_URL}#settings` : ROOM_URL;
  const existing = await findRoomTab();
  if (existing && existing.tabId >= 0) {
    await chrome.tabs.update(existing.tabId, settings ? { active: true, url } : { active: true });
    if (existing.windowId >= 0) await chrome.windows.update(existing.windowId, { focused: true });
  } else {
    await chrome.tabs.create({ url });
  }
  window.close();
}

function badgeLink(level, label) {
  const a = document.createElement('a');
  a.className = 'cert-badge';
  a.href = '#';
  a.textContent = label;
  a.addEventListener('click', (e) => {
    e.preventDefault();
    chrome.tabs.create({ url: chrome.runtime.getURL(`certificate.html?level=${level}`) });
    window.close();
  });
  return a;
}

async function init() {
  $('build').textContent = `Version ${chrome.runtime.getManifest().version}${TEST_SWITCH ? ' · test build' : ''}`;
  const [lib, history, stored, settings, roomTab] = await Promise.all([loadLibrary('foundation'), getHistory(), getCertificates(), getSettings(), findRoomTab()]);
  const certs = mergeCertificates(stored, history);
  const level = flowUnlocked(certs) ? settings.level || 'flow' : 'foundation';
  const st = streakInfo(history, level);
  const certified = Boolean(certs[level]);
  const name = LEVEL_NAMES[level];

  $('pLevel').textContent = name;
  const card = $('pCard');
  card.classList.toggle('today-done', st.doneToday);
  const bar = $('course');
  let tomorrow = '';
  if (level === 'foundation') {
    // Today's lesson and its skill, and the course bar: the days done in the current streak,
    // and today in clay (or, once it's done, in sage like the others).
    const { day, doneToday } = courseStatus(history);
    const info = lib.course.find((c) => c.day === day);
    $('pMeta').textContent = `Day ${day} of ${lib.course.length}`;
    $('pDay').textContent = info.title;
    $('pSkill').textContent = info.skill;
    if (doneToday) tomorrow = ` Day ${nextDay(day)} opens tomorrow.`;
    const done = streakCourseDays(day, st.count, doneToday);
    bar.setAttribute('aria-label', 'Foundation course');
    bar.replaceChildren(...lib.course.map((c) => {
      const li = document.createElement('li');
      li.textContent = c.title;
      li.title = `Day ${c.day}: ${c.skill}`;
      if (done.has(c.day)) li.classList.add('done');
      if (c.day === day) li.classList.add(doneToday ? 'today' : 'current');
      if (c.day === day) li.setAttribute('aria-current', 'step');
      return li;
    }));
  } else {
    // Flow: seven steps toward Flow Certified.
    card.classList.add('flow');
    const filled = Math.min(st.count, st.goal);
    $('pMeta').textContent = 'Short cues, more space';
    $('pDay').textContent = certified ? 'Flow Certified' : `Day ${Math.min(st.doneToday ? filled : filled + 1, st.goal)} of ${st.goal}`;
    $('pSkill').textContent = certified ? '' : FLOW_SKILL;
    bar.classList.add('flow');
    bar.setAttribute('aria-label', 'Flow streak');
    bar.replaceChildren(...Array.from({ length: st.goal }, (_, i) => {
      const li = document.createElement('li');
      li.textContent = String(i + 1);
      if (i < filled) li.classList.add('done');
      else if (i === filled && !st.doneToday) { li.classList.add('current'); li.setAttribute('aria-current', 'step'); }
      return li;
    }));
  }

  const of = certified ? `${st.count}-day streak` : `Streak: ${st.count} of ${st.goal} days`;
  const stat = $('pStat');
  if (showReset(st, certs, history)) {
    stat.innerHTML = '<span class="warn">Your streak restarts.</span> ';
    stat.append('Beginning again is part of the practice.');
  } else if (st.doneToday) {
    stat.innerHTML = '<span class="ok">✓ Today\'s practice is done.</span> ';
    stat.append(`${of}.${tomorrow}`);
  } else if (st.count) {
    stat.textContent = `${of}. Today's session keeps it going.`;
  } else if (certified) {
    stat.textContent = 'Practise today to start a new streak.';
  } else if (history.some((h) => h.completed)) {
    stat.textContent = `${of}. ${st.goal} days in a row earn ${name} Certified.`;
  } else if ((settings.tourSeen || 0) < TOUR_VERSION) {
    stat.textContent = 'New here? A one-minute welcome tour comes first.';
  }

  const badges = $('pBadges');
  for (const l of LEVELS) if (certs[l]) badges.append(badgeLink(l, `${LEVEL_NAMES[l]} Certified`));
  badges.hidden = !badges.children.length;

  // Once today is done the button goes quiet: another sit is welcome, but it doesn't add a day.
  if (roomTab) $('startBtn').textContent = 'Go to meditation';
  else if (st.doneToday) $('startBtn').textContent = 'Sit again';
  $('startBtn').addEventListener('click', () => openRoom());
  // Word Weave, the eyes-closed listening quiz, in its own tab.
  $('quizBtn').addEventListener('click', () => {
    chrome.tabs.create({ url: chrome.runtime.getURL('quiz.html') });
    window.close();
  });
  $('settingsBtn').addEventListener('click', () => openRoom({ settings: true }));

  // "How to use" appears only once there's a video to show.
  const help = $('helpLink');
  if (HELP_VIDEO_URL) {
    help.hidden = false;
    help.addEventListener('click', (e) => {
      e.preventDefault();
      chrome.tabs.create({ url: HELP_VIDEO_URL });
      window.close();
    });
  }

  // Development builds only (see TEST_SWITCH in config.js): the room with the test tools.
  if (TEST_SWITCH) {
    const test = $('testLink');
    test.hidden = false;
    test.addEventListener('click', (e) => {
      e.preventDefault();
      chrome.tabs.create({ url: `${ROOM_URL}?dev&speed=20` });
      window.close();
    });
  }
}

init();
