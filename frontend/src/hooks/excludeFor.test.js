import { describe, expect, it } from 'vitest'
import { EXCLUDE_IDS_MAX, EXCLUDE_MAX, excludeFor } from './useCardSession'

// plan 211: a refill's `exclude` stays under the server's bound however
// long the run, keeping the cards in hand first, then the latest answers.
describe('excludeFor', () => {
  it('names the held cards, then the answers newest first, once each', () => {
    expect(excludeFor(['a', 'b'], ['c', 'a', 'd'])).toEqual(['a', 'b', 'd', 'c'])
  })

  it('stops at the entry bound, dropping the oldest answers', () => {
    const recent = Array.from({ length: 500 }, (_, i) => `vocab_N5_${i}|vocab.flashcard.f2b`)
    const out = excludeFor(['held|m'], recent)
    expect(out).toHaveLength(EXCLUDE_IDS_MAX)
    expect(out[0]).toBe('held|m')
    expect(out[1]).toBe(recent[499])
    expect(out).not.toContain(recent[0])
  })

  it('stops at the character bound, whatever the ids', () => {
    const long = Array.from({ length: 150 }, (_, i) => `${i}`.padEnd(150, 'x'))
    expect(excludeFor(long, []).join(',').length).toBeLessThanOrEqual(EXCLUDE_MAX)
  })
})
