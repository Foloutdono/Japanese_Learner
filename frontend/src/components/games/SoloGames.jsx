import { useId, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useLang } from '../../LangContext'
import { useProfileSummaryState } from '../../stores/profileSummary'
import { useGameRecords } from '../../stores/gameRecords'
import { GAME_IDS, dayKey, gamePath, levelFor } from '../../domain/games'
import { Plate } from '../station/LinePlate'
import { bestLine } from './best'
import { GameSheet } from './GameSheet'

// ── En solo — the six games' plates (plan 359, the owner's pick B) ──
// Under the duels, on the phone's Play side and in the desk's hall. A
// plate folds as the platforms' do (plan 290): the game, and under it the
// level it opens on with the learner's best there; it raises the game's
// sheet. The games are nobody's line, so they wear the duels' charcoal.
export function SoloGames() {
  const { t } = useLang()
  const g = t.games
  const uid = useId()
  const navigate = useNavigate()
  const { summary, failed } = useProfileSummaryState()
  const records = useGameRecords()
  const [open, setOpen] = useState(null)
  const known = summary || failed

  function play(game, level, options) {
    setOpen(null)
    const played = game === 'mystery' && records?.mystery?.[level]?.day?.date === dayKey()
    navigate(gamePath(game, level), { state: { options, free: played } })
  }

  return (
    <section className="prc-group gms-solo" aria-labelledby={uid}>
      <h2 className="prc-group__cap" id={uid}>{g.solo}</h2>
      <div className="plates">
        {GAME_IDS.map(game => {
          const level = levelFor(game, summary?.jlptLevel)
          const best = records?.[game]?.[level]?.best
          return (
            <Plate
              key={game}
              section={{ path: `/practice/games/${game}`, title: g.names[game], color: 'var(--pass-ink)' }}
              className="plate--fold"
              popup="dialog"
              door={gamePath(game, level)}
              meta={known && (
                <span className="prc-record">
                  <b className="prc-record__grade">{level}</b> · {best != null ? g.best(bestLine(game, best, g)) : g.lines[game]}
                </span>
              )}
              onClick={() => setOpen(game)}
            />
          )
        })}
      </div>
      {open && <GameSheet game={open} own={summary?.jlptLevel} records={records?.[open]} onPlay={play} onClose={() => setOpen(null)} />}
    </section>
  )
}
