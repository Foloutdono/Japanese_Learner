// ── 離線 — the scheduler, on the device (plan 369) ───────────────────
// With no connection a card missed must come back in minutes and a card
// known must leave the day, so the device schedules an answer itself, by
// the server's own rules: srs/scheduler.py, the grammar ladder's walk
// (srs/ladder.py) and what SRSEngine.review does with a card the app
// only assumed known. The server schedules the same answer again when it
// lands, and its word replaces this one; the two agree because
// schedule.vectors.json, written from the server's code, is what
// schedule.test.js holds this file to. A rule changed there is changed
// here in the same commit.
//
// A state is the server's row, in the order routes/offline.py sends it.

export const LADDER_MODE = 'grammar.ladder'

const MIN_DIFFICULTY = 1.5
const MAX_DIFFICULTY = 3.5
const MINUTE = 60
const HOUR = 60 * MINUTE
const DAY = 24 * HOUR
const STEPS = [90, 10 * MINUTE, HOUR, DAY]
const PASS = { 5: [1.15, -0.10], 4: [1.05, -0.05], 3: [1.0, 0.05] }
const FAIL = {
  2: { relearn: 1, lost: 1, stability: 0.85, difficulty: 0.10 },
  1: { relearn: 0, lost: STEPS.length, stability: 0.70, difficulty: 0.15 },
  0: { relearn: 0, lost: STEPS.length, stability: 0.50, difficulty: 0.20 },
}
const GRADUATING_DAYS = 2
const BLACKOUT_WAIT = 30
const SETTLING_FLOOR = 0.6
const SETTLING_PER = 10
const MAX_GROWTH = 4
const MAX_INTERVAL_DAYS = 36500
const MASTERED_DAYS = 21
const PASS_QUALITY = 3

// Python's round(): a half goes to the even neighbour.
function round(x) {
  const down = Math.floor(x)
  const rest = x - down
  if (rest !== 0.5) return Math.round(x)
  return down % 2 === 0 ? down : down + 1
}

/** The row of a card never met. */
export const NEW_ROW = Object.freeze([2.5, 0, 0, 0, 0, 0, 1, 0, 0, -1])

const read = ([difficulty, stability, interval, repetitions, lapses, step, learning, total, correct, last]) => (
  { difficulty, stability, interval, repetitions, lapses, step, learning: Boolean(learning), total, correct, last })
const write = c => [c.difficulty, c.stability, c.interval, c.repetitions, c.lapses, c.step, c.learning ? 1 : 0, c.total, c.correct, c.last]

function learningWait(step, quality) {
  if (quality === 0) return BLACKOUT_WAIT
  return quality === 3 && step > 0 ? (STEPS[step - 1] + STEPS[step]) / 2 : STEPS[step]
}

function grow(c, quality) {
  const [bonus, delta] = PASS[quality]
  const difficulty = Math.min(MAX_DIFFICULTY, Math.max(MIN_DIFFICULTY, c.difficulty + delta))
  const settling = Math.min(1, SETTLING_FLOOR + c.stability / SETTLING_PER)
  const ease = MIN_DIFFICULTY + MAX_DIFFICULTY - difficulty
  const growth = Math.min(MAX_GROWTH, Math.max(1, ease * bonus * settling))
  return [Math.min(MAX_INTERVAL_DAYS, Math.max(1, round(Math.max(1, c.interval) * growth))), difficulty]
}

// Each returns the seconds until the card is due again, `c` moved in place.
function learn(c, quality) {
  if (quality < 3) {
    c.step = Math.max(0, c.step - FAIL[quality].lost)
    c.lapses += 1
    return learningWait(c.step, quality)
  }
  c.step += quality === 5 ? 2 : 1
  if (c.step < STEPS.length) return learningWait(c.step, quality)
  c.learning = false
  c.interval = GRADUATING_DAYS + (c.step - STEPS.length) - (quality === 3 ? 1 : 0)
  c.step = STEPS.length
  c.stability = Math.max(1, c.stability)
  return c.interval * DAY
}

function graduated(c, quality) {
  if (quality < 3) {
    const lapse = FAIL[quality]
    c.lapses += 1
    c.learning = true
    c.step = lapse.relearn
    c.interval = Math.max(1, c.interval)
    c.repetitions = Math.max(0, c.repetitions - 1)
    c.stability = Math.max(0.1, c.stability * lapse.stability)
    c.difficulty = Math.min(MAX_DIFFICULTY, c.difficulty + lapse.difficulty)
    return learningWait(lapse.relearn, quality)
  }
  let interval = 0
  let difficulty = c.difficulty
  for (let grade = 3; grade <= quality; grade += 1) {
    const [grown, harder] = grow(c, grade)
    interval = Math.max(grown, interval + 1)
    difficulty = harder
  }
  c.difficulty = difficulty
  c.interval = Math.min(MAX_INTERVAL_DAYS, interval)
  c.stability = Math.max(1, c.stability + quality * 0.25)
  c.repetitions += 1
  return c.interval * DAY
}

function schedule(c, quality) {
  c.total += 1
  c.last = quality
  if (quality >= PASS_QUALITY) c.correct += 1
  return c.learning ? learn(c, quality) : graduated(c, quality)
}

// ── The ladder (srs/ladder.py) ────────────────────────────────────────
const PICKS = 3
const BUILDS = 4
const MASTERED = 7
const RELAPSE_PICK = 8
const RELAPSE_BUILD = 9
const MISS_WAIT = 10 * MINUTE
const WAIT = { 1: 10 * MINUTE, 2: HOUR, 3: DAY, 4: 2 * DAY, 5: 4 * DAY, 6: 8 * DAY, [MASTERED]: MASTERED_DAYS * DAY, [RELAPSE_BUILD]: DAY }
const isPick = step => step < PICKS
const isBuild = step => step >= PICKS && step < PICKS + BUILDS

function stepOf(c) {
  if (c.total === 0) return 0
  if (c.step === RELAPSE_PICK || c.step === RELAPSE_BUILD) return c.step
  if (c.learning) return c.interval >= MASTERED_DAYS ? RELAPSE_PICK : Math.min(Math.max(c.step, 0), PICKS - 1)
  if (c.interval >= MASTERED_DAYS) return MASTERED
  const days = Math.max(1, c.interval)
  return days < 2 ? 3 : days < 4 ? 4 : days < 8 ? 5 : 6
}

/** Where a ladder row stands, as the client draws the point's line. */
export function ladderPosition(row) {
  const step = stepOf(read(row))
  if (isPick(step)) return { step, group: 'choose', at: step + 1, of: PICKS, relapse: false }
  if (isBuild(step)) return { step, group: 'build', at: step - PICKS + 1, of: BUILDS, relapse: false }
  if (step === RELAPSE_PICK) return { step, group: 'choose', at: 1, of: 1, relapse: true }
  if (step === RELAPSE_BUILD) return { step, group: 'build', at: 1, of: 1, relapse: true }
  return { step, group: 'mastered', at: 1, of: 1, relapse: false }
}

function place(c, step) {
  c.step = step
  if (isPick(step) || step === RELAPSE_PICK) {
    c.learning = true
    c.interval = 0
    return isPick(step) ? WAIT[step] ?? 0 : MISS_WAIT
  }
  c.learning = false
  c.interval = Math.max(1, Math.floor(WAIT[step] / DAY))
  return WAIT[step]
}

function walk(c, quality) {
  const step = stepOf(c)
  const passed = quality >= PASS_QUALITY
  c.total += 1
  c.last = quality
  if (passed) c.correct += 1
  if (step === MASTERED) {
    if (passed) {
      c.learning = false
      c.interval = Math.max(MASTERED_DAYS, c.interval)
      const due = graduated(c, quality)
      c.step = MASTERED
      return due
    }
    c.lapses += 1
    c.repetitions = 0
    return place(c, RELAPSE_PICK)
  }
  if (!passed) {
    c.lapses += 1
    place(c, step)
    return MISS_WAIT
  }
  if (step === RELAPSE_PICK) return place(c, RELAPSE_BUILD)
  if (step === RELAPSE_BUILD || step === PICKS + BUILDS - 1) {
    c.step = MASTERED
    c.learning = false
    c.interval = MASTERED_DAYS
    c.repetitions = 0
    c.stability = Math.max(1, c.stability)
    return WAIT[MASTERED]
  }
  return place(c, step + 1)
}

// ── An answer (SRSEngine.review) ──────────────────────────────────────
// A card the app marked known and nobody has answered: KNOWN_STATE's one
// virtual review over three repetitions, which no answered card has.
const assumed = (total, c) => total === 1 && c.repetitions === 3 && c.lapses === 0 && !c.learning
/** Whether nobody has asked this card yet: the level rule's word, or an
 *  import's, that it is known (SRSEngine.is_assumed). */
export const isAssumed = row => { const c = read(row); return assumed(c.total, c) }

/** The row after an answer, and the seconds until the card is due again. */
export function answer(row, mode, quality) {
  const q = Math.max(0, Math.min(5, quality))
  let c = read(row)
  const wasAssumed = assumed(c.total, c)
  if (wasAssumed && q < PASS_QUALITY) c = read(NEW_ROW)
  const due = Math.trunc(mode === LADDER_MODE ? walk(c, q) : schedule(c, q))
  if (wasAssumed && q >= PASS_QUALITY && !assumed(c.total - 1, c)) {
    c.total -= 1
    c.correct -= 1
  }
  return { row: write(c), due }
}

export function stageOf(row) {
  const { total, interval } = read(row)
  return total === 0 ? 'new' : interval >= MASTERED_DAYS ? 'mastered' : 'learning'
}

/** How far the card is, new (0) to mastered (1): srs._progress. */
export function progressOf(row) {
  const c = read(row)
  const stage = stageOf(row)
  if (stage === 'new') return 0
  if (stage === 'mastered') return 1
  const thousandth = x => round(x * 1000) / 1000
  if (c.learning) return thousandth(0.5 * Math.min(Math.max(c.step, 0), STEPS.length) / STEPS.length)
  return thousandth(0.5 + 0.5 * Math.log(Math.max(1, c.interval)) / Math.log(MASTERED_DAYS))
}

/** Whether the next miss would be the card's fourth or a later one short
 *  of mastered (plan 367): srs._stuck over the misses it has. */
export const isStuck = row => row[4] + 1 >= 4 && row[2] < MASTERED_DAYS

/** Whether a review of a card in this state is a learning step's repeat. */
export const isRepeat = row => row[7] > 0 && Boolean(row[6])

export { read as readRow, PASS_QUALITY }

const XP = [1, 1, 2, 4, 7, 10]
/** An answer's XP, `given` cards into its day: srs/xp.compute_review_xp. */
export const reviewXp = (quality, given) => round(XP[quality] * (1 + Math.exp(-given / 15)))
