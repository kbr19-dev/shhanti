// Toolbar popup: a launcher only. Sessions run in their own tab because popups close on blur.
import { getHistory, getCertificates, getSettings } from './store.js';
import { loadLibrary } from './library.js';
import { courseStatus } from './course.js';
import { LEVELS, LEVEL_NAMES, streakInfo, mergeCertificates, flowUnlocked, streakCourseDays, showReset } from './progress.js';
import { HELP_VIDEO_URL, TEST_SWITCH, TOUR_VERSION } from './config.js';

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

async function openRoom(url = ROOM_URL) {
  const existing = await findRoomTab();
  if (existing && existing.tabId >= 0) {
    await chrome.tabs.update(existing.tabId, { active: true });
    if (existing.windowId >= 0) await chrome.windows.update(existing.windowId, { focused: true });
  } else {
    await chrome.tabs.create({ url });
  }
  window.close();
}

function badgeLink(level, label) {
  const a = document.createElement('a');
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
  const bar = $('course');
  if (level === 'foundation') {
    // The course bar: today's day, and the days already done in the current streak.
    const { day, doneToday } = courseStatus(history);
    const info = lib.course.find((c) => c.day === day);
    $('pDay').textContent = `Day ${day} · ${info.title}`;
    const done = streakCourseDays(day, st.count, doneToday);
    bar.setAttribute('aria-label', 'Foundation course');
    bar.replaceChildren(...lib.course.map((c) => {
      const li = document.createElement('li');
      li.textContent = c.title;
      li.title = `Day ${c.day}: ${c.skill}`;
      if (c.day === day) li.classList.add('current');
      if (done.has(c.day)) li.classList.add('done');
      return li;
    }));
  } else {
    // Flow: seven steps toward Flow Certified.
    $('pDay').textContent = certified ? 'Flow Certified' : 'Short cues, more space';
    bar.classList.add('flow');
    bar.setAttribute('aria-label', 'Flow streak');
    const filled = Math.min(st.count, st.goal);
    bar.replaceChildren(...Array.from({ length: st.goal }, (_, i) => {
      const li = document.createElement('li');
      li.textContent = String(i + 1);
      if (i < filled) li.classList.add('done');
      else if (i === filled && !st.doneToday) li.classList.add('current');
      return li;
    }));
  }

  const of = certified ? `${st.count}-day streak` : `Streak: ${st.count} of ${st.goal} days`;
  const stat = $('pStat');
  if (showReset(st, certs, history)) {
    stat.innerHTML = '<span class="warn">Your streak restarts.</span> ';
    stat.append('Beginning again is part of the practice.');
  } else if (st.doneToday) {
    stat.innerHTML = '<span class="ok">Today\'s practice is done.</span> ';
    stat.append(`${of}.`);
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

  if (roomTab) $('startBtn').textContent = 'Go to the meditation room';
  $('startBtn').addEventListener('click', () => openRoom());

  const help = $('helpLink');
  if (HELP_VIDEO_URL) {
    help.addEventListener('click', (e) => {
      e.preventDefault();
      chrome.tabs.create({ url: HELP_VIDEO_URL });
      window.close();
    });
  } else {
    help.textContent = 'How to use this app: video coming soon';
    help.classList.add('disabled');
    help.setAttribute('aria-disabled', 'true');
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
