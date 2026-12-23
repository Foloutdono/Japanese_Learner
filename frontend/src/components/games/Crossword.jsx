import { useEffect, useMemo, useRef, useState } from 'react'
import { useLang } from '../../LangContext'
import { playCorrect, playWrong } from '../../lib/audio'
import { accent, bare, clock, layGrid } from '../../domain/games'
import { ChevronIcon } from '../ui/Icons'
import { Sheet } from '../chrome/Sheet'
import { KanaKeys } from './KanaKeys'
import { Note } from './parts'
import { shaken, useLater, useNote } from './useNote'

// ── Mots croisés (plan 359) ────────────────────────────────────────
// A grid of eight or ten words, asked by what they mean and answered in
// kana, one a cell. The word in hand is lit and its clue stands over the
// keyboard; a word filled right locks, wrong shows which cells are. A
// kana that lacks only its accent is waited for before it is called
// wrong. The figure is the engaged time (GameRun's stopwatch).
export function Crossword({ deal, read, onEnd, onFig }) {
  const { t } = useLang()
  const g = t.games
  const grid = useMemo(() => layGrid(deal), [deal])
  const [typed, setTyped] = useState({})
  const [solved, setSolved] = useState(() => new Set())
  const [at, setAt] = useState({ word: 0, cell: grid.words[0].at[0] })
  const [last, setLast] = useState(null)
  const [helps, setHelps] = useState(0)
  const [wrong, setWrong] = useState({ n: 0, cells: [] })
  const [clues, setClues] = useState(false)
  const [note, say] = useNote()
  const later = useLater()

  const lockedBy = done => new Set([...done].flatMap(i => grid.words[i].at))
  const locked = lockedBy(solved)
  const word = grid.words[at.word]

  function enter(i, cells = typed, done = solved) {
    const n = (i + grid.words.length) % grid.words.length
    const lock = lockedBy(done)
    const w = grid.words[n]
    setAt({ word: n, cell: w.at.find(c => !cells[c]) ?? w.at.find(c => !lock.has(c)) ?? w.at[0] })
    setLast(null)
  }

  // The next cell of the word that is not locked, `step` ways, or the same.
  function beside(cell, step, lock = locked) {
    let n = word.at.indexOf(cell) + step
    while (word.at[n] && lock.has(word.at[n])) n += step
    return word.at[n] ?? cell
  }

  function check(cells) {
    const done = new Set(solved)
    grid.words.forEach((w, i) => { if (w.at.every((c, k) => cells[c] === w.cells[k])) done.add(i) })
    if (done.size > solved.size) {
      setSolved(done)
      setWrong(x => ({ ...x, cells: [] }))
      onFig(`${done.size}/${grid.words.length}`)
      playCorrect()
      if (done.has(at.word)) say(`${word.written} · ${word.meaning}`)
      if (done.size === grid.words.length) {
        const seconds = Math.max(1, Math.round(read() / 1000))
        later(() => onEnd({
          score: seconds, title: g.gridDone, big: clock(seconds),
          sub: helps ? g.helped(helps) : g.noHelp, words: grid.words,
        }), 900)
        return
      }
      if (done.has(at.word)) {
        const open = i => !done.has(i)
        const next = grid.words.findIndex((_, i) => i > at.word && open(i))
        enter(next < 0 ? grid.words.findIndex((_, i) => open(i)) : next, cells, done)
      }
      return
    }
    if (word.at.every(c => cells[c])) {
      const bad = word.at.filter((c, k) => cells[c] !== word.cells[k])
      setWrong(x => ({ n: x.n + 1, cells: bad }))
      playWrong()
    }
  }

  // What a check made late reads: the grid as it stands then.
  const latest = useRef({})
  useEffect(() => { latest.current = { typed, check } })

  function put(cell, kana) {
    const cells = { ...typed, [cell]: kana }
    setTyped(cells)
    setWrong(x => ({ ...x, cells: [] }))
    return cells
  }

  function onKey(k) {
    if (solved.size === grid.words.length) return
    if (k === '゛' || k === '゜') {
      if (!last || locked.has(last) || !typed[last]) return
      check(put(last, accent(typed[last], k)))
      return
    }
    if (k === 'back') {
      const cell = locked.has(at.cell) || !typed[at.cell] ? beside(at.cell, -1) : at.cell
      if (!locked.has(cell)) put(cell, undefined)
      setAt({ ...at, cell })
      setLast(null)
      return
    }
    const cell = locked.has(at.cell) ? beside(at.cell, 1) : at.cell
    if (locked.has(cell)) return
    const cells = put(cell, k)
    setLast(cell)
    const full = word.at.every(c => cells[c])
    const answer = grid.cells[cell].answer
    setAt({ ...at, cell: full ? cell : beside(cell, 1) })
    // か where が is asked: its accent may still be coming.
    if (full && answer !== k && bare(answer) === k) {
      later(() => { if (latest.current.typed[cell] === k) latest.current.check(latest.current.typed) }, 1600)
      return
    }
    check(cells)
  }

  function pick(cell) {
    const through = grid.cells[cell].words
    const next = cell === at.cell && through.length > 1 ? through.find(i => i !== at.word) : through.includes(at.word) ? at.word : through[0]
    setAt({ word: next, cell })
    setLast(typed[cell] && !locked.has(cell) ? cell : null)
  }

  function give() {
    if (locked.has(at.cell)) return
    const { answer } = grid.cells[at.cell]
    if (typed[at.cell] !== answer) setHelps(n => n + 1)
    const cells = put(at.cell, answer)
    setLast(null)
    setAt({ ...at, cell: beside(at.cell, 1) })
    check(cells)
  }

  return (
    <div className="gms-game">
      <Note note={note} />
      <div className="gms-table">
        <div
          className={`gms-grid${shaken(wrong.n)}`}
          style={{ '--rows': deal.rows, '--cols': deal.cols }}
        >
          {Object.keys(grid.cells).map(id => {
            const [row, col] = id.split('-').map(Number)
            const state = locked.has(id) ? 'right' : wrong.cells.includes(id) ? 'wrong' : id === at.cell ? 'here' : word.at.includes(id) ? 'word' : null
            return (
              <button
                key={id}
                type="button"
                className={`gms-cell${state ? ` gms-cell--${state}` : ''}`}
                style={{ gridRow: row + 1, gridColumn: col + 1 }}
                aria-label={g.cellAt(row + 1, col + 1, typed[id])}
                aria-current={id === at.cell ? 'true' : undefined}
                onClick={() => pick(id)}
                lang="ja"
              >
                {grid.numbers[id] && <small aria-hidden="true">{grid.numbers[id]}</small>}
                {typed[id]}
              </button>
            )
          })}
        </div>
        <div className="gms-row">
          <button type="button" className="btn-secondary" onClick={give}>{g.giveCell}</button>
          <button type="button" className="btn-secondary" onClick={() => setClues(true)}>{g.allClues}</button>
        </div>
      </div>
      <div className="gms-dock">
        <div className="gms-clue">
          <button type="button" className="gms-clue__step" aria-label={g.clueBefore} onClick={() => enter(at.word - 1)}><ChevronIcon direction="left" size={20} /></button>
          <p className="gms-clue__text" aria-live="polite">
            <b>{word.meaning}</b>
            <span>{g.clueAt(word.number, word.across, word.at.length)}</span>
          </p>
          <button type="button" className="gms-clue__step" aria-label={g.clueNext} onClick={() => enter(at.word + 1)}><ChevronIcon direction="right" size={20} /></button>
        </div>
        <KanaKeys onKey={onKey} onRefuse={say} />
      </div>
      {clues && (
        <Sheet open onClose={() => setClues(false)} title={g.allClues} dismiss>
          {[true, false].map(across => (
            <section key={String(across)} className="gms-clues">
              <h3 className="gms-clues__cap">{across ? g.across : g.down}</h3>
              {grid.words.map((w, i) => w.across === across && (
                <button key={w.at[0]} type="button" className={`gms-clues__row${solved.has(i) ? ' is-done' : ''}`} onClick={() => { setClues(false); enter(i) }}>
                  <span className="gms-clues__num">{w.number}</span>{w.meaning}
                </button>
              ))}
            </section>
          ))}
        </Sheet>
      )}
    </div>
  )
}
