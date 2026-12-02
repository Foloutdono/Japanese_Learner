import { describe, it, expect } from 'vitest'
import { render } from 'vitest-browser-react'
// The print's rule is the stylesheet's (main.jsx imports it).
import '../../index.css'
import { Sheet } from './Sheet'

// ── The print under a sheet ────────────────────────────────────
// A phone's WebView that keeps Today's print rastered behind a sheet
// drops tiles: the sheet's lower half and its scrim go unpainted, and
// the gate and the tab bar show through, flickering. A sheet raises
// `data-sheet` on the document and the print's art lets go while it is
// up. A sheet over a sheet must not lower the flag when the top one
// closes.

const flagged = () => document.documentElement.hasAttribute('data-sheet')

function Frame({ top = false, bottom = true }) {
  return (
    <>
      <div className="tpr"><div className="tpr__art" data-testid="art" /></div>
      <Sheet open={bottom} onClose={() => {}} title="Service du jour">
        <button type="button">one</button>
      </Sheet>
      <Sheet open={top} over onClose={() => {}} title="Over">
        <button type="button">two</button>
      </Sheet>
    </>
  )
}

describe('the print under a sheet', () => {
  it('hides the art while a sheet is open and shows it again after', async () => {
    const screen = await render(<Frame bottom={false} />)
    const art = () => getComputedStyle(screen.getByTestId('art').element()).visibility
    expect(flagged()).toBe(false)
    expect(art()).toBe('visible')

    await screen.rerender(<Frame bottom />)
    expect(flagged()).toBe(true)
    expect(art()).toBe('hidden')

    await screen.rerender(<Frame bottom={false} />)
    expect(flagged()).toBe(false)
    expect(art()).toBe('visible')
  })

  it('keeps the flag while a sheet is left over another', async () => {
    const screen = await render(<Frame bottom />)
    await screen.rerender(<Frame bottom top />)
    expect(flagged()).toBe(true)
    await screen.rerender(<Frame bottom top={false} />)
    expect(flagged()).toBe(true)
    await screen.rerender(<Frame bottom={false} top={false} />)
    expect(flagged()).toBe(false)
  })
})
