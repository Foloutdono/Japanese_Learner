import { describe, expect, it } from 'vitest'
import { isoWeek, recapHead, recapShare, recapGain, recapKinds, recapDayLabels, recapFoot, recapName, recapAlt } from './recap'
import en from '../locales/en'
import fr from '../locales/fr'
import es from '../locales/es'
import id from '../locales/id'

// /api/recap's answer for one week (backend/study/recap.py).
const WEEK = {
  period: 'week', back: 0, start: '2026-11-23', end: '2026-11-29',
  level: 'N4', nextLevel: 'N3', before: 59, after: 62, dayOnTsuji: 213,
  kinds: [
    { kind: 'vocab', gain: 42, before: 61, after: 64 },
    { kind: 'kanji', gain: 18, before: 49, after: 52 },
    { kind: 'grammar', gain: 3, before: 67, after: 71 },
  ],
  days: ['23', '24', '25', '26', '27', '28', '29'].map((d, i) => ({ date: `2026-11-${d}`, cards: [12, 9, 7, 14, 0, 8, null][i] })),
}

const MONTH = {
  ...WEEK, period: 'month', start: '2026-11-01', end: '2026-11-30', before: 46, after: 62,
  days: Array.from({ length: 30 }, (_, i) => ({ date: `2026-11-${String(i + 1).padStart(2, '0')}`, cards: 5 })),
}

describe('the recap: what the image prints (plan 345)', () => {
  it('numbers a week as ISO-8601 does, across a year', () => {
    expect(isoWeek('2026-11-23')).toBe(48)
    expect(isoWeek('2026-11-29')).toBe(48)
    expect(isoWeek('2026-12-28')).toBe(53)
    expect(isoWeek('2027-01-04')).toBe(1)
    expect(isoWeek('2024-12-30')).toBe(1)
  })

  it('heads a week with its number and dates, a month with its name and year', () => {
    expect(recapHead(WEEK, en, 'en').title).toBe('WEEK 48')
    expect(recapHead(WEEK, fr, 'fr').title).toBe('SEMAINE 48')
    expect(recapHead(WEEK, en, 'en').sub).toMatch(/23/)
    expect(recapHead(WEEK, en, 'en').sub).toMatch(/29/)
    expect(recapHead(MONTH, en, 'en')).toEqual({ title: 'NOVEMBER', sub: '2026' })
    expect(recapHead(MONTH, es, 'es').title).toBe('NOVIEMBRE')
  })

  it('shows the share moving, or once when the period moved nothing', () => {
    expect(recapShare(WEEK, 'en')).toEqual({ before: '59', after: '62%' })
    expect(recapShare({ ...WEEK, before: 62 }, 'en')).toEqual({ before: null, after: '62%' })
    // French and Spanish set a space before the sign.
    expect(recapShare(WEEK, 'fr').after).toMatch(/^62\s%$/)
  })

  it('groups a gain as the language does', () => {
    expect(recapGain(42, 'en')).toBe('+42')
    expect(recapGain(1234, 'en')).toBe('+1,234')
  })

  it('lists the three kinds in order, a missing one at nought', () => {
    const kinds = recapKinds({ ...WEEK, kinds: [WEEK.kinds[2]] }, en)
    expect(kinds.map(k => k.kind)).toEqual(['vocab', 'kanji', 'grammar'])
    expect(kinds[0]).toMatchObject({ label: 'Words', gain: 0, before: 0, after: 0 })
    expect(kinds[2]).toMatchObject({ label: 'Grammar', gain: 3 })
  })

  it('labels a week day by day and a month at its 1st, 15th and last', () => {
    const week = recapDayLabels(WEEK, 'en')
    expect(week.map(l => l.text)).toEqual(['M', 'T', 'W', 'T', 'F', 'S', 'S'])
    const month = recapDayLabels(MONTH, 'en')
    expect(month.map(l => l.index)).toEqual([0, 14, 29])
    expect(month[2].text).toMatch(/30/)
  })

  it('says the days on Tsuji and the next stop, as far as it knows them', () => {
    expect(recapFoot(WEEK, en, 'en')).toBe('Day 213 on Tsuji · next stop N3')
    expect(recapFoot({ ...WEEK, nextLevel: null }, en, 'en')).toBe('Day 213 on Tsuji')
    expect(recapFoot({ ...WEEK, dayOnTsuji: null }, en, 'en')).toBe('Next stop N3')
    for (const [t, lang] of [[fr, 'fr'], [es, 'es'], [id, 'id']]) expect(recapFoot(WEEK, t, lang)).toMatch(/213.*N3/)
  })

  it('groups a long ride and a big gain as the language does', () => {
    expect(recapFoot({ ...WEEK, dayOnTsuji: 12345 }, en, 'en')).toBe('Day 12,345 on Tsuji · next stop N3')
    expect(recapFoot({ ...WEEK, dayOnTsuji: 12345 }, fr, 'fr')).toMatch(/^Jour 12\s345 sur Tsuji/)
    expect(recapGain(123456, 'id')).toBe('+123.456')
    expect(recapGain(0, 'en')).toBe('+0')
  })

  it("prints the card's own name, else the handle", () => {
    expect(recapName({ cardName: 'Tifa', username: 'tifa2' })).toBe('Tifa')
    expect(recapName({ cardName: '', username: 'tifa2' })).toBe('tifa2')
    expect(recapName({ cardName: null, username: 'tifa2' })).toBe('tifa2')
    expect(recapName(null)).toBe('')
  })

  it('says in words what the image shows', () => {
    const alt = recapAlt(WEEK, en, 'en')
    expect(alt).toMatch(/WEEK 48/)
    expect(alt).toMatch(/N4, 59 → 62%/)
    expect(alt).toMatch(/\+42 Words, \+18 Kanji, \+3 Grammar/)
  })
})
