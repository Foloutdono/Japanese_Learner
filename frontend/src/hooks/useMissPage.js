import { useState } from 'react'
import { useLang } from '../LangContext'
import { contentLang } from '../lib/locale'
import { useCardHelp } from '../lib/cardExtras'
import { countUse } from '../lib/screenTrail'
import { hasStrip } from '../domain/cardContents'
import { markMissedToday, missedToday } from '../stores/missedToday'

// ── 難所 — the page after a miss, as a run holds it (plan 367) ──────
// One definition for the three runs that ride the flip cards (Today,
// vocabulary, kanji). The server says which cards are stuck (`stuck`,
// SRSEngine.attach_progress: this miss is their fourth or a later one,
// and they are not mastered). While one is in hand its page is fetched,
// so a miss opens it at once; what has not arrived by then is not
// waited for, and the card's next miss opens it instead.
//
//   const missPage = useMissPage(card, session, () => gates.release('page'))
//   const opens = missPage.due(quality)
//   gates.review(…, { hold: opens ? ['page'] : [] })
//   if (opens) missPage.open()
//   … {missPage.page && <MissPage {...missPage.page} … />}
//
// The run waits under it on a gate of the screen's own (useReviewGates'
// `hold`): the answer has already gone to the server, and the next card
// arrives when the learner is done reading.

const MISS = 3   // a quality under it is a miss, on every rating bar

export function useMissPage(card, session, onDone) {
  const { lang } = useLang()
  const helps = Boolean(card?.stuck) && hasStrip(card)
  const help = useCardHelp(card?.card_id, contentLang(lang), session, helps)
  const [page, setPage] = useState(null)

  return {
    page,
    due: quality => quality < MISS && helps && Boolean(help) && !missedToday(card.card_id, session),
    open: () => {
      countUse('miss_page', 'open')
      setPage({ card, help })
    },
    close: () => {
      if (!page) return
      markMissedToday(page.card.card_id, session)
      setPage(null)
      onDone()
    },
  }
}
