import { useEffect, useState } from 'react'
import { useLang } from '../../LangContext'
import { useOut } from '../../lib/reach'
import { packNow } from '../../lib/offline'
import { packBytes, usePackState } from '../../stores/pack'
import { intlLocale } from '../../lib/locale'
import { playClick } from '../../lib/audio'
import { SettingsPage, Slip, SlipRow } from './SettingsPage'

// ── 離線 — the coming days on this device (plan 371) ─────────────────
// Until when they go, what they weigh, when they were made, and the one
// thing to do about it. They are kept up to date without this page; it is
// there for the learner about to leave for somewhere with no connection.

const MINUTE = 60_000
const HOUR = 60 * MINUTE

/** "2 h ago", in the learner's language; a day past two is a date's to say. */
function ago(at, now, lang, t) {
  const say = new Intl.RelativeTimeFormat(intlLocale(lang), { numeric: 'auto', style: 'short' })
  const past = Math.max(0, now - at)
  if (past < 2 * MINUTE) return t.offJustNow
  if (past < HOUR) return say.format(-Math.floor(past / MINUTE), 'minute')
  if (past < 48 * HOUR) return say.format(-Math.floor(past / HOUR), 'hour')
  return say.format(-Math.floor(past / (24 * HOUR)), 'day')
}

export function OfflinePage({ session }) {
  const { t, lang } = useLang()
  const state = usePackState()
  const out = useOut()
  const [asked, setAsked] = useState(null)   // null | 'busy' | 'failed'
  const [now, setNow] = useState(() => Date.now())
  const [bytes, setBytes] = useState(null)
  const busy = asked === 'busy' || Boolean(state?.syncing)
  const days = state?.days ?? 0

  // Weighed once it is still, and the time said again as it passes.
  useEffect(() => {
    if (busy) return undefined
    let live = true
    packBytes().then(total => { if (live) setBytes(total) }).catch(() => {})
    return () => { live = false }
  }, [busy, state?.at])
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), MINUTE)
    return () => clearInterval(timer)
  }, [])

  async function update() {
    playClick()
    setAsked('busy')
    const made = await packNow(session, lang)
    setNow(Date.now())
    setAsked(made ? null : 'failed')
  }

  const last = new Date(now)
  last.setDate(last.getDate() + Math.max(0, days - 1))
  const until = new Intl.DateTimeFormat(intlLocale(lang), { weekday: 'long', day: 'numeric', month: 'long' }).format(last)
  const size = bytes && new Intl.NumberFormat(intlLocale(lang), {
    style: 'unit', unit: 'megabyte', maximumFractionDigits: 0,
  }).format(Math.max(1, bytes / 1_000_000))
  return (
    <SettingsPage title={t.hudOffline}>
      <SlipRow>
        <Slip label={days ? t.offUntil(until) : t.offNone}>
          {days > 0 && <span className="slip__value">{t.offDays(days)}</span>}
          <span className="slip__hint">
            {days ? [t.offCards(state.cards), size].filter(Boolean).join(' · ') : t.offNoneHint}
          </span>
        </Slip>
        <Slip label={t.offUpdated}>
          {state && <span className="slip__value">{ago(state.at, Math.max(now, state.at), lang, t)}</span>}
          {asked === 'failed' && <span className="slip__hint" role="status">{t.offFailed}</span>}
          <button type="button" className="btn-secondary slip__act" disabled={busy || out} onClick={update}>
            {busy ? t.offUpdating : t.offUpdate}
          </button>
        </Slip>
      </SlipRow>
    </SettingsPage>
  )
}
