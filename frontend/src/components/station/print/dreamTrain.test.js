import { describe, it, expect } from 'vitest'
import { NOSE, WINDOWS, carAt, insideAt, laidAt, meltRun, noseCell, noseOn, noseRun, pose, run, stretch } from './dreamTrain'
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
  // Put aside: moved so far off that the browser keeps nothing of it.
  const aside = (frames, share) => Number(at(frames, share, 'transform').match(/^translateX\(calc\(var\(--lake-u\) \* (-?\d+)\)\)/)[1]) < -9000

  it.each([['a phone', { from: 84, to: -15 }], ['the desk', { from: 154, to: -22 }]])('melts each picture of its nose into the next, on %s', (_, trip) => {
    const round = run({ ...trip, cars: 7, rest: 11 }, () => ({}))
    const cells = NOSE.map((_v, i) => noseRun(round, i))
    for (let s = Math.min(trip.from, NOSE[0]) - 0.01; s > trip.to + 0.01; s -= 0.05) {
      const share = round.share(s)
      const seen = cells.flatMap((frames, i) => (at(frames, share, 'opacity') > 0.001 ? [i] : []))
      // The two seen are the two it stands between, the one under whole.
      const under = Math.max(0, NOSE.findLastIndex(v => v > s))
      expect(seen.every(i => i === under || i === under + 1), `${seen} at ${s}`).toBe(true)
      expect(at(cells[under], share, 'opacity'), String(s)).toBeGreaterThan(0.98)
      // Each was there before it is seen, and most are away.
      for (const i of seen) expect(aside(cells[i], share), `${i} at ${s}`).toBe(false)
      expect(cells.filter(frames => !aside(frames, share)).length, String(s)).toBeLessThan(14)
    }
  })

  it('deals its pictures from the two sheets, and each stretch those it shows', () => {
    expect(noseCell(0)).toEqual({ hand: 0, style: { backgroundSize: '500% 300%', backgroundPosition: '0% 0%' } })
    expect(noseCell(13)).toEqual({ hand: 1, style: { backgroundSize: '500% 300%', backgroundPosition: '25% 50%' } })
    expect(noseCell(29).style.backgroundPosition).toBe('100% 100%')
    const { line } = LAKE.phone
    const on = line.nose.map((_, i) => noseOn(stretch(line.nose, i, line)))
    expect(new Set(on.flat()).size).toBe(NOSE.length)
    expect(on[0].length).toBeLessThan(9)
  })

  // Hidden by its opacity alone, an animated picture keeps its texture: a phone
  // held every laying of every car, and dropped the sky as the train came
  // (2026-12-26). And one brought back as it is seen is not drawn yet.
  it.each(['phone', 'desk'])('puts a laying aside when it is not seen, and has it back a second before: %s', device => {
    const { line } = LAKE[device], round = run(line, () => ({})), eye = { k: line.k, depth: line.depth }
    const metre = round.share(line.from - 1)
    line.laid.forEach((l, i) => {
      const { frames } = run(line, s => ({ transform: carAt(s, 'coach', { ...eye, l }) }), { on: stretch(line.laid, i, line), aside: true })
      expect(frames[0].offset).toBe(0)
      expect(frames[frames.length - 1].offset).toBe(1)
      expect(frames.every((f, j) => !j || f.offset > frames[j - 1].offset)).toBe(true)
      const melt = meltRun(round, line.laid, i, line)
      let there = 0, steps = 0
      for (let share = 0; share < 1; share += metre / 4, steps++) {
        if (!aside(frames, share)) there++
        if (at(melt, share, 'opacity') > 0.001 && share < round.share(line.to)) {
          expect(aside(frames, share), `${i} seen at ${share}`).toBe(false)
          if (share > 7 * metre) expect(aside(frames, share - 6.5 * metre), `${i} ready at ${share}`).toBe(false)
        }
      }
      expect(there / steps, `laying ${i}`).toBeLessThan(0.45)
      expect(aside(frames, 0.999)).toBe(true)
    })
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
    for (const trip of [{ from: 84, to: -15 }, { from: 154, to: -22 }]) for (const i of NOSE.keys()) {
      const frames = noseRun(run({ ...trip, cars: 7, rest: 11 }, () => ({})), i)
      expect(frames[0].offset).toBe(0)
      expect(frames[frames.length - 1].offset).toBe(1)
      expect(frames.every((f, j) => !j || f.offset >= frames[j - 1].offset)).toBe(true)
    }
  })
})
