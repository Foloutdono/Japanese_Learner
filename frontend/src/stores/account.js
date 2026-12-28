import { forgetCachedJson } from '../lib/cachedJson'
import { forgetWarm } from '../lib/warm'
import { clearAhead } from '../lib/platform'
import { clearAll } from '../lib/device/db'
import { ownKept } from '../lib/device/kept'
import { forgetAheadPlan } from './ahead'
import { forgetAgenda } from './agenda'
import { forgetBasics } from './basics'
import { forgetCredits } from './credits'
import { forgetDuels } from './duels'
import { forgetForecast } from './forecast'
import { forgetGameRecords } from './gameRecords'
import { forgetMissions } from './missions'
import { forgetReferral } from './referral'
import { forgetShown } from './guide'
import { forgetJourney } from './journey'
import { forgetPracticeRecord } from './practiceRecord'
import { forgetPracticeStops } from './practiceStop'
import { forgetSummary } from './profileSummary'
import { forgetStats } from './stats'
import { forgetToday } from './today'
import { forgetModes } from './learnerModes'
import { forgetPack } from './pack'
import { forgetCardContents } from './cardContents'

// ── 改札を出る — what the leaving learner takes with them ─────────
// Signing out does NOT reload the page. Welcome, the sign-in and the
// boarding are rendered instead of the router (App.jsx), in the same
// modules, with the same module state — so every cached answer the
// last account left behind is still sitting there when the next one
// signs in, and each of these stores is per-account:
//
//   the summary   the level and the XP on the HUD, and `guided`,
//                 which is what hooks/useGuide reads to decide
//                 whether a gate has already had its lesson
//   the credits   the balance on the pass
//   today         the queue the tab bar's badge counts
//   the stats     the distance on every line
//   the journey   the standing the pass's back judges (five minutes'
//                 TTL, the longest of them)
//   the duels     the Elo, the record and the friends/requests waiting
//                 (plan 279), a thirty-second TTL that the next
//                 learner should not have to wait out
//   the missions  the day's three and the book of plates (plan 331)
//   the record    what was done at each grade of each practice
//                 platform (the desk's Practice gate, plan 130), and
//                 at each stop of a practice station (plan 159)
//   the games     the best at each solo game, and the day's word (plan 359)
//   the guide     which gates opened their lesson THIS page load
//   the answers   every path lib/cachedJson keeps for the learner
//                 (the tiers met, a stop's figures, plan 211)
//   the days kept the pack a run is dealt from with no connection, and
//                 the last answers the gates open on then (plan 369),
//                 in the device's own database, emptied
//   the day ahead the reminders scheduled on this phone and the
//                 widget's figures (plan 156): both name the leaving
//                 learner's cards, so both are cleared on the device
//
// A learner who signs out of one account and boards a new one in the
// same visit — which is exactly what the settings screen's Sign out
// invites — was being shown the last account's figures until each TTL
// ran out, and could be refused the guide on a gate the PREVIOUS
// account had seen. So the answers go when the learner does.
//
// Called from App's auth listener, the one funnel every sign-out
// passes through (Settings, the boarding's two exits, a 401 in
// lib/api.js). Nothing here is a network call and nothing can throw:
// a sign-out must never fail because a cache would not drop.
export function forgetAccount() {
  forgetSummary()
  forgetCredits()
  forgetDuels()
  forgetMissions()
  forgetReferral()
  forgetToday()
  forgetModes()
  forgetCardContents()
  forgetBasics()
  forgetStats()
  forgetJourney()
  forgetPracticeRecord()
  forgetPracticeStops()
  forgetForecast()
  forgetGameRecords()
  forgetShown()
  forgetAheadPlan()
  forgetAgenda()
  forgetCachedJson()
  forgetWarm()
  forgetPack()
  ownKept(null)
  clearAll()
  clearAhead()
}
