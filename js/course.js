// The Foundation course runs in a cycle: Day 1 → 5 → 1. The next day follows the last completed
// one, and practising again on the same calendar day repeats that day. A missed day does not send
// you back to Day 1 (streaks and certificates arrive in Milestone 5).
import { localDate } from './store.js';

export const COURSE_DAYS = 5;

const foundationDone = (history) => history.filter((h) => h.completed && h.level === 'foundation' && h.day);

// Today's course day, and whether it has already been completed today.
export function courseStatus(history, today = localDate()) {
  const done = foundationDone(history);
  if (!done.length) return { day: 1, doneToday: false };
  const todays = done.filter((h) => h.date === today);
  if (todays.length) return { day: todays[todays.length - 1].day, doneToday: true };
  return { day: nextDay(done[done.length - 1].day), doneToday: false };
}

export function courseDay(history, today) {
  return courseStatus(history, today).day;
}

export function nextDay(day) {
  return (day % COURSE_DAYS) + 1;
}
