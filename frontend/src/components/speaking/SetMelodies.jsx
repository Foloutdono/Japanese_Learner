import { useLang } from '../../LangContext'
import { PlayIcon } from '../ui/Icons'
import { Melody, MelodyKey } from './Melody'
import { Percent } from './Percent'

// ── Shadowing's end (plan 372) ──────────────────────────────────────
// What the five came to: the average of their best tries, from that of the
// first ones, over each line's own melody and figure. Said without the
// microphone, the five lines to hear again and no figure.
export function SetMelodies({ lines, figures, onPlay }) {
  const { t } = useLang()
  const { rows, now, from } = figures
  const again = rows.some(r => r?.best && r.first !== r.best)
  return (
    <div className="spk-times">
      {now == null
        ? <p className="spk-ready">{t.shadowSaid(lines.length)}</p>
        : (
          <p className="spk-big">
            <Percent value={now} />
            <span>{from == null ? t.shadowMatch : t.shadowMatchFrom(from)}</span>
          </p>
        )}
      <ul className="spk-trk">
        {lines.map((line, i) => {
          const own = rows[i]
          return (
            <li key={line.id}>
              <button type="button" className="spk-trk__row spk-trk__play" onClick={() => onPlay(line)}>
                <span className="spk-trk__top">
                  <span className="spk-trk__go"><PlayIcon size={12} /></span>
                  <span className="spk-trk__jp" lang="ja">{line.jp}</span>
                  {now != null && <span className="spk-trk__secs">{own?.best ? t.practicePct(own.best.match) : '—'}</span>}
                </span>
                <Melody small melody={line.melody} me={own?.best?.me} was={own?.best && own.first !== own.best ? own.first.me : null} />
              </button>
            </li>
          )
        })}
      </ul>
      {now != null && <MelodyKey was={again} />}
    </div>
  )
}
