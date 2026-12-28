import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

// ── 離線 — the server gone, and back (plan 371) ─────────────────────
// The real layers over the device's real database: what lib/api.js sends,
// what lib/offline.js answers for it, and what goes up on the return. Only
// the network is played.
vi.mock('./supabase', () => ({ supabase: { auth: { getSession: async () => ({ data: { session: null } }) } } }))
vi.mock('./track', () => ({ track: vi.fn() }))

const { apiJson } = await import('./api')
const { installOffline, ownDevice, packNow } = await import('./offline')
const { setStandIn, isStoodIn } = await import('./standIn')
const { flushOutbox, forgetOutbox, ownOutbox } = await import('./outbox')
const { postReview } = await import('./reviews')
const { resetReach, isOut } = await import('./reach')
const { dropPack, packState, resetPack } = await import('../stores/pack')
const { clearAll, keysUnder, put: putFile_, valuesUnder } = await import('./device/db')

const AIKO = { access_token: 't', user: { id: 'aiko' } }
const MODE = 'vocab.flashcard.f2b'
const LANE = `s~vocab~N5~${MODE}`
const MET = [5, 5, 5, 3, 0, 0, 0, 10, 9, 4]
const at = ms => new Date(Date.now() + ms).toISOString()

const pack = () => ({
  issued_at: at(0), rev: '1', more: 0, cap: null, spent: 0, cleared: false, xp: 100,
  rows: [{ id: 'a', mode: MODE, lane: LANE, due: at(-60_000), s: MET }],
  days: [...Array(7).keys()].map(n => ({ day: at(n * 86_400_000).slice(0, 10), fresh: n ? [] : [{ id: 'n', mode: MODE, lane: LANE }] })),
  lanes: { [LANE]: { id: LANE, kind: 'section', source: 'vocab', deck: 'N5', mode: MODE, main: true } },
  pace: { target: 1, newToday: 0, remaining: 1, rush: 0 }, reviewed: { total: 0, by_line: {} },
  streak: { today: 3, current: 2, longest: 3, held: 0, held_max: 2, clears: { 3: { streak: 3, bonus: 40, jackpot: 100, milestone: 3, tier: 'day' } } },
  week: [],
})
const card = id => ({ card_id: id, mode: MODE, source: 'vocab', kanji: id, kana: 'みず', meaning: 'water', lane: { id: LANE } })

const putFile = (name, blob) => putFile_('files', name, blob)

let up = true
let calls = []
const routes = {
  'GET /api/health': () => ({ status: 'ok' }),
  'GET /api/offline/pack': pack,
  'POST /api/offline/cards': body => ({ cards: body.cards.map(c => card(c.card_id)), extras: { a: { x: 1 } }, help: { a: { h: 1 } },
    entries: Object.fromEntries(body.cards.map(c => [c.card_id, { raw_id: c.card_id }])) }),
  'GET /api/today': () => ({ total: 2, main_total: 2, seconds_per_review: 8, credits: { balance: 9 }, lanes: [] }),
  'GET /api/offline/games': () => ({ games: {
    crossword: [{ clues: ['1'] }, { clues: ['2'] }],
    karuta: [{ cards: [{ kana: 'みず', kanji: '水' }], said: [0] }], pieces: [], cross: [],
  } }),
  'GET /api/games': () => ({ records: { crossword: { N5: { best: 90, plays: 3 } } } }),
  'GET /api/stats': () => ({ kana: {} }),
  'POST /api/games/crossword/N5/done': () => ({ best: 80, record: true }),
  'GET /api/profile': () => ({ xp: 100, onboardedAt: 'x' }),
  'POST /api/today/review': () => ({ xp_earned: 5 }),
  'POST /api/today/clear': () => ({ cleared: true, late: true }),
}
async function network(url, init = {}) {
  const { pathname } = new URL(url, location.origin)
  const method = init.method ?? 'GET'
  if (!pathname.startsWith('/api')) return new Response('', { status: 404 })
  const body = init.body ? JSON.parse(init.body) : undefined
  calls.push({ name: `${method} ${pathname}`, body, key: init.headers?.['Idempotency-Key'] })
  if (!up) throw new TypeError('Failed to fetch')
  const answer = routes[`${method} ${pathname}`]
  return answer ? Response.json(answer(body)) : Response.json({ detail: 'no' }, { status: 404 })
}
// What the day asks for: not what the gates read, nor the clips.
const names = () => calls.map(c => c.name).filter(n => /\/api\/(today|offline)/.test(n) && !n.endsWith('/games'))

beforeEach(async () => {
  up = true
  calls = []
  vi.stubGlobal('fetch', network)
  resetReach()
  await resetPack()
  await clearAll()
  forgetOutbox('aiko')
  installOffline()
  ownOutbox('aiko')
  await ownDevice('aiko', 'fr')
})
afterEach(() => {
  vi.restoreAllMocks()
  setStandIn(null)
  resetReach()
  forgetOutbox('aiko')
  vi.unstubAllGlobals()
})

describe('with a connection', () => {
  it('the server answers, and what a gate reads is kept', async () => {
    expect((await apiJson('/api/profile', AIKO)).xp).toBe(100)
    await expect.poll(async () => (await valuesUnder('answers', 'aiko ')).length).toBe(1)
    await expect(apiJson('/api/other', AIKO)).rejects.toMatchObject({ status: 404 })
    expect(isOut()).toBe(false)
  })

  it('the coming days are packed, their cards ten at a time', async () => {
    expect(await packNow(AIKO, 'fr')).toBe(true)
    expect(packState()).toMatchObject({ days: 7, cards: 2, wanted: 2 })
    expect(names()).toEqual(['GET /api/offline/pack', 'POST /api/offline/cards'])
    // The day after, only what is new is asked for.
    calls = []
    await packNow(AIKO, 'fr')
    expect(names()).toEqual(['GET /api/offline/pack'])
  })
})

describe('a card’s own entry in the dictionary', () => {
  const asked = query => apiJson(`/api/dictionary?${new URLSearchParams({ page: 0, lang: 'fr', ...query })}`, AIKO)

  it('is found by what a lookup asks for, and no other card’s is', async () => {
    const ids = [
      'vocab_N5_水_みず', 'vocab_N4__けれど/けれども', 'vocab_N5_工場_こうじょう', 'kanji_N5_水', 'kana_ア', 'grammar_N5_〜てください',
    ]
    const whole = pack()
    vi.spyOn(routes, 'GET /api/offline/pack').mockImplementation(() => (
      { ...whole, rows: ids.map(id => ({ ...whole.rows[0], id })), days: whole.days.map(d => ({ ...d, fresh: [] })) }))
    await packNow(AIKO, 'fr')
    up = false
    for (const [query, id] of [
      [{ category: 'vocab', q: '水', kana: 'みず', one: 'true' }, ids[0]],
      [{ category: 'vocab', q: 'みず', kana: 'みず', one: 'true' }, ids[0]],
      [{ category: 'vocab', q: 'けれども', kana: 'けれども', one: 'true' }, ids[1]],
      [{ category: 'kanji', q: '水' }, ids[3]],
      [{ category: 'katakana', q: 'ア' }, ids[4]],
      [{ category: 'grammar', q: '', id: ids[5] }, ids[5]],
    ]) expect(await asked(query), id).toMatchObject({ results: [{ raw_id: id }], exact: true })
    for (const query of [
      { category: 'vocab', q: '工場', kana: 'こうば', one: 'true' }, { category: 'kanji', q: '火' },
      { category: 'hiragana', q: 'あ' }, { category: 'grammar', q: '', id: 'grammar_N5_〜て' },
    ]) await expect(asked(query)).rejects.toThrow('Failed to fetch')
  })
})

describe('with none', () => {
  beforeEach(async () => {
    await apiJson('/api/profile', AIKO)
    await apiJson('/api/today', AIKO)
    await packNow(AIKO, 'fr')
    await expect.poll(async () => (await valuesUnder('answers', 'aiko ')).length).toBe(4)
    calls = []
    up = false
  })

  it('the gates open on what they last read, and say it is the device’s word', async () => {
    const profile = await apiJson('/api/profile', AIKO)
    expect(profile.xp).toBe(100)
    expect(isStoodIn(profile)).toBe(true)
    expect(isOut()).toBe(true)
    // Known to be out, the server is not tried again for what is here.
    calls = []
    expect((await apiJson('/api/today', AIKO)).total).toBe(2)
    expect(names()).toEqual([])
    // What the device has not got fails as it always has.
    await expect(apiJson('/api/other', AIKO)).rejects.toThrow('Failed to fetch')
    // And another learner's request is not answered with this one's day.
    await expect(apiJson('/api/profile', { access_token: 'b', user: { id: 'ben' } })).rejects.toThrow('Failed to fetch')
  })

  it('a day is studied, finished, and told to the server in its order', async () => {
    const { cards, beyond } = await apiJson('/api/today/cards?lang=fr&count=10', AIKO)
    expect(cards.map(c => [c.card_id, c.stage])).toEqual([['a', 'learning'], ['n', 'new']])
    expect(beyond).toBe(0)
    expect((await apiJson('/api/card-extras?ids=a&lang=fr', AIKO)).extras).toEqual({ a: { x: 1 } })
    expect((await apiJson('/api/card-extras?ids=a&lang=fr&help=1', AIKO)).extras).toEqual({ a: { h: 1 } })
    for (const id of ['a', 'n']) {
      await expect(postReview('/api/today/review', AIKO, { card_id: id, mode: MODE, quality: 4 })).rejects.toThrow()
    }
    await expect.poll(async () => (await apiJson('/api/today', AIKO)).total).toBe(0)
    const end = await apiJson('/api/today/clear', AIKO, { method: 'POST', body: '{}' })
    expect(end).toMatchObject({ cleared: true, already: false, streak: 3, bonus: 40, jackpot: 100 })
    // A restart reads the same day off the device.
    await ownDevice(null)
    await ownDevice('aiko', 'fr')
    expect(await apiJson('/api/today', AIKO)).toMatchObject({ total: 0, day_clear: { done: true }, reviewed: { total: 2 } })

    up = true
    calls = []
    const { sent, days } = await flushOutbox(AIKO)
    expect({ sent, days }).toEqual({ sent: 3, days: 1 })
    // Whichever of the two answers left first, the day's end is after both.
    expect(names()).toEqual(['POST /api/today/review', 'POST /api/today/review', 'POST /api/today/clear'])
    expect(new Set(calls.map(c => c.key)).size).toBe(3)
  })

  it('a deck is studied past the day, in the mode the days are in', async () => {
    const url = mode => `/api/vocab/cards?level=N5&mode=${mode}&lang=fr&count=10&exclude=`
    const { cards, pace } = await apiJson(url(MODE), AIKO)
    expect(cards.map(c => c.card_id)).toEqual(['a', 'n'])
    expect(pace).toMatchObject({ remaining: 1 })
    await expect(apiJson(url('vocab.word_reading'), AIKO)).rejects.toThrow('Failed to fetch')
  })

  it('the pack speaks for the day until the server has caught up', async () => {
    await postReview('/api/today/review', AIKO, { card_id: 'a', mode: MODE, quality: 4 }).catch(() => {})
    up = true
    resetReach()
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(Date.now() + 30_000)
    try {
      expect((await apiJson('/api/today', AIKO)).total).toBe(1)
      await flushOutbox(AIKO)
      expect((await apiJson('/api/today', AIKO)).total).toBe(2)   // the server's own word again
    } finally {
      vi.useRealTimers()
    }
  })

  it('a slow clock loses no answer', async () => {
    // The device is ten minutes behind the server that makes the pack.
    const real = Date.now
    const slow = vi.spyOn(Date, 'now').mockImplementation(() => real() - 600_000)
    up = true
    resetReach()
    try {
      routes['GET /api/offline/pack'] = () => ({ ...pack(), issued_at: new Date(real()).toISOString() })
      expect(await packNow(AIKO, 'fr')).toBe(true)
      up = false
      await postReview('/api/today/review', AIKO, { card_id: 'a', mode: MODE, quality: 4 }).catch(() => {})
      await expect.poll(async () => (await apiJson('/api/today', AIKO)).total).toBe(1)
    } finally {
      routes['GET /api/offline/pack'] = pack
      slow.mockRestore()
    }
  })

  it('a history erased takes the days made from it, not the clips', async () => {
    await putFile('/api/tts?text=x', new Blob(['clip']))
    await dropPack()
    expect(packState()).toBeNull()
    expect(await valuesUnder('answers', 'aiko')).toEqual([])
    expect(await valuesUnder('cards', 'aiko')).toEqual([])
    expect((await valuesUnder('files', '')).filter(kept => kept instanceof Blob)).toHaveLength(1)
    await expect(apiJson('/api/today/cards?count=10', AIKO)).rejects.toThrow()
  })

  it('the games are played from the deals in hand, and their figure goes up after', async () => {
    const deal = level => apiJson(`/api/games/crossword/${level}?lang=fr`, AIKO)
    expect(await deal('N5')).toEqual({ clues: ['1'] })
    expect(await deal('N5')).toEqual({ clues: ['2'] })
    expect(await deal('N5')).toEqual({ clues: ['1'] })   // played out, they come round again
    await expect(apiJson('/api/games/pieces/N5?lang=fr', AIKO)).rejects.toThrow('Failed to fetch')
    await expect(apiJson('/api/games/mystery/N5?lang=fr', AIKO)).rejects.toThrow('Failed to fetch')
    const done = score => apiJson('/api/games/crossword/N5/done', AIKO, { method: 'POST', body: JSON.stringify({ score }) })
    expect(await done(80)).toEqual({ best: 80, record: true })
    expect(await done(95)).toEqual({ best: 80, record: false })
    // The plates read the best where they always do.
    await expect.poll(async () => (await apiJson('/api/games', AIKO)).records.crossword.N5).toEqual({ best: 80, plays: 5 })
    // A game is not a day: nothing here holds the server's word on it back.
    up = true
    resetReach()
    calls = []
    expect(await flushOutbox(AIKO)).toMatchObject({ sent: 2, answers: 0, days: 0 })
    expect(calls.map(c => [c.name, c.body.score])).toEqual([['POST /api/games/crossword/N5/done', 80], ['POST /api/games/crossword/N5/done', 95]])
  })

  it('what the gates open on was asked for ahead', async () => {
    expect(await apiJson('/api/stats', AIKO)).toMatchObject({ kana: {} })
    expect((await apiJson('/api/games', AIKO)).records.crossword.N5.best).toBe(90)
  })

  it('the language read before goes once this one is here', async () => {
    up = true
    resetReach()
    await ownDevice('aiko', 'es')
    await packNow(AIKO, 'fr')
    expect((await keysUnder('cards', 'aiko ')).map(k => k.split(' ')[1])).toEqual(['es', 'es'])
  })

  it('is over at the first answer of the server', async () => {
    await expect(apiJson('/api/other', AIKO)).rejects.toThrow()
    expect(isOut()).toBe(true)
    up = true
    await expect(apiJson('/api/other', AIKO)).rejects.toMatchObject({ status: 404 })
    expect(isOut()).toBe(false)
  })
})
