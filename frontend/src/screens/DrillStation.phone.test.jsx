import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render } from 'vitest-browser-react'
import { MemoryRouter } from 'react-router-dom'
import { LangProvider } from '../LangContext'
import '../index.css'

// ── 練習帳 — the station's blank sheet (plan 353d) ─────────────────
// Under the departure, a blank sheet of the same kanji to print and
// write by hand: the chosen ones where some are chosen, else as many as
// the foot deals from the source. It asks /api/drill/kanji as the run
// does, and hands the page to the print dialog (an image in the native
// shell), drawn blank.

const TILES = [
  { char: '山', level: 'N5', meaning: 'mountain', met: true },
  { char: '川', level: 'N5', meaning: 'river', met: false },
]
const CARD = c => ({ char: c, level: 'N5', meaning: 'x', readings: 'サン・やま', strokes: ['M10,10L90,90'], words: [] })

const api = vi.hoisted(() => ({ apiJson: vi.fn() }))
vi.mock('../lib/api', async importOriginal => ({ ...(await importOriginal()), apiJson: api.apiJson }))
const sheet = vi.hoisted(() => ({ printSheet: vi.fn(async () => 'printed'), saveSheet: vi.fn(async () => 'saved') }))
vi.mock('../lib/drillSheet', () => sheet)

import DrillStation from './DrillStation'

function mount(path = '/practice/drill?src=N5') {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <LangProvider><DrillStation session={null} /></LangProvider>
    </MemoryRouter>,
  )
}

beforeEach(() => {
  localStorage.setItem('lang', 'en')
  api.apiJson.mockReset()
  api.apiJson.mockImplementation(async url => (url.startsWith('/api/drill/candidates')
    ? { kanji: TILES, most: 5 }
    : { kanji: [CARD('山'), CARD('川')] }))
  sheet.printSheet.mockClear()
})

describe('the drill station, on a phone', () => {
  it('prints a blank sheet of the chosen kanji', async () => {
    const screen = await mount()
    await screen.getByRole('button', { name: /mountain/ }).click()
    await screen.getByRole('button', { name: 'Print a blank sheet' }).click()
    await vi.waitFor(() => expect(sheet.printSheet).toHaveBeenCalledTimes(1))
    const asked = api.apiJson.mock.calls.map(c => c[0]).find(u => u.startsWith('/api/drill/kanji'))
    expect(Object.fromEntries(new URLSearchParams(asked.split('?')[1]))).toMatchObject({ source: 'list', chars: '山' })
    const d = sheet.printSheet.mock.calls[0][0]
    expect(d.blank).toBe(true)
    expect(d.marks).toBe(false)
    expect(d.name).toBeNull()
    expect(d.rows.every(r => r.cells.length === 0)).toBe(true)
  })

  it('deals the count from the source when nothing is chosen', async () => {
    const screen = await mount()
    await expect.element(screen.getByRole('button', { name: /mountain/ })).toBeVisible()
    await screen.getByRole('button', { name: 'Print a blank sheet' }).click()
    await vi.waitFor(() => expect(sheet.printSheet).toHaveBeenCalledTimes(1))
    const asked = api.apiJson.mock.calls.map(c => c[0]).find(u => u.startsWith('/api/drill/kanji'))
    expect(Object.fromEntries(new URLSearchParams(asked.split('?')[1]))).toMatchObject({ source: 'level', level: 'N5' })
  })

  it('says so when the sheet could not be made', async () => {
    sheet.printSheet.mockResolvedValueOnce('failed')
    const screen = await mount()
    await screen.getByRole('button', { name: /mountain/ }).click()
    await screen.getByRole('button', { name: 'Print a blank sheet' }).click()
    await expect.element(screen.getByText('The blank sheet could not be made. Try again.')).toBeVisible()
  })
})
