import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render } from 'vitest-browser-react'
import { page, userEvent } from 'vitest/browser'
import { MemoryRouter, Routes, Route, useLocation } from 'react-router-dom'
import { LangProvider } from './LangContext'
import en from './locales/en/index.js'
import { StageFrame } from './components/chrome/Shell'
import './index.css'

// ── 遊び — the solo games on a phone (plan 359) ────────────────────
// Practice's band turns the gate to its games (the owner's pick B): the
// duels, then the six, each raising its sheet. Then each game played to
// its end against a server answering as routes/games.py does: what a
// right and a wrong answer do, the figure sent once, and the board and
// its keys whole on the smallest screen.

const calls = []
let deals = {}
vi.mock('./lib/api', async o => ({
  ...(await o()),
  apiJson: vi.fn(async (path, _session, init) => {
    calls.push({ path, init })
    if (path.endsWith('/done')) return { best: 1, record: true }
    if (path.startsWith('/api/games/word')) return { word: WORDS[new URLSearchParams(path.split('?')[1]).get('kana')] ?? null }
    const deal = deals[path.split('/')[3]]
    if (!deal) throw new Error('down')
    return deal
  }),
}))
vi.mock('./lib/audio', async o => ({ ...(await o()), playClick: vi.fn(), playUi: vi.fn(), playCorrect: vi.fn(), playWrong: vi.fn(), playArrival: vi.fn(), playAnnouncement: vi.fn() }))
vi.mock('./lib/audio/word', async o => ({ ...(await o()), loadWord: vi.fn(async () => null), playWord: vi.fn(async () => false) }))
vi.mock('./stores/duels', () => ({ useDuels: () => ({ data: null }), refreshDuels: vi.fn() }))
let records = null
vi.mock('./stores/gameRecords', () => ({ useGameRecords: () => records, forgetGameRecords: vi.fn() }))
vi.mock('./stores/profileSummary', async o => ({ ...(await o()), useProfileSummaryState: () => ({ summary: { jlptLevel: 'N5' }, failed: false }) }))
vi.mock('./components/chrome/LevelBar', () => ({ LevelBar: () => null }))
globalThis.fetch = vi.fn().mockRejectedValue(new Error('no backend'))

const { default: PracticeScreen } = await import('./screens/PracticeScreen')
const { default: GameRun } = await import('./screens/GameRun')

const g = en.games
const w = (kana, meaning, written = kana) => ({ written, kana, cells: kana, meaning })
const WORDS = Object.fromEntries([w('せんせい', 'teacher'), w('ともだち', 'friend')].map(x => [x.cells, x]))
const settle = (ms = 120) => new Promise(r => setTimeout(r, ms))
const $ = sel => document.querySelector(sel)
const $$ = sel => [...document.querySelectorAll(sel)]
const button = name => $$('button').find(b => b.textContent.trim() === name)
const press = async kana => {
  for (const k of kana) await userEvent.click($$('.gms-key').find(b => b.textContent === k))
}
const sent = () => calls.filter(c => c.path.endsWith('/done')).map(c => [c.path, JSON.parse(c.init.body)])
const until = async (what, ms = 6000) => { await vi.waitFor(() => expect(what()).toBeTruthy(), { timeout: ms, interval: 40 }) }

function Where() {
  return <p className="where">{useLocation().pathname}</p>
}
async function mount(at, state) {
  await render(
    <LangProvider>
      <MemoryRouter initialEntries={[{ pathname: at, state }]}>
        <Routes>
          <Route path="/practice" element={<div className="phone__content"><PracticeScreen /></div>} />
          <Route path="/practice/games" element={<div className="phone__content"><PracticeScreen side="games" /></div>} />
          <Route element={<StageFrame />}><Route path="/practice/games/:game/:level" element={<GameRun />} /></Route>
          <Route path="*" element={null} />
        </Routes>
        <Where />
      </MemoryRouter>
    </LangProvider>
  )
  await settle()
}
/** The game is one screen: its keys and its board on it, nothing past an edge. */
async function whole() {
  // The stage arrives rising ten pixels.
  await Promise.all(document.getAnimations().filter(a => a.effect.getComputedTiming().endTime !== Infinity).map(a => a.finished.catch(() => {})))
  const { innerWidth: vw, innerHeight: vh } = window
  for (const el of $$('.gms-key, .gms-grid, .gms-tries, .gms-card, .gms-tile, .gms-dock')) {
    const r = el.getBoundingClientRect()
    expect(r.left, el.className).toBeGreaterThanOrEqual(-0.5)
    expect(r.right, el.className).toBeLessThanOrEqual(vw + 0.5)
    expect(r.bottom, el.className).toBeLessThanOrEqual(vh + 0.5)
  }
}

beforeEach(async () => {
  localStorage.setItem('lang', 'en')
  calls.length = 0
  records = null
  deals = {}
  await page.viewport(390, 844)
})

describe('the gate’s two sides', () => {
  it('turn at the band, and the six games stand under the duels', async () => {
    await mount('/practice')
    expect($$('.plate').length).toBe(8)
    await userEvent.click(button(g.play))
    await settle()
    expect($('.where').textContent).toBe('/practice/games')
    expect($$('.gms-solo .plate').map(p => p.textContent)).toHaveLength(6)
    expect($$('.gms-solo .plate')[5].textContent).toContain('N3')
    await userEvent.click(button(g.practise))
    await settle()
    expect($('.where').textContent).toBe('/practice')
  })

  it('offer only the levels a game is full at, and open the one picked', async () => {
    records = { cross: { N3: { best: 6, plays: 2 } } }
    await mount('/practice/games')
    await userEvent.click($$('.gms-solo .plate')[5])
    await settle(400)
    const levels = $$('.sheet .seg__btn, .sheet [role="radio"]').map(b => b.textContent.trim()).filter(Boolean)
    expect(levels).toEqual(['N3', 'N2', 'N1'])
    expect($('.gms-rule--best').textContent).toContain('6')
    await userEvent.click(page.getByRole('radio', { name: 'N2' }))
    await userEvent.click($('.sheet .btn-depart'))
    await settle()
    expect($('.where').textContent).toBe('/practice/games/cross/N2')
  })

  it('send a level a game is not offered at back to the games', async () => {
    await mount('/practice/games/cross/N5')
    expect($('.where').textContent).toBe('/practice/games')
  })
})

describe('the crossword', () => {
  it('locks a right word, colours a wrong one, and ends with its time', async () => {
    deals.crossword = { rows: 3, cols: 3, words: [{ ...w('いぬ', 'dog', '犬'), row: 0, col: 0, across: true }, { ...w('いえ', 'house', '家'), row: 0, col: 0, across: false }] }
    await mount('/practice/games/crossword/N5')
    await whole()
    expect($('.gms-clue__text').textContent).toContain('dog')
    await press('いね')
    await until(() => $$('.gms-cell--wrong').length)
    expect(sent()).toEqual([])
    await userEvent.click($$('.gms-cell')[1])
    await press('ぬ')
    await until(() => $$('.gms-cell--right').length === 2)
    await press('え')
    await until(() => $('.gms-end'))
    expect($('.gms-end').textContent).toContain('犬')
    expect($('.gms-end').textContent).toContain(g.noHelp)
    expect($('.gms-end').textContent).toContain(g.newBest)
    expect(sent()).toHaveLength(1)
    expect(sent()[0][0]).toBe('/api/games/crossword/N5/done')
  })

  it('waits for the accent a か may still take', async () => {
    deals.crossword = { rows: 1, cols: 2, words: [{ ...w('かぎ', 'key', '鍵'), row: 0, col: 0, across: true }] }
    await mount('/practice/games/crossword/N5')
    await press('かき')
    await settle(300)
    expect($$('.gms-cell--wrong')).toHaveLength(0)
    await press('が')
    await until(() => $('.gms-end'))
  })
})

describe('the mystery word', () => {
  it('refuses what the dictionary lacks, marks a try, and sends the day’s', async () => {
    deals.mystery = { word: w('せんせい', 'teacher', '先生'), day: '2026-12-23' }
    await mount('/practice/games/mystery/N4')
    await whole()
    expect(calls[0].path).toContain('day=')
    await press('ああああ')
    await userEvent.click(button(g.tryIt))
    await until(() => $('.gms-note span'))
    expect($('.gms-note').textContent).toBe(g.notAWord)
    // The word it speaks of stays in sight under it.
    expect($('.gms-note span').getBoundingClientRect().bottom).toBeLessThanOrEqual($('.gms-try').getBoundingClientRect().top)
    await press('⌫⌫⌫⌫ともたがち')
    await userEvent.click(button(g.tryIt))
    await until(() => $$('.gms-kana--none').length === 4)
    await press('せんせい')
    await userEvent.click(button(g.tryIt))
    await until(() => $('.gms-end'))
    expect(sent()).toEqual([['/api/games/mystery/N4/done', { score: 2, day: '2026-12-23' }]])
    // Another word is not the day's.
    await userEvent.click(button(g.again.mystery))
    await settle()
    expect(calls.at(-1).path).not.toContain('day=')
  })
})

describe('karuta', () => {
  it('writes the word it cannot say, pays the right card, and shows the one missed', async () => {
    const cards = ['いぬ', 'ねこ', 'とり', 'さる', 'うま', 'うし', 'へび', 'くま', 'かめ', 'さめ', 'あり', 'はち'].map(k => w(k, k))
    deals.karuta = { cards, said: [3, 7] }
    await mount('/practice/games/karuta/N5')
    await whole()
    await until(() => $('.is-running'), 9000)
    expect($('.gms-read').textContent).toContain('さる')
    await userEvent.click($$('.gms-card')[3])
    await until(() => $('.gms-card--taken'))
    await until(() => $('.gms-read').textContent.includes('くま') && $('.is-running'))
    await userEvent.click($$('.gms-card')[0])
    await until(() => $('.gms-card--shown'))
    expect($('.gms-card--wrong').textContent).toBe('いぬ')
    await until(() => $('.gms-end'))
    expect($('.gms-end').textContent).toContain(g.took(1, 2))
    expect(sent()[0][1].score).toBeGreaterThan(50)
  }, 20000)
})

describe('shiritori', () => {
  it('holds the first kana, and a word in ん ends the line', async () => {
    WORDS['ほん'] = w('ほん', 'book', '本')
    deals.shiritori = { goal: 8, start: 'し', words: [w('しほ', 'step'), w('ほね', 'bone'), w('ねこ', 'cat'), w('ほし', 'star')] }
    await mount('/practice/games/shiritori/N4')
    await whole()
    expect($('.gms-say__need').textContent).toBe('ほ')
    await press('ねこ')
    await userEvent.click(button(g.lay))
    await until(() => $('.gms-note span'))
    expect($('.gms-note').textContent).toBe(g.mustStart('ほ'))
    await press('⌫⌫ほん')
    await userEvent.click(button(g.lay))
    await until(() => $('.gms-end'))
    expect($('.gms-end').textContent).toContain(g.lostOnN)
    expect(sent()).toHaveLength(1)
  }, 20000)
})

const part = (name, d) => ({ name, strokes: [d] })
describe('the two kanji games', () => {
  it('put the parts in their places, and three mistakes end it', async () => {
    const parts = [part('日', 'M20,20 L40,20 L40,80'), part('月', 'M60,20 L90,20 L90,90')]
    const wrong = [part('木', 'M10,50 L90,50'), part('火', 'M20,30 L80,70'), part('土', 'M10,80 L90,80'), part('口', 'M30,30 L70,30 L70,70')]
    deals.pieces = { kanji: [1, 2].map(i => ({ char: i === 1 ? '明' : '朋', meaning: 'bright', readings: ['メイ'], parts, wrong })) }
    await mount('/practice/games/pieces/N5')
    await whole()
    expect($$('.gms-paper__place')).toHaveLength(2)
    const pick = async name => userEvent.click($(`.gms-tile[aria-label="${g.piece(name)}"]`))
    await pick('日')
    expect($$('.gms-paper__part')).toHaveLength(1)
    for (const name of ['木', '火', '土']) await pick(name)
    await until(() => $('.gms-end'))
    expect(sent()[0][1]).toEqual({ score: 0 })
    expect($('.gms-end').textContent).toContain(g.threeMistakes)
  })

  it('find the kanji of the middle, then show its four words', async () => {
    deals.cross = { crosses: [{ centre: '学', around: ['大', '入', '生', '校'], wrong: ['先', '国', '人', '車', '電'], words: [w('だいがく', 'university', '大学'), w('にゅうがく', 'entrance', '入学'), w('がくせい', 'student', '学生'), w('がっこう', 'school', '学校')] }] }
    await mount('/practice/games/cross/N3')
    await whole()
    await userEvent.click(button('先'))
    expect($$('.gms-lives .is-gone')).toHaveLength(1)
    await userEvent.click(button('学'))
    await until(() => $('.gms-words'))
    expect($$('.gms-words__row')).toHaveLength(4)
    await userEvent.click(button(g.seeResult))
    await until(() => $('.gms-end'))
    expect(sent()[0][1]).toEqual({ score: 1 })
  })
})

describe('the smallest phone, 360×640', () => {
  it('holds a full grid, its two buttons and its keys', async () => {
    await page.viewport(360, 640)
    deals.crossword = { rows: 8, cols: 9, words: [{ ...w('あいうえおかきくけ', 'long'), row: 0, col: 0, across: true }, { ...w('あさしすせそたち', 'tall'), row: 0, col: 0, across: false }] }
    await mount('/practice/games/crossword/N5')
    await whole()
    const table = $('.gms-table')
    expect(table.scrollHeight).toBeLessThanOrEqual(table.clientHeight + 1)
    const [a, b] = $$('.gms-row button').map(x => x.getBoundingClientRect())
    expect(a.top).toBe(b.top)
  })
})

it('a deal that fails says so, and is asked again', async () => {
  await mount('/practice/games/cross/N3')
  await until(() => $('.empty'))
  deals.cross = { crosses: [{ centre: '学', around: ['大', '入', '生', '校'], wrong: ['先', '国', '人', '車', '電'], words: [] }] }
  await userEvent.click(button(en.retry))
  await until(() => $('.gms-cross'))
})
