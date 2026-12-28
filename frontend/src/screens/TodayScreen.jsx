import { startTransition, useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useLang } from '../LangContext'
import { useTodaySummary, refreshToday } from '../stores/today'
import { useProfileSummary } from '../stores/profileSummary'
import { finishShown, markRestSeen, restNoticeSeen, useDayClear } from '../stores/dayClear'
import { useFinishScreen } from '../components/dayclear/useFinish'
import { useReducedMotion } from '../components/dayclear/useReducedMotion'
import { XpToast } from '../components/rewards/XpToast'
import GateCard from '../components/station/GateCard'
import { Guide } from '../components/guide/Guide'
import { useGuide } from '../hooks/useGuide'
import { useGuideHeld, wasShown } from '../stores/guide'
import { useOnline } from '../hooks/useOnline'
import Empty from '../components/ui/Empty'
import { useDesk } from '../hooks/useDesk'
import RestDayNotice from '../components/dayclear/RestDayNotice'
import { TransferSheet } from '../components/station/TransferSheet'
import { RatingSheet } from '../components/feedback/RatingSheet'
import { DuelsNewsSheet } from '../components/pvp/DuelsNewsSheet'
import { MissionsNewsSheet } from '../components/missions/MissionsNewsSheet'
import { AccountSheet } from '../components/boarding/CardSheets'
import { noteAskedToKeep, shouldAskToKeep, shouldOfferToKeep } from '../lib/guest'
import { noteClaimDoor } from '../lib/claimTrail'
import { track } from '../lib/track'
import { useClaimOffer, usePaywall } from '../stores/credits'
import { InkFilters } from '../components/dayclear/kit'
import { restWeek, utcToday } from '../domain/dayClear'
import { mainLeft } from '../domain/lanes'
import { startAmbiance, stopAmbiance } from '../lib/audio'
import { warmGates } from '../lib/warm'
import { nativePlatform } from '../lib/platform'

// ── 本日 — the gate (plan 070) ────────────────────────────────
// The Today tab: the fare gate, the day's lanes as the run's picker.
// Since plan 199 (the canvas "Tsuji — Today at a glance") the gate is
// the whole screen at either width: the day as a dial, the run's
// choices and the day's figures a tap away on a phone and in the
// gate's own column on the desk (GateCard). The pass's strip, the
// agenda's card and the journey's panel that stood over or beside it
// went: the HUD carries the journey and the balance, the rail's holder
// too, and the sheet and the column the rest. The run itself
// is /today/run on the stage (screens/TodayRun.jsx).
//
// 終着 (plan 250): the run finishes here, on /today/clear, its tally in
// the router's state. The screen asks the server once whether it
// cleared the day (stores/dayClear) and plays the answer on the gate
// itself (components/dayclear/useFinish, GateCard's `finish`): on a
// phone as a run's stage until its chrome beat, the bars then drawn
// back in; the fare said on the pass at its beat; the URL /today once
// it rests. A tap, a click or Enter skips to the rest. A reload does not
// replay it (finishShown): the gate as it stands.
//
// 運休 (plan 191): the morning after a missed day a rest day covered,
// the gate gives way once to the notice saying so (RestDayNotice) --
// while Today's summary names a rest day not yet seen (`rest.unseen`).
// Any way out tells the server it was seen.
//
// 運転再開 (plan 217): a gate whose reviews piled up past a few days of
// the learner's own load says so in a notice on the gate itself, which
// opens the paces to take the backlog at -- the gate's business
// (station/ComebackLine), never a sheet over it since plan 254, and
// never with the rest-day notice, which stands in the gate's place.
//
// 乗換 (plan 243b): a learner new to the app is asked once, after the
// first ride and the gate's guide and never over the rest-day notice,
// whether they studied in another app (TransferSheet), while the
// profile says the offer is open (`transferOffer`).
//
// Early access (plan 269): once the learner has earned 400 XP, they are
// asked how they find the app (RatingSheet), on the same terms as the
// offer above and never beside it, while the profile says it is open
// (`feedbackOffer`). The finish comes first: the question follows a day
// cleared, never interrupts it. In the Android shell it asks for a rating
// on Google Play first (plan 307), a question of its own the profile
// opens apart (`storeOffer`), so it is asked there of every learner past
// the XP, whatever they answered on the web.
//
// 新しい (plan 287): a learner who met Today before the duels' key stood
// beside its gate is told of it once (DuelsNewsSheet), while the profile
// says so (`duelsNews`), after the offers above and never beside them,
// and never on the visit whose guide has just shown the key.
//
// 本乗車券 (plan 270): a guest is asked to make the card an account --
// Google, or an address and a password -- further and further apart (a
// day, two, four, a week, two weeks, a month, then never: lib/guest.js),
// after the guide, the transfer offer and the early-access question have
// had their turn, and never over another sheet. « Continuer en invité »
// is always the way past it. On the first day done, where no sheet asks,
// it is the board's last row instead, which opens the same sheet (plan
// 366, `shouldOfferToKeep`): never a row and a sheet on one visit.
//
// 新しい (plan 331): the missions' pill under the gate's legend is told
// the same way (MissionsNewsSheet, `missionsNews`), after the duels' news
// and never beside it.
//
// Everything this screen reads is shared: /api/today from the store
// the tab bar's badge already reads. One request, every consumer.
//
// 予熱 (plan 292): once the day has come, the four other gates' answers
// are asked behind it, once a visit and while the page is idle
// (lib/warm.js), so the first tap on each draws it whole.
//
// 湖の刻 (plan 219): the gate stands on the print of the hour, and the
// print is heard: the ambiance plays the same hour's lake behind it,
// as it does behind every station page (SelectionScreen).

/** Every main card reviewed and the day not cleared yet: nothing left to
 *  ask the learner for. A rest-day notice waiting is told first. */
function dayUnasked(today) {
  return Boolean(today?.day_clear) && !today.day_clear.done && mainLeft(today) === 0
    && (today.reviewed?.total ?? 0) > 0 && !today.rest?.unseen?.length
}

/** The finish of a day done with no run of its own, by its day. */
const dayRun = () => `day:${utcToday()}`

export default function TodayScreen({ session }) {
  const { t, lang } = useLang()
  const desk = useDesk()
  const navigate = useNavigate()
  const { pathname, state: routed } = useLocation()
  const { data: today, failed } = useTodaySummary()
  const summary = useProfileSummary()

  // 予熱 — the other gates, behind the day (plan 292).
  const arrived = Boolean(today)
  const basics = Boolean(today?.basics && !today.basics.done)
  useEffect(() => {
    if (arrived) warmGates({ session, desk, lang, basics })
  }, [arrived, session, desk, lang, basics])

  // 終着 — the run's finish, taken from the router once.
  const [run, setRun] = useState(() => {
    const handed = pathname === '/today/clear' ? routed?.run ?? null : null
    return handed && !finishShown(handed) ? handed : null
  })
  // A day done with no finish asked for (plan 357): the run was left once
  // its main cards were, or they were reviewed from their own deck. The
  // gate asks as a run's end does, with what the day reviewed.
  const askDay = () => setRun({ at: dayRun(), cleared: today.reviewed.total, xp: 0, minutes: null, cards: [] })
  if (!run && dayUnasked(today)) askDay()
  const clear = useDayClear(run, session)
  const reduced = useReducedMotion()
  const fin = useFinishScreen({
    run, clear, desk, reduced,
    // At rest the finish is Today's: Back from here does not replay it.
    onEnd: () => navigate('/today', { replace: true, state: null }),
  })
  const finishing = Boolean(run) && !fin.ended
  // A run that left cards came back to the gate, and the new cards it
  // left were then taken out of the day (plan 362): done after all, so
  // the day is asked for, once.
  if (run && fin.ended && fin.kind === 'partial' && run.at !== dayRun() && dayUnasked(today)) askDay()
  // A finish with no run to finish (a reload, a typed address) is the gate's.
  useEffect(() => {
    if (pathname === '/today/clear' && !run) navigate('/today', { replace: true, state: null })
  }, [pathname, run, navigate])

  // 案内 — the gate's guide, once, after the lanes have painted (plan 100).
  const guide = useGuide('today', (Boolean(today) || failed) && !finishing)

  useEffect(() => {
    startAmbiance()
    return () => stopAmbiance()
  }, [])

  // 運休 — the rest days the learner has not been told of, once.
  const restKey = (today?.rest?.unseen ?? []).join(',')
  const [restLeft, setRestLeft] = useState(false)
  const showRest = restKey !== '' && !restLeft && !restNoticeSeen(restKey) && !run
  // Seen the moment the notice leaves, whichever way: deferred a tick so
  // StrictMode's rehearsed unmount (and a remount) cancels it.
  const leaving = useRef(null)
  useEffect(() => {
    if (!showRest) return undefined
    clearTimeout(leaving.current)
    return () => { leaving.current = setTimeout(() => markRestSeen(session, restKey), 0) }
  }, [showRest, restKey, session])
  // The notice gives way to the run, not to the gate: the router moves
  // in a transition, so leaving the notice outside it drew the gate (and
  // fetched its print, plan 205) for a beat before the run took over.
  const depart = () => {
    markRestSeen(session, restKey)
    startTransition(() => {
      setRestLeft(true)
      navigate('/today/run')
    })
  }
  // 乗換 — the offer to bring another app's progress, once: after the
  // gate's guide has had its turn (stamped, or shown on this visit) and
  // while nothing holds the guides, so the two never meet.
  const [transferLeft, setTransferLeft] = useState(false)
  // Nor with no connection (plan 371): an offer answered then would not be
  // heard, and would come back.
  const online = useOnline()
  const held = useGuideHeld() || !online
  const showTransfer = Boolean(summary?.transferOffer) && !transferLeft && Boolean(today)
    && (summary.guided?.today || wasShown('today')) && !guide.open && !held && !showRest && !finishing
  const [rateLeft, setRateLeft] = useState(false)
  const [storeRate] = useState(() => nativePlatform() === 'android')
  const showRate = Boolean(storeRate ? summary?.storeOffer : summary?.feedbackOffer) && !rateLeft && Boolean(today)
    && (summary.guided?.today || wasShown('today')) && !guide.open && !held && !showRest && !finishing
    && !showTransfer
  const [newsLeft, setNewsLeft] = useState(false)
  const showNews = Boolean(summary?.duelsNews) && !newsLeft && Boolean(today)
    && Boolean(summary.guided?.today) && !wasShown('today') && !guide.open && !held && !showRest && !finishing
    && !showTransfer && !showRate
  const [missionsLeft, setMissionsLeft] = useState(false)
  const showMissionsNews = Boolean(summary?.missionsNews) && !missionsLeft && Boolean(today)
    && Boolean(summary.guided?.today) && !wasShown('today') && !guide.open && !held && !showRest && !finishing
    && !showTransfer && !showRate && !showNews
  // Read once, at mount: the visit that asks keeps the sheet up.
  const [keepAsk] = useState(() => shouldAskToKeep(session))
  const [keepOffer] = useState(() => shouldOfferToKeep(session))
  const [keepOpen, setKeepOpen] = useState(false)
  const [keepLeft, setKeepLeft] = useState(false)
  const [keepSent, setKeepSent] = useState(null)
  const claimOffer = useClaimOffer()
  const paywall = usePaywall()
  const showKeep = keepAsk && !keepLeft && Boolean(today)
    && (summary?.guided?.today || wasShown('today')) && !guide.open && !held && !showRest && !finishing
    && !showTransfer && !showRate && !showNews && !showMissionsNews && !claimOffer && !paywall
  const keepUserId = session?.user?.id
  useEffect(() => {
    if (!showKeep) return
    noteAskedToKeep(keepUserId)
    // 足跡: who keeps the card, and from which ask (plan 366).
    noteClaimDoor('today')
    track('keep_ask', { where: 'today', act: 'shown' })
  }, [showKeep, keepUserId])
  // The row is not an ask until it is opened; then it is one more, and
  // the next is two days away.
  const openKeep = () => {
    noteAskedToKeep(keepUserId, new Date(), { again: true })
    noteClaimDoor('finish')
    track('keep_ask', { where: 'finish', act: 'shown' })
    setKeepOpen(true)
  }
  const leaveKeep = () => {
    // An address waiting on its link was not left.
    if (!keepSent) track('keep_ask', { where: keepOpen ? 'finish' : 'today', act: 'left' })
    setKeepLeft(true)
  }
  const restMinutes = today?.seconds_per_review && today?.total
    ? Math.max(1, Math.ceil((today.total * today.seconds_per_review) / 60))
    : null

  return (
    <main
      id="main-content"
      className={run ? 'today today--fin' : 'today'}
      // A tap skips the finish to its rest, and does nothing else.
      onClickCapture={fin.onClickCapture}
    >
      {/* No bar: the gate's head (本日 · Today · the date) came off the
          four gates on the owner's call (2026-09-20, see LearnScreen.jsx).
          The name stays as the screen's clipped <h1>. */}
      <h1 className="sr-only">{t.todayTitle}</h1>

      {/* The seal and the stamps' ink, for the rest notice and the
          cleared gate (plan 191's kit, plan 199). */}
      <InkFilters />
      {showRest ? (
        <RestDayNotice
          rest={today.rest}
          week={restWeek(summary?.week, today.rest.unseen, utcToday())}
          total={today.total}
          lanes={today.lanes}
          minutes={restMinutes}
          desk={desk}
          onDepart={depart}
        />
      ) : (failed && !today) || clear.status === 'error' ? (
        <Empty
          tone="error"
          message={t.errorTitle}
          hint={t.errorHint}
          action={{ label: t.tryAgain, onClick: clear.status === 'error' ? clear.retry : refreshToday }}
        />
      ) : (
        <GateCard
          today={today} failed={failed && !today} session={session} finish={run ? fin : null}
          onKeep={keepOffer && !keepLeft ? openKeep : null}
        />
      )}
      {fin.toast && <XpToast toast={fin.toast} onDone={() => {}} />}
      {guide.open && !showRest && <Guide gate="today" onEnd={guide.onEnd} />}
      {showTransfer && (
        <TransferSheet session={session} onClose={() => setTransferLeft(true)} />
      )}
      {showRate && (
        <RatingSheet session={session} store={storeRate} onClose={() => setRateLeft(true)} />
      )}
      {showNews && (
        <DuelsNewsSheet session={session} onClose={() => setNewsLeft(true)} />
      )}
      {showMissionsNews && (
        <MissionsNewsSheet session={session} onClose={() => setMissionsLeft(true)} />
      )}
      {(showKeep || (keepOpen && !keepLeft)) && (
        <AccountSheet
          open
          onClose={leaveKeep}
          onGuest={leaveKeep}
          onKept={() => setKeepLeft(true)}
          onSent={setKeepSent}
          sent={keepSent}
        />
      )}
    </main>
  )
}
