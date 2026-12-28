import { useLang } from '../../LangContext'
import { serviceFor } from '../../config/stations'
import { playUi } from '../../lib/audio'
import { shutProps, useDoors } from '../../hooks/useDoors'

/**
 * ModeSelector — のりば案内
 *
 * The choices at a station, drawn as the signs at the head of each
 * platform: a coloured rail carrying either the 番線 platform number
 * or the 種別 service type, then the destination and what it is.
 *
 * ── Why cards and not rows ──
 * This used to be full-width rows, borrowed from the home departure
 * board. That board carries eleven services with a remark on each and
 * earns its 1040px. These screens mostly carry two to five short
 * options, and the same row at the same width put a six-character
 * title at one end and a five-character specimen at the other with
 * five hundred pixels of nothing between them. A grid fills width by
 * multiplying columns instead of stretching one row, so two options
 * and thirty options both look deliberate.
 *
 * ── The ladder ──
 * On a Japanese line the service type says how often the train stops
 * for you, and studying has exactly that axis: how much the mode
 * holds your hand. The ladder and the reasoning behind each rung live
 * in config/stations.js. The pips are the part that makes it legible
 * — "快速" means nothing to somebody learning their first hundred
 * kanji, and neither does the English "RAPID". Four dots against one
 * needs no glossary: more stops, more help.
 *
 * The same component drives the study-source pickers ("by level", "by
 * theme"), whose keys aren't services at all — those get the board's
 * own 番線 platform number rather than a wrong badge.
 *
 * No header of its own — every caller renders inside <SelectionScreen>,
 * whose bar names the section overhead. The service badge prints its
 * name in the learner's language (Rapid, Express…); the pips are what
 * make the ladder legible without any railway vocabulary.
 *
 * Props:
 *   modes    — array of { key, label, desc?, sample?, color?, action? }
 *     sample — optional Japanese specimen line: the characters a set
 *       actually CONTAINS, set in the Japanese face. It is the 停車駅
 *       strip under a destination — what this one actually stops at —
 *       so a deck's あ い う え お belongs here and a second name for
 *       the label above it does not (the exam picker printed 語彙 under
 *       "Vocabulaire et kanji" until this session).
 *     action — optional { label, title?, onClick } secondary action for
 *       this one card. Rendered as a SIBLING of the card button, not
 *       inside it: the card is a <button>, and a button inside a button
 *       is invalid HTML that browsers resolve by dropping one of them.
 *       The wrapper below exists only to position the two.
 *       When ANY card in the grid carries one, EVERY slot reserves the
 *       row for it — otherwise a card whose neighbour has an action
 *       would be the taller of the two by exactly that strip, and the
 *       exam picker (where only papers you have already sat get a
 *       別の問題 link) is precisely that mix.
 *   onSelect(key) — called when a card is chosen
 *   at       — the path the keys are pages of, where they are: with no
 *     connection a card whose page needs one is dimmed (hooks/useDoors)
 *     aside  — optional node for a right-hand column behind a
 *       hairline. DESIGN.md's density contract: a card wider than
 *       ~440px must EARN its width with a right-hand column (meta, a
 *       figure, a status) — this is that column. The analyser puts
 *       the learner's own record on each platform there.
 *     meta   — optional node at the far end of the title's row: a
 *       figure for a card too narrow to earn the aside's column, so a
 *       long name keeps the card's width (the conversation station's
 *       record, plan 217).
 *     specimen — optional node drawn between the body and the aside:
 *       the card the platform will ask, which a car of the desk's line
 *       station draws as its face, over its name (plan 251;
 *       components/selection/LinePlatforms.jsx). Only the desk passes
 *       it.
 */
export default function ModeSelector({ modes, at, onSelect }) {
  const { t } = useLang()
  const doors = useDoors()
  const anyAction = modes.some(m => m.action)

  return (
    <div className="platform-grid">
      {modes.map((m, i) => {
        const service = serviceFor(m.key)
        const card = (
          <button
            type="button"
            {...shutProps(at ? doors(`${at}/${m.key}`) : null, () => { playUi('click-mode-selection'); onSelect(m.key) })}
            className={`platform-card${service ? ` platform-card--${service.key}` : ''}`}
            style={m.color ? { '--row-color': m.color } : undefined}
            title={service ? t.serviceLabel?.[service.key] : undefined}
          >
            <span className="platform-card__lead">
              {service ? (
                <>
                  <span className="platform-card__service">{t.serviceName?.[service.key] ?? service.jp}</span>
                  {service.stops > 0 && (
                    <span className="platform-card__stops" aria-hidden="true">
                      {[1, 2, 3, 4].map(n => (
                        <span
                          key={n}
                          className={`platform-card__pip${n <= service.stops ? ' platform-card__pip--on' : ''}`}
                        />
                      ))}
                    </span>
                  )}
                </>
              ) : (
                <>
                  <span className="platform-card__no">{i + 1}</span>
                </>
              )}
            </span>

            <span className="platform-card__body">
              <span className="platform-card__titlerow">
                <span className="platform-card__title">{m.label}</span>
                {m.meta && <span className="platform-card__meta">{m.meta}</span>}
              </span>
              {m.desc && <span className="platform-card__desc">{m.desc}</span>}
              {m.sample && (
                <span className="platform-card__sample" lang="ja" aria-hidden="true">{m.sample}</span>
              )}
            </span>

            {m.specimen}

            {m.aside && <span className="platform-card__aside">{m.aside}</span>}

            <span className="platform-card__go" aria-hidden="true">▶</span>
          </button>
        )
        if (!anyAction) return <div className="platform-slot" key={m.key}>{card}</div>
        return (
          <div className="platform-slot" key={m.key}>
            {card}
            {m.action ? (
              <button
                type="button"
                className="platform-slot__action"
                title={m.action.title}
                onClick={() => { playUi('click-mode-selection'); m.action.onClick() }}
              >
                {m.action.label}
              </button>
            ) : (
              /* The reserved row. A hidden copy of the real thing
                 rather than a measured height, so it stays exactly one
                 line of the action's own type however that type is set
                 later — the non-breaking space is what gives it that
                 line. */
              <span className="platform-slot__action platform-slot__action--ghost" aria-hidden="true">
                &nbsp;
              </span>
            )}
          </div>
        )
      })}
    </div>
  )
}
