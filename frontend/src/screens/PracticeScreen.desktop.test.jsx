import { describe, it, expect, vi } from 'vitest'
import { render } from 'vitest-browser-react'
import { MemoryRouter, useLocation } from 'react-router-dom'
import { LangProvider } from '../LangContext'
// The faces the app draws in (main.jsx), so the names and the open leaf's
// Japanese are measured as a learner sees them.
import '@fontsource/space-grotesk/latin-700.css'
import '@fontsource/noto-sans-jp/400.css'
import '@fontsource/noto-sans-jp/700.css'
import '../index.css'

// ── 屏風 — the Practice gate, a folding screen (plan 370) ────────────
// The owner's pick A of the canvas "Tsuji: the computer version,
// redrawn": a leaf a platform, one of them open on the run's own card at
// the learner's grade, with the button that boards that run. At the
// desk's tightest, 1100×800; a laptop's is gates.wide.test.jsx, the short
// window's gates.short.test.jsx.

// Every platform's card at every grade, as /api/station/{platform}/samples
// serves it (testing/practiceCards.json is its `stops`, cards only).
const { default: CARDS } = await import('../testing/practiceCards.json')
vi.mock('../lib/api', () => ({
  api: p => p,
  apiFetch: vi.fn(async path => {
    const line = path.match(/^\/api\/station\/(\w+)\/samples/)?.[1]
    return { ok: true, status: 200, json: async () => (line ? { stops: CARDS[line] } : {}) }
  }),
  apiJson: vi.fn(async () => ({})),
  apiJsonWithTimeout: vi.fn(async () => ({})),
  apiUpload: vi.fn(),
  ApiError: class extends Error {},
}))
vi.mock('../lib/supabase', () => ({
  supabase: {
    auth: {
      getSession: async () => ({ data: { session: { access_token: 'tok' } } }),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
    },
  },
}))
const playAnnouncement = vi.hoisted(() => vi.fn())
vi.mock('../lib/audio', async o => ({ ...(await o()), playUi: vi.fn(), playAnnouncement, playClick: vi.fn() }))
// The learner's grade: N4, unless a test walks them all.
const learner = vi.hoisted(() => ({ grade: 'N4' }))
vi.mock('../stores/profileSummary', async (o) => ({
  ...(await o()),
  useProfileSummary: () => ({ jlptLevel: learner.grade }),
  useProfileSummaryState: () => ({ summary: { jlptLevel: learner.grade }, failed: false }),
}))
const beginDeparture = vi.hoisted(() => vi.fn())
vi.mock('../stores/departure', async o => ({ ...(await o()), beginDeparture }))
const board = vi.hoisted(() => vi.fn())
vi.mock('../stores/boarding', () => ({ board }))
const missions = vi.hoisted(() => ({ day: null }))
vi.mock('../stores/missions', async o => ({ ...(await o()), useMissions: () => missions }))
globalThis.fetch = vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({}) })

const { default: PracticeScreen } = await import('./PracticeScreen')
const { getSections } = await import('../config/tabs')
const { apiFetch } = await import('../lib/api')
const { default: fr } = await import('../locales/fr/index.js')

const SECTIONS = getSections('practice', fr)
const PLATFORM = path => path.split('/').pop()

// A leaf's glide and what arrives with it, waited for by their own end
// once the timer is up.
const settle = async (ms = 620) => {
  await new Promise(r => setTimeout(r, ms))
  await document.fonts.ready
  await Promise.all(document.getAnimations()
    .filter(a => a.effect?.getComputedTiming().iterations !== Infinity)
    .map(a => a.finished.catch(() => {})))
}
// The shell's frame without the shell: the content column beside a
// rail's width of nothing, which is what the desk leaves a screen.
function Where() {
  const { pathname, search } = useLocation()
  return <output hidden>{pathname + search}</output>
}
const gate = () => render(
  <LangProvider>
    <MemoryRouter initialEntries={['/practice']}>
      <div className="phone phone--desk">
        <div className="phone__content"><PracticeScreen /></div>
      </div>
      <Where />
    </MemoryRouter>
  </LangProvider>
)
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)]
const box = el => el.getBoundingClientRect()
const leaves = () => $$('.prc-screen > .byobu__leaf')
const doors = () => $$('.prc-leaf__door')
const doorOf = platform => doors().find(d => d.textContent === fr.practiceLeaf[platform])
const openLeaf = () => document.querySelector('.prc-leaf--open')
async function openOn(platform) {
  doorOf(platform).click()
  await settle(400)
  return openLeaf()
}

describe('the Practice gate, a folding screen (plan 370)', () => {
  it('stands a leaf a platform, edge to edge in the window, one of them open', async () => {
    await gate()
    await settle()
    expect(doors().map(d => d.textContent)).toEqual(SECTIONS.map(s => fr.practiceLeaf[PLATFORM(s.path)]))
    const at = leaves().map(box)
    at.slice(1).forEach((b, i) => expect(Math.abs(b.left - at[i].right)).toBeLessThanOrEqual(1))
    expect(document.scrollingElement.scrollHeight).toBeLessThanOrEqual(window.innerHeight + 1)
    // The first opens a gate with no ride behind it, wider than the rest.
    expect(leaves().map(l => l.classList.contains('prc-leaf--open'))).toEqual(SECTIONS.map((_, i) => i === 0))
    expect(at[0].width).toBeGreaterThan(at[1].width * 3)
    expect(document.querySelectorAll('.prc-screen .byobu__picture')).toHaveLength(1)
    // Every name whole on its leaf.
    for (const door of doors()) {
      const [d, l] = [door, door.closest('.byobu__leaf')].map(box)
      expect(door.scrollWidth, door.textContent).toBeLessThanOrEqual(door.clientWidth + 1)
      expect(d.bottom, door.textContent).toBeLessThanOrEqual(l.bottom)
    }
    // The plates and their patterned corners are the phone's.
    expect(document.querySelector('.plate')).toBeNull()
  })

  it('opens a leaf in its place, the others closing over the same picture', async () => {
    await gate()
    await settle()
    const picture = document.querySelector('.byobu__picture')
    const was = box(picture)
    const leaf = await openOn('dictation')
    expect($$('.prc-leaf--open')).toHaveLength(1)
    expect(leaf.querySelector('.prc-leaf__door').getAttribute('aria-expanded')).toBe('true')
    expect(document.getElementById(leaf.querySelector('.prc-leaf__door').getAttribute('aria-controls'))).not.toBeNull()
    expect(document.querySelector('.byobu__picture')).toBe(picture)
    expect(Math.round(box(picture).left)).toBe(Math.round(was.left))
    expect(Math.round(box(picture).width)).toBe(Math.round(was.width))
  })

  it('walks the leaves with the arrows', async () => {
    await gate()
    await settle()
    doors()[0].focus()
    document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }))
    expect(document.activeElement).toBe(doors()[1])
  })

  it('lays the run\'s own card on the open leaf, whole, with what the run asks', async () => {
    await gate()
    await settle()
    const read = {
      reading: ['.prc-spec__jp', CARDS.reading.N4.card.jp],
      comprehension: ['.prc-spec__title', CARDS.comprehension.N4.card.title],
      translation: ['.prc-spec__prompt', CARDS.translation.N4.card.en],
      composition: ['.prc-spec__jp', CARDS.composition.N4.card.jp],
      conversation: ['.prc-spec__jp', CARDS.conversation.N4.card.opener],
      exam: ['.prc-spec__mark', CARDS.exam.N4.card.vocab.word],
      speaking: ['.prc-spec__prompt', CARDS.speaking.N4.card.translation],
    }
    for (const section of SECTIONS) {
      const platform = PLATFORM(section.path)
      const leaf = await openOn(platform)
      const paper = leaf.querySelector('.prc-spec')
      expect(leaf.querySelector('.prc-leaf__how').textContent, platform).toBe(fr.practiceLeafSay[platform])
      expect(paper.scrollHeight, platform).toBeLessThanOrEqual(paper.clientHeight + 1)
      expect(paper.scrollWidth, platform).toBeLessThanOrEqual(paper.clientWidth + 1)
      if (read[platform]) expect(paper.querySelector(read[platform][0]).textContent, platform).toBe(read[platform][1])
      expect(box(leaf.querySelector('.prc-leaf__foot')).bottom, platform).toBeLessThanOrEqual(box(leaf).bottom)
    }
    // The drill's cells are its own; it asks for no sample.
    expect(apiFetch.mock.calls.some(([path]) => path.startsWith('/api/station/drill'))).toBe(false)
  })

  it('holds every grade\'s card whole, N1\'s longest sentences too', async () => {
    try {
      for (const grade of ['N5', 'N3', 'N2', 'N1']) {
        learner.grade = grade
        const screen = await gate()
        await settle(200)
        for (const door of doors()) {
          door.click()
          await settle(100)
          const paper = openLeaf().querySelector('.prc-spec')
          const what = `${grade} ${door.textContent}`
          expect(paper.textContent, what).not.toBe('')
          expect(paper.scrollHeight, what).toBeLessThanOrEqual(paper.clientHeight + 1)
          expect(paper.scrollWidth, what).toBeLessThanOrEqual(paper.clientWidth + 1)
        }
        await screen.unmount()
      }
    } finally {
      learner.grade = 'N4'
    }
  }, 40000)

  // Speaking is one leaf and two exercises (plan 372): the switch under its
  // line turns the card, the words and what the button boards.
  it('turns Speaking\'s leaf from one of its exercises to the other', async () => {
    await gate()
    await settle()
    const leaf = await openOn('speaking')
    const turns = $$('.prc-leaf__turn [role="radio"]', leaf)
    expect(turns.map(b => b.textContent)).toEqual([fr.speakingQuick, fr.speakingShadow])
    // The ring keeps its drawing inside it, and each name its one line.
    const dial = box(leaf.querySelector('.prc-spec .spk-dial'))
    const wave = $$('.prc-spec .spk-dial i', leaf).map(box)
    expect(Math.min(...wave.map(b => b.left))).toBeGreaterThan(dial.left)
    expect(Math.max(...wave.map(b => b.right))).toBeLessThan(dial.right)
    for (const b of turns) expect(b.scrollWidth, b.textContent).toBeLessThanOrEqual(b.clientWidth + 1)
    board.mockClear()
    leaf.querySelector('.prc-leaf__go').click()
    turns[1].click()
    await settle(200)
    expect(leaf.querySelector('.prc-leaf__how').textContent).toBe(fr.practiceLeafSay.shadowing)
    expect(leaf.querySelector('.prc-spec .spk-mel')).not.toBeNull()
    expect(leaf.querySelector('.prc-spec').textContent).toContain(CARDS.speaking.N4.card.shadow.jp)
    leaf.querySelector('.prc-leaf__go').click()
    const boarded = []
    for (const [ride] of board.mock.calls) {
      ride()
      await settle(60)
      boarded.push(document.querySelector('output').textContent)
    }
    expect(boarded).toEqual(['/practice/speaking/N4', '/practice/speaking/shadowing/N4'])
    beginDeparture.mockClear()
    leaf.querySelector('.prc-leaf__more').click()
    expect(beginDeparture.mock.calls[0][0].path).toBe('/practice/speaking?exercise=shadowing&level=N4')
    // No other platform has a second exercise to turn to.
    expect((await openOn('dictation')).querySelector('.prc-leaf__turn')).toBeNull()
  })

  it('keeps every name whole on its leaf, in every language', async () => {
    try {
      for (const lang of ['en', 'es', 'es-ES', 'id', 'fr']) {
        localStorage.setItem('lang', lang)
        const screen = await gate()
        await settle(200)
        for (const door of doors()) {
          const what = `${lang} ${door.textContent}`
          expect(door.scrollWidth, what).toBeLessThanOrEqual(door.clientWidth + 1)
          expect(box(door).height, what).toBeLessThanOrEqual(2.5 * parseFloat(getComputedStyle(door).lineHeight))
        }
        await screen.unmount()
      }
    } finally {
      localStorage.setItem('lang', 'fr')
    }
  })

  // Plan 290's rule, on the desk: the button boards the run itself, at the
  // grade the leaf shows; the station behind it is the quiet link.
  it('boards the run at the grade shown, on the button and on Enter', async () => {
    await gate()
    await settle()
    const leaf = await openOn('reading')
    board.mockClear()
    leaf.querySelector('.prc-leaf__go').click()
    expect(board).toHaveBeenCalledTimes(1)
    const grades = $$('.prc-leaf__grades [role="radio"]', leaf)
    expect(grades.map(g => g.textContent)).toEqual(['N5', 'N4', 'N3', 'N2', 'N1'])
    expect(grades[1].getAttribute('aria-checked')).toBe('true')
    grades[2].click()
    await settle(200)
    expect(openLeaf().querySelector('.prc-spec__jp').textContent).toBe(CARDS.reading.N3.card.jp)
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
    expect(board).toHaveBeenCalledTimes(2)
  })

  it('leads to the station at that grade from the link beside the grades', async () => {
    await gate()
    await settle()
    const leaf = await openOn('translation')
    beginDeparture.mockClear()
    leaf.querySelector('.prc-leaf__more').click()
    const section = SECTIONS.find(s => s.path === '/practice/translation')
    expect(beginDeparture.mock.calls[0][0].path).toBe('/practice/translation/levels?level=N4')
    expect(playAnnouncement).toHaveBeenCalledWith(section.clip)
  })

  it('opens the leaf the day\'s mission asks for, from the head', async () => {
    missions.day = { missions: [{ id: 4, kind: 'composition', target: 1, progress: 0, reward: 8, done: false }] }
    try {
      await gate()
      await settle()
      document.querySelector('.desk-head .prc-mission').click()
      await settle(400)
      expect(openLeaf().querySelector('.prc-leaf__door').textContent).toBe(fr.practiceLeaf.composition)
    } finally {
      missions.day = null
    }
  })

  // ── 案内 (plan 100) ──
  it('marks the first platform and the exam for the guide', async () => {
    await gate()
    await settle()
    const nameOf = sel => $$(sel).map(l => l.querySelector('.prc-leaf__door').textContent)
    expect(nameOf('[data-guide="practice.plate"]')).toEqual([fr.practiceLeaf[PLATFORM(SECTIONS[0].path)]])
    expect(nameOf('[data-guide="practice.exam"]')).toEqual([fr.practiceLeaf.exam])
  })
})
