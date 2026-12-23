import { useState } from 'react'
import { useLang } from '../../LangContext'
import { useMuted } from '../../lib/audio'
import { MARKS, OFFERED, dayKey, levelFor } from '../../domain/games'
import { Seg } from '../chrome/Console'
import { Sheet } from '../chrome/Sheet'
import { bestLine } from './best'

// ── A game's sheet (plan 359) ──────────────────────────────────────
// What it asks, the levels the course fills well enough for it (never one
// it would play thinly at), karuta's two choices, and the way in.
export function GameSheet({ game, own, records, onPlay, onClose }) {
  const { t } = useLang()
  const g = t.games
  const muted = useMuted()
  const [level, setLevel] = useState(() => levelFor(game, own))
  const [voice, setVoice] = useState(muted ? 'written' : 'aloud')
  const [faces, setFaces] = useState('japanese')
  const record = records?.[level]
  const played = record?.day?.date === dayKey() ? record.day : null
  return (
    <Sheet open onClose={onClose} title={g.names[game]} sub={g.lines[game]} dismiss>
      <p className="gms-rule">{g.rules[game]}</p>
      {game === 'mystery' && (
        <ul className="gms-legend">
          {['right', 'near', 'accent', 'none'].map(m => (
            <li key={m} className="gms-legend__row"><span className={`gms-kana gms-kana--${m}`} lang="ja" aria-hidden="true">か{m !== 'none' && <i>{MARKS[m]}</i>}</span>{g.marks[m]}</li>
          ))}
        </ul>
      )}
      {['crossword', 'mystery', 'shiritori'].includes(game) && <p className="gms-rule">{g.fullSize}</p>}
      <div className="gms-choice">
        <span className="gms-choice__cap">{t.level}</span>
        <Seg full label={t.level} value={level} onChange={setLevel} options={OFFERED[game].map(l => ({ key: l, label: l }))} />
      </div>
      {game === 'karuta' && (
        <>
          <div className="gms-choice">
            <span className="gms-choice__cap">{g.wordIs}</span>
            <Seg full label={g.wordIs} value={voice} onChange={setVoice} options={[{ key: 'aloud', label: g.aloud }, { key: 'written', label: g.written }]} />
          </div>
          <div className="gms-choice">
            <span className="gms-choice__cap">{g.cardsIn}</span>
            <Seg full label={g.cardsIn} value={faces} onChange={setFaces} options={[{ key: 'japanese', label: g.japanese }, { key: 'sense', label: g.meaning }]} />
          </div>
        </>
      )}
      {(played || record?.best != null) && (
        <p className="gms-rule gms-rule--best">
          {[played && g.dayPlayed(played.score), record?.best != null && g.best(bestLine(game, record.best, g))].filter(Boolean).join(' · ')}
        </p>
      )}
      <button type="button" className="btn-depart" onClick={() => onPlay(game, level, { voice, faces })}>
        <span className="btn-depart__jp">{played ? g.again.mystery : g.play}</span>
      </button>
    </Sheet>
  )
}
