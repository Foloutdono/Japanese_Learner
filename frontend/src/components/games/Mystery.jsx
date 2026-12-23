import { useState } from 'react'
import { useLang } from '../../LangContext'
import { apiJson } from '../../lib/api'
import { playCorrect, playWrong } from '../../lib/audio'
import { MARKS, accent, judge } from '../../domain/games'
import { KanaKeys } from './KanaKeys'
import { Note } from './parts'
import { shaken, useLater, useNote } from './useNote'

const TRIES = 6
const WORTH = { none: 0, accent: 1, near: 1, right: 2 }
const KEY = ['none', 'near', 'right']

// ── Mot mystère (plan 358) ─────────────────────────────────────────
// A word of four kana in six tries. Each kana of a try is told by a
// colour and by a mark that says it without one (○ its place, △
// elsewhere, ゛ its place but for the accent). A try is a word the
// dictionary has; after three, the word's meaning can be asked for.
export function Mystery({ deal, level, session, onEnd }) {
  const { t, lang } = useLang()
  const g = t.games
  const word = [...deal.word.cells]
  const [tries, setTries] = useState([])
  const [spelt, setSpelt] = useState([])
  const [shake, setShake] = useState(0)
  const [asking, setAsking] = useState(false)
  const [sense, setSense] = useState(false)
  const [note, say] = useNote()
  const later = useLater()
  const over = tries.length === TRIES || tries.at(-1)?.marks.every(m => m === 'right')

  const refuse = text => { if (text) say(text); setShake(n => n + 1) }

  function onKey(k) {
    if (over || asking) return
    if (k === 'back') setSpelt(s => s.slice(0, -1))
    else if (k === '゛' || k === '゜') setSpelt(s => (s.length ? [...s.slice(0, -1), accent(s.at(-1), k)] : s))
    else setSpelt(s => (s.length < word.length ? [...s, k] : s))
  }

  async function submit() {
    if (over || asking) return
    if (spelt.length < word.length) return refuse()
    const kana = spelt.join('')
    if (kana !== deal.word.cells) {
      setAsking(true)
      try {
        const { word: found } = await apiJson(`/api/games/word?${new URLSearchParams({ kana, lang })}`, session)
        if (!found) return refuse(g.notAWord)
      } catch {
        // The dictionary is out of reach: the try is taken as it stands.
      } finally {
        setAsking(false)
      }
    }
    const next = [...tries, { kana: spelt, marks: judge(spelt, word) }]
    setTries(next)
    setSpelt([])
    const won = next.at(-1).marks.every(m => m === 'right')
    if (!won && next.length < TRIES) return
    if (won) playCorrect(); else playWrong()
    const rows = next.map(row => row.marks.map(m => MARKS[m]).join('')).join('\n')
    const tried = won ? next.length : 0
    later(() => onEnd({
      score: tried, day: deal.day,
      title: won ? g.found : g.missed, big: won ? `${tried}/${TRIES}` : null,
      sub: won ? null : g.wordWas, words: [deal.word],
      pattern: rows, share: `Tsuji · ${g.names.mystery} ${level} ${won ? tried : '×'}/${TRIES}\n${rows}`,
    }), 1300)
  }

  const best = {}
  for (const row of tries) row.kana.forEach((c, i) => { best[c] = Math.max(best[c] ?? 0, WORTH[row.marks[i]]) })
  const marks = Object.fromEntries(Object.entries(best).map(([c, w]) => [c, KEY[w]]))

  return (
    <div className="gms-game">
      <Note note={note} />
      <div className="gms-table">
        <div className="gms-tries">
          {Array.from({ length: TRIES }, (_, r) => {
            const row = tries[r]
            const here = r === tries.length
            return (
              <div key={r} className={`gms-try${here ? shaken(shake) : ''}`} aria-label={row ? row.kana.map((c, i) => `${c} ${g.marks[row.marks[i]]}`).join(', ') : undefined} role={row ? 'img' : undefined}>
                {word.map((_, i) => (
                  <span
                    key={i}
                    className={`gms-kana${row ? ` gms-kana--${row.marks[i]}` : here && spelt[i] ? ' gms-kana--typed' : ''}`}
                    style={row ? { '--i': i } : undefined}
                    lang="ja"
                  >
                    {row ? row.kana[i] : here ? spelt[i] : null}
                    {row && row.marks[i] !== 'none' && <i aria-hidden="true">{MARKS[row.marks[i]]}</i>}
                  </span>
                ))}
              </div>
            )
          })}
        </div>
        {sense && <p className="gms-sense">{deal.word.meaning}</p>}
      </div>
      <div className="gms-dock">
        <div className="gms-row gms-row--dock">
          {tries.length >= 3 && !over && !sense && <button type="button" className="btn-secondary" onClick={() => setSense(true)}>{g.showSense}</button>}
          <button type="button" className="btn-primary" onClick={submit} disabled={over || asking}>{g.tryIt}</button>
        </div>
        <KanaKeys onKey={onKey} onEnter={submit} onRefuse={say} marks={marks} disabled={over} />
      </div>
    </div>
  )
}
