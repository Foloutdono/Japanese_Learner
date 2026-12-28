// ── 離線 — what this device keeps for the days with no connection ────
// (plan 374). One IndexedDB database, five shelves:
//
//   answers   the last answer of what the gates read, per learner
//             (lib/device/kept.js)
//   pack      the coming days, per learner (stores/pack.js)
//   journal   what was answered since that pack was made, one row each
//   cards     the cards of those days, whole
//   files     the clips and the stroke drawings they say and show
//             (lib/device/files.js); the app's own content, no learner's
//
// In the app and not in the service worker's caches: four openings in
// five are the store's app, which has no worker (plan 066).
//
// Best effort throughout: a browser that keeps nothing (a private window,
// a full disk) answers undefined, and the app is what it was online.

const DB = 'tsuji-device'
const VERSION = 1
export const SHELVES = ['answers', 'pack', 'journal', 'cards', 'files']
// Safari has left an open hanging for good; the app must not wait on it.
const OPEN_MS = 2000

let opening = null

function open() {
  if (opening) return opening
  opening = new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') { reject(new Error('no database')); return }
    const late = setTimeout(() => reject(new Error('the database did not open')), OPEN_MS)
    const request = indexedDB.open(DB, VERSION)
    request.onupgradeneeded = () => {
      for (const shelf of SHELVES) {
        if (!request.result.objectStoreNames.contains(shelf)) request.result.createObjectStore(shelf)
      }
    }
    request.onsuccess = () => {
      clearTimeout(late)
      const db = request.result
      // Another tab upgrading, or the system closing it under us (iOS,
      // after a while in the background): the next call opens it again.
      db.onversionchange = () => { db.close(); opening = null }
      db.onclose = () => { opening = null }
      resolve(db)
    }
    request.onerror = () => { clearTimeout(late); reject(request.error) }
  })
  opening.catch(() => { opening = null })
  return opening
}

// `work(store)` in one transaction; resolves to what it returned once the
// transaction is through, undefined when anything refused.
async function on(shelf, mode, work) {
  for (let again = false; ; again = true) {
    try {
      const db = await open()
      return await new Promise((resolve, reject) => {
        const tx = db.transaction(shelf, mode)
        const got = work(tx.objectStore(shelf))
        tx.oncomplete = () => resolve(got && 'result' in got ? got.result : got)
        tx.onerror = tx.onabort = () => reject(tx.error)
      })
    } catch (e) {
      // A connection the system closed: once more, on a new one.
      if (again || e?.name !== 'InvalidStateError') return undefined
      opening = null
    }
  }
}

const under = prefix => IDBKeyRange.bound(prefix, `${prefix}\uffff`)

export const get = (shelf, key) => on(shelf, 'readonly', store => store.get(key))
export const put = (shelf, key, value) => on(shelf, 'readwrite', store => { store.put(value, key) })
export const remove = (shelf, key) => on(shelf, 'readwrite', store => { store.delete(key) })
/** The keys that start with `prefix`, in order. */
export const keysUnder = async (shelf, prefix) => (
  await on(shelf, 'readonly', store => store.getAllKeys(under(prefix)))) ?? []
/** Their values, in the same order. */
export const valuesUnder = async (shelf, prefix) => (
  await on(shelf, 'readonly', store => store.getAll(under(prefix)))) ?? []
export const removeUnder = (shelf, prefix) => on(shelf, 'readwrite', store => { store.delete(under(prefix)) })
/** Several at once, in one transaction: [[key, value], ...]. */
export const putAll = (shelf, pairs) => on(shelf, 'readwrite', store => { for (const [key, value] of pairs) store.put(value, key) })
export const removeAll = (shelf, keys) => on(shelf, 'readwrite', store => { for (const key of keys) store.delete(key) })
/** Every shelf emptied: the learner has left. */
export const clearAll = () => Promise.all(SHELVES.map(shelf => on(shelf, 'readwrite', store => { store.clear() })))
/** Several read at once, in the order asked. */
export async function getAll(shelf, keys) {
  const found = keys.map(() => undefined)
  await on(shelf, 'readonly', store => {
    keys.forEach((key, i) => { store.get(key).onsuccess = e => { found[i] = e.target.result } })
  })
  return found
}
