// Timers run here because a dedicated worker is not throttled like a hidden tab's main thread.
const timers = new Map();
self.onmessage = (e) => {
  const { id, ms, cancel } = e.data;
  if (cancel) {
    clearTimeout(timers.get(id));
    timers.delete(id);
    return;
  }
  timers.set(id, setTimeout(() => {
    timers.delete(id);
    self.postMessage(id);
  }, ms));
};
