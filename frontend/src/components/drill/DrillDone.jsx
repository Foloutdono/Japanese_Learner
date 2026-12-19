import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { useLang } from '../../LangContext'
import { useProfileSummary } from '../../stores/profileSummary'
import { holderName } from '../../domain/passCard'
import { minutes, sheetFigures, weekBars } from '../../domain/drill'
import { LOOKS, drawSheet, printSheet, saveSheet, shareSheet } from '../../lib/drillSheet'
import { isNative } from '../../lib/platform'
import { playClick } from '../../lib/audio'
import { Seg } from '../chrome/Console'
import { DownloadIcon, PrintIcon, ShareIcon } from '../ui/Icons'

// ── 練習帳 — the sheet written (plan 353) ──────────────────────────
// The run's last screen: the sheet as the learner will send it, drawn on
// the canvas the file is made from (lib/drillSheet), so what is shown is
// what is shared. The desk is chosen first (the owner's pick); the page
// (also what Print prints) and the effort are a tap away, and the
// teacher's red marks can be taken off (the owner's answer: from the
// tracing check, the learner free to remove them). The figures under it
// are the sheet's own; the streak and the name are the profile's, the
// sheet's number and the week the server's answer once the sheet is
// counted, drawn in when they come.

export function DrillDone({ result, onAgain }) {
  const { t, lang } = useLang()
  const summary = useProfileSummary()
  const [look, setLook] = useState('desk')
  const [withMarks, setWithMarks] = useState(true)
  const [busy, setBusy] = useState(null)
  const canvas = useRef(null)
  const marksId = useId()

  const data = useMemo(() => {
    const end = result.end ?? new Date()
    return {
      rows: result.rows,
      ms: result.ms,
      start: new Date(end.getTime() - result.ms),
      end,
      name: holderName(summary),
      sheet: result.sheet,
      streak: summary?.streak > 0 ? summary.streak : null,
      week: weekBars(result.week, end),
      marks: withMarks,
      t,
      lang,
    }
  }, [result, summary, withMarks, t, lang])

  useEffect(() => {
    if (canvas.current) drawSheet(canvas.current, look, data).catch(() => {})
  }, [look, data])

  const f = sheetFigures(result.rows)

  async function act(kind) {
    if (busy) return
    playClick()
    setBusy(kind)
    try {
      if (kind === 'share') await shareSheet(look, data)
      else if (kind === 'save') await saveSheet(look, data)
      else await printSheet(data)
    } finally {
      setBusy(null)
    }
  }

  return (
    <div className="drl-done">
      <h2 className="drl-done__title">{t.drillDoneTitle}</h2>
      <div className={`drl-done__frame drl-done__frame--${look}`}>
        <canvas ref={canvas} className="drl-done__image" role="img" aria-label={t.drillLooks[look]} />
      </div>
      <dl className="drl-done__figs">
        <div><dt>{t.drillFigTime}</dt><dd>{minutes(result.ms)}<small> {t.drillMin}</small></dd></div>
        <div><dt>{t.drillFigCells}</dt><dd>{f.cells}</dd></div>
        <div><dt>{t.drillFigStrokes}</dt><dd>{f.strokes}</dd></div>
      </dl>
      {result.paid === false && <p className="drl-note">{t.drillPaidFailed}</p>}
      <Seg
        full
        label={t.drillLookLabel}
        value={look}
        onChange={setLook}
        options={LOOKS.map(key => ({ key, label: t.drillLooks[key] }))}
      />
      <div className="drl-done__marks">
        <span id={marksId}>{t.drillMarks}</span>
        <button
          type="button" role="switch" className="bz-switch" aria-checked={withMarks}
          aria-labelledby={marksId} onClick={() => { playClick(); setWithMarks(m => !m) }}
        >
          <span className="bz-switch__knob" aria-hidden="true" />
        </button>
      </div>
      <div className="drl-done__acts">
        <button type="button" className="btn-primary drl-done__btn" onClick={() => act('share')} disabled={busy != null}>
          <ShareIcon size={18} />
          <span>{t.drillShare}</span>
        </button>
        <div className="drl-done__pair">
          <button type="button" className="btn-secondary drl-done__btn" onClick={() => act('save')} disabled={busy != null}>
            <DownloadIcon size={18} />
            <span>{t.drillSave}</span>
          </button>
          {!isNative() && (
            <button type="button" className="btn-secondary drl-done__btn" onClick={() => act('print')} disabled={busy != null}>
              <PrintIcon size={18} />
              <span>{t.drillPrint}</span>
            </button>
          )}
        </div>
        <button type="button" className="brd__link drl-done__again" onClick={() => { playClick(); onAgain() }}>{t.drillAgain}</button>
      </div>
    </div>
  )
}
