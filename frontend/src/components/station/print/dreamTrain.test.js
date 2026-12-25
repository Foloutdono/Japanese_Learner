import { describe, it, expect } from 'vitest'
import { NOSE, SHEET, WINDOWS, insideAt, laidAt, meltRun, noseRun, pose, run } from './dreamTrain'
import { LAKE } from './dreamLake'

// ── 夢の湖 — the train's own geometry (plan 360) ──────────────────
// What stands behind its glass is slid there as the eye goes by, and its
// nose is one of thirty pictures: a slip in either is a train whose people
// swim, or whose face jumps.

const HALF = 1.58, UP = 0.3
const numbers = s => [...s.matchAll(/-?\d+(?:\.\d+)?(?=[),%]|$)/g)].map(m => Number(m[0]))

describe('Dream lake\'s train', () => {
  it.each([['near', -1], ['far', 1]])('slides what is %s in it to where the eye sees it on the glass', (depth, x) => {
    for (const s of [120, 60, 16, 0, -12]) {
      const p = pose(s), c = Math.cos(p.turn), i = Math.sin(p.turn)
      const eye = [-(p.x * c + p.y * i), p.x * i - p.y * c]
      // A point on that plane, and where the way to it goes through the side.
      const y = 6, z = 1.4, t = (-HALF - eye[0]) / (x - eye[0])
      const seen = [WINDOWS.side.y - (eye[1] + (y - eye[1]) * t), WINDOWS.side.z - (UP + (z - UP) * t)]
      const [dx, dy, f] = numbers(insideAt(s, depth, 'side', { x: 1, y: 1 }))
      const laid = depth === 'near' ? 0.85 : 0.6
      expect(dx + (16.4 - y) * laid * f, `${s} along`).toBeCloseTo(seen[0], 2)
      expect(dy + (2.13 - z) * laid * f, `${s} up`).toBeCloseTo(seen[1], 2)
    }
  })

  const at = (frames, share, key) => {
    const i = frames.findLastIndex(f => f.offset <= share)
    const a = frames[i], b = frames[i + 1] ?? a
    const t = b.offset > a.offset ? (share - a.offset) / (b.offset - a.offset) : 0
    return key === 'opacity' ? a.opacity + (b.opacity - a.opacity) * t : t > 0.5 ? b[key] : a[key]
  }
  const picture = (transform, hand) => {
    const [x, y] = numbers(transform)
    return 2 * Math.round(-x / 100 * SHEET.across + -y / 100 * SHEET.down * SHEET.across) + hand
  }

  it.each([['a phone', { from: 84, to: -15 }], ['the desk', { from: 154, to: -22 }]])('melts each picture of its nose into the next, on %s', (_, trip) => {
    const round = run({ ...trip, cars: 7, rest: 11 }, () => ({}))
    const [under, over] = [0, 1].map(hand => noseRun(round, hand))
    let was = null
    for (let s = Math.min(trip.from, NOSE[0]) - 0.01; s > NOSE[NOSE.length - 1]; s -= 0.05) {
      const share = round.share(s)
      const i = NOSE.findLastIndex(v => v >= s)
      const near = picture(at(under.turns, share, 'transform'), 0), veil = picture(at(over.turns, share, 'transform'), 1), much = at(over.fades, share, 'opacity')
      // The two seen are the two it stands between.
      if (much > 0.05) expect(Math.abs(veil - i - 0.5), `over, ${s}`).toBeLessThan(1)
      if (much < 0.95) expect(Math.abs(near - i - 0.5), `under, ${s}`).toBeLessThan(1)
      // And the one under changes while it is covered.
      if (was !== null && was !== near) expect(much, String(s)).toBeGreaterThan(0.9)
      was = near
    }
  })

  // A texture seen much smaller than it is laid out glitters as it goes: the
  // compositor picks pixels of it.
  it.each(['phone', 'desk'])('has a car whole at every place on the line, and near the size it is seen: %s', device => {
    const { line } = LAKE[device], round = run(line, () => ({}))
    const runs = line.laid.map((_, i) => meltRun(round, line.laid, i, line))
    for (const frames of runs) expect(frames.every((f, i) => !i || f.offset >= frames[i - 1].offset)).toBe(true)
    const along = (s, y) => { const p = pose(s), c = Math.cos(p.turn), i = Math.sin(p.turn); return (p.x - HALF * c - y * i) / (p.y - HALF * i + y * c) * line.depth }
    for (let s = line.from - 0.5; s > line.to + 0.5; s -= 0.25) {
      const seen = runs.map(frames => at(frames, round.share(s), 'opacity'))
      expect(Math.max(...seen), String(s)).toBeGreaterThan(0.999)
      expect(seen[laidAt(line.laid, s)], String(s)).toBeGreaterThan(0.999)
      if (pose(s).y > 8) line.laid.forEach((l, i) => { if (seen[i] > 0) expect(l.x / (Math.abs(along(s, 0) - along(s, 16.4)) / 16.4), `${i} at ${s}`).toBeLessThan(3) })
    }
  })

  it('has every frame in order, as an animation wants them', () => {
    for (const trip of [{ from: 84, to: -15 }, { from: 154, to: -22 }]) for (const hand of [0, 1]) {
      const { turns, fades } = noseRun(run({ ...trip, cars: 7, rest: 11 }, () => ({})), hand)
      for (const frames of [turns, fades]) {
        expect(frames[0].offset).toBe(0)
        expect(frames[frames.length - 1].offset).toBe(1)
        expect(frames.every((f, i) => !i || f.offset >= frames[i - 1].offset)).toBe(true)
      }
    }
  })
})
