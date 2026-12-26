import { describe, it, expect } from 'vitest'
import { outputStage } from './mixer'
import { MAX_VOLUME } from './settings'

// ── Nothing leaves louder than the device can play ──────────────────
// The sliders go to 200% and the output stage is what keeps that from
// clipping. A limiter alone did not: a loud voice left it over full
// scale at 100% already, and the device cut it flat. Rendered here with
// the browser's own compressor, which is the thing that was trusted.

const RATE = 48000
const SECONDS = 1

// Bursts of a voice-like tone, each hitting at once: what gets past a
// limiter is the start of a sound, before it has turned down.
function bursts(peak) {
  const d = new Float32Array(RATE * SECONDS)
  for (let i = 0; i < d.length; i++) {
    const t = (i % 9600) / RATE
    const w = 2 * Math.PI * 220 * t
    d[i] = Math.exp(-t * 14) * (0.6 * Math.sin(w) + 0.3 * Math.sin(3 * w) + 0.25 * Math.sin(8 * w))
  }
  const top = d.reduce((m, v) => Math.max(m, Math.abs(v)), 0)
  return d.map(v => v * peak / top)
}

// The browser's compressor starts closed and opens over its first tenth
// of a second, which would hide the first burst: the sound comes after.
const LEAD = 0.4

async function through(samples) {
  const ctx = new OfflineAudioContext(1, samples.length + LEAD * RATE + 960, RATE)
  const buffer = ctx.createBuffer(1, samples.length, RATE)
  buffer.copyToChannel(samples, 0)
  const source = ctx.createBufferSource()
  source.buffer = buffer
  source.connect(outputStage(ctx))
  source.start(LEAD)
  return (await ctx.startRendering()).getChannelData(0).slice(LEAD * RATE)
}

const peakOf = d => d.reduce((m, v) => Math.max(m, Math.abs(v)), 0)
const rmsOf = d => Math.sqrt(d.reduce((s, v) => s + v * v, 0) / (RATE * SECONDS))

describe('the output stage', () => {
  // The voice's trim (1.1) on a clip near full scale, as the loudest are.
  it.each([
    ['60%', 0.6],
    ['100%', 1],
    ['the voice at 200%', MAX_VOLUME],
    ['the voice and the master at 200%', MAX_VOLUME ** 2],
  ])('stays under full scale at %s', async (_, volume) => {
    expect(peakOf(await through(bursts(1.1 * volume)))).toBeLessThan(1)
  })

  it('lifts a quiet sound by its makeup and changes nothing else', async () => {
    const quiet = bursts(0.1)
    const out = await through(quiet)
    expect(rmsOf(out) / rmsOf(quiet)).toBeCloseTo(3.2, 1)
    // The same shape: compared past the limiter's own delay.
    let best = Infinity
    for (let lag = 0; lag < 960; lag++) {
      let err = 0
      for (let i = 0; i < 9600; i++) err += (out[i + lag] / 3.2 - quiet[i]) ** 2
      best = Math.min(best, err)
    }
    expect(Math.sqrt(best / 9600) / rmsOf(quiet)).toBeLessThan(0.01)
  })

  it('is still louder at 200% than at 100%', async () => {
    // An ordinary clip's level: a loud one is at the ceiling already.
    const at = async v => rmsOf(await through(bursts(0.25 * v)))
    expect(await at(2)).toBeGreaterThan(await at(1) * 1.2)
  })
})
