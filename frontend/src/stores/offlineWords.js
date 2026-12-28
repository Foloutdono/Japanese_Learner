import { useSyncExternalStore } from 'react'

// ── What the app says of the connection, for a moment (plan 374) ────
// Two words that come and go by themselves: why a dimmed door did not
// open (components/ui/UpdateToast.jsx), and how many answers went up
// when the connection came back (the top bar's word, chrome/Hud.jsx).

function createWord(ms) {
  let said = null
  let timer = null
  const listeners = new Set()
  const set = value => { said = value; listeners.forEach(fn => fn()) }
  const subscribe = fn => { listeners.add(fn); return () => listeners.delete(fn) }
  return {
    say(value) {
      clearTimeout(timer)
      set(value)
      timer = setTimeout(() => set(null), ms)
    },
    hush() {
      clearTimeout(timer)
      if (said !== null) set(null)
    },
    use: () => useSyncExternalStore(subscribe, () => said, () => null),
  }
}

/** The door that did not open (domain/doors.js), each press said anew. */
export const shutDoor = createWord(4000)
export const sayShut = door => shutDoor.say({ door })

/** How many answers have just gone up. */
export const returned = createWord(6000)
