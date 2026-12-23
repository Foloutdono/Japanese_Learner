import { useCallback, useEffect, useRef, useState } from 'react'
import { useLang } from '../../LangContext'
import { playCorrect, playWrong } from '../../lib/audio'
import { loadWord, playWord } from '../../lib/audio/word'
import { KARUTA_MS, karutaPoints } from '../../domain/games'
import { SpeakerIcon } from '../ui/Icons'
import { useLater } from './useNote'

const LOOK_MS = 4000

// ── Karuta (plan 358) ──────────────────────────────────────────────
// Twelve cards laid out, ten of them said aloud by the app's reader;
// take the right one before its time runs out. The cards are read for
// four seconds first. The voice is the server's clip rather than the
// device's, so its first instant is known and the clock starts on it.
// Where a word cannot be heard (muted, no clip, no engine) its kana is
// written instead, and the game goes on.
export function Karuta({ deal, options, onEnd, onFig }) {
  const { t } = useLang()
  const g = t.games
  const aloud = options.voice !== 'written'
  const [turn, setTurn] = useState(-1)
  const [open, setOpen] = useState(false)
  const [silent, setSilent] = useState(null)   // the turn whose clip could not be played
  const [taken, setTaken] = useState(() => new Set())
  const [shown, setShown] = useState(null)   // { right, picked, points }
  const from = useRef(0)
  const tally = useRef({ score: 0, right: 0, missed: [] })
  const later = useLater()
  const written = !aloud || silent === turn
  const said = turn >= 0 ? deal.cards[deal.said[turn]] : null

  // The ten clips, asked for while the cards are read.
  useEffect(() => {
    if (aloud) deal.said.forEach(i => { loadWord(deal.cards[i].kana) })
  }, [aloud, deal])

  const settle = useCallback(picked => {
    const right = deal.said[turn]
    const hit = picked === right
    const points = hit ? karutaPoints(performance.now() - from.current) : 0
    setOpen(false)
    setShown({ right, picked, points })
    if (hit) {
      playCorrect()
      tally.current.score += points
      tally.current.right += 1
      onFig(g.points(tally.current.score))
    } else {
      playWrong()
      tally.current.missed.push(deal.cards[right])
    }
    later(() => {
      setTaken(s => new Set(s).add(right))
      setShown(null)
      if (turn + 1 < deal.said.length) { setTurn(turn + 1); return }
      const { score, right: n, missed } = tally.current
      onEnd({ score, title: n >= 8 ? g.fineHand : g.over, big: g.points(score), sub: g.took(n, deal.said.length), words: missed, wordsCap: missed.length ? g.hearBack : null })
    }, hit ? 1300 : 2300)
  }, [deal, turn, g, later, onEnd, onFig])

  useEffect(() => later(() => setTurn(0), LOOK_MS), [later])

  // A turn: the word said, or written where it cannot be, then its time.
  useEffect(() => {
    if (!said) return undefined
    let live = true
    const start = () => {
      if (!live) return
      from.current = performance.now()
      setOpen(true)
    }
    if (!aloud) start()
    else playWord(said.kana).then(heard => { if (live && !heard) setSilent(turn); start() })
    return () => { live = false }
  }, [said, turn, aloud])

  useEffect(() => {
    if (!open) return undefined
    return later(() => settle(null), KARUTA_MS)
  }, [open, settle, later])

  const right = shown && deal.cards[shown.right]
  return (
    <div className="gms-game gms-game--karuta">
      <div className="gms-read" aria-live="polite">
        {aloud && !written && (
          <button type="button" className="gms-read__again" aria-label={g.hearAgain} disabled={!open} onClick={() => playWord(said.kana)}><SpeakerIcon size={22} /></button>
        )}
        <p className="gms-read__text">
          {right ? (
            <>
              <b lang="ja">{right.written} {right.kana !== right.written && right.kana}</b>
              <span>{shown.points ? `${right.meaning} · +${shown.points}` : `${shown.picked == null ? g.tooLate : g.wrongCard} · ${right.meaning}`}</span>
            </>
          ) : turn < 0 ? <><b>{g.look}</b><span>{g.startsSoon}</span></>
            : written ? <><b lang="ja">{said.kana}</b><span>{g.of(turn + 1, deal.said.length)}</span></>
              : <><b>{g.listen}</b><span>{g.of(turn + 1, deal.said.length)}</span></>}
        </p>
      </div>
      <div className="gms-time" aria-hidden="true">
        <i key={turn} className={open ? 'is-running' : shown ? 'is-held' : undefined} style={{ animationDuration: `${KARUTA_MS}ms` }} />
      </div>
      <div className={`gms-cards${options.faces === 'sense' ? ' gms-cards--sense' : ''}`}>
        {deal.cards.map((c, i) => {
          const state = taken.has(i) ? 'gone' : shown?.right === i ? (shown.points ? 'taken' : 'shown') : shown?.picked === i ? 'wrong' : null
          return (
            <button
              key={c.cells}
              type="button"
              className={`gms-card${state ? ` gms-card--${state}` : ''}`}
              disabled={!open || taken.has(i)}
              onClick={() => settle(i)}
              lang={options.faces === 'sense' ? undefined : 'ja'}
            >
              {options.faces === 'sense' ? c.meaning : c.written}
            </button>
          )
        })}
      </div>
    </div>
  )
}
