import { describe, it, expect, vi, afterEach } from 'vitest'
import { render } from 'vitest-browser-react'
import { MemoryRouter } from 'react-router-dom'
import { LangProvider } from './LangContext'
import { liveLearner, lv } from './testing/profileRecord'
import './index.css'

// ── 机 — the learner's own page (plans 113, 248, 370) ───────────
// On the desk the profile is the owner's pick A: the card large on the
// print with the three figures a learner looks for beside it and the
// ways out of the holder under them, and below a spread, how far each
// line has come and the plates on its left page, the ranking, the
// month's stamps and the referral on its right. The backend is down
// unless a test says otherwise — the screen's own fallback (a believable
// pass, marked stale) is then what renders, which is every part but the
// lines' and the board.

const api = vi.hoisted(() => ({ live: null }))
vi.mock('./lib/api', () => ({
  api: p => p,
  apiFetch: vi.fn(async path => {
    const body = api.live?.fetch(path)
    return body ? { ok: true, status: 200, json: async () => body } : { ok: false, status: 500, json: async () => ({}) }
  }),
  apiJson: vi.fn(async path => {
    const body = api.live?.json(path)
    if (body) return body
    throw new Error('down')
  }),
  apiJsonWithTimeout: vi.fn(async () => ({})),
  apiUpload: vi.fn(),
  ApiError: class extends Error {},
}))
vi.mock('./lib/supabase', () => ({
  supabase: {
    auth: {
      getSession: async () => ({ data: { session: { access_token: 'tok' } } }),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
    },
  },
}))
vi.mock('./lib/audio', async o => ({ ...(await o()), playUi: vi.fn(), playClick: vi.fn() }))
globalThis.fetch = vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({}) })

const { default: ProfileScreen } = await import('./screens/ProfileScreen')

const settle = (ms = 500) => new Promise(r => setTimeout(r, ms))
const $ = sel => document.querySelector(sel)
const $$ = sel => [...document.querySelectorAll(sel)]

afterEach(() => { api.live = null })

async function mount() {
  document.body.innerHTML = ''
  await render(
    <LangProvider>
      <MemoryRouter initialEntries={['/profile']}>
        <div className="phone phone--desk">
          <div className="phone__content"><ProfileScreen session={{ access_token: 'tok' }} /></div>
        </div>
      </MemoryRouter>
    </LangProvider>
  )
  await settle()
}

describe('the profile on the desk', () => {
  it('lays the card beside its figures, and the spread under them', async () => {
    api.live = liveLearner()
    await mount()
    const [card, figs, doors, a, b] = ['.desk-self__top .pcard-slot--profile', '.desk-self__figs', '.desk-self__doors', '.desk-tome--self > .desk-tome__a', '.desk-tome--self > .desk-tome__b']
      .map(q => $(q).getBoundingClientRect())
    expect(figs.left).toBeGreaterThan(card.right)
    expect(doors.top).toBeGreaterThanOrEqual(figs.bottom)
    expect(a.top).toBeGreaterThan(Math.max(card.bottom, doors.bottom))
    expect(Math.round(a.top)).toBe(Math.round(b.top))
    expect(b.left).toBeGreaterThanOrEqual(a.right - 1)
    // Two pages of one book: as tall as each other, whatever each holds.
    expect(a.height).toBeCloseTo(b.height, 0)
    expect($('.desk-tome__a .pf-line')).not.toBeNull()
    expect($('.desk-tome__b .banzuke')).not.toBeNull()
    expect($$('.desk-tome__b .sbook__stamp')).toHaveLength(35)
  })

  it('says the learner in three figures, each with what it counts', async () => {
    api.live = liveLearner()
    await mount()
    const figs = $$('.desk-self__fig')
    expect(figs).toHaveLength(3)
    // A term and its figure, read together.
    expect(figs.every(f => f.querySelector('dt')?.textContent && f.querySelector('dd')?.textContent)).toBe(true)
    expect(figs[2].querySelector('dd').textContent).toMatch(/^\d+%$/)
    // One line of figures, on one baseline.
    const tops = figs.map(f => f.querySelector('dd').getBoundingClientRect().top)
    for (const top of tops) expect(top).toBeCloseTo(tops[0], 0)
  })

  it('draws no door the rail already holds, and no offer of its own (plan 143)', async () => {
    await mount()
    // Statistics and Settings are the rail's; the doors the page draws are
    // the recap's (plan 345), the tickets' (plan 191) and the agenda's
    // (plan 202), which the rail does not hold.
    expect($$('.desk-self__doors a').map(d => d.getAttribute('href'))).toEqual(['/profile/recap', '/profile/tickets', '/profile/settings/agenda'])
    expect($('main .pw-open')).toBeNull()
    // The card's balance meter, on its back, is the door to the balance
    // sheet (plan 173).
    expect($('.pcard-slot--profile button.pcb__meter--balance')).not.toBeNull()
    // The stale note is the screen's.
    expect($('.profile > .profile__stale')).not.toBeNull()
  })

  it('shows one board, the week\'s, its other side a press away', async () => {
    api.live = liveLearner()
    await mount()
    expect($$('.banzuke')).toHaveLength(1)
    const ways = $$('.banzuke .desk-way-to')
    expect(ways.length).toBeGreaterThanOrEqual(2)
    const names = () => $$('.banzuke .leaderboard-row__name').map(n => n.textContent)
    const first = names()
    ways.find(b => !b.classList.contains('desk-way-to--on')).click()
    await settle(200)
    expect(names()).not.toEqual(first)
  })

  it('draws each line with a rail per stop, the stops sharing one column (plan 143)', async () => {
    const stats = { items: {
      kana: { hiragana_basic: lv(46, 46), hiragana_combos: lv(33, 33), katakana_basic: lv(40, 46), katakana_combos: lv(4, 33) },
      vocab: { N5: lv(610, 684), N4: lv(120, 640), N3: lv(0, 1800), N2: lv(0, 1800), N1: lv(0, 3000) },
      kanji: { N5: lv(79, 79), N4: lv(88, 166) },
      grammar: { N5: lv(40, 82) },
    } }
    const { LineLedger } = await import('./components/profile/LineLedger')
    const { default: fr } = await import('./locales/fr/index.js')
    await render(
      <LangProvider>
        <MemoryRouter initialEntries={['/profile']}>
          <div className="phone phone--desk">
            <div className="phone__content">
              <main className="profile"><div className="desk-self"><div className="desk-tome desk-tome--self">
                <div className="desk-tome__a"><LineLedger stats={stats} t={fr} navigate={() => {}} /></div>
              </div></div></main>
            </div>
          </div>
        </MemoryRouter>
      </LangProvider>
    )
    await settle(200)
    const rows = $$('.pf-line')
    expect(rows).toHaveLength(4)
    // A line is a place: its row is a link on the desk.
    expect(rows.map(r => r.getAttribute('href'))).toEqual(['/learn/kana', '/learn/vocab', '/learn/kanji', '/learn/grammar'])
    const kana = rows[0].querySelectorAll('.pf-line__stop')
    const vocab = rows[1].querySelectorAll('.pf-line__stop')
    expect(kana).toHaveLength(4)
    expect(vocab).toHaveLength(5)
    // A kana set is named by its specimen, in Japanese; a level by its code.
    expect(kana[0].querySelector('.pf-line__stop-name').getAttribute('lang')).toBe('ja')
    expect([...vocab].map(v => v.textContent)).toEqual(['N5', 'N4', 'N3', 'N2', 'N1'])
    // The stop being ridden is the first not finished, and only it.
    expect([...kana].map(k => k.classList.contains('pf-line__stop--here'))).toEqual([false, false, true, false])
    expect([...vocab].map(v => v.classList.contains('pf-line__stop--here'))).toEqual([true, false, false, false, false])
    // Each stop's rail is filled to that stop's own learned / total.
    const fill = stop => {
      const track = stop.querySelector('.pf-line__track').getBoundingClientRect()
      return stop.querySelector('.pf-line__done').getBoundingClientRect().width / track.width
    }
    expect(fill(vocab[0])).toBeCloseTo(610 / 684, 2)
    expect(fill(vocab[1])).toBeCloseTo(120 / 640, 2)
    expect(fill(vocab[2])).toBe(0)
    // One line tall, and every row's stops start and end together.
    const stops = rows.map(r => r.querySelector('.pf-line__stops').getBoundingClientRect())
    for (const box of stops) {
      expect(box.left).toBeCloseTo(stops[0].left, 0)
      expect(box.right).toBeCloseTo(stops[0].right, 0)
    }
    const name = rows[1].querySelector('.pf-line__jp').getBoundingClientRect()
    expect(stops[1].top).toBeLessThan(name.bottom)
  })

  it('is read from the card on: its figures, then the month', async () => {
    await render(
      <LangProvider>
        <MemoryRouter initialEntries={['/profile']}>
          <ProfileScreen session={{ access_token: 'tok' }} />
        </MemoryRouter>
      </LangProvider>
    )
    await settle()
    const order = $$('[data-guide^="profile."]').map(el => el.dataset.guide)
    const expected = ['profile.pass', 'profile.records', 'profile.stamps']
    expect(order.filter(g => expected.includes(g))).toEqual(expected)
  })
})
