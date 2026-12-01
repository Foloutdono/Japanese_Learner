import { intlLocale } from '../lib/locale'
import { holderName } from './passCard'

// ── 週報 · 月報 — the recap (plan 345) ─────────────────────────────
// What the recap's image prints, worked out from /api/recap's answer
// (backend/study/recap.py says what each figure is) and the learner's
// language: the period's name and dates, the evolution of the level's
// share, the gains, the days' labels and the foot. Pure, so the node
// lane holds it; lib/recapCard.js draws it.

/** The recap's two looks, the owner's pick of the canvas (C4). Light:
 *  ink for what was known, red for the period's new. Dark: red for
 *  what was known, paper for the new. */
export const RECAP_THEMES = ['light', 'dark']
export const RECAP_PERIODS = ['week', 'month']

const KINDS = ['vocab', 'kanji', 'grammar']

function utc(iso) {
  return new Date(`${iso}T00:00:00Z`)
}

/** The ISO-8601 week number of a YYYY-MM-DD day (the 番付's Monday weeks). */
export function isoWeek(iso) {
  const d = utc(iso)
  const day = (d.getUTCDay() + 6) % 7
  d.setUTCDate(d.getUTCDate() - day + 3) // that week's Thursday
  const firstThursday = new Date(Date.UTC(d.getUTCFullYear(), 0, 4))
  const shift = (firstThursday.getUTCDay() + 6) % 7
  firstThursday.setUTCDate(firstThursday.getUTCDate() - shift + 3)
  return 1 + Math.round((d - firstThursday) / (7 * 86400000))
}

/** The head's two lines: WEEK 48 over its dates, or NOVEMBER over its year. */
export function recapHead(data, t, lang) {
  const loc = intlLocale(lang)
  if (data.period === 'month') {
    const month = new Intl.DateTimeFormat(loc, { month: 'long', timeZone: 'UTC' }).format(utc(data.start))
    return { title: month.toLocaleUpperCase(loc), sub: String(utc(data.start).getUTCFullYear()) }
  }
  const range = new Intl.DateTimeFormat(loc, { day: 'numeric', month: 'short', timeZone: 'UTC' })
  const sub = typeof range.formatRange === 'function'
    ? range.formatRange(utc(data.start), utc(data.end))
    : `${range.format(utc(data.start))} – ${range.format(utc(data.end))}`
  return { title: t.rcpWeekNo(isoWeek(data.start)).toLocaleUpperCase(loc), sub }
}

/** The ring's middle: the share at the period's start and at its end,
 *  the end as a percentage the language writes (62 %, 62%). One figure
 *  when the period moved nothing. */
export function recapShare(data, lang) {
  const loc = intlLocale(lang)
  const after = new Intl.NumberFormat(loc, { style: 'percent' }).format(data.after / 100)
  return data.after === data.before
    ? { before: null, after }
    : { before: new Intl.NumberFormat(loc).format(data.before), after }
}

/** "+186", grouped as the language groups. */
export function recapGain(n, lang) {
  return `+${new Intl.NumberFormat(intlLocale(lang)).format(n)}`
}

/** The three columns, in the image's order. */
export function recapKinds(data, t) {
  const by = Object.fromEntries((data.kinds ?? []).map(k => [k.kind, k]))
  return KINDS.map(kind => ({ kind, label: t.rcpKinds[kind], ...(by[kind] ?? { gain: 0, before: 0, after: 0 }) }))
}

/** The chart's labels: a week's seven day letters, a month's first,
 *  fifteenth and last days, each with its bar's index. */
export function recapDayLabels(data, lang) {
  const loc = intlLocale(lang)
  const days = data.days ?? []
  if (data.period === 'month') {
    const fmt = new Intl.DateTimeFormat(loc, { day: 'numeric', month: 'short', timeZone: 'UTC' })
    return [0, 14, days.length - 1]
      .filter(i => i >= 0 && i < days.length)
      .map(i => ({ index: i, text: fmt.format(utc(days[i].date)) }))
  }
  const fmt = new Intl.DateTimeFormat(loc, { weekday: 'narrow', timeZone: 'UTC' })
  return days.map((d, i) => ({ index: i, text: fmt.format(utc(d.date)).toLocaleUpperCase(loc) }))
}

/** The foot: how long the learner has been riding, and the next stop. */
export function recapFoot(data, t, lang) {
  const day = data.dayOnTsuji == null ? null : new Intl.NumberFormat(intlLocale(lang)).format(data.dayOnTsuji)
  return t.rcpFoot(day, data.nextLevel ?? null)
}

/** The name the image prints: the card's own name, else the handle. A
 *  learner shares their own card (domain/passCard.js's holderName). */
export function recapName(summary) {
  return holderName(summary) || summary?.username || ''
}

/** One sentence that says what the image says, for its alt text. */
export function recapAlt(data, t, lang) {
  const head = recapHead(data, t, lang)
  const share = recapShare(data, lang)
  const gains = recapKinds(data, t).map(k => `${recapGain(k.gain, lang)} ${k.label}`).join(', ')
  return t.rcpAlt(`${head.title} ${head.sub}`, data.level, share.before, share.after, gains)
}
