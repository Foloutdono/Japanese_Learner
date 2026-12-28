// ── 節 — a learner's melody, beside the app's (plan 372) ─────────────
// Shadowing draws the learner's voice over Tsuji's, sound by sound. This
// is everything that listens for it: a recording and the app's own clip of
// the line go in as samples, and a height per sound comes out, with how
// closely the two followed each other. Plain arithmetic on the learner's
// device: no model, no network, no sound sent anywhere (CLAUDE.md, "A
// learner's voice stays on their device").
//
//   hear(samples, rate)            what a sound is made of, every 10 ms:
//                                  its pitch, its loudness, its colour
//   follow(melody, model, take)    the learner's heights on the model's
//                                  sounds, and the match
//
// ── How ──
// 1. The pitch of both, by autocorrelation, the best path through its
//    candidates (Viterbi), so an octave is not jumped at a weak frame.
// 2. The learner said the same line at their own pace, so the two are
//    laid on each other by their colour (MFCC) and not by the clock:
//    dynamic time warping, a frame of the model's to a frame of theirs.
// 3. The app knows when each sound of its clip is said and how high
//    (backend/study/melody.py). Carried over by 2, each sound's place in
//    the learner's voice is known, and their pitch there is read by 1.
// Both are taken round their own middle: a low voice is not a wrong one.
//
// What it cannot do, so the screens never say it does: tell whether the
// right words were said, or judge a っ or a long vowel. A match is of the
// melody alone.

const RATE = 8000       // Hz: the pitch and the vowels are all under 4 kHz
const HOP = 80          // samples: a frame every 10 ms
const FRAME = HOP / RATE
const WINDOW = 320      // 40 ms, three periods of a low voice

const LOWEST = 70       // Hz
const HIGHEST = 420

// The work is a third of a second on a slow phone, and the ring is being
// drawn meanwhile: it is done in slices, the page let go between them.
const SLICE_MS = 8
function breather() {
  let since = performance.now()
  return async () => {
    if (performance.now() - since < SLICE_MS) return
    await new Promise(resolve => setTimeout(resolve, 0))
    since = performance.now()
  }
}

/** Down to RATE, through a windowed sinc. */
function resample(x, from) {
  if (from === RATE) return Float32Array.from(x)
  const ratio = from / RATE
  const reach = Math.ceil(16 * ratio)
  const cutoff = 0.46 / ratio
  // The filter at 64 places between two samples, worked out once.
  const PHASES = 64
  const taps = Array.from({ length: PHASES }, (_, phase) => {
    const tap = new Float32Array(2 * reach + 1)
    let sum = 0
    for (let k = -reach; k <= reach; k++) {
      const d = k - phase / PHASES
      const sinc = d === 0 ? 2 * cutoff : Math.sin(2 * Math.PI * cutoff * d) / (Math.PI * d)
      const v = Math.abs(d) <= reach ? sinc * (0.5 + 0.5 * Math.cos((Math.PI * d) / (reach + 1))) : 0
      tap[k + reach] = v
      sum += v
    }
    return tap.map(v => v / sum)
  })
  const out = new Float32Array(Math.floor(x.length / ratio))
  for (let i = 0; i < out.length; i++) {
    const at = i * ratio
    const base = Math.floor(at)
    const tap = taps[Math.floor((at - base) * PHASES)]
    let sum = 0
    for (let k = Math.max(-reach, -base); k <= reach && base + k < x.length; k++) sum += x[base + k] * tap[k + reach]
    out[i] = sum
  }
  return out
}

/** In place, radix 2. */
function fft(re, im) {
  const n = re.length
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1
    for (; j & bit; bit >>= 1) j ^= bit
    j ^= bit
    if (i < j) {
      [re[i], re[j]] = [re[j], re[i]];
      [im[i], im[j]] = [im[j], im[i]]
    }
  }
  for (let size = 2; size <= n; size <<= 1) {
    const half = size / 2
    const wr = Math.cos((-2 * Math.PI) / size)
    const wi = Math.sin((-2 * Math.PI) / size)
    for (let i = 0; i < n; i += size) {
      let cr = 1
      let ci = 0
      for (let u = i, v = i + half; u < i + half; u++, v++) {
        const xr = re[v] * cr - im[v] * ci
        const xi = re[v] * ci + im[v] * cr
        re[v] = re[u] - xr
        im[v] = im[u] - xi
        re[u] += xr
        im[u] += xi;
        [cr, ci] = [cr * wr - ci * wi, cr * wi + ci * wr]
      }
    }
  }
}

/** A frame's pitches worth considering, by normalised autocorrelation:
 *  [{ f0, cost }], f0 0 for "no voice". */
const SILENT = 0.42
function candidates(x, at) {
  const N = 1024
  const shortest = Math.floor(RATE / HIGHEST)
  const longest = Math.ceil(RATE / LOWEST)
  const out = [{ f0: 0, cost: SILENT }]
  const span = WINDOW + longest
  let mean = 0
  for (let i = 0; i < span; i++) mean += x[at + i] / span

  // The first WINDOW against the whole span, by FFT: two real signals in
  // one transform, the first in its real part, the second in the other.
  const re = new Float64Array(N)
  const im = new Float64Array(N)
  for (let i = 0; i < span; i++) re[i] = x[at + i] - mean
  for (let i = 0; i < WINDOW; i++) im[i] = x[at + i] - mean
  fft(re, im)
  const cr = new Float64Array(N)
  const ci = new Float64Array(N)
  for (let k = 0; k < N; k++) {
    const m = (N - k) % N
    const ar = (re[k] + re[m]) / 2
    const ai = (im[k] - im[m]) / 2
    const br = (im[k] + im[m]) / 2
    const bi = (re[m] - re[k]) / 2
    cr[k] = ar * br + ai * bi
    ci[k] = -(ai * br - ar * bi)
  }
  fft(cr, ci)

  const energy = new Float64Array(longest + 2)
  for (let i = 0; i < WINDOW; i++) energy[0] += (x[at + i] - mean) ** 2
  for (let lag = 1; lag < energy.length; lag++) {
    energy[lag] = energy[lag - 1] + (x[at + lag + WINDOW - 1] - mean) ** 2 - (x[at + lag - 1] - mean) ** 2
  }
  const likeness = lag => cr[lag] / N / Math.sqrt(energy[0] * energy[lag] + 1e-9)

  const peaks = []
  for (let lag = shortest; lag <= longest; lag++) {
    const before = likeness(lag - 1)
    const here = likeness(lag)
    const after = likeness(lag + 1)
    if (here <= 0.35 || here < before || here <= after) continue
    const aside = (0.5 * (before - after)) / (before - 2 * here + after)
    peaks.push({ f0: RATE / (lag + aside), v: here - 0.25 * (before - after) * aside })
  }
  peaks.sort((a, b) => b.v - a.v)
  // A shorter period wins a tie: every multiple of one is a period too.
  for (const { f0, v } of peaks.slice(0, 5)) out.push({ f0, cost: 1 - v + 0.02 * Math.log2(HIGHEST / f0) })
  return out
}

const LEAP = 0.9        // an octave between two frames
const TURN = 0.12       // a voice beginning or ending

/** The pitch, every frame, 0 where there is no voice; and the loudness. */
async function pitchOf(x, breathe) {
  const count = Math.max(0, Math.floor((x.length - WINDOW - Math.ceil(RATE / LOWEST) - 2) / HOP))
  const rms = new Float32Array(count)
  let peak = 0
  for (let f = 0; f < count; f++) {
    let sum = 0
    for (let i = 0; i < WINDOW; i++) sum += x[f * HOP + i] ** 2
    rms[f] = Math.sqrt(sum / WINDOW)
    peak = Math.max(peak, rms[f])
  }
  const f0 = new Float32Array(count)
  if (!count) return { f0, rms }
  const floor = [...rms].sort((a, b) => a - b)[Math.floor(count / 10)]
  const gate = Math.max(floor * 1.8, peak * 0.04)

  const frames = []
  const back = []
  let costs = null
  for (let f = 0; f < count; f++) {
    await breathe()
    const here = rms[f] > gate ? candidates(x, f * HOP) : [{ f0: 0, cost: SILENT }]
    const from = new Array(here.length).fill(0)
    costs = here.map((c, i) => {
      if (!costs) return c.cost
      let best = Infinity
      frames[f - 1].forEach((p, j) => {
        const step = p.f0 && c.f0 ? LEAP * Math.abs(Math.log2(c.f0 / p.f0)) : p.f0 || c.f0 ? TURN : 0
        if (costs[j] + step < best) {
          best = costs[j] + step
          from[i] = j
        }
      })
      return best + c.cost
    })
    frames.push(here)
    back.push(from)
  }
  for (let f = count - 1, i = costs.indexOf(Math.min(...costs)); f >= 0; f--) {
    f0[f] = frames[f][i].f0
    i = back[f][i]
  }
  return { f0, rms }
}

const COLOURS = 12
/** The colour of a sound, every frame: twelve cepstral coefficients. */
async function coloursOf(x, breathe) {
  const N = 256
  const BANDS = 22
  const mel = f => 2595 * Math.log10(1 + f / 700)
  const hertz = m => 700 * (10 ** (m / 2595) - 1)
  const low = mel(120)
  const high = mel(3800)
  const edges = Array.from({ length: BANDS + 2 }, (_, i) => (hertz(low + ((high - low) * i) / (BANDS + 1)) * N) / RATE)
  const window = Float64Array.from({ length: N }, (_, i) => 0.54 - 0.46 * Math.cos((2 * Math.PI * i) / (N - 1)))
  const cosines = Array.from({ length: COLOURS }, (_, c) => (
    Float64Array.from({ length: BANDS }, (_, b) => Math.cos((Math.PI * c * (b + 0.5)) / BANDS))
  ))
  const out = []
  const count = Math.floor((x.length - N) / HOP)
  for (let f = 0; f < count; f++) {
    await breathe()
    const re = new Float64Array(N)
    const im = new Float64Array(N)
    for (let i = 0; i < N; i++) {
      const at = f * HOP + i
      re[i] = (x[at] - 0.95 * (at ? x[at - 1] : 0)) * window[i]
    }
    fft(re, im)
    const energies = new Float64Array(BANDS)
    for (let b = 0; b < BANDS; b++) {
      let sum = 1e-7
      for (let k = Math.ceil(edges[b]); k < edges[b + 2]; k++) {
        const weight = k < edges[b + 1]
          ? (k - edges[b]) / (edges[b + 1] - edges[b])
          : (edges[b + 2] - k) / (edges[b + 2] - edges[b + 1])
        sum += weight * (re[k] ** 2 + im[k] ** 2)
      }
      energies[b] = Math.log(sum)
    }
    out.push(cosines.map(row => row.reduce((sum, v, b) => sum + v * energies[b], 0)))
  }
  return out
}

const middle = list => [...list].sort((a, b) => a - b)[list.length >> 1]

/**
 * Where the line is in the take, as [first frame, one past the last].
 * The room is read beside the voice and not over the whole take: a
 * microphone warming up gives a stretch quieter than the room, and a level
 * set by it hears the room as speech. Then the stretches over that level,
 * a short gap bridged, kept only where a voice is really in them.
 */
export function spanOf(rms) {
  const count = rms.length
  const sorted = [...rms].sort((a, b) => a - b)
  const quietest = sorted[Math.floor(count * 0.1)]
  const peak = sorted[Math.floor(count * 0.98)]
  const loud = peak * 0.25
  let first = 0
  let last = count - 1
  while (first < count && !(rms[first] > loud)) first++
  while (last > first && !(rms[last] > loud)) last--
  const beside = list => (list.length < 8 ? 0 : middle(list))
  const room = Math.max(
    quietest,
    beside(rms.slice(Math.max(0, first - 50), Math.max(0, first - 12))),
    beside(rms.slice(last + 12, last + 50)),
  )
  const line = Math.max(room * 2.2, room + (peak - room) * 0.08)
  const soft = Math.max(room * 1.7, room + (peak - room) * 0.08)

  const stretches = []
  let current = null
  rms.forEach((level, i) => {
    if (!(level > line)) return
    if (current && i - current.last <= 30) current.last = i
    else stretches.push(current = { first: i, last: i, loud: 0 })
    if (level > loud) current.loud++
  })
  const kept = stretches.filter(s => s.loud >= 3)
  if (!kept.length) return [0, count]
  let from = kept[0].first
  let to = kept[kept.length - 1].last
  for (let k = 0; k < 20 && rms[from - 1] > soft; k++) from--
  for (let k = 0; k < 20 && rms[to + 1] > soft; k++) to++
  return [from, to + 1]
}

/** What a sound is made of. `samples` at `rate`, one channel. */
export async function hear(samples, rate) {
  const breathe = breather()
  const x = resample(samples, rate)
  await breathe()
  const { f0, rms } = await pitchOf(x, breathe)
  return { f0, rms, colours: await coloursOf(x, breathe), span: spanOf(rms) }
}

/** Colours over the line alone, each taken round its mean and its spread:
 *  another voice, another microphone and another room move both. */
function levelled({ colours, span: [from, to] }) {
  const rows = colours.slice(from, to)
  if (!rows.length) return rows
  const mean = new Float64Array(COLOURS)
  const spread = new Float64Array(COLOURS)
  for (const row of rows) row.forEach((v, c) => { mean[c] += v / rows.length })
  for (const row of rows) row.forEach((v, c) => { spread[c] += (v - mean[c]) ** 2 / rows.length })
  return rows.map(row => row.map((v, c) => (v - mean[c]) / Math.sqrt(spread[c] + 1e-6)))
}

/** For each frame of the model's line, the learner's frame saying the same:
 *  an array over the model's frames, one longer; null where either is too
 *  short to be a line. */
function layOn(model, take) {
  const A = levelled(model)
  const B = levelled(take)
  const n = A.length
  const m = B.length
  if (n < 10 || m < 10) return null
  const slope = m / n
  const reach = Math.max(40, 0.3 * m)
  // A frame of one said over several of the other's costs a little more
  // than a step of both.
  const STRETCH = 1.15
  const cost = Array.from({ length: n }, () => new Float64Array(m).fill(Infinity))
  const came = Array.from({ length: n }, () => new Uint8Array(m))
  for (let i = 0; i < n; i++) {
    const end = Math.min(m, i * slope + reach)
    for (let j = Math.max(0, Math.floor(i * slope - reach)); j < end; j++) {
      let d = 0
      for (let c = 0; c < COLOURS; c++) d += (A[i][c] - B[j][c]) ** 2 * (c === 0 ? 1.5 : 1)
      d = Math.sqrt(d)
      if (!i && !j) { cost[i][j] = d; continue }
      const both = i && j ? cost[i - 1][j - 1] + d : Infinity
      const model1 = i ? cost[i - 1][j] + d * STRETCH : Infinity
      const take1 = j ? cost[i][j - 1] + d * STRETCH : Infinity
      const best = Math.min(both, model1, take1)
      cost[i][j] = best
      came[i][j] = best === both ? 0 : best === model1 ? 1 : 2
    }
  }
  const [from, to] = model.span
  const at = new Float32Array(to + 1).fill(NaN)
  for (let i = n - 1, j = m - 1; i >= 0 && j >= 0;) {
    // Walked from the end, so the last one written is the earliest frame.
    at[from + i] = take.span[0] + j
    if (!i && !j) break
    const step = came[i][j]
    if (step !== 2) i--
    if (step !== 1) j--
  }
  at[to] = take.span[1]
  return at
}

const semitones = f0 => 12 * Math.log2(f0)
// Half a pitch window: a frame's pitch is its middle's.
const HALF = 0.02

/** The pitch held between two instants, in semitones, or null. */
function heldBetween(f0, from, to) {
  const heard = []
  const end = Math.min(f0.length - 1, (to - HALF) / FRAME)
  for (let f = Math.max(0, Math.round((from - HALF) / FRAME)); f <= end; f++) if (f0[f] > 0) heard.push(f0[f])
  return heard.length >= 2 ? semitones(middle(heard)) : null
}

// A sound further than this from the learner's middle one is a slip of the
// measure (an octave, a creak), not a voice.
const FARTHEST = 9
const CLOSER = 0.7

/**
 * The learner's melody on the model's sounds.
 *
 *   melody   { vowel, end, pitch } per sound, seconds and semitones (null
 *            for a whispered one): the line's own, from the server
 *   model    hear() of the app's clip of it
 *   take     hear() of the learner's recording
 *   late     how long the clip's file is silent before its own first
 *            instant, in seconds (./clipLead.js)
 *
 * → { me, match, sparse }: a height per sound on the melody's own scale
 *   (null where there was none to read), 0 to 100, and whether so many
 *   sounds were missing that the figure says little. Null where no line was
 *   heard at all.
 */
export function follow(melody, model, take, late = 0) {
  const at = layOn(model, take)
  if (!at) return null
  const [from, to] = model.span
  // The colours' frame is 32 ms long, and its instant its middle.
  const there = t => {
    const f = Math.max(from, Math.min(to, Math.round((t + late - 0.016) / FRAME)))
    return at[f] * FRAME + 0.016
  }
  const heard = melody.vowel.map((vowel, i) => {
    const start = there(vowel)
    const end = there(melody.end[i])
    const edge = (end - start) * 0.15
    return heldBetween(take.f0, start + edge, end - edge)
  })
  const voiced = heard.filter(v => v != null)
  if (voiced.length < 3) return null
  const centre = middle(voiced)
  const own = heard.map(v => (v == null || Math.abs(v - centre) > FARTHEST ? null : v))

  // The two taken round their own means, over the sounds both have, and
  // compared by what they share of all they do: a line said flat shares
  // nothing, and one said with the right shape but half as high shares some.
  const both = own.map((v, i) => [melody.pitch[i], v]).filter(([a, b]) => a != null && b != null)
  if (both.length < 3) return null
  const meanOf = k => both.reduce((sum, pair) => sum + pair[k], 0) / both.length
  const [ref, mine] = [meanOf(0), meanOf(1)]
  let shared = 0
  let all = 0
  for (const [a, b] of both) {
    shared += 2 * (a - ref) * (b - mine)
    all += (a - ref) ** 2 + (b - mine) ** 2
  }
  return {
    me: own.map(v => (v == null ? null : v - mine + ref)),
    match: Math.max(0, Math.round((100 * shared) / all)),
    sparse: both.length < CLOSER * melody.pitch.filter(p => p != null).length,
  }
}
