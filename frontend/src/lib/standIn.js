// ── Who answers when the server does not (plan 369) ─────────────────
// lib/api.js asks here before it sends a request and after one got no
// answer; lib/offline.js registers what the device can say for itself. A
// module of its own, with nothing imported, for the reason
// lib/apiFailure.js is one: api.js never drags in the pack, and a test
// that registers nothing has the network alone, as before.
//
//   covers(path, method)            whether the device may have an answer
//   before(path, session, options)  a Response, to send nothing at all
//   instead(path, session, options) a Response, when none came back
//   landed(path, session, method, response)   an answer, to be kept
let device = null

export function setStandIn(answers) {
  device = answers ?? null
}
export const standIn = () => device

const stood = new WeakSet()

/** A Response of the device's own. */
export const localResponse = body => new Response(
  typeof body === 'string' ? body : JSON.stringify(body),
  { status: 200, headers: { 'Content-Type': 'application/json', 'X-Tsuji-Device': '1' } })

/** Mark a body read off one (lib/api.js), and say whether one is: what it
 *  holds is how things last stood, not the server's word now. */
export function markStoodIn(response, body) {
  if (body && typeof body === 'object' && response.headers?.get?.('X-Tsuji-Device')) stood.add(body)
  return body
}
export const isStoodIn = body => Boolean(body) && typeof body === 'object' && stood.has(body)
