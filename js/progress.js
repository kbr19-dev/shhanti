// Streaks and certificates (spec, "Levels and progression"):
// - A day counts when one full session at that level is completed; several sessions on one
//   calendar day count once. The day is the local date the session started.
// - Only consecutive days count. A missed day resets the streak to 0.
// - Foundation sessions don't count toward the Flow streak (and the other way round).
// - Foundation Certified after 5 consecutive Foundation days (unlocks Flow); Flow Certified after
//   7 consecutive Flow days. Certificates are never taken away.
import { localDate } from './store.js';

export const LEVELS = ['foundation', 'flow'];
export const LEVEL_NAMES = { foundation: 'Foundation', flow: 'Flow' };
export const STREAK_GOAL = { foundation: 5, flow: 7 };
export const RESET_MESSAGE = 'Your streak restarts. Beginning again is part of the practice.';

const DAY_MS = 86400000;

// 'YYYY-MM-DD' → a whole day number, so consecutive dates differ by exactly 1.
export function dayNumber(date) {
  const [y, m, d] = date.split('-').map(Number);
  return Math.round(Date.UTC(y, m - 1, d) / DAY_MS);
}

// The distinct dates with a completed session at this level, oldest first.
export function practiceDates(history, level) {
  const dates = history.filter((h) => h.completed && (h.level || 'foundation') === level && h.date).map((h) => h.date);
  return [...new Set(dates)].sort();
}

export function streakInfo(history, level, today = localDate()) {
  const days = practiceDates(history, level).map(dayNumber);
  const t = dayNumber(today);
  const last = days.length ? days[days.length - 1] : null;
  let run = 0;
  if (days.length) {
    run = 1;
    for (let i = days.length - 1; i > 0 && days[i] - days[i - 1] === 1; i--) run++;
  }
  const alive = last !== null && t - last <= 1; // practised today or yesterday
  return {
    level,
    goal: STREAK_GOAL[level],
    count: alive ? run : 0,
    doneToday: last === t,
    broken: last !== null && !alive, // there was a streak, and a day was missed since
    lastRun: run,
  };
}

// The first date on which a run of consecutive days reached the level's goal, or null.
export function earnedOn(history, level) {
  let run = 0;
  let prev = null;
  for (const date of practiceDates(history, level)) {
    const n = dayNumber(date);
    run = prev !== null && n - prev === 1 ? run + 1 : 1;
    prev = n;
    if (run >= STREAK_GOAL[level]) return date;
  }
  return null;
}

// Certificates already stored, plus any the history shows were earned (they're never taken away).
export function mergeCertificates(stored, history) {
  const out = { ...stored };
  for (const level of LEVELS) {
    if (out[level]) continue;
    const date = earnedOn(history, level);
    if (date) out[level] = { date };
  }
  return out;
}

export const flowUnlocked = (certs) => Boolean(certs.foundation);

// The reset message matters for the streak being built. A certified user who moved on to the other
// level isn't told their old streak restarted; they're invited to start a new one.
export function showReset(st, certs, history) {
  if (!st.broken) return false;
  if (!certs[st.level]) return true;
  const last = [...history].reverse().find((h) => h.completed);
  return (last?.level || 'foundation') === st.level;
}

// The days marked done on a course bar: the last `count` course days before today's, in cycle order.
export function streakCourseDays(courseDay, count, doneToday, days = 5) {
  const marks = new Set();
  const start = doneToday ? courseDay : ((courseDay + days - 2) % days) + 1; // most recent completed day
  for (let i = 0; i < Math.min(count, days); i++) marks.add(((start - 1 - i + days * 2) % days) + 1);
  return marks;
}

export function formatDate(date) {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
}
