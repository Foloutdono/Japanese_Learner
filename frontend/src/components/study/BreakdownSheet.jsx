import { useCallback, useEffect, useState } from 'react'
import { apiFetch } from '../../lib/api'
import { useLang } from '../../LangContext'
import { Sheet } from '../chrome/Sheet'
import { TextLinesIcon } from '../ui/Icons'
import { SentenceBreakdown } from '../analysis/SentenceBreakdown'
import { wordLookup, grammarLookup, lookupKey } from '../analysis/lookup'
import { DictionaryLookupSheet } from '../dictionary/DictionaryDetail'

// A grammar card's sentence taken apart, in a sheet over the run: the
// door is the reveal corner's own (RevealActions' `breakdown`), beside
// the dictionary's. The local tier only, as the practice runs ask it
// (free, no model call, `save: false` keeps it off the analyser's
// shelf), and asked when the sheet opens, never for a card nobody
// opened it on. A word or a point in it is a door, as in every
// breakdown: its dictionary entry, in a sheet over this one (`onSheet`
// puts it on this sheet's own layer, mounted after, so it covers the
// breakdown instead of rising under it, and keeps an Escape there from
// closing both). `over`: opened from a sheet of its own (the page after
// a miss, plan 367), it keeps its Escape from that one; and since both
// traps then listen first, an Escape pressed on an entry above it is the
// entry's alone.
export function BreakdownSheet({ sentence, translation, session, onClose, over = false }) {
  const { t, lang } = useLang()
  // undefined while it is asked, null when it could not be had.
  const [analysis, setAnalysis] = useState(undefined)
  const [lookup, setLookup] = useState(null)
  const closeLookup = useCallback((e) => { e?.stopPropagation?.(); setLookup(null) }, [])
  useEffect(() => {
    let live = true
    apiFetch('/api/phrase/analyze', session, {
      method: 'POST',
      body: JSON.stringify({ phrase: sentence, save: false, deep: false, whole: true, lang }),
    })
      .then(r => (r.ok ? r.json() : null))
      .then(d => { if (live) setAnalysis(d ?? null) })
      .catch(() => { if (live) setAnalysis(null) })
    return () => { live = false }
  }, [sentence, session, lang])
  return (
    <Sheet open onClose={over && lookup ? closeLookup : onClose} over={over} title={t.deskBreakdownLabel} icon={TextLinesIcon} dismiss>
      {analysis
        ? (
          <SentenceBreakdown
            analysis={analysis} layout="rows" translation={translation} sentenceText={sentence} t={t}
            onTokenClick={(w, a) => setLookup(wordLookup(w, a))}
            onGrammarOpen={g => setLookup(grammarLookup(g))}
          />
        )
        : <p className="hint" role="status">{analysis === undefined ? t.preparingBreakdown : t.breakdownUnavailable}</p>}
      {lookup && (
        <DictionaryLookupSheet key={lookupKey(lookup)} {...lookup} session={session} onClose={closeLookup} onSheet />
      )}
    </Sheet>
  )
}
