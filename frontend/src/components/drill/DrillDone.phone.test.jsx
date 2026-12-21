import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render } from 'vitest-browser-react'
import { MemoryRouter } from 'react-router-dom'
import { LangProvider } from '../../LangContext'
import '../../index.css'

// ── 練習帳 — the written sheet on white paper (plan 353e) ───────────
// The sheet is washi on the screen; a printer wastes ink on that tint,
// so a switch under the marks' whitens the page, for the preview and
// every file it makes, and the device keeps the choice.

const sheet = vi.hoisted(() => ({
  drawSheet: vi.fn(async c => c),
  printSheet: vi.fn(async () => 'printed'),
  saveSheet: vi.fn(async () => 'saved'),
  shareSheet: vi.fn(async () => 'shared'),
}))
vi.mock('../../lib/drillSheet', () => sheet)

import { DrillDone } from './DrillDone'

const cell = { lines: [], ms: 1000, misses: 0, given: [] }
const RESULT = {
  ms: 60000, end: new Date('2026-12-21T15:00:00'), sheet: 3, paid: true,
  rows: [{ kanji: { char: '山', level: 'N5', meaning: 'mountain', readings: 'サン・やま', strokes: ['M10,10L90,90'], words: [] }, cells: Array(16).fill(cell) }],
}

const mount = () => render(
  <MemoryRouter><LangProvider><DrillDone result={RESULT} onAgain={() => {}} /></LangProvider></MemoryRouter>,
)

beforeEach(() => {
  localStorage.setItem('lang', 'en')
  localStorage.removeItem('drill.white')
  Object.values(sheet).forEach(f => f.mockClear())
})

describe('the written sheet, on a phone', () => {
  it('draws on washi until the learner asks for white paper, and prints that', async () => {
    const screen = await mount()
    await vi.waitFor(() => expect(sheet.drawSheet).toHaveBeenCalled())
    expect(sheet.drawSheet.mock.lastCall[1].white).toBe(false)
    const toggle = screen.getByRole('switch', { name: 'White paper, for printing' })
    await expect.element(toggle).toHaveAttribute('aria-checked', 'false')
    await toggle.click()
    await expect.element(toggle).toHaveAttribute('aria-checked', 'true')
    await vi.waitFor(() => expect(sheet.drawSheet.mock.lastCall[1].white).toBe(true))
    await screen.getByRole('button', { name: 'Save image' }).click()
    await vi.waitFor(() => expect(sheet.saveSheet).toHaveBeenCalledTimes(1))
    expect(sheet.saveSheet.mock.lastCall[0].white).toBe(true)
    expect(localStorage.getItem('drill.white')).toBe('1')
  })

  it('keeps the choice for the next sheet', async () => {
    localStorage.setItem('drill.white', '1')
    const screen = await mount()
    await expect.element(screen.getByRole('switch', { name: 'White paper, for printing' })).toHaveAttribute('aria-checked', 'true')
    await vi.waitFor(() => expect(sheet.drawSheet.mock.lastCall[1].white).toBe(true))
  })
})
