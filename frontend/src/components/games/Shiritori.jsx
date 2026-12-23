import { useEffect, useMemo, useRef, useState } from 'react'
import { useLang } from '../../LangContext'
import { apiJson } from '../../lib/api'
import { playCorrect, playWrong } from '../../lib/audio'
import { accent, bare, shuffled, tailOf } from '../../domain/games'
import { KanaKeys } from './KanaKeys'
import { Note } from './parts'
import { shaken, useLater, useNote } from './useNote'

const HELPS = 3
const SPELT_MAX = 7

// ── Shiritori (plan 358) ───────────────────────────────────────────
// A chain of words against the app, each starting on the kana the last
// one ends on, drawn as the line it makes: a stop a word, eight of the
// learner's to the terminus. A word that ends in ん loses, as it does at
// school. The app answers from the words it was dealt and never with one
// that ends in ん; a learner's word is any the dictionary has. か may be
// answered with が and が with か, by both sides.
export function Shiritori({ deal, session, onEnd, onFig }) {
  const { t, lang } = useLang()
  const g = t.games
  const pool = useMemo(() => {
    const by = {}
    for (const w of deal.words) (by[w.cells[0]] ??= []).push(w)
    return by
  }, [deal])
  const [chain, setChain] = useState(() => [{ word: opening(pool, deal.start), mine: false }])
  const [spelt, setSpelt] = useState([])
  const [turn, setTurn] = useState('mine')   // mine, asking, app, over
  const [helps, setHelps] = useState(HELPS)
  const [ideas, setIdeas] = useState(null)
  const [shake, setShake] = useState(0)
  const [note, say] = useNote()
  const later = useLater()
  const line = useRef(null)
  const need = tailOf(chain.at(-1).word.cells)

  useEffect(() => { line.current?.scrollTo({ top: line.current.scrollHeight }) }, [chain, ideas])

  function refuse(text) {
    say(text)
    setShake(n => n + 1)
  }

  function finish(next, title, sub) {
    setTurn('over')
    const mine = next.filter(l => l.mine && tailOf(l.word.cells) !== 'ん').length
    later(() => onEnd({ score: mine, title, big: g.words(mine), sub, words: next.map(l => l.word).slice(-10) }), 1200)
  }

  function onKey(k) {
    if (turn !== 'mine') return
    if (k === 'back') setSpelt(s => s.slice(0, -1))
    else if (k === '゛' || k === '゜') setSpelt(s => (s.length ? [...s.slice(0, -1), accent(s.at(-1), k)] : s))
    else setSpelt(s => (s.length < SPELT_MAX ? [...s, k] : s))
  }

  async function lay() {
    if (turn !== 'mine') return
    const kana = spelt.join('')
    if (kana.length < 2) return refuse(g.startOn(need))
    if (bare(kana[0]) !== bare(need)) return refuse(g.mustStart(need))
    if (chain.some(l => l.word.cells === kana)) return refuse(g.already)
    setTurn('asking')
    let word = pool[kana[0]]?.find(w => w.cells === kana)
    if (!word) {
      try {
        word = (await apiJson(`/api/games/word?${new URLSearchParams({ kana, lang })}`, session)).word
      } catch {
        setTurn('mine')
        return refuse(g.noDictionary)
      }
      if (!word) { setTurn('mine'); return refuse(g.notAWord) }
    }
    const next = [...chain, { word, mine: true }]
    setChain(next)
    setSpelt([])
    setIdeas(null)
    if (tailOf(word.cells) === 'ん') { playWrong(); return finish(next, g.lostOnN, g.endsInN(word.kana)) }
    playCorrect()
    const mine = next.filter(l => l.mine).length
    onFig(`${mine}/${deal.goal}`)
    if (mine === deal.goal) return finish(next, g.terminus, g.wholeLine)
    setTurn('app')
    later(() => {
      const end = tailOf(word.cells)
      const mineNext = answers(pool, end, next)
      if (!mineNext.length) return finish(next, g.appStuck, g.noWordOn(end))
      setChain([...next, { word: mineNext[0], mine: false }])
      setTurn('mine')
    }, 800)
  }

  function help() {
    if (turn !== 'mine' || ideas || !helps) return
    const found = answers(pool, need, chain).slice(0, 3)
    if (!found.length) return say(g.noIdea)
    setHelps(n => n - 1)
    setIdeas(found)
  }

  return (
    <div className="gms-game">
      <Note note={note} />
      <ol className="gms-line" ref={line} aria-live="polite">
        {chain.map(({ word, mine }) => {
          const at = word.kana.replace(/ー+$/, '').length - 1
          return (
            <li key={word.cells} className={`gms-stop${mine ? ' gms-stop--mine' : ''}`}>
              <b lang="ja">{word.kana.slice(0, at)}<mark>{word.kana[at]}</mark>{word.kana.slice(at + 1)}</b>
              <span>{word.written !== word.kana && <i lang="ja">{word.written}</i>}{word.meaning}</span>
            </li>
          )
        })}
      </ol>
      <div className="gms-dock">
        {ideas && (
          <ul className="gms-ideas">
            {ideas.map(w => <li key={w.cells}><b lang="ja">{w.written}</b>{w.written !== w.kana && <i lang="ja">{w.kana}</i>}<span>{w.meaning}</span></li>)}
          </ul>
        )}
        <div className="gms-say">
          <p className={`gms-say__word${shaken(shake)}`} aria-live="polite">
            {spelt.length ? <b lang="ja">{spelt.join('')}</b>
              : turn === 'app' ? <span>{g.appThinks}</span>
                : <><b className="gms-say__need" lang="ja">{need}</b><span>{g.toStart}</span></>}
          </p>
          <button type="button" className="btn-secondary" onClick={help} disabled={turn !== 'mine' || !helps || Boolean(ideas)}>{g.helpLeft(helps)}</button>
          <button type="button" className="btn-primary" onClick={lay} disabled={turn !== 'mine'}>{g.lay}</button>
        </div>
        <KanaKeys onKey={onKey} onEnter={lay} onRefuse={say} disabled={turn === 'over'} />
      </div>
    </div>
  )
}

/** The app's first word: one that leaves the learner plenty to answer. */
function opening(pool, start) {
  return byRoom(pool, shuffled(pool[start]), [])[0]
}

/** The pool's words that may follow `end`, unused, the ones that leave the
 *  most to answer with first. か stands for が only where か has none. */
function answers(pool, end, chain) {
  const used = new Set(chain.map(l => l.word.cells))
  const free = list => (list ?? []).filter(w => !used.has(w.cells))
  let found = free(pool[end])
  if (!found.length) found = Object.keys(pool).filter(k => bare(k) === bare(end)).flatMap(k => free(pool[k]))
  return byRoom(pool, shuffled(found), chain)
}

// Past eight answers a kana is easy enough: those stay in their shuffled order.
function byRoom(pool, words, chain) {
  const used = new Set(chain.map(l => l.word.cells))
  const room = new Map(words.map(w => [w, Math.min(8, (pool[tailOf(w.cells)] ?? []).filter(x => !used.has(x.cells) && x !== w).length)]))
  return [...words].sort((a, b) => room.get(b) - room.get(a))
}
