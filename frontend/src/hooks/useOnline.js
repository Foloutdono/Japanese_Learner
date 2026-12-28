import { useOut } from '../lib/reach'

// ── Is the server there? ────────────────────────────────────
// What the app's own requests say (lib/reach.js, plan 374), beside
// navigator.onLine: the browser's word is only that a route exists, and a
// hotel's wifi or a tunnel's dead 4G has one. "Online" still means no more
// than "no reason to expect failure": the request path's own errors stay
// the last word.
export const useOnline = () => !useOut()
