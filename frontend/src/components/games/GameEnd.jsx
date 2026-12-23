import { useState } from 'react'
import { useLang } from '../../LangContext'
import { Words } from './parts'

// ── A game's end (plan 358) ────────────────────────────────────────
// The figure, whether it beats the learner's best, and the words the
// game was played on: what is worth taking away from it.
export function GameEnd({ game, result, record, onAgain, onLeave }) {
  const { t } = useLang()
  const g = t.games
  const [copied, setCopied] = useState(null)

  function copy() {
    Promise.resolve(navigator.clipboard?.writeText(result.share) ?? Promise.reject(new Error('no clipboard')))
      .then(() => setCopied('copied'), () => setCopied('copyFailed'))
  }

  return (
    <div className="gms-end">
      <div className="gms-end__head" role="status">
        <h2 className="gms-end__title">{result.title}</h2>
        {result.big && <p className="gms-end__fig">{result.big}</p>}
        {result.sub && <p className="gms-end__sub">{result.sub}</p>}
        {record && <p className="gms-end__best">{g.newBest}</p>}
      </div>
      {result.pattern && <pre className="gms-end__pattern" aria-hidden="true">{result.pattern}</pre>}
      {result.words.length > 0 && (
        <section>
          {result.wordsCap && <h3 className="prc-group__cap">{result.wordsCap}</h3>}
          <Words words={result.words} />
        </section>
      )}
      <div className="gms-end__foot">
        <button type="button" className="btn-primary" onClick={onAgain}>{g.again[game] ?? g.again.any}</button>
        {result.share && <button type="button" className="btn-secondary" onClick={copy}>{copied ? g[copied] : g.copy}</button>}
        <button type="button" className="btn-secondary" onClick={onLeave}>{g.all}</button>
      </div>
    </div>
  )
}
