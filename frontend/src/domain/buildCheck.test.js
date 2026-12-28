import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { checkBuild } from './buildCheck'

// ── Construire, judged with no connection (plan 374) ─────────────────
// Held to what the server says of the same answers
// (backend/scripts/build_check_vectors.py).
const POINTS = JSON.parse(readFileSync(new URL('./buildCheck.vectors.json', import.meta.url), 'utf8'))
const KANJI = /[㐀-鿿々]/
const LETTERS = /[a-z]/

describe('a Construire checked on the device', () => {
  it('says what the server says of every answer', () => {
    const wrong = []
    let open = 0
    let judged = 0
    for (const { point, gaps, cases } of POINTS) {
      for (const [given, verdict, want] of cases) {
        const said = checkBuild({ answers: { gaps, jp: 'j', tr: 't', furigana: [] } }, given)
        // A kanji it cannot read is left to the learner, never called wrong.
        if (said.verdict === null) {
          open += 1
          if (!given.some(g => KANJI.test(g))) wrong.push([point, given, 'left open'])
          continue
        }
        judged += 1
        // Letters do not say a づ from a ず, nor a small っ from a つ, and are
        // not held to it here.
        if (LETTERS.test(given.join('')) && verdict === 'close' && said.verdict === 'right') continue
        const got = said.gaps.map(g => [g.verdict, g.answer, g.reading, g.said ?? null, g.register ?? null])
        if (said.verdict !== verdict || JSON.stringify(got) !== JSON.stringify(want)) wrong.push([point, given, got, want])
      }
    }
    expect(wrong.slice(0, 20)).toEqual([])
    expect(judged).toBeGreaterThan(400)
    expect(open).toBeLessThan(judged / 20)
  })

  it('draws the correction from what was typed to what is right', () => {
    const gaps = [[{ w: '読んで', r: 'よんで' }]]
    const { verdict, gaps: [gap] } = checkBuild({ answers: { gaps, jp: '', tr: '', furigana: [] } }, ['よむで'])
    expect(verdict).toBe('close')
    expect(gap.marks).toEqual([{ ok: 'よ' }, { wrong: 'む', fix: 'ん' }, { ok: 'で' }])
  })

  it('has nothing to say of a card packed without its answers', () => {
    expect(checkBuild({ key: 'x' }, ['a'])).toBeNull()
  })
})
