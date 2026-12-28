import { useContext, useEffect, useState } from 'react'
import { composing } from '../../lib/keyGuards'
import { dialogOpen } from '../../lib/dialogOpen'
import { useLang } from '../../LangContext'
import { useRunTally, tallyMisses } from '../../stores/runTally'
import { useDeskEntry } from '../../stores/deskEntry'
import { DictionaryLookupBody } from '../dictionary/DictionaryDetail'
import { RunPanelsContext } from './runPanels'

// ── 机 — the page beside the card (plans 114, 126, 370) ──────────────
// What is read once a card is answered: its dictionary entry, docked by the
// reveal (stores/deskEntry). Before that there is nothing to show, since
// the entry is the answer, and the page is sealed: the frame keeps the card
// alone in the middle of the window (StudyStage) and opens the two when the
// entry comes. It opens on the answer in the card's own words, printed on
// the frame the card turns and never waited for, and the entry follows
// under it (DictionaryLookupBody's `head`). Its doors open in the same page
// (the lookup's own stack), and the next card seals it again.
//
// At the run's end (`done`) no card is coming: the page lists the cards
// that went badly (stores/runTally's tallyMisses, the last rating of each
// below good), as chips, each opening its entry here, as plan 115 drew it.
// Today passes `misses={false}`: its lanes are other sections' decks, and
// its page is not the place to reopen them.
//
// Rendered by a run as StudyStage's `side`, which draws it only on the
// desk; a phone never mounts it and never fetches for it.
export function SessionPanel({ done = false, misses = true }) {
  const { t } = useLang()
  const panels = useContext(RunPanelsContext)
  const tally = useRunTally()
  const docked = useDeskEntry()
  const missed = done && misses ? tallyMisses(tally) : []
  const [openKey, setOpenKey] = useState(null)
  const opened = missed.find(m => m.key === openKey) ?? null
  const entry = done ? opened : docked

  // Esc closes an open miss before it leaves the run (plan 123).
  // Registered after the entry's own Esc (children's effects run
  // first), so a door opened inside the miss steps back first.
  useEffect(() => {
    if (!opened) return undefined
    const onKey = e => {
      if (e.key !== 'Escape' || e.repeat || e.defaultPrevented || composing(e) || dialogOpen()) return
      e.preventDefault()
      setOpenKey(null)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [opened])

  return (
    <>
      {missed.length > 0 && (
        <section className="desk-misses" aria-labelledby="desk-misses-cap">
          <h2 id="desk-misses-cap" className="desk-deck__cap">{t.deskMissesTitle}</h2>
          <div className="desk-misses__list">
            {missed.map(m => (
              <button
                key={m.key}
                type="button"
                className={`chip desk-miss${m.key === openKey ? ' chip--on' : ''}`}
                aria-pressed={m.key === openKey}
                onClick={() => setOpenKey(k => (k === m.key ? null : m.key))}
                lang="ja"
              >
                {m.label ?? m.term}
              </button>
            ))}
          </div>
        </section>
      )}

      {entry ? (
        <section className="desk-entry" aria-label={t.openDictionary}>
          <DictionaryLookupBody
            key={[entry.category, entry.id, entry.term, entry.kana].join('\u0000')}
            term={entry.term}
            kana={entry.kana}
            category={entry.category}
            id={entry.id}
            session={entry.session}
            exact
            escBack
            band={panels && !done}
            head={done ? null : entry.head}
          />
        </section>
      ) : done ? null : panels ? (
        <SealedPanel />
      ) : (
        <p className="desk-run__note">{t.deskEntryWait}</p>
      )}
    </>
  )
}

// Sealed (plans 126, 370): what would stand here is the answer, so the page
// is not there: this is the mark the frame's styles read to keep the card
// alone and closed (index.css, 見開き). The practice runs seal their
// breakdown the same way until the grade (plan 129, BreakdownSide).
export function SealedPanel() {
  return <div className="desk-sealed" hidden />
}
