import { useEffect, useState } from 'react'
import { useLang } from '../../LangContext'
import { useRunTally } from '../../stores/runTally'
import { useRegisterRunKeys } from '../../stores/runKeys'
import { DeskFigure } from './RunRecords'
import { intlLocale } from '../../lib/locale'

// ── 机 — the run's panel, the second of a practice run's left panels (plan 129) ──
// What a card run's card panel (CardPanel, plan 126) is to a card, this
// is to a practice run: the panel under this run's figures. It used to
// list every sentence so far with its grade; the owner cut the list
// (2026-11-29), so it holds what remains:
//
//   - The keys the elements no longer print on the panels
//     (RunPanelsContext): the run passes its own.
//   - The asking (問, plan 131): the desk's chat for short questions
//     with precise answers (components/study/AskPanel.jsx), sealed until
//     the sentence on the stage is graded -- the moment the breakdown
//     opens and for the same reason: before the grade an answer to "what
//     does this mean?" is the answer key. The run passes it as `ask`.
//   - The rhythm, on a sumi foot: minutes since the run started, and
//     sentences a minute (stores/runTally) -- or what the run passes.
//
// Rendered by a run as StudyStage's `panel`, which draws it only on the
// desk's panels; a phone never mounts it and asks on a page of its own
// (components/study/AskPage.jsx, plan 197).
//
//   keys      [[cap, what it does], …]
//   rhythm    the figures after the minutes, in place of sentences a
//             minute
//   label     the panel's accessible name
//   ask       the asking's panel (plan 131)
export function RunLines({ keys = [], rhythm, label, ask = null }) {
  const { t } = useLang()
  useRegisterRunKeys(keys)
  const pace = useLinesRhythm()
  const figures = [pace.elapsed, ...(rhythm ?? [pace.perMinute])]

  return (
    <section className="desk-run__panel desk-sentences" aria-label={label ?? t.deskLinesLabel}>
      {ask}
      <div className="desk-rhythm" role="group" aria-label={t.deskRhythm} data-guide="run.rhythm">
        {figures.map(f => <DeskFigure key={f.label} label={f.label} value={f.value} unit={f.unit} />)}
      </div>
    </section>
  )
}

// Minutes since the run started and sentences a minute, off this run's
// tally -- the card panel's rhythm, less the estimate to finish: a
// practice run has no queue to finish.
function useLinesRhythm() {
  const { t, lang } = useLang()
  const tally = useRunTally()
  const now = useClock(30000)
  const elapsed = tally.startedAt ? Math.max(0, now - tally.startedAt) : 0
  const perMinute = tally.reviewed > 0 && elapsed >= 60000 ? tally.reviewed / (elapsed / 60000) : null
  const decimal = new Intl.NumberFormat(intlLocale(lang, 'en-GB'), { maximumFractionDigits: 1 })
  return {
    elapsed: { label: t.deskElapsed, value: Math.floor(elapsed / 60000), unit: 'min' },
    perMinute: { label: t.deskPerMinuteLines, value: perMinute == null ? '—' : decimal.format(perMinute) },
  }
}

function useClock(everyMs) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), everyMs)
    return () => clearInterval(id)
  }, [everyMs])
  return now
}
