import { describe, expect, it } from 'vitest'
import { countdown, daysBetween, SEALS } from './mailbox'
import { mailCount } from '../stores/mailbox'
import en from '../locales/en/index.js'

describe('the mailbox (plan 347)', () => {
  const event = { kind: 'event', opens: '2026-12-20', closes: '2026-12-27' }

  it('counts the days between two dates, whatever the clock', () => {
    expect(daysBetween('2026-12-17', '2026-12-20')).toBe(3)
    expect(daysBetween('2027-03-27', '2027-03-29')).toBe(2)
    expect(daysBetween('2026-12-20', '2026-12-17')).toBe(-3)
  })

  it('tells an event to open, then to close', () => {
    expect(countdown(event, '2026-12-17', en)).toBe('3 days to go')
    expect(countdown(event, '2026-12-19', en)).toBe('Opens tomorrow')
    expect(countdown(event, '2026-12-20', en)).toBe('Ends in 7 days')
    expect(countdown(event, '2026-12-26', en)).toBe('Ends tomorrow')
    expect(countdown(event, '2026-12-27', en)).toBe('Ends today')
  })

  it('counts nothing down on a letter that is not an event', () => {
    expect(countdown({ kind: 'update', date: '2026-12-01' }, '2026-12-17', en)).toBeNull()
  })

  it('stamps each kind the server sends', () => {
    expect(Object.keys(SEALS).sort()).toEqual(Object.keys(en.mbxKinds).sort())
  })

  it('caps the envelope count at 9+', () => {
    expect(mailCount(3)).toBe('3')
    expect(mailCount(9)).toBe('9')
    expect(mailCount(12)).toBe('9+')
  })
})
