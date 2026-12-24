import { useMemo, useState } from 'react'
import { useLang } from '../../LangContext'
import { playCorrect, playWrong } from '../../lib/audio'
import { shuffled } from '../../domain/games'
import { ArrowIcon } from '../ui/Icons'
import { Words } from './parts'

const LIVES = 3

// ── Croix de kanji (plan 359) ──────────────────────────────────────
// The kanji missing from the middle makes a word with each of the four
// around it, read the way the arrows go. Found, the four words are given
// with their readings before the next. Eight crosses, three mistakes.
export function Cross({ deal, onEnd, onLives }) {
  const { t } = useLang()
  const g = t.games
  const [round, setRound] = useState(0)
  const [refused, setRefused] = useState([])
  const [lives, setLives] = useState(LIVES)
  const [found, setFound] = useState(false)
  const cross = deal.crosses[round]
  const tray = useMemo(() => shuffled([cross.centre, ...cross.wrong]), [cross])
  const lost = lives === 0
  const told = found || lost
  const last = round + 1 === deal.crosses.length

  function pick(kanji) {
    if (told || refused.includes(kanji)) return
    if (kanji === cross.centre) { playCorrect(); setFound(true); return }
    playWrong()
    setRefused(r => [...r, kanji])
    setLives(lives - 1)
    onLives(lives - 1)
  }

  function next() {
    if (lost || last) {
      const score = round + (found ? 1 : 0)
      onEnd({
        score, title: lives === LIVES ? g.noMistake : lost ? g.threeMistakes : g.over, big: `${score}/${deal.crosses.length}`,
        sub: g.mistakes(LIVES - lives), words: deal.crosses.slice(0, round + 1).flatMap(c => c.words).slice(-12),
      })
      return
    }
    setRound(round + 1)
    setRefused([])
    setFound(false)
  }

  const [top, left, right, foot] = [cross.around[0], cross.around[1], cross.around[2], cross.around[3]]
  const tile = (kanji, area) => <span className="gms-cross__tile" style={{ gridArea: area }} lang="ja">{kanji}</span>
  const arrow = (direction, area) => <i style={{ gridArea: area }} aria-hidden="true"><ArrowIcon direction={direction} size={18} /></i>
  return (
    <div className="gms-game">
      <div className="gms-table">
        <p className="gms-count">{g.of(round + 1, deal.crosses.length)}</p>
        <div className="gms-cross" role="group" aria-label={g.crossLabel(top, left, right, foot)}>
          {tile(top, 'top')}{arrow('down', 'down1')}
          {tile(left, 'left')}{arrow('right', 'go1')}
          <span className={`gms-cross__tile gms-cross__tile--middle${found ? ' is-found' : ''}`} style={{ gridArea: 'middle' }} lang="ja" aria-live="polite">{told ? cross.centre : '?'}</span>
          {arrow('right', 'go2')}{tile(right, 'right')}
          {arrow('down', 'down2')}{tile(foot, 'foot')}
        </div>
        {told ? (
          <>
            <Words words={cross.words} />
            <button type="button" className="btn-primary gms-next" onClick={next}>{lost || last ? g.seeResult : g.goOn}</button>
          </>
        ) : (
          <div className="gms-tray">
            {tray.map(k => (
              <button key={k} type="button" className={`gms-tile gms-tile--glyph${refused.includes(k) ? ' gms-shake' : ''}`} disabled={refused.includes(k)} data-used={refused.includes(k) || undefined} onClick={() => pick(k)} lang="ja">{k}</button>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
