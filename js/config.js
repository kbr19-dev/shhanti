// The "How to use this app" video. Paste its YouTube link here once it is uploaded,
// e.g. 'https://www.youtube.com/watch?v=XXXXXXXXXXX'. While it's empty the link says "coming soon".
export const HELP_VIDEO_URL = '';

// What Flow practises, shown on the check-in and in the popup.
export const FLOW_SKILL = 'Short cues and more space. Rest with the breath, and let sounds come and go.';

// Development only: the hidden test switch. When true, room.html?dev shows the test tools
// (simulate completed days, fast sessions, play any day, pretend sounds), so the 5-day unlock
// can be checked without waiting 5 real days. It is false in the released version;
// dev/build.sh makes a separate test build with it turned on.
export const TEST_SWITCH = false;

// The welcome tour's version: raise it when the tour changes enough to show it to everyone again.
export const TOUR_VERSION = 1;

// The silent timer.
export const TIMER_LENGTHS = [1, 3, 5, 10, 15, 20, 30, 45, 60];
export const TIMER_INTERVALS = [0, 2, 5, 10, 15];

// How often the guide mentions everyday sounds (the silence budget, see embrace.js budgetFor).
export const SOUND_MENTIONS = [
  { value: 'often', label: 'Often' },
  { value: 'balanced', label: 'Balanced' },
  { value: 'rarely', label: 'Rarely' },
];

// Pauses between the guide's sentences and in its fixed silences.
export const PAUSE_LENGTHS = [
  { value: 0.75, label: 'Shorter' },
  { value: 1, label: 'Normal' },
  { value: 1.5, label: 'Longer' },
];

// Workday bells: Chrome notifications at a gentle interval during working hours (service-worker.js).
export const WORK_BELL_EVERY = [60, 90, 120];

export const MOODS = [
  { value: 1, label: 'Very unsettled' },
  { value: 2, label: 'Unsettled' },
  { value: 3, label: 'Okay' },
  { value: 4, label: 'Settled' },
  { value: 5, label: 'Very settled' },
];

export const HELPED_OPTIONS = ['The breathing', 'The voice', 'The silences', 'The orb', 'Listening to sounds'];

// Validate AI models (validate.html): the user's own Gemini API key; see live.js.
export const LIVE_KEY_URL = 'https://aistudio.google.com/apikey'; // where to get a free key
