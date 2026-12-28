import { BrowserRouter, Routes, Route, Navigate, useLocation, useParams } from 'react-router-dom'
import { DepartureGate } from './components/station/DepartureGate'
import { TrainDoor } from './components/station/TrainDoor'
import { TicketGate } from './components/station/TicketGate'
import { UpdateToast, ReleaseNote, ShutNote } from './components/ui/UpdateToast'
import { BalanceSheet } from './components/credits/BalanceSheet'
import { RunOutSheet } from './components/credits/RunOutSheet'
import { RefillMoment } from './components/credits/RefillMoment'
import { OfferScreen } from './components/offers/OfferScreen'
import { StatusSheet } from './components/journey/StatusSheet'
import { PassSheet } from './components/chrome/PassSheet'
import { MailboxSheet } from './components/mailbox/MailboxSheet'
import { sectionFor, HOME_STATION } from './config/stations'
import { getTabs, tabFor } from './config/tabs'
import { Shell, StageFrame } from './components/chrome/Shell'
import { NativeBridge } from './components/chrome/NativeBridge'
import { identityFor } from './config/identity'
import { ApiError, apiJson, apiJsonWithTimeout } from './lib/api'
// Development-only. Vite statically replaces import.meta.env.DEV with
// `false` in a production build, so this import and the route below
// are both dropped by tree-shaking — the screen is not merely
// unreachable in production, it is not in the bundle.
import RewardsPreview from './screens/RewardsPreview'
import OnboardingPreview from './screens/OnboardingPreview'
import RidePreview from './screens/RidePreview'
import SoundPalette from './screens/SoundPalette'
import OffersPreview from './screens/OffersPreview'
import DayClearPreview from './screens/DayClearPreview'
import RatingPreview from './screens/RatingPreview'
import MissionsPreview from './screens/MissionsPreview'
import ReferralPreview from './screens/ReferralPreview'
import { useState, useEffect, useRef } from 'react'
import { supabase } from './lib/supabase'
import { authRedirectError } from './lib/authRedirect'
import { forgetParkedGuest, isGuest, parkGuest, startGuest } from './lib/guest'
import { inAppBrowser } from './lib/inAppBrowser'
import { watchClaim } from './lib/claimTrail'
import { ownOutbox } from './lib/outbox'
import { ownDevice, watchOffline } from './lib/offline'
import { isStoodIn } from './lib/standIn'
import { watchResends } from './lib/reviews'
import { rememberOnboarded, wasOnboardedHere } from './stores/onboarded'
import { holdGuide } from './stores/guide'
import { forgetAccount } from './stores/account'
import { track } from './lib/track'
import { cardsRidden } from './lib/rideProgress'
import { routePattern } from './lib/routePattern'
import { watchApiFailures } from './lib/apiTrail'
import { watchClientErrors } from './lib/clientErrors'
import { watchVitals } from './lib/vitals'
import { enterScreen } from './lib/screenTrail'
import { syncOptOut } from './stores/analyticsOptOut'
import { savedLang, subscribeLang, syncLang } from './lib/langChoice'
import { contentLang, pickInitialLang } from './lib/locale'
import { currentSession } from './lib/session'
import { refreshSummary } from './stores/profileSummary'
import { refreshToday } from './stores/today'
import { syncSkin } from './stores/skin'
import { useDesk } from './hooks/useDesk'
import { LangProvider, useLang } from './LangContext'

import Welcome from './components/boarding/Welcome'
import { OutsideSheet } from './components/boarding/OutsideSheet'
import BoardingFlow from './screens/BoardingFlow'
import RideRun from './screens/RideRun'
import RideReading from './screens/RideReading'
import RideIntro from './screens/RideIntro'
import LearnScreen from './screens/LearnScreen'
import PracticeScreen from './screens/PracticeScreen'
import TodayScreen from './screens/TodayScreen'
import TodayRun from './screens/TodayRun'
import TicketsScreen from './screens/TicketsScreen'
import RecapScreen from './screens/RecapScreen'
import BanzukeScreen from './screens/BanzukeScreen'
import DuelsScreen from './screens/DuelsScreen'
import DuelFriendsScreen from './screens/DuelFriendsScreen'
import DuelBoardScreen from './screens/DuelBoardScreen'
import DuelRun from './screens/DuelRun'
import DuelDeparture from './screens/DuelDeparture'
import KanaScreen  from './screens/KanaScreen'
import KanaRun from './screens/KanaRun'
import VocabRun from './screens/VocabRun'
import KanjiRun from './screens/KanjiRun'
import GrammarRun from './screens/GrammarRun'
import StudyRun from './screens/StudyRun'
import VocabScreen from './screens/VocabScreen'
import KanjiScreen from './screens/KanjiScreen'
import StatsScreen from './screens/StatsScreen'
import DictionaryScreen from './screens/DictionaryScreen'
import DecksScreen      from './screens/DecksScreen'
import LibraryScreen    from './screens/LibraryScreen'
import StudyScreen      from './screens/StudyScreen'
import GrammarScreen from './screens/GrammarScreen'
import BasicsScreen from './screens/BasicsScreen'
import AnalyzerScreen from './screens/AnalyzerScreen'
import SentenceStation from './screens/SentenceStation'
import ReadingRun from './screens/ReadingRun'
import ComprehensionRun from './screens/ComprehensionRun'
import DictationRun from './screens/DictationRun'
import SpeakingRun from './screens/SpeakingRun'
import ShadowRun from './screens/ShadowRun'
import GameRun from './screens/GameRun'
import DrillRun from './screens/DrillRun'
import DrillStation from './screens/DrillStation'
import CompositionRun from './screens/CompositionRun'
import ConversationStation from './screens/ConversationStation'
import ConversationRun from './screens/ConversationRun'
import ProfileScreen from './screens/ProfileScreen'
import SettingsScreen from './screens/SettingsScreen'
import ExamScreen from './screens/ExamScreen'
import ExamRunner from './screens/ExamRunner'
import ExamResult from './screens/ExamResult'
import TranslationRun from './screens/TranslationRun'
import AppLoading from './screens/AppLoading'
import { FeedbackHost } from './components/feedback/FeedbackSheet'
import { SetAsideHost } from './components/study/SetAside'
import { StationView } from './components/chrome/StationView'

// The language the cards are read in, for what this component does above
// the language's own provider (LangContext starts from the same two).
const readingLang = () => contentLang(pickInitialLang(savedLang(), navigator.language))

// Renders nothing — keeps <html lang> and document.title in step with
// the current route and language. Beside <Routes/> rather than inside
// it for the same reason DepartureGate is: every screen would otherwise
// need to remember to set its own title, and the six that forgot the
// theme snippet are the evidence for how that goes.
//
// The route's own title comes from the same registries the bar uses —
// sectionFor for stations, identityFor for the two pass routes, and
// the tab itself for a gate's root — so a new station added to
// stations.js gets a document title for free.
function DocumentHead() {
  const { t } = useLang()
  const { pathname } = useLocation()

  useEffect(() => {
    const identity = identityFor(pathname, t)
    const section = identity ? null : sectionFor(pathname, t)
    const tab = identity || section ? null : getTabs(t).find(x => x.path === pathname)
    // The library is the one place that is not a section of its own but
    // still has its own name. sectionFor's longest-prefix fallback is
    // right about everything else on /learn/decks/* -- the pigment, the
    // roundel, the kana -- and wrong only here, where it would title a
    // screen headed "Bibliothèque" as "Mes Decks". Answered here rather
    // than by an effect in the screen: this one runs on every pathname
    // change, and a second writer would race it.
    const library = pathname.startsWith('/learn/decks/library') ? t.library : null
    const screen = identity?.title ?? library ?? section?.title ?? tab?.label
    document.title = screen ? `${screen} — ${t.appTitle}` : t.appTitle
  }, [pathname, t])

  return null
}

watchApiFailures()
// Plan 218: uncaught errors by screen (never their text) and the page's
// own speed, once per load.
watchClientErrors()
watchVitals()

// 足跡 — renders nothing; records which screen was opened.
//
// Beside <Routes/> for exactly the reason DocumentHead is: the
// alternative is every screen remembering to report itself, and the six
// that forgot the theme snippet are on record for how that goes.
//
// The PATTERN, never the pathname. `/learn/vocab/theme/animaux/...`
// names a theme the learner picked and `/learn/decks/:deck_id` a deck
// they named, and neither belongs in a row that outlives the session.
// routePattern() reduces the path to the route App.jsx declared; a path
// that matches nothing is not recorded at all, because an unrecognised
// path is precisely where a guess would leak something.
//
// Exported only so App.trail.browser.test.jsx can mount it against a
// real router; DocumentHead beside it needs no such thing because a
// document title is observable and a recorded event is not.
export function Trail() {
  const { pathname } = useLocation()

  useEffect(() => {
    const route = routePattern(pathname)
    if (!route) return
    const tab = tabFor(pathname)
    track('screen_view', { route, tab })
    // 滞在 (plan 218): the screen before is left -- its engaged time and
    // its feature counts sent -- and this one's clock starts.
    enterScreen(route, tab)
  }, [pathname])

  return null
}

// ── Moved ──
// Every path the app has ever had stays reachable: the old top-level
// routes (/kana, /decks/<id>, /exam/<id>/results …) were live for
// months, sit in browser histories and bookmarks, and a 404 on a URL
// that used to work is the worst possible outcome of a rename. Each
// one redirects to its place behind a gate (config/tabs.js), keeping
// its params and its query (`/kana?set=…`, `/exam/<id>?exclude=…`).
// `replace`, so Back from the destination leaves rather than bouncing.
const MOVED = [
  ['/kana',                    '/learn/kana'],
  ['/vocab',                   '/learn/vocab'],
  ['/kanji',                   '/learn/kanji'],
  ['/grammar',                 '/learn/grammar'],
  ['/decks',                   '/learn/decks'],
  ['/decks/:deck_id',          '/learn/decks/:deck_id'],
  ['/decks/:deck_id/study',    '/learn/decks/:deck_id/study'],
  ['/reading',                 '/practice/reading'],
  ['/reading-comprehension',   '/practice/comprehension'],
  ['/translation',             '/practice/translation'],
  ['/exam',                    '/practice/exam'],
  ['/exam/:examId',            '/practice/exam/:examId'],
  ['/exam/:examId/results',    '/practice/exam/:examId/results'],
  // Merged into the analyzer by plan 027; the analyzer moved behind
  // the dictionary's door in plan 068.
  ['/analyzer',                '/dictionary/analyzer'],
  ['/phrase-analyzer',         '/dictionary/analyzer'],
  ['/video',                   '/dictionary/analyzer'],
  ['/stats',                   '/profile/stats'],
  ['/settings',                '/profile/settings'],
  // The Daruma Hall and the Storehouse were retired with the rest of
  // the profile's gamification; they go home to the pass they hung off.
  ['/daruma',                  '/profile'],
  ['/storehouse',              '/profile'],
]

// ── 実践 — the sentence sections, and their station pages ──
// Reading, comprehension, translation, dictation, composition and
// speaking are each a station (the source, the grade, the tier — under the chrome)
// and a run (the session — on the stage). One entry here draws that
// station's pages; the run's own routes are spelled out below, since
// each names the part of the choice it carries. Comprehension,
// dictation, composition and speaking have one axis each, so their root IS the
// level list and none of them has a source or tier page.
const SENTENCE_SECTIONS = [
  { base: '/practice/reading' },
  { base: '/practice/translation' },
  { base: '/practice/comprehension', levelsOnly: true },
  { base: '/practice/dictation', levelsOnly: true },
  { base: '/practice/composition', levelsOnly: true },
  { base: '/practice/speaking', levelsOnly: true },
]

// How long the onboarding gate waits before asking again after a
// request it could not fail open on (see the gate effect in App). Long
// enough not to hammer an instance that is still waking, short enough
// that a server which came up during the last attempt is found at
// once rather than after another ceiling's worth of wait.
const GATE_RETRY_MS = 3000

// ── 正面口 — putting the address back at the front door ──────────
// Welcome, the sign-in and the boarding are rendered INSTEAD of the
// router (no route, no station — see screens/BoardingFlow.jsx), so
// none of them touches the address bar. A learner who signs out from
// /profile/settings and boards a NEW account therefore finishes the
// boarding with the URL still reading /profile/settings, and the
// router mounts straight onto that page: past '/', which is the only
// route that knows to open the first ride (`rideDue` below). The
// lesson was skipped and a brand-new account's first screen was its
// own settings (reported 2026-09-21).
//
// So the address is put back whenever the app leaves the router for
// that continuum — on the way out (a sign-out) and again at the end of
// a boarding, for the learner who arrived on a deep link and had no
// session to sign out of. replaceState rather than a navigate: there is
// no router mounted at either moment, and the page being left is not a
// history entry worth keeping. It is also invisible to a router that IS
// still mounted for the last beat of a sign-out — React Router listens
// for popstate, not replaceState — so nothing flashes on the way.
function returnToFrontDoor() {
  // The dev workbenches are addressed by path (the /dev/ branch in App
  // below reads window.location directly), so they keep theirs.
  if (import.meta.env.DEV && window.location.pathname.startsWith('/dev/')) return
  if (window.location.pathname === '/' && !window.location.search && !window.location.hash) return
  try { window.history.replaceState(null, '', '/') } catch { /* a browser refusing replaceState */ }
}

function Moved({ to }) {
  const params = useParams()
  const { search, hash } = useLocation()
  const path = to.replace(/:(\w+)/g, (_, key) => params[key])
  return <Navigate to={path + search + hash} replace />
}

// No Board pressed on the landing page (lib/frontEntry.js).
const NO_FRONT = Object.freeze({ entry: null, back: '/' })

export default function App({ front = NO_FRONT }) {
  const [session, setSession] = useState(undefined)
  // Signed out: Welcome (the boarding's step zero) until Board or
  // "Have an account?" opens the sign-in on the matching side.
  //
  // The exception is a load that came back from a REFUSED Google round
  // trip with nobody signed in (lib/authRedirect.js): Welcome has no
  // line to say why, so the learner would be returned to the poster as
  // if they had never tapped anything. The sign-in screen has that
  // line, and it prints the reason on its own mount.
  // Se connecter pressed on the landing page (lib/frontEntry.js) opens
  // the sign-in at once, rather than the Welcome and its own Se connecter.
  const [authMode, setAuthMode] = useState(() => (authRedirectError() || front.entry === 'signin' ? 'login' : null)) // null | 'login' | 'signup'
  // ... and backing out of it goes back to that page, not to the Welcome
  // it skipped. Spent on the first way out, or by signing in.
  const signinBehind = useRef(front.entry === 'signin' ? front.back : null)
  // 机 (plans 122, 163) and a phone (plan 168): the sign-in stands in the
  // promise's place on the Welcome itself, so there is no second screen
  // to swap to -- authMode says whether it stands, and on which side it
  // opens.
  const desk = useDesk()
  // The browser's Back on the sign-in (plan 123): the sign-in replaces
  // Welcome through state, so Back left Tsuji rather than returning to
  // Welcome. While the sign-in stands for a signed-out learner, one
  // guard entry stands in the browser's history; Back pops it and puts
  // Welcome back, and the ‹ takes it out again (its pop ignored). A
  // sign-in that succeeds leaves it -- one Back that stays on the page
  // -- rather than racing the router mounting over it.
  const authGuard = useRef(false)
  const authIgnore = useRef(false)
  const onSignInScreen = session === null && authMode != null && !desk
  useEffect(() => {
    function onPop() {
      if (authIgnore.current) { authIgnore.current = false; return }
      if (!authGuard.current) return
      authGuard.current = false
      closeSignIn()
    }
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [])
  useEffect(() => {
    try {
      if (onSignInScreen && !authGuard.current) {
        window.history.pushState({ auth: true }, '')
        authGuard.current = true
      } else if (!onSignInScreen && authGuard.current && session === null) {
        authGuard.current = false
        authIgnore.current = true
        window.history.back()
      } else if (session) {
        authGuard.current = false
      }
    } catch { /* a browser refusing the history API: Back leaves, as before */ }
  }, [onSignInScreen, session])
  // Embarquer mints a guest pass rather than asking for an account
  // (lib/guest.js): the boarding runs on a real user with no
  // credentials, and the account is offered at the END, refusably. The
  // flag is only the button's own "working on it" — the session
  // arrives through the auth listener like any other.
  const [boarding, setBoarding] = useState(false)
  // 外 (lib/inAppBrowser.js): the app whose browser this page is open
  // in, or null. There, Board first offers the phone's own browser
  // (`askOutside`), since a pass minted here stays here -- and Board
  // pressed on the landing page waits for that answer too, on the
  // Welcome, rather than minting at once.
  const [inApp] = useState(() => inAppBrowser())
  const [askOutside, setAskOutside] = useState(() => front.entry === 'board' && inApp != null)
  // Asked once a load: a learner who chose to stay is not asked again by
  // the next Board (backing out of the first question, say).
  const stayedInApp = useRef(false)
  const boardsAtOnce = front.entry === 'board' && inApp == null
  // 机 (plans 155, 163): the learner who pressed Board on this load is
  // on the way into the boarding, so the wait before its first question
  // stays on the paper the Welcome and the boarding both stand on
  // (AppLoading's `frame`) rather than dropping to the boot screen and
  // back. A returning learner's wait at the same gate goes on to the
  // rail, which is another width, and keeps the boot screen.
  // When Board was pressed (a performance.now() reading), or null: the
  // wait's dots are drawn a beat after the press, whichever screen is up.
  // Board pressed on the landing page counts from this load.
  const [boardedHere, setBoardedHere] = useState(() => (boardsAtOnce ? performance.now() : null))
  // 正面口 (lib/frontEntry.js): Board pressed on the landing page is
  // honoured before any screen is drawn -- the pass is minted at once and
  // the boarding opens on its first question, with no Welcome asking a
  // second time.
  // On until a session arrives, or until the pass could not be minted (the
  // Welcome then opens on the sign-up, as its own Board does).
  const [pageBoard, setPageBoard] = useState(boardsAtOnce)
  const pageBoarded = useRef(false)
  useEffect(() => {
    if (session !== null || !pageBoard || pageBoarded.current) return
    pageBoarded.current = true
    startGuest().then(r => {
      if (r.ok) return
      setAuthMode('signup')
      setPageBoard(false)
    })
  }, [session, pageBoard])
  // And backing out of its first question goes back to that page, not to
  // the Welcome it skipped. The page to go to while it loads, or null.
  const pageBehind = useRef(front.entry === 'board' ? front.back : null)
  const [leavingForPage, setLeavingForPage] = useState(false)

  // The sign-in's ‹ (and the browser's Back on it): the Welcome, or the
  // landing page when that is where the sign-in was opened from.
  function closeSignIn() {
    const page = signinBehind.current
    signinBehind.current = null
    if (page) {
      setLeavingForPage(true)
      window.location.replace(page)
      return
    }
    setAuthMode(null)
  }

  // Anonymous sign-ins are a project setting, so this can legitimately
  // be unavailable. It is not something the learner can act on, so the
  // fall-back is silent and is simply the flow this replaced: ask for
  // the account up front.
  //
  // A pass that was issued leaves `boarding` on: the Welcome is on its
  // way out (on the desk it is already pulling away, Welcome's
  // `leaving`), and the session that replaces it arrives through the
  // auth listener, which may land after this resolves -- turning the
  // flag off first put the Welcome back for a frame. Signing out is
  // what turns it off again (the listener below).
  function board() {
    if (boarding) return
    if (inApp && !stayedInApp.current) { setAskOutside(true); return }
    boardNow()
  }

  async function boardNow() {
    if (boarding) return
    const pressedAt = performance.now()
    setBoarding(true)
    const r = await startGuest()
    if (!r.ok) {
      setAuthMode('signup')
      setBoarding(false)
      return
    }
    setBoardedHere(pressedAt)
  }

  // The two ways out of the boarding, both of which end at Welcome:
  // back from its first question, and "already have an account". A
  // guest pass with nothing on it is worth nothing, so leaving drops
  // it rather than stranding a half-filled account in the session —
  // and signing out is what puts Welcome back on screen. `local`
  // scope, like Settings' own sign-out: this device only.
  function leaveBoarding(mode = null) {
    // Backing out keeps the empty pass for the next Board (lib/guest.js);
    // going to sign in to an account has no use for it.
    if (mode == null) parkGuest(session)
    else forgetParkedGuest()
    setAuthMode(mode)
    const out = supabase.auth.signOut({ scope: 'local' })
    const page = mode == null ? pageBehind.current : null
    pageBehind.current = null
    if (page) {
      setLeavingForPage(true)
      out.finally(() => window.location.replace(page))
    }
  }
  // The onboarding gate: undefined = still asking, 'needed' = show the
  // ticket office instead of the router, 'finishing' = the router is
  // up with the TicketGate cutscene playing over it, 'done' = normal.
  // Gated on a dedicated fetch rather than stores/profileSummary — the
  // store's silent .catch and 30s TTL make it exactly wrong for a
  // decision this binary (an outage would spin forever; a stale
  // pre-onboarding cache would flash 窓口 at a veteran).
  //
  // The answer is stored WITH the user id it belongs to and derived
  // against the current session below, instead of being reset in the
  // effect: no synchronous setState in an effect, a signout/signin as
  // someone else can never leak the previous account's answer, and a
  // Supabase token refresh (new session object, same user) neither
  // flashes the loading state nor re-gates anyone.
  const [gate, setGate] = useState(null) // { userId, state, profile }
  // Bumped when the gate's request failed for a learner it may not
  // fail open for (see the catch below): the effect runs again and
  // asks once more, while AppLoading keeps drawing the wait.
  const [gateAttempt, setGateAttempt] = useState(0)

  // The gate asks once per USER, not once per session object. A guest
  // who keeps the card at the boarding's gate (lib/guest.js
  // claimAccount) gets a new session from USER_UPDATED a second before
  // the boarding is signed: asked again then, the profile left before
  // onboarded_at was stamped, landed after the boarding closed, and put
  // the learner back at its first question (3 of the 7 guests who kept
  // a card there by 2026-10-25). A token refresh asked again too, and
  // counted a second app_open. The request reads its session from here.
  const gateUser = session?.user?.id ?? null
  const gateSession = useRef(session)
  useEffect(() => { gateSession.current = session }, [session])

  useEffect(() => {
    const session = gateSession.current
    if (!session) return
    let cancelled = false
    let retry = null
    const userId = gateUser
    // 45 s, not the 10 s default: the backend sleeps on Render's free
    // tier and a cold start takes 30–60 s. On a phone, where every visit
    // is short and the first request of the day is exactly this one, an
    // 8 s gate that fails open showed a blank hall to everyone who
    // arrived while the server was still waking. The wait itself is
    // drawn honestly by AppLoading.
    // The device's clock, on the profile, so the daily allowances reset
    // at the learner's midnight (plan 069). Fire-and-forget: a boot that
    // could not say so counts UTC's day until the next one that can.
    if (gateAttempt === 0) {
      apiJson('/api/profile/learning', session, {
        method: 'PATCH',
        body: JSON.stringify({ tzOffsetMin: -new Date().getTimezoneOffset() }),
      }).catch(() => {})
    }
    // This request IS the boot wait a learner sits through, so it is
    // also the honest measure of it. render.yaml's `plan: starter` was
    // taken to move this number; without it there is no way to tell
    // whether it did, or how many people leave before it lands.
    const startedAt = Date.now()
    apiJsonWithTimeout('/api/profile', session, { timeoutMs: 45000 })
      .then(p => {
        if (cancelled) return
        track('app_open', {
          boot_ms: Date.now() - startedAt,
          // Over five seconds is a sleeping instance waking, not a
          // network hop. Kept as a flag as well as the raw figure so
          // "what share of visits were cold" needs no threshold
          // agreed after the fact.
          cold: Date.now() - startedAt > 5000,
          platform: import.meta.env.MODE === 'native' ? 'native' : 'web',
          standalone: typeof window !== 'undefined'
            && window.matchMedia?.('(display-mode: standalone)').matches === true,
          // The device answered for a server out of reach (plan 374).
          offline: isStoodIn(p),
        })
        // The profile as it last stood says nothing new about what the
        // account chose: put over the device's own choices, it could undo
        // one made since. The next launch with a connection settles them.
        if (isStoodIn(p)) {
          setGate({ userId, state: p.onboardedAt ? 'done' : 'needed', profile: p })
          return
        }
        // 足跡を残さない (plan 218): the account's switch onto this
        // device, or this device's older local switch up to the account.
        syncOptOut(p.analyticsOff, session)
        // The language the learner chose, kept on the account: a browser
        // that forgot it reads it back, a choice only this device
        // holds goes up (lib/langChoice.js).
        syncLang(p.uiLang ?? null, session)
        // And the style, the same way (plan 360, stores/skin.js).
        syncSkin(p.uiSkin === undefined ? undefined : p.uiSkin, session, { boarding: !p.onboardedAt })
        // A real answer: the device now knows this learner is past
        // the gate, and may wave them through on a day the server is
        // not answering (stores/onboarded.js).
        if (p.onboardedAt) rememberOnboarded(userId)
        setGate({ userId, state: p.onboardedAt ? 'done' : 'needed', profile: p })
      })
      .catch(err => {
        // The 45 s ceiling reached, or the network gave out. Either way
        // the learner watched a loading screen and got nothing, which
        // is the worst first impression the app can make -- and until
        // now, the one it could not count.
        //
        // Once per boot, on its first failure (plan 312): the gate asks
        // again every few seconds, and counting each try made 456 rows
        // of 29 failed boots in October, a share of failed opens no one
        // could read. Whether the boot recovered is the app_open that
        // follows; why it failed is `reason`.
        if (gateAttempt === 0) {
          track('boot_timeout', {
            waited_ms: Date.now() - startedAt,
            reason: err?.name === 'AbortError' ? 'timeout'
              : err instanceof ApiError && err.status >= 500 ? 'server'
                : 'network',
          })
        }
        if (cancelled) return
        // FAIL OPEN — but only for a learner this device has already
        // seen through the gate. A flaky network must never lock
        // someone out of an app they already use; the answer they
        // gave the last time is good enough for today.
        if (wasOnboardedHere(userId)) {
          setGate({ userId, state: 'done', profile: null })
          return
        }
        // Anyone else keeps waiting and the gate asks again. The one
        // who lands here most is a guest whose pass was minted a
        // moment ago by Embarquer: their first request of the day is
        // exactly the one a sleeping instance holds past the ceiling,
        // and failing open would seat them in an app they have not
        // boarded — no name, no level, no plan — until the next
        // launch put them back at question one. The boarding is not
        // skippable, and no screen behind the gate can draw anything
        // without the server anyway. The pause is short: a request
        // that timed out on a cold start usually finds the server up
        // on the next try.
        retry = setTimeout(() => setGateAttempt(a => a + 1), GATE_RETRY_MS)
      })
    return () => { cancelled = true; clearTimeout(retry) }
  }, [gateUser, gateAttempt])

  const onboarding = gate && gate.userId === (session?.user?.id ?? null) ? gate.state : undefined
  const onboardingProfile = gate?.profile ?? null
  const setOnboarding = state => setGate(g => (g ? { ...g, state } : g))
  // 試乗 — the first ride (plan 098). The index route sends a learner
  // whose profile carries no tutorialAt to the ride instead of /today,
  // so the 改札 opens onto the first card. Decided off the same
  // profile the gate fetched, never a second request -- and a profile
  // the gate failed open WITHOUT (null) means no ride: a lesson is
  // never shown at the cost of a door. The ride's own end stamps the
  // profile here as well as on the server, because this copy is read
  // again on every visit to '/' and stores/profileSummary's is not it.
  const rideDue = onboardingProfile != null && onboardingProfile.tutorialAt == null
  // 入門 (plan 170): a learner who answered « Pas encore » to the kana
  // question meets the introduction before the cards; everyone else
  // boards the cards as before.
  // A ride left after its cards (a reload, the tab closed) is boarded
  // again at the reading, never the first card (lib/rideProgress.js).
  const rideStart = cardsRidden(session?.user?.id) ? '/ride/reading'
    : onboardingProfile?.kanaKnown === 'none' ? '/ride/intro' : '/ride/cards'
  // 届く — the card answers that never reached the server go again
  // (plan 368, lib/outbox.js): whose they are is known as soon as the
  // learner is, and they leave once the gate has let the learner through,
  // so nothing gets ahead of the screen. Asks nothing when none waits.
  useEffect(() => { ownOutbox(gateUser) }, [gateUser])
  // 離線 — and the days this device keeps for them (plan 374,
  // lib/offline.js), in the language they read; made once the gate has
  // let them through, after the screen has what it asked for.
  useEffect(() => {
    ownDevice(gateUser, readingLang())
    return subscribeLang(() => ownDevice(gateUser, readingLang()))
  }, [gateUser])
  useEffect(() => {
    if (onboarding !== 'done' || !gateUser) return undefined
    const stops = [
      watchResends(currentSession),
      watchOffline(currentSession, readingLang, { onBack: () => { refreshSummary(); refreshToday() } }),
    ]
    return () => stops.forEach(stop => stop())
  }, [onboarding, gateUser])
  // 案内 — no gate's guide may open under the 改札 cutscene (plan 100).
  useEffect(() => { holdGuide(onboarding === 'finishing') }, [onboarding])
  const rideDone = () => setGate(g => (
    g?.profile ? { ...g, profile: { ...g.profile, tutorialAt: new Date().toISOString() } } : g
  ))

  // Nothing to preload any more: every effect and interface sound is
  // synthesised at the moment it plays (lib/audio/voices.js), so there
  // is no fetch and no decode to get ahead of. This used to warm the
  // click and the level-up chime, the two whose first play must not be
  // late — a few oscillator nodes are cheaper than either.
  //
  // The recorded sets — kana, announcements, ambiance — still decode
  // on demand; they are large, and none of them fires on the first
  // interaction.

  useEffect(() => {
    // Nobody is here: signed out — from Settings, from the boarding's
    // two exits, or by a 401 (lib/api.js) — or never signed in. The
    // router is about to unmount, and the page it was on must not be
    // where the NEXT account's router mounts: the signed-out continuum
    // keeps the address as it found it, so without this the boarding
    // hands a brand-new learner the last one's screen.
    const nobody = () => {
      setBoarding(false)
      setBoardedHere(null)
      returnToFrontDoor()
      // And the last account's cached answers with it: the HUD, the
      // pass, the day's queue and — the one that costs a lesson —
      // the `guided` map the guide is decided on. See stores/account.
      forgetAccount()
    }
    supabase.auth.getSession().catch(() => ({ data: { session: null } })).then(({ data: { session } }) => {
      watchClaim(session)
      if (!session) nobody()
      setSession(session)
    })
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, next) => {
      // The client's first word is "no session" for one whose token could
      // not be renewed for want of a connection (plan 374), and signing
      // that learner out would empty the days their device keeps. Who is
      // here at launch is getSession's to say, above (lib/heldSession.js).
      if (event === 'INITIAL_SESSION' && !next) return
      // A token refresh carries a session and moves nothing.
      watchClaim(next)
      if (next) setPageBoard(false)
      else nobody()
      setSession(next)
    })
    return () => subscription.unsubscribe()
  }, [])

  // The dev workbenches render synthetic props and touch no user
  // data, so they are deliberately outside the auth gate: requiring a
  // sign-in to look at a reward would mean the one tool built to avoid
  // levelling an account needs an account, and /dev/onboarding exists
  // precisely to replay the office without an onboarding-armed
  // profile (its dryRun never writes). Dev-only, like the routes
  // themselves — import.meta.env.DEV is false in a production build,
  // so this whole branch is dropped.
  if (import.meta.env.DEV && window.location.pathname.startsWith('/dev/')) {
    return (
      <LangProvider>
        <BrowserRouter>
          <StationView />
          <Routes>
            <Route path="/dev/rewards" element={<RewardsPreview />} />
            <Route path="/dev/onboarding" element={<OnboardingPreview />} />
            <Route path="/dev/ride" element={<RidePreview />} />
            <Route path="/dev/sounds" element={<SoundPalette />} />
            <Route path="/dev/offers" element={<OffersPreview />} />
            {/* 終着 (plans 191, 250): every finish of the day's run, from
                the canvas's fixtures (?scene=…&reduced=1), on Today under
                the shell: the bars leave and come back on a phone, the
                real rail beside it on the desk. */}
            <Route element={<Shell />}>
              <Route path="/dev/dayclear" element={<DayClearPreview />} />
              {/* The early-access sheet, the web's and Android's (plan 307). */}
              <Route path="/dev/rating" element={<RatingPreview />} />
              {/* The missions, in the real gate and the real holder, three
                  ways (plan 331): ?v=A|B|C&screen=today|sheet|profile. */}
              <Route path="/dev/missions" element={<MissionsPreview />} />
              {/* The referral, in the real gate and the real holder, two ways
                  (plan 332): ?v=A|B&screen=today|choose|profile|manage|reward. */}
              <Route path="/dev/referral" element={<ReferralPreview />} />
            </Route>
          </Routes>
          {/* The workbench replays the real boarding, so it needs the
              real offer too — otherwise the one tool for polishing
              that screen is the one place its last control does
              nothing. */}
          <OfferScreen />
        </BrowserRouter>
      </LangProvider>
    )
  }

  // The two waits below are the same screen (screens/AppLoading.jsx,
  // plan 067). Only the second asks for the "waking the server" line:
  // this one is Supabase reading its own storage, never a round trip.
  if (session === undefined) {
    return (
      <LangProvider>
        <AppLoading />
      </LangProvider>
    )
  }

  if (!session) {
    // Board pressed on the landing page, and the pass on its way -- or the
    // boarding being left for that page: the wait, never the Welcome.
    if (pageBoard || leavingForPage) {
      return (
        <LangProvider>
          <AppLoading frame={desk} since={boardedHere} />
        </LangProvider>
      )
    }
    return (
      <LangProvider>
        <Welcome onBoard={board} boarding={boarding} onSignIn={() => setAuthMode('login')} onBack={closeSignIn} authMode={authMode} />
        <OutsideSheet
          open={askOutside}
          app={inApp}
          onClose={() => setAskOutside(false)}
          onStay={() => { stayedInApp.current = true; setAskOutside(false); boardNow() }}
        />
      </LangProvider>
    )
  }

  // Signed in, but the profile hasn't answered "onboarded?" yet — the
  // same wait as the session check above, for the same reason:
  // flashing the wrong screen for 200ms is worse than a beat of quiet.
  // This is the request a sleeping backend holds for 30–60 s, so the
  // screen says so after a few seconds (see the 45 s gate above).
  if (onboarding === undefined) {
    return (
      <LangProvider>
        <AppLoading wakesServer frame={desk && boardedHere != null} since={boardedHere} />
      </LangProvider>
    )
  }

  // 乗車 — the boarding, instead of the router: the same continuum
  // Welcome → Auth uses. No route, no station; see
  // screens/BoardingFlow.jsx for why. onComplete goes through
  // 'finishing' so the TicketGate below plays over the mounted router.
  if (onboarding === 'needed') {
    return (
      <LangProvider>
        <BoardingFlow
          session={session}
          guest={isGuest(session)}
          onComplete={signed => {
            // The contract is signed server-side by now: this device
            // may wave the learner through on a launch the server
            // fails to answer, the same as a profile that said so.
            rememberOnboarded(session.user?.id ?? null)
            // The 改札 has to open onto the front door: '/' is the one
            // route that sends a learner who has just boarded to the
            // first ride. A sign-out already put the address back, but
            // a boarding reached on a deep link never had one to leave.
            returnToFrontDoor()
            // The profile the gate holds was read BEFORE the boarding,
            // so it carries no kana answer, and `rideStart` read off it
            // sent a learner who had just said « Pas encore » to the
            // cards rather than to 入門 (plan 170) -- the introduction
            // only appeared after a reload. The boarding hands over
            // what it signed, and the ride is decided on that.
            setGate(g => (g ? {
              ...g,
              state: 'finishing',
              profile: g.profile && signed ? { ...g.profile, ...signed } : g.profile,
            } : g))
          }}
          onExit={() => leaveBoarding()}
          onSignIn={() => leaveBoarding('login')}
        />
      </LangProvider>
    )
  }

  return (
    <LangProvider>
      <BrowserRouter>
        {/* 名所 — the print behind every page (plan 369). */}
        <StationView />
        <Routes>
          {/* 車内 — the shell (plan 068): the HUD, the screen, the five
              gates — or, at 1100px and up, the desk's rail (plan 113). */}
          <Route element={<Shell />}>
            {/* 本日の運行 — everything due, in one queue. See TodayScreen. */}
            <Route path="/today"                element={<TodayScreen session={session} />} />
            {/* 終着 — the day's run finished, on Today itself (plan 250):
                the same screen, so the URL leaves when the finish rests
                and nothing is remounted. */}
            <Route path="/today/clear"          element={<TodayScreen session={session} />} />
            <Route path="/learn"                element={<LearnScreen session={session} />} />
            {/* The stations and the platforms (plan 071): the sources,
                then a line's stops, then a stop's modes, under the
                chrome; the run itself is on the stage frame below.
                Kana and grammar have one source and so no source
                page, exactly as comprehension has none. */}
            <Route path="/learn/kana"                 element={<KanaScreen />} />
            <Route path="/learn/kana/:set"            element={<KanaScreen />} />
            <Route path="/learn/vocab"                element={<VocabScreen session={session} />} />
            {/* The sources, then a source's own list. `levels` and
                `tiers` are static segments, so they outrank the
                `:level` route below whatever the order here. */}
            <Route path="/learn/vocab/levels"         element={<VocabScreen session={session} />} />
            <Route path="/learn/vocab/tiers"          element={<VocabScreen session={session} />} />
            <Route path="/learn/vocab/themes"         element={<VocabScreen session={session} />} />
            <Route path="/learn/vocab/tier/:tier"     element={<VocabScreen session={session} />} />
            <Route path="/learn/vocab/theme/:theme"   element={<VocabScreen session={session} />} />
            <Route path="/learn/vocab/theme/:theme/level/:themeLevel" element={<VocabScreen session={session} />} />
            <Route path="/learn/vocab/:level"         element={<VocabScreen session={session} />} />
            <Route path="/learn/kanji"                element={<KanjiScreen session={session} />} />
            <Route path="/learn/kanji/levels"         element={<KanjiScreen session={session} />} />
            <Route path="/learn/kanji/tiers"          element={<KanjiScreen session={session} />} />
            <Route path="/learn/kanji/radicals"       element={<KanjiScreen session={session} />} />
            <Route path="/learn/kanji/tier/:tier"     element={<KanjiScreen session={session} />} />
            <Route path="/learn/kanji/radical/:radical" element={<KanjiScreen session={session} />} />
            <Route path="/learn/kanji/:level"         element={<KanjiScreen session={session} />} />
            <Route path="/learn/grammar"              element={<GrammarScreen session={session} />} />
            <Route path="/learn/grammar/:level"       element={<GrammarScreen session={session} />} />
            <Route path="/learn/basics"               element={<BasicsScreen session={session} />} />
            <Route path="/learn/basics/:unit"         element={<BasicsScreen session={session} />} />
            <Route path="/learn/decks"          element={<DecksScreen session={session} />} />
            {/* Declared before /learn/decks/:deck_id. React Router ranks a
                static segment above a dynamic one either way, but the
                order is also what routePattern's scoring reads, and the
                backend's twin routes have to be ordered by hand — so the
                two files say the same thing in the same order. */}
            <Route path="/learn/decks/library"          element={<LibraryScreen session={session} />} />
            {/* The same screen for both: on the desk the shelf stays and
                the deck stands beside it; on a phone it is PublicDeckScreen
                (screens/LibraryScreen.jsx decides). */}
            <Route path="/learn/decks/library/:deck_id" element={<LibraryScreen session={session} />} />
            {/* The shelf's screen for both, as the library's: on the desk
                the shelf stays and the deck stands beside it (plan 154);
                on a phone it is DeckDetailScreen (screens/DecksScreen.jsx
                decides). */}
            <Route path="/learn/decks/:deck_id" element={<DecksScreen session={session} />} />
            <Route path="/learn/decks/:deck_id/study" element={<StudyScreen session={session} />} />
            <Route path="/practice"             element={<PracticeScreen session={session} />} />
            {/* No /:sectionId segment: every generated paper has exactly
                one section (see each backend/study/exam_*_gen.py), so it
                was a parameter with one legal value and a picker screen
                that only ever offered one choice. */}
            <Route path="/practice/exam"        element={<ExamScreen session={session} />} />
            <Route path="/practice/exam/:examId/results" element={<ExamResult session={session} />} />
            {/* The three sentence sections are stations too: the
                source, the grade and the tier are chosen under the
                chrome, and only the session itself is on the stage
                frame below (screens/SentenceStation.jsx). */}
            {SENTENCE_SECTIONS.flatMap(({ base, levelsOnly = false }) =>
              (levelsOnly ? [base] : [base, `${base}/levels`, `${base}/tiers`, `${base}/cards`]).map(path => (
                <Route
                  key={path}
                  path={path}
                  element={<SentenceStation session={session} base={base} levelsOnly={levelsOnly} />}
                />
              ))
            )}
            {/* 会話 (plan 217): chosen by scene and by grade, so its
                station is its own rather than SentenceStation's. */}
            <Route path="/practice/conversation" element={<ConversationStation session={session} />} />
            {/* 練習帳 (plan 353): the sheet's source, chosen once. */}
            <Route path="/practice/drill" element={<DrillStation session={session} />} />
            {/* 遊び (plan 359): the gate's other side, the games. */}
            <Route path="/practice/games" element={<PracticeScreen session={session} side="games" />} />
            <Route path="/dictionary"           element={<DictionaryScreen session={session} />} />
            <Route path="/dictionary/analyzer"  element={<AnalyzerScreen session={session} />} />
            <Route path="/profile"              element={<ProfileScreen session={session} />} />
            <Route path="/profile/stats"        element={<StatsScreen session={session} />} />
            {/* 記念切符 — the tickets a streak has earned (plan 191). */}
            <Route path="/profile/tickets"      element={<TicketsScreen session={session} />} />
            {/* 週報 · 月報 — the week or the month, shared (plan 345). */}
            <Route path="/profile/recap"        element={<RecapScreen session={session} />} />
            <Route path="/profile/banzuke"      element={<BanzukeScreen session={session} />} />
            <Route path="/profile/duels"        element={<DuelsScreen session={session} />} />
            <Route path="/profile/duels/friends" element={<DuelFriendsScreen session={session} />} />
            <Route path="/profile/duels/board"  element={<DuelBoardScreen session={session} />} />
            <Route path="/profile/settings"     element={<SettingsScreen session={session} />} />
            {/* The settings pages (plan 074): display, sound, learning,
                destination, data, account — each its own page under
                the list. */}
            <Route path="/profile/settings/:page" element={<SettingsScreen session={session} />} />
          </Route>

          {/* The stage: both bars leave, the rating bar or the field
              docks on the bottom edge, and the bar's ‹ is the way out.
              A run's set, level, tier, theme or deck and its mode are its
              path (plan 071); the stations and platforms before it sit
              under the shell above. */}
          <Route element={<StageFrame />}>
            <Route path="/today/run"                          element={<TodayRun session={session} />} />
            <Route path="/duel/new"                           element={<DuelDeparture session={session} />} />
            <Route path="/duel/:id"                           element={<DuelRun session={session} />} />
            <Route path="/learn/kana/:set/:mode"              element={<KanaRun session={session} />} />
            <Route path="/learn/vocab/tier/:tier/:mode"       element={<VocabRun session={session} />} />
            {/* The literal `level/` segment keeps the four-segment band
                run from colliding with the three-segment legacy one
                below, which VocabRun redirects. */}
            <Route path="/learn/vocab/theme/:theme/level/:themeLevel/:mode" element={<VocabRun session={session} />} />
            <Route path="/learn/vocab/theme/:theme/:mode"     element={<VocabRun session={session} />} />
            <Route path="/learn/vocab/:level/:mode"           element={<VocabRun session={session} />} />
            <Route path="/learn/kanji/tier/:tier/:mode"       element={<KanjiRun session={session} />} />
            <Route path="/learn/kanji/radical/:radical/:mode" element={<KanjiRun session={session} />} />
            <Route path="/learn/kanji/:level/:mode"           element={<KanjiRun session={session} />} />
            <Route path="/learn/grammar/:level/:mode"         element={<GrammarRun session={session} />} />
            <Route path="/learn/decks/:deck_id/study/:mode"   element={<StudyRun session={session} />} />
            <Route path="/practice/reading/level/:level"     element={<ReadingRun session={session} />} />
            <Route path="/practice/reading/tier/:tier"       element={<ReadingRun session={session} />} />
            <Route path="/practice/reading/mastery"          element={<ReadingRun session={session} />} />
            <Route path="/practice/comprehension/:level"     element={<ComprehensionRun session={session} />} />
            <Route path="/practice/dictation/:level"          element={<DictationRun session={session} />} />
            <Route path="/practice/composition/:level"        element={<CompositionRun session={session} />} />
            <Route path="/practice/conversation/:scenario/:mode" element={<ConversationRun session={session} />} />
            <Route path="/practice/drill/run"                  element={<DrillRun session={session} />} />
            <Route path="/practice/speaking/:level"           element={<SpeakingRun session={session} />} />
            <Route path="/practice/speaking/shadowing/:level" element={<ShadowRun session={session} />} />
            <Route path="/practice/games/:game/:level"        element={<GameRun session={session} />} />
            <Route path="/practice/translation/level/:level" element={<TranslationRun session={session} />} />
            <Route path="/practice/translation/tier/:tier"   element={<TranslationRun session={session} />} />
            <Route path="/practice/translation/mastery"      element={<TranslationRun session={session} />} />
            <Route path="/practice/exam/:examId"      element={<ExamRunner session={session} />} />
            {/* 試乗 — the first ride (plan 098): the lesson after the
                boarding, on the stage like any run. Reachable at any
                time (Settings replays it); the index route below is
                what sends a new learner here first. `covered` is the
                改札 cutscene still playing over the router. `first` is
                the ride that index route sends to, never a replay: the
                entry behind it is that route, which would board the
                ride again, so each screen holds Back
                (hooks/useBackGuard.js). */}
            <Route path="/ride" element={<Navigate to="/ride/cards" replace />} />
            {/* 入門 (plan 170): six screens before the cards, for the
                learner with no kana; its way on and its way out both
                board the cards. */}
            <Route
              path="/ride/intro"
              element={<RideIntro session={session} covered={onboarding === 'finishing'} first={rideDue} />}
            />
            <Route
              path="/ride/cards"
              element={<RideRun session={session} onDone={rideDone} covered={onboarding === 'finishing'} first={rideDue} />}
            />
            <Route path="/ride/reading" element={<RideReading session={session} onDone={rideDone} first={rideDue} />} />
          </Route>

          {/* The gate hall retired with the chrome; the front door is
              the run -- or, once, the test ride. */}
          <Route path="/" element={<Navigate to={rideDue ? rideStart : '/today'} replace />} />
          {/* On the web `/` is the landing page (plan 167), which sends a
              signed-in visitor and every sign-in's return here: the same
              door, under the name the server leaves to the app. */}
          <Route path="/app" element={<Navigate to={rideDue ? rideStart : '/today'} replace />} />

          {MOVED.map(([from, to]) => (
            <Route key={from} path={from} element={<Moved to={to} />} />
          ))}
          {import.meta.env.DEV && (
            <Route path="/dev/rewards" element={<RewardsPreview />} />
          )}
          {import.meta.env.DEV && (
            <Route path="/dev/sounds" element={<SoundPalette />} />
          )}
        </Routes>

        <DocumentHead />
        <Trail />
        {/* 車両 — the shell's habits (plan 076): Android's back button
            and the daily nudge. Inside the router for the history and
            the profile; nothing on the web. */}
        <NativeBridge />

        {/* 掲示 — the docked notes (plan 065): a new build waiting, a
            release coming (plan 265), or no network. Beside <Routes/> for
            the same reason as the gate below: they must outlive the
            navigation that would unmount a screen. */}
        <UpdateToast />
        <ReleaseNote />
        <ShutNote />

        {/* 回数券 — the balance sheet off the HUD's pass, and the run-out
            sheet a 402 mid-run raises (plan 069). Beside <Routes/> like
            the notes: the first opens from outside every screen, the
            second is raised by a review the screen fired and forgot. */}
        <BalanceSheet />
        <RunOutSheet />
        {/* Nous écrire, raised from inside a run (plan 222): a failure's
            link and a card's flag. Here for RunOutSheet's reason -- the
            run's own retry unmounts the failure that raised it. */}
        <FeedbackHost session={session} />
        <SetAsideHost session={session} />
        <OfferScreen />
        {/* 補充 — what the refill landed while the app was closed,
            charged onto the card on arrival (plans 141, 278). Held
            through the 改札 cutscene and the first ride, which have the
            learner's whole attention, and played once either lets go. */}
        <RefillMoment hold={onboarding === 'finishing'} />
        {/* 運行状況 — the status sheet off the HUD's station panel
            (plan 074): the pass's back, the ghost train and the two
            honest moves. */}
        <StatusSheet session={session} />
        {/* 定期入れ — the pass, opened off the HUD's right door (plan 361):
            the profile, the credits, the mailbox and the settings. */}
        <PassSheet />
        {/* 郵便受け — the mailbox off the pass's sheet and the desk
            rail's row (plan 347). */}
        <MailboxSheet session={session} />

        {/* 改札 — the departure cutscene. Beside <Routes/>, never
            inside it: the gate has to keep playing across the very
            navigation it triggers, and a screen that renders it is
            unmounted by that navigation. See stores/departure. */}
        <DepartureGate />

        {/* 扉 — boarding, on the last choice of a selection screen.
            Outside <Routes/> for a sharper version of the gate's
            reason: committing the choice is what makes the screen
            render a different tree, so a door rendered by the
            selection branch would be unmounted by the very state
            change it is covering. See stores/boarding. */}
        <TrainDoor />

        {/* The onboarding finale: the learner's FIRST pass through the
            改札, played over the already-mounted router (the run is
            under the scrim from frame one) — rendered here and not by
            BoardingFlow, which has just unmounted and would take the
            cutscene down mid-wipe with it. onNavigate is a no-op
            because the router already mounted on '/' — returnToFrontDoor
            above is what guarantees it — and '/' has already sent the
            learner on to the first ride or the run.
            Under prefers-reduced-motion TicketGate fires both callbacks
            synchronously and renders nothing, per house rule. */}
        {onboarding === 'finishing' && (
          <TicketGate
            section={{ icon: '辻', title: HOME_STATION.latin }}
            station={HOME_STATION}
            onNavigate={() => {}}
            onDone={() => setOnboarding('done')}
          />
        )}
      </BrowserRouter>
    </LangProvider>
  )
}