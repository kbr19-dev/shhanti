// Abortable sleep backed by a worker clock, with a plain setTimeout fallback.
let worker = null;
const pending = new Map();
let nextId = 1;

try {
  worker = new Worker(new URL('./clock-worker.js', import.meta.url));
  worker.onmessage = (e) => {
    const done = pending.get(e.data);
    if (done) {
      pending.delete(e.data);
      done();
    }
  };
} catch {
  worker = null;
}

export function abortError() {
  return new DOMException('Session stopped', 'AbortError');
}

export function isAbort(err) {
  return err && err.name === 'AbortError';
}

export function sleep(ms, signal) {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(abortError());
    const id = nextId++;
    let timeout = null;
    const onAbort = () => {
      pending.delete(id);
      if (worker) worker.postMessage({ id, cancel: true });
      else clearTimeout(timeout);
      reject(abortError());
    };
    const done = () => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    };
    signal?.addEventListener('abort', onAbort, { once: true });
    const wait = Math.max(0, ms);
    if (worker) {
      pending.set(id, done);
      worker.postMessage({ id, ms: wait });
    } else {
      timeout = setTimeout(done, wait);
    }
  });
}
