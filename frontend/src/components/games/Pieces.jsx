import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useLang } from '../../LangContext'
import { playCorrect, playWrong } from '../../lib/audio'
import { shuffled } from '../../domain/games'
import { useLater } from './useNote'

const LIVES = 3

// ── Kanji en pièces (plan 358) ─────────────────────────────────────
// A kanji's meaning and readings are given, its parts are among six: tap
// them and each is drawn into its place, KanjiVG's own strokes. The empty
// places are outlined, so the shape of the kanji is a clue. Eight kanji,
// three mistakes.
export function Pieces({ deal, onEnd, onLives }) {
  const { t } = useLang()
  const g = t.games
  const [round, setRound] = useState(0)
  const [placed, setPlaced] = useState([])
  const [refused, setRefused] = useState([])
  const [lives, setLives] = useState(LIVES)
  const later = useLater()
  const kanji = deal.kanji[round]
  const tray = useMemo(() => shuffled([...kanji.parts, ...kanji.wrong]), [kanji])
  const whole = placed.length === kanji.parts.length
  const lost = lives === 0

  function word(k) {
    return { written: k.char, kana: k.readings.join('・'), meaning: k.meaning }
  }

  function end(found, left) {
    onEnd({
      score: found, title: left === LIVES ? g.noMistake : left ? g.over : g.threeMistakes,
      big: g.kanji(found), sub: g.mistakes(LIVES - left), words: deal.kanji.slice(0, left ? found : found + 1).map(word),
    })
  }

  function pick(part) {
    if (whole || lost || placed.includes(part) || refused.includes(part)) return
    if (!kanji.parts.includes(part)) {
      playWrong()
      const left = lives - 1
      setLives(left)
      onLives(left)
      setRefused(r => [...r, part])
      if (!left) later(() => end(round, 0), 2000)
      return
    }
    playCorrect()
    const next = [...placed, part]
    setPlaced(next)
    if (next.length < kanji.parts.length) return
    later(() => {
      if (round + 1 === deal.kanji.length) return end(round + 1, lives)
      setRound(round + 1)
      setPlaced([])
      setRefused([])
    }, 1500)
  }

  const [measure, boxOf] = useBoxes(kanji, tray)
  return (
    <div className="gms-game">
      <div className="gms-table">
        <div className="gms-ask" aria-live="polite">
          <h2 className="gms-ask__sense">{kanji.meaning}</h2>
          <p className="gms-ask__read" lang="ja">{whole ? kanji.char : kanji.readings.join('・')}</p>
        </div>
        <svg className="gms-paper" viewBox="0 0 109 109" role="img" aria-label={whole ? kanji.char : g.kanjiToMake}>
          {/* Every part is laid once unseen, so its box can be read. */}
          <g ref={measure} className="gms-paper__measure">
            {tray.map(p => <g key={p.name}>{p.strokes.map(d => <path key={d} d={d} />)}</g>)}
          </g>
          {kanji.parts.map(p => {
            const b = boxOf(p.name)
            const drawn = placed.includes(p) || lost
            if (drawn) return <g key={p.name} className="gms-paper__part">{p.strokes.map((d, i) => <path key={d} d={d} pathLength="1" style={{ '--i': i }} />)}</g>
            return b && <rect key={p.name} className="gms-paper__place" x={b.x - 3} y={b.y - 3} width={b.width + 6} height={b.height + 6} rx="3" />
          })}
        </svg>
        <div className="gms-tray">
          {tray.map(p => {
            const b = boxOf(p.name)
            const side = b ? Math.max(b.width, b.height, 18) + 8 : 109
            const box = b ? `${b.x + b.width / 2 - side / 2} ${b.y + b.height / 2 - side / 2} ${side} ${side}` : '0 0 109 109'
            const used = placed.includes(p)
            const wrong = refused.includes(p)
            return (
              <button key={p.name} type="button" className={`gms-tile${wrong ? ' gms-shake' : ''}`} disabled={used || wrong || whole || lost} data-used={used || wrong || undefined} aria-label={g.piece(p.name)} onClick={() => pick(p)}>
                <svg viewBox={box} aria-hidden="true" style={{ '--w': side * 0.06 }}>{p.strokes.map(d => <path key={d} d={d} />)}</svg>
              </button>
            )
          })}
        </div>
      </div>
    </div>
  )
}

/** The box each part of a round is drawn in, read off the drawing itself. */
function useBoxes(kanji, tray) {
  const ref = useRef(null)
  const [read, setRead] = useState({ of: null, boxes: {} })
  useLayoutEffect(() => {
    const boxes = {}
    ;[...ref.current.children].forEach((node, i) => {
      const { x, y, width, height } = node.getBBox()
      boxes[tray[i].name] = { x, y, width, height }
    })
    // eslint-disable-next-line react-hooks/set-state-in-effect -- a box is known only once its strokes are laid out
    setRead({ of: kanji, boxes })
  }, [kanji, tray])
  return [ref, name => (read.of === kanji ? read.boxes[name] : null)]
}
