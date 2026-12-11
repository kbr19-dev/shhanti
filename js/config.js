// The "How to use this app" video. Paste its YouTube link here once it is uploaded,
// e.g. 'https://www.youtube.com/watch?v=XXXXXXXXXXX'. While it's empty the link says "coming soon".
export const HELP_VIDEO_URL = '';

// Development only: the hidden test switch. When true, room.html?dev shows the test tools
// (simulate completed days, fast sessions, play any day, pretend sounds), so the 5-day unlock
// can be checked without waiting 5 real days. It is false in the released version;
// dev/build.sh makes a separate test build with it turned on.
export const TEST_SWITCH = false;

// The welcome tour's version: raise it when the tour changes enough to show it to everyone again.
export const TOUR_VERSION = 1;

export const HELPLINE = { name: 'Tele-MANAS', number: '14416', region: 'India' };

export const MOODS = [
  { value: 1, label: 'Very unsettled' },
  { value: 2, label: 'Unsettled' },
  { value: 3, label: 'Okay' },
  { value: 4, label: 'Settled' },
  { value: 5, label: 'Very settled' },
];

export const HELPED_OPTIONS = ['The breathing', 'The voice', 'The silences', 'The orb', 'Listening to sounds'];
