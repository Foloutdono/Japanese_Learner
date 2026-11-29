import { useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useLang } from '../../LangContext'
import { useProfileSummaryState } from '../../stores/profileSummary'
import { useTodaySummary, refreshToday, peekToday } from '../../stores/today'
import { setAheadPlan } from '../../stores/ahead'
import { refreshAgenda, useAgenda } from '../../stores/agenda'
import { planAgenda } from '../../lib/agenda'
import { kanaSetLabel } from '../../domain/kanaSets'
import { mainRunPath } from '../../domain/lanes'
import { onMainChange, readMain } from '../../lib/gateMain'
import { apiJson } from '../../lib/api'
import { currentSession } from '../../lib/session'
import { track } from '../../lib/track'
import { aheadInstants, aheadQuery, planNudges, widgetPayload, WIDGET_HOUR } from '../../lib/ahead'
import {
  backAction, bindBackButton, bindOpenings, bindResume, exitApp, isNative, nativePlatform,
  nudgeAt, syncAgenda, syncNudges, updateWidget,
} from '../../lib/platform'

// A plan waits this long after what it reads last moved, so a run's
// burst of refreshes plans once.
const PLAN_DELAY_MS = 800
// With nothing changed that the plan reads, it is made again at most
// this often (a return to the front, the Today store's own TTL).
const REPLAN_MS = 10 * 60_000
// A widget's Depart waits this long for the day's lanes before it opens
// the gate instead (plan 339).
const RUN_WAIT_MS = 2500

// The value of this render, in a ref that keeps its identity: a
// listener bound once reads the latest through it.
function useLatest(value) {
  const ref = useRef(value)
  useEffect(() => { ref.current = value }, [value])
  return ref
}

// ── The shell's habits (plan 076) ─────────────────────────────
// Renders nothing but the planner, and that on a shell only. Inside the
// router because all of it needs the router: Android's back button
// closes an open sheet, else steps back through the history, else --
// at a gate's root -- leaves the app; and the day ahead (plan 156).
export function NativeBridge() {
  const navigate = useLatest(useNavigate())
  const { pathname } = useLocation()
  const { summary } = useProfileSummaryState()
  const pathRef = useLatest(pathname)

  // Bound once, as the openings are: re-bound at every path, the button
  // had no listener between the old one's removal and the new one's.
  useEffect(() => {
    if (!isNative()) return
    let unbind = () => {}
    let gone = false
    bindBackButton(({ canGoBack }) => {
      const action = backAction({
        hasDialog: document.querySelector('[role="dialog"]') !== null,
        pathname: pathRef.current,
        canGoBack,
      })
      if (action === 'close') {
        // hooks/useDialog listens for Escape on the window: one path
        // closes every sheet, whoever mounted it.
        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
      } else if (action === 'back') {
        navigate.current(-1)
      } else {
        exitApp()
      }
    }).then(fn => { if (gone) fn(); else unbind = fn })
    return () => { gone = true; unbind() }
  }, [navigate, pathRef])

  if (!isNative() || !summary) return null
  return (
    <>
      <AheadPlanner enabled={summary.notifications === true} time={summary.reminderTime ?? null} />
      <AgendaPlanner />
    </>
  )
}

// The widget's Depart boards the main cards alone, as the gate's 主 does
// by default (plan 339): the run of the main lanes of the day as it is
// now, asked again first since the lanes the widget printed may be hours
// old. Where the learner has left the main cards for every mode the run
// is the whole day, as it was; where the lanes do not come, or none of
// them is a main one, the gate opens, which says what there is.
async function widgetRunPath(to) {
  if (to !== '/today/run' || !readMain()) return to
  await Promise.race([
    Promise.resolve(refreshToday()).catch(() => {}),
    new Promise(resolve => setTimeout(resolve, RUN_WAIT_MS)),
  ])
  return mainRunPath(peekToday()?.lanes) ?? '/today'
}

// ── 発車案内 — the day ahead (plan 156) ──────────────────────
// The daily nudge used to be one repeating notification with the same
// words every day, sent whether anything was due or not. It is planned
// now from what the gate will hold: a dated notification for each of
// the next seven days at the learner's hour, none on a day with nothing
// due, none today once they have ridden (lib/ahead.js). The widget is
// handed its figures from the same answer. Both are planned again
// whenever something they read moves -- the profile's two answers, the
// language, a run landing (the Today store refreshes) -- and when the
// app comes back to the front. A tap on either opens the gate; the
// train's Depart (plan 293) opens the run itself, as the gate's does.
function AheadPlanner({ enabled, time }) {
  const navigate = useLatest(useNavigate())
  const { t, lang } = useLang()
  const { data: today, at } = useTodaySummary()
  const last = useRef({ key: null, at: 0 })
  // The gate's 主 switch (lib/gateMain.js): the widget counts what it
  // boards, so a change of it is planned again (plan 339).
  const [mainSeen, setMainSeen] = useState(0)
  useEffect(() => onMainChange(() => setMainSeen(n => n + 1)), [])

  // Bound once: `navigate` is a new function at every path, and each
  // new binding read the link the app was started with again.
  useEffect(() => {
    let unbind = () => {}
    let gone = false
    bindOpenings(({ to, via }) => {
      track('nudge_opened', { via })
      if (via === 'widget') widgetRunPath(to).then(path => navigate.current(path))
      else navigate.current(to)
    }).then(fn => { if (gone) fn(); else unbind = fn })
    return () => { gone = true; unbind() }
  }, [navigate])

  useEffect(() => {
    let unbind = () => {}
    let gone = false
    bindResume(() => { refreshToday() }).then(fn => { if (gone) fn(); else unbind = fn })
    return () => { gone = true; unbind() }
  }, [])

  const total = today?.total ?? null
  useEffect(() => {
    if (total == null) return
    const main = readMain()
    const key = `${enabled}|${time}|${lang}|${total}|${main}`
    if (key === last.current.key && Date.now() - last.current.at < REPLAN_MS) return
    let cancelled = false
    const handle = setTimeout(async () => {
      const now = new Date()
      const hour = nudgeAt(time)
      const ahead = await apiJson(aheadQuery(aheadInstants(hour ?? WIDGET_HOUR, now), now, lang), await currentSession())
        .catch(() => null)
      if (cancelled) return
      last.current = { key, at: Date.now() }
      await updateWidget(widgetPayload({ today, ahead, t, now, time, main }))
      // No answer: whatever was scheduled before stays scheduled -- a
      // stale reminder is better than a silent phone.
      if (!ahead) {
        setAheadPlan({ failed: true })
        return
      }
      const planned = hour
        ? planNudges({ ahead, time, t, kanaSetLabel, now, platform: nativePlatform() })
        : []
      await syncNudges(enabled ? planned : [], t.nudgeChannel, t.depart)
      if (!cancelled) setAheadPlan({ nudges: planned, failed: false })
    }, PLAN_DELAY_MS)
    return () => { cancelled = true; clearTimeout(handle) }
    // `today` and `t` are read at plan time; `at` and `total` say when
    // they have moved, `mainSeen` that the 主 switch has.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, time, lang, total, at, mainSeen])

  return null
}

// ── 時間割 — the agenda's reminders (plan 181) ───────────────
// One notification for each coming occurrence of each block that asks
// for one, a week ahead (lib/agenda.js). The week rolls on, so the plan
// is made again whenever the agenda changes (here or on another device,
// which the return to the front fetches), the language does, and the app
// comes back to the front. It never touches the day's train.
function AgendaPlanner() {
  const { t, lang } = useLang()
  const { blocks } = useAgenda()
  const [front, setFront] = useState(0)

  useEffect(() => {
    let unbind = () => {}
    let gone = false
    bindResume(() => { refreshAgenda(); setFront(n => n + 1) }).then(fn => { if (gone) fn(); else unbind = fn })
    return () => { gone = true; unbind() }
  }, [])

  useEffect(() => {
    // No answer yet: whatever was scheduled before stays scheduled.
    if (!blocks) return
    let cancelled = false
    const handle = setTimeout(async () => {
      const planned = planAgenda({ blocks, t, now: new Date() })
      if (!cancelled) await syncAgenda(planned, t.nudgeChannel).catch(() => {})
    }, PLAN_DELAY_MS)
    return () => { cancelled = true; clearTimeout(handle) }
    // `t` follows `lang`; `front` is the app coming back.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [blocks, lang, front])

  return null
}
