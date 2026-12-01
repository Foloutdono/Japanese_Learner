import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useLang } from '../LangContext'
import { useDesk } from '../hooks/useDesk'
import { apiJson } from '../lib/api'
import { playClick } from '../lib/audio'
import { Bar, Leave } from '../components/chrome/Bar'
import { Seg } from '../components/chrome/Console'
import { EnterKey } from '../components/chrome/DeskKeys'
import { GateButton } from '../components/ui/GateButton'
import { Loading } from '../components/ui/Loading'
import { ChevronIcon } from '../components/ui/Icons'
import { stationFor } from '../config/stations'
import { useProfileSummaryState } from '../stores/profileSummary'
import { getThemeChoice, osTheme } from '../stores/theme'
import { recapAlt, recapHead, recapName } from '../domain/recap'
import { renderRecapPng, shareRecap } from '../lib/recapCard'

// ── 週報 · 月報 — Profile › Recap (plan 345) ─────────────────────────
// The learner's week or month as the image they share with a friend:
// the owner's pick of the canvas "Tsuji progress recap" (C4), drawn by
// lib/recapCard.js from /api/recap. Two switches over it, the period
// and the look (light, dark: the app's own theme to begin with), a
// step back through earlier periods (opening on the one Today's stub
// names), the image itself, and the gate
// that hands it to the system's share sheet or downloads it. The
// `recap` region of index.css (.rcp-*), the `rcp*` locale keys.

const STATION = stationFor('/profile/recap')
// How far back the steps go: the route's own bound (study/recap.py).
const MAX_BACK = { week: 52, month: 24 }

// Where the screen opens: ?period=week|month&back=N, as Today's stub
// (components/station/RecapLine.jsx) sends it, else this week.
function opening(params) {
  const period = params.get('period') === 'month' ? 'month' : 'week'
  const back = Number.parseInt(params.get('back') ?? '0', 10)
  return { period, back: Number.isFinite(back) ? Math.min(MAX_BACK[period], Math.max(0, back)) : 0 }
}

function appTheme() {
  const choice = getThemeChoice()
  return choice === 'auto' ? osTheme() : choice
}

export default function RecapScreen({ session }) {
  const { t, lang } = useLang()
  const desk = useDesk()
  const { summary } = useProfileSummaryState()
  const [params] = useSearchParams()
  const [period, setPeriod] = useState(() => opening(params).period)
  const [back, setBack] = useState(() => opening(params).back)
  const [theme, setTheme] = useState(appTheme)
  // The last answer, kept with the request it answered: a switch shows
  // nothing stale while the next one is on its way.
  const [answer, setAnswer] = useState(null)
  const [png, setPng] = useState(null)
  const [status, setStatus] = useState(null)
  const ask = `${period}:${back}`

  useEffect(() => {
    let live = true
    apiJson(`/api/recap?period=${period}&back=${back}`, session)
      .then(data => { if (live) setAnswer({ ask, data }) })
      .catch(() => { if (live) setAnswer({ ask, failed: true }) })
    return () => { live = false }
  }, [session, period, back, ask])

  const failed = answer?.ask === ask && answer.failed
  // The image is drawn whenever what it prints changes, and kept, so
  // the share sheet opens inside the tap that asked for it (a browser
  // forgets the tap while a canvas is drawn and fonts load).
  const name = recapName(summary)
  const shown = answer?.ask === ask ? answer.data ?? null : null
  const input = shown && { data: shown, theme, name, t, lang }
  const key = shown ? `${shown.period}:${shown.start}:${theme}:${name}:${lang}` : ''
  useEffect(() => {
    if (!input) return undefined
    let live = true
    let url = null
    renderRecapPng(input)
      .then(blob => {
        if (!live) return
        url = URL.createObjectURL(blob)
        setPng({ key, blob, url })
      })
      .catch(() => { if (live) setPng(null) })
    return () => {
      live = false
      if (url) URL.revokeObjectURL(url)
    }
    // Redrawn when what it prints changes (key), not on every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])

  const share = async () => {
    if (!input) return
    setStatus(null)
    setStatus(await shareRecap({ ...input, blob: png?.key === key ? png.blob : undefined }))
  }

  const step = delta => {
    playClick()
    setStatus(null)
    setBack(b => Math.min(MAX_BACK[period], Math.max(0, b + delta)))
  }

  const head = shown && recapHead(shown, t, lang)
  const ready = png?.key === key ? png : null

  return (
    <main id="main-content" className="rcp" style={{ '--line-color': 'var(--pass-ink)' }}>
      <Bar
        code={STATION.code}
        title={t.rcpTitle}
        color="var(--pass-ink)"
        aside={<Leave to="/profile">{t.profileTitle}</Leave>}
      />

      <section className="rcp__controls">
        <Seg full label={t.rcpPeriodLabel} value={period}
          onChange={p => { setPeriod(p); setBack(0); setStatus(null) }}
          options={[{ key: 'week', label: t.rcpWeek }, { key: 'month', label: t.rcpMonth }]} />
        <Seg full label={t.rcpThemeLabel} value={theme}
          onChange={setTheme}
          options={[{ key: 'light', label: t.rcpLight }, { key: 'dark', label: t.rcpDark }]} />
        <div className="rcp__step">
          <button type="button" className="rcp__arrow" aria-label={t.rcpEarlier}
            disabled={back >= MAX_BACK[period]} onClick={() => step(1)}>
            <ChevronIcon direction="left" size={16} />
          </button>
          <span className="rcp__when" aria-live="polite">
            {head ? <><span className="rcp__when-title">{head.title}</span> {head.sub}</> : ' '}
          </span>
          <button type="button" className="rcp__arrow" aria-label={t.rcpLater}
            disabled={back === 0} onClick={() => step(-1)}>
            <ChevronIcon direction="right" size={16} />
          </button>
        </div>
      </section>

      <figure className="rcp__card">
        {ready
          ? <img src={ready.url} alt={recapAlt(shown, t, lang)} width="1080" height="1920" />
          : failed ? <p className="rcp__status" role="status">{t.rcpFailedLoad}</p> : <Loading />}
      </figure>

      <div className="rcp__foot">
        <GateButton compact keys={desk} label={t.rcpShare} disabled={!input} onClick={share} />
        {status === 'downloaded' && <p className="rcp__status" role="status">{t.tkbShareSaved}</p>}
        {status === 'failed' && <p className="rcp__status" role="status">{t.tkbShareFailed}</p>}
        <EnterKey onEnter={share} />
      </div>
    </main>
  )
}
