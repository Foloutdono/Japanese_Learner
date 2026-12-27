import { describe, it, expect, beforeAll } from 'vitest'
import { hear, follow, spanOf } from './melody'

// ── The learner's melody on the app's (plan 367) ─────────────────────
// A synthetic speaker: vowels made of harmonics under two formants, a
// height a sound. The app's clip is one voice at its pace, the learner
// another, lower, slower, in a noisy room. What is held is what the screen
// says: the same melody is close, another is not, whoever says it.

const FORMANTS = { a: [800, 1300], i: [300, 2300], u: [350, 1200], e: [500, 1900], o: [480, 850] }

function random(seed) {
  let s = seed
  return () => { s = (s * 16807) % 2147483647; return s / 2147483647 - 0.5 }
}

/** `heights` in semitones round `base` Hz, `pace` seconds a sound. A null
 *  height is a whispered sound. */
function say({ vowels, heights, base, pace, rate = 24000, noise = 0.0005, before = 0.3, after = 0.4, stretch = () => 1 }) {
  const lengths = vowels.map((_, i) => pace * stretch(i))
  const total = before + lengths.reduce((a, b) => a + b, 0) + after
  const x = new Float32Array(Math.round(total * rate))
  const hiss = random(7)
  for (let i = 0; i < x.length; i++) x[i] = hiss() * noise
  let phase = 0
  let at = before
  const vowel = []
  const end = []
  vowels.forEach((v, k) => {
    const n = Math.round(lengths[k] * rate)
    const start = Math.round(at * rate)
    vowel.push(at + lengths[k] * 0.12)
    end.push(at + lengths[k])
    for (let i = 0; i < n; i++) {
      const envelope = Math.min(1, i / (0.02 * rate), (n - i) / (0.02 * rate))
      if (heights[k] == null) { x[start + i] += hiss() * 0.06 * envelope; continue }
      // From this sound's height towards the next's, as a voice glides.
      const next = heights[k + 1] ?? heights[k]
      const f0 = base * 2 ** ((heights[k] + (next - heights[k]) * Math.max(0, i / n - 0.6)) / 12)
      phase += f0 / rate
      let sum = 0
      for (let h = 1; h * f0 < 3600; h++) {
        const f = h * f0
        const [a, b] = FORMANTS[v]
        const gain = 1 / (1 + ((f - a) / 110) ** 2) + 0.6 / (1 + ((f - b) / 160) ** 2) + 0.02
        sum += gain * Math.sin(2 * Math.PI * h * phase)
      }
      x[start + i] += sum * 0.18 * envelope
    }
    at += lengths[k]
  })
  return { x, rate, melody: { vowel, end, pitch: heights } }
}

const vowels = [...'aiuoeaioue']
const heights = [-3, 1, 3, 3, 2, -1, -4, -2, 1, -1]
const model = { vowels, heights, base: 230, pace: 0.15 }
let app
beforeAll(async () => {
  app = say(model)
  app.heard = await hear(app.x, app.rate)
})
const against = async (own, melody = app.melody) => {
  const { x, rate } = say({ vowels, base: 118, pace: 0.2, noise: 0.004, rate: 48000, ...own })
  return follow(melody, app.heard, await hear(x, rate))
}

describe('hear', () => {
  it('reads a pitch to a tenth of a semitone or so, and none where nobody speaks', async () => {
    const { x, rate } = say({ vowels: ['a', 'a', 'a'], heights: [0, 0, 0], base: 196, pace: 0.3 })
    const { f0 } = await hear(x, rate)
    const voiced = [...f0].filter(Boolean)
    expect(voiced.length).toBeGreaterThan(70)
    const middle = voiced.sort((a, b) => a - b)[voiced.length >> 1]
    expect(Math.abs(12 * Math.log2(middle / 196))).toBeLessThan(0.15)
    expect([...f0].slice(0, 20).every(v => v === 0)).toBe(true)
  })

  it('finds where the line is, a microphone warming up or not', async () => {
    const { x, rate } = say({ ...model, noise: 0.004, before: 0.8 })
    // The first fifth of a second a microphone gives is often dead silence.
    x.fill(0, 0, rate * 0.2)
    const { rms } = await hear(x, rate)
    const [from, to] = spanOf(rms)
    expect(from / 100).toBeGreaterThan(0.7)
    expect(from / 100).toBeLessThan(0.85)
    expect(to / 100).toBeGreaterThan(2.2)
    expect(to / 100).toBeLessThan(2.4)
  })

  it('is let go of by a sound too short to be one', async () => {
    expect(follow(app.melody, app.heard, await hear(new Float32Array(400), 48000))).toBeNull()
    expect(follow(app.melody, app.heard, await hear(new Float32Array(48000), 48000))).toBeNull()
  })
})

describe('follow', () => {
  it('is close for the same melody, in a lower voice and at another pace', async () => {
    const { match, me, sparse } = await against({ heights })
    expect(match).toBeGreaterThan(90)
    expect(sparse).toBe(false)
    expect(me).toHaveLength(heights.length)
    me.forEach((h, i) => { if (h != null) expect(Math.abs(h - heights[i]), `sound ${i}`).toBeLessThan(1.6) })
  })

  it('lays sound on sound, not second on second', async () => {
    // The learner lingers on the first half and hurries the second.
    const { match } = await against({ heights, stretch: i => (i < 5 ? 1.5 : 0.75) })
    expect(match).toBeGreaterThan(80)
  })

  it('is far for a flat one, and for one that goes the other way', async () => {
    expect((await against({ heights: heights.map(h => h * 0.05) })).match).toBeLessThan(25)
    expect((await against({ heights: heights.map(h => -h) })).match).toBeLessThan(15)
  })

  it('draws the place that was wrong, and there', async () => {
    const wrong = heights.map((h, i) => (i === 7 || i === 8 ? h - 5 : h))
    const { me, match } = await against({ heights: wrong })
    const off = me.map((h, i) => (h == null ? 0 : Math.abs(h - heights[i])))
    expect([7, 8]).toContain(off.indexOf(Math.max(...off)))
    expect(match).toBeLessThan((await against({ heights })).match)
  })

  it('leaves a whispered sound without a height', async () => {
    const quiet = heights.map((h, i) => (i === 4 ? null : h))
    const { me, match } = await against({ heights: quiet })
    expect(me[4]).toBeNull()
    expect(match).toBeGreaterThan(80)
  })

  it('takes the silence a browser leaves before the clip into account', async () => {
    // Twice what Chromium leaves, so the two readings part.
    const late = 0.1
    const x = new Float32Array(app.x.length + Math.round(late * app.rate))
    x.set(app.x, Math.round(late * app.rate))
    const clip = await hear(x, app.rate)
    const own = say({ vowels, heights, base: 118, pace: 0.2, noise: 0.004 })
    const take = await hear(own.x, own.rate)
    expect(follow(app.melody, clip, take, late).match).toBeGreaterThan(90)
    expect(follow(app.melody, clip, take, late).match).toBeGreaterThan(follow(app.melody, clip, take).match)
  })
})
