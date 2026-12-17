// ── 郵便受け — the mailbox's reading of a letter (plan 347) ─────────
// What the sheet (components/mailbox/MailboxSheet.jsx) works out from a
// letter of /api/mailbox: the stamp its kind wears, the art it stands on
// and an event's countdown. No network here.

// The kind is told by its stamp's glyph, never by a line's pigment:
// 新 an update, 催 an event, 報 news.
export const SEALS = { update: '新', event: '催', news: '報' }
// The art a letter without its own stands on: Today's print, washed.
export const DEFAULT_ART = '/mailbox/print.jpg'

const DAY_MS = 86_400_000
export const dayOf = iso => Date.parse(`${iso}T00:00:00Z`)

export function daysBetween(from, to) {
  return Math.round((dayOf(to) - dayOf(from)) / DAY_MS)
}

// The pill on an event's art: how long until it opens, or until it
// closes once open. None for a letter that is not an event.
export function countdown(letter, today, t) {
  if (letter?.kind !== 'event' || !today) return null
  const toOpen = daysBetween(today, letter.opens)
  if (toOpen > 0) return t.mbxOpensIn(toOpen)
  const toClose = daysBetween(today, letter.closes)
  return toClose > 0 ? t.mbxClosesIn(toClose) : t.mbxClosesToday
}
