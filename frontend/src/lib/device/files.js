import { get, keysUnder, put, removeAll } from './db'
import { API_ORIGIN } from '../origin'

// ── The clips and the drawings a packed card needs (plan 369) ─────────
// A word's voice and a kanji's strokes are the app's own files, the same
// for every learner and never changed behind their address (a new voice is
// a new `v`): one kept is served from here first, with or without a
// connection. Only what the pack asks for is kept (stores/pack.js), so
// the shelf is the coming days' and no more.

const nameOf = url => (API_ORIGIN && url.startsWith(API_ORIGIN) ? url.slice(API_ORIGIN.length) : url)

/** `fetch` for one of those files: the kept one, else the server's. */
export async function fetchFile(url, init) {
  const kept = await get('files', nameOf(url))
  if (kept?.body) return new Response(kept.body, { status: 200, headers: { 'Content-Type': kept.type ?? '' } })
  return fetch(url, init)
}

/** The names of the files kept here. */
export const keptFiles = async () => new Set(await keysUnder('files', '/'))

/** Fetch and keep one. `ask` is the address to ask it at when that is not
 *  its name. Resolves to its size, 0 when the server has no such file;
 *  rejects when there was no answer. */
export async function keepFile(url, ask = url) {
  const response = await fetch(ask)
  if (response.status >= 500) throw new Error(`HTTP ${response.status}`)
  if (!response.ok) return 0
  const body = await response.arrayBuffer()
  await put('files', nameOf(url), { body, type: response.headers.get('Content-Type') })
  return body.byteLength
}

/** Let go of every file not in `wanted` (a Set of names). */
export async function sweepFiles(wanted) {
  const names = await keysUnder('files', '/')
  await removeAll('files', names.filter(name => !wanted.has(name)))
}
export { nameOf }
