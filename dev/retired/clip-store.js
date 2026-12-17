// Room clips kept on this computer (IndexedDB) for the "What did we hear?" review after a session.
// Only made when "Compare sound models" is on and "Keep clips" is ticked. Each clip is deleted after
// 7 days; the models' answers and the user's label stay in the session history.
const DB = 'shhanti-clips';
const STORE = 'clips';
export const KEEP_DAYS = 7;

let opening = null;
function db() {
  if (!opening) {
    opening = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB, 1);
      req.onupgradeneeded = () => {
        const s = req.result.createObjectStore(STORE, { keyPath: 'id' });
        s.createIndex('at', 'at');
        s.createIndex('sessionId', 'sessionId');
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    }).catch((err) => {
      opening = null;
      throw err;
    });
  }
  return opening;
}

const done = (tx) => new Promise((resolve, reject) => {
  tx.oncomplete = () => resolve();
  tx.onerror = () => reject(tx.error);
  tx.onabort = () => reject(tx.error);
});

// clip: {id, sessionId, at (ms since 1970), wav (Uint8Array)}
export async function saveClip(clip) {
  const d = await db();
  const tx = d.transaction(STORE, 'readwrite');
  tx.objectStore(STORE).put({ ...clip, wav: new Blob([clip.wav], { type: 'audio/wav' }) });
  return done(tx);
}

export async function getClip(id) {
  const d = await db();
  return new Promise((resolve, reject) => {
    const req = d.transaction(STORE).objectStore(STORE).get(id);
    req.onsuccess = () => resolve(req.result ?? null);
    req.onerror = () => reject(req.error);
  });
}

export async function clipsForSession(sessionId) {
  const d = await db();
  return new Promise((resolve, reject) => {
    const req = d.transaction(STORE).objectStore(STORE).index('sessionId').getAll(sessionId);
    req.onsuccess = () => resolve(req.result ?? []);
    req.onerror = () => reject(req.error);
  });
}

// Deletes clips older than KEEP_DAYS. Returns how many were deleted.
export async function purgeOldClips(now = Date.now()) {
  const d = await db();
  const tx = d.transaction(STORE, 'readwrite');
  let n = 0;
  const range = IDBKeyRange.upperBound(now - KEEP_DAYS * 86400000);
  tx.objectStore(STORE).index('at').openCursor(range).onsuccess = (e) => {
    const cur = e.target.result;
    if (!cur) return;
    cur.delete();
    n += 1;
    cur.continue();
  };
  await done(tx);
  return n;
}

export async function countClips() {
  const d = await db();
  return new Promise((resolve, reject) => {
    const req = d.transaction(STORE).objectStore(STORE).count();
    req.onsuccess = () => resolve(req.result ?? 0);
    req.onerror = () => reject(req.error);
  });
}

export async function deleteClips(ids) {
  const d = await db();
  const tx = d.transaction(STORE, 'readwrite');
  for (const id of ids) tx.objectStore(STORE).delete(id);
  return done(tx);
}

export async function deleteAllClips() {
  const d = await db();
  const tx = d.transaction(STORE, 'readwrite');
  tx.objectStore(STORE).clear();
  return done(tx);
}
