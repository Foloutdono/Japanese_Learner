import { useCallback } from 'react'
import { useOut } from '../lib/reach'
import { usePackHolds } from '../stores/pack'
import { shutBy } from '../domain/doors'
import { sayShut } from '../stores/offlineWords'
import { useDesk } from './useDesk'

// ── 離線 — which doors are shut now (plan 374) ───────────────────────
// `path => door | null`: what a page needs that the device has not got,
// while the server is out of reach. Nothing is shut with a connection,
// nor before the device has been read (a page would flash its sentence).
// A door that is shut is drawn dimmed, and pressed it says why
// (stores/offlineWords.js) instead of opening.

const OPEN = () => null

export function useDoors() {
  const out = useOut()
  const holds = usePackHolds()
  const desk = useDesk()
  const shut = useCallback(path => (path ? shutBy(path, { ...holds, desk }) : null), [holds, desk])
  return out && holds ? shut : OPEN
}

/** What a button or a link takes when its door may be shut: dimmed
 *  (index.css, [data-shut]), and its press says why. */
export const shutProps = (door, onClick) => (door
  ? { 'data-shut': '', 'aria-disabled': true, onClick: e => { e?.preventDefault(); sayShut(door) } }
  : { onClick })
