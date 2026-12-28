import { useState } from 'react'
import { useLang } from '../../LangContext'
import { playToggle, speakSentence } from '../../lib/audio'
import { playRecording, stopRecording } from '../../lib/audio/recorder'
import { axisOf } from '../../domain/speaking'
import { CheckIcon, CrossIcon, PlayIcon } from '../ui/Icons'

// ── A set's end (plan 371, the owner's pick C) ──────────────────────
// The times first, since they are what the three rounds were for; then,
// a tap away, the five sentences to listen back to beside the app's
// voice, each with the learner's own mark. A set said without the
// microphone has no times, and opens on the sentences.

/** 0.9 s before you speak, from 3.2 s, and each sentence's three dots. */
export function SetTimes({ sentences, figures }) {
  const { t } = useLang()
  const axis = axisOf(figures.rows)
  // The set's figure large, its unit small beside it.
  const [, figure, unit] = /^([\d.,]+)\s*(.*)$/.exec(t.timerSeconds((figures.now ?? 0) / 1000))
  return (
    <div className="spk-times">
      <p className="spk-big">
        <span className="spk-big__fig">{figure}<span className="spk-big__unit">{'\u00a0'}{unit}</span></span>
        <span>{figures.from == null ? t.speakingWait : t.speakingWaitFrom(t.timerSeconds(figures.from / 1000))}</span>
      </p>
      <ul className="spk-trk">
        {sentences.map((s, i) => {
          const own = figures.rows[i].waits
          const heard = own.filter(w => w != null)
          const last = own[own.length - 1]
          return (
            <li key={s.id} className="spk-trk__row">
              <span className="spk-trk__top">
                <span className="spk-trk__jp" lang="ja">{s.jp}</span>
                <span className="spk-trk__secs">{last == null ? '—' : t.timerSeconds(last / 1000)}</span>
              </span>
              <span className="spk-axis" aria-hidden="true">
                {heard.length > 1 && (
                  <em style={{ left: `${at(Math.min(...heard), axis)}%`, right: `${100 - at(Math.max(...heard), axis)}%` }} />
                )}
                {own.map((w, k) => w != null && (
                  <i key={k} className={k === own.length - 1 ? 'is-last' : undefined} style={{ left: `${at(w, axis)}%` }} />
                ))}
              </span>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

const at = (ms, axis) => Math.round((ms / axis) * 1000) / 10

/**
 * The five to listen back to.
 * recordings  per sentence, the last recording it was heard in, or null
 * marks       per sentence, true, false or null (not marked)
 * onMark      (index, correct); `canMark` once the set is in the log
 * note        what became of the recordings, said in place of `compare`,
 *             which is what to do here
 * say         how the app says a sentence, where it is not the reader's to
 *             say (a conversation's replies, in the learner's own voice)
 */
export function SetReview({ sentences, recordings, marks, onMark, canMark, note, compare, say = s => speakSentence(s.jp) }) {
  const { t } = useLang()
  // A recording this device made and cannot play back: said once, on the
  // button that was pressed.
  const [unplayable, setUnplayable] = useState(null)
  return (
    <div className="spk-review">
      <p className="spk-note" role={note ? 'status' : undefined}>{note ?? compare ?? t.speakingCompare}</p>
      <ul className="spk-list">
        {sentences.map((s, i) => (
          <li key={s.id} className="spk-row">
            <span className="spk-row__text">
              <span className="spk-row__jp" lang="ja">{s.jp}</span>
              <span className="spk-row__tr" lang={s.translation_lang}>{s.translation}</span>
            </span>
            <span className="spk-row__plays">
              <button type="button" className="spk-chip" onClick={() => { stopRecording(); say(s) }}>
                <PlayIcon size={13} /> Tsuji
              </button>
              {recordings[i] && (
                <button
                  type="button"
                  className="spk-chip spk-chip--me"
                  disabled={unplayable === i}
                  onClick={async () => { if (!await playRecording(recordings[i])) setUnplayable(i) }}
                >
                  <PlayIcon size={13} /> {t.speakingYou}
                </button>
              )}
            </span>
            <span className="spk-row__marks" role="group" aria-label={t.speakingMark}>
              <button
                type="button"
                className={marks[i] === false ? 'spk-mark spk-mark--no' : 'spk-mark'}
                aria-label={t.speakingMissed}
                aria-pressed={marks[i] === false}
                disabled={!canMark}
                onClick={() => { playToggle(); onMark(i, marks[i] === false ? null : false) }}
              >
                <CrossIcon size={18} />
              </button>
              <button
                type="button"
                className={marks[i] === true ? 'spk-mark spk-mark--ok' : 'spk-mark'}
                aria-label={t.speakingGot}
                aria-pressed={marks[i] === true}
                disabled={!canMark}
                onClick={() => { playToggle(); onMark(i, marks[i] === true ? null : true) }}
              >
                <CheckIcon size={20} />
              </button>
            </span>
          </li>
        ))}
      </ul>
    </div>
  )
}
