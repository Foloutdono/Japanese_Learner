import { useLang } from '../../LangContext'
import { formatTimecode } from '../../lib/timecode'
import { FuriganaParts } from '../study/Readings'
import { PlayIcon } from '../ui/Icons'

// ── A line of the talk as a voice message (plan 375) ────────────────
// Speak's bubble, the owner's pick C of the canvas "Tsuji: conversation
// out loud (会話), options": what was said is heard, not read, so the
// bubble holds the voice's bars and how long it lasts, on the talk's own
// two sides, with its ring to hear it again.
//
//   line     { who, bars, seconds } a voice; { who, jp, parts } the other
//            person's line where it could not be heard; { who, said } what
//            the learner was to say, where nothing recorded them
//   name     who says it, for a reader: the side says it to the eye
//   saying   which hearing of it this is, 0 when it is not being heard: its
//            bars light as the voice goes, from the first at each hearing
//   onPlay   hear it again; `disabled` while there is nothing to play
export function VoiceLine({ line, name, saying = 0, onPlay, disabled = false }) {
  const { t, lang } = useLang()
  const { bars, seconds } = line
  return (
    <li className={`tour-line tour-line--${line.who}`}>
      <span className="tour-line__who">{name}</span>
      <div className="tour-line__text">
        {bars ? (
          <span className={saying ? 'kaiwa-voice kaiwa-voice--saying' : 'kaiwa-voice'}>
            <span key={saying} className="kaiwa-voice__bars" style={{ '--bars': bars.length }} aria-hidden="true">
              {bars.map((h, i) => (
                <i key={i} className="kaiwa-voice__bar" style={{ '--at': `${Math.round((i / bars.length) * seconds * 1000)}ms`, transform: `scaleY(${h})` }} />
              ))}
            </span>
            <span className="kaiwa-voice__secs">{formatTimecode(Math.max(1, Math.round(seconds)))}</span>
          </span>
        ) : line.said
          ? <span lang={lang}>{line.said}</span>
          : <span className="kaiwa-voice__jp" lang="ja"><FuriganaParts parts={line.parts} /></span>}
      </div>
      {bars && (
        <button
          type="button"
          className="tour-speak"
          aria-label={t.listen}
          aria-disabled={disabled || undefined}
          onClick={disabled ? undefined : onPlay}
          data-action="speak"
        >
          <PlayIcon size={15} />
        </button>
      )}
    </li>
  )
}
