import { describe, it, expect } from 'vitest'
import '../../../index.css'
import { liftLayer } from './liftPrint'
import { PRINT } from './usePrint'

// ── The print's moving texture, within a budget ────────────────────
// Lifted (plan 208), every moving part of a print is a box the
// compositor moves, and a box it moves is a texture it keeps, as large
// as what the box draws, at the screen's density. A phone's WebView has
// a budget for them, and past it drops tiles: on the first evening of
// winter (2026-12-02) Today flickered without end, the gate and the tab
// bar showing through the sheets. The evening snow (暮雪) had been drawn
// as eighteen sheets the width of the print, seven and a half frames of
// moving texture on a phone, where no print before it asked more than
// five. A season arrives on its date and no deploy carries it, so the
// budget is held here, on every print the year shows, before a month
// turns it on.
//
// The measure: for each moving box, the area of what it draws itself
// (a box inside it that moves is its own), as a share of the frame;
// summed over the print. The budget is the most a print had shipped at
// without a fault (the summer's night, 4.93): a print that needs more
// redraws its part on fewer, denser boxes (scripts/today-print/s3_air.py's
// snowfall, which now asks 4.14).

const BUDGET = 5
const PRINTS = Object.keys(PRINT.prints)
const DEVICES = ['phone', 'desk']
const LAYERS = ['sky', 'back', 'front']

const moves = el => el.classList.contains('tpr-lift')
  && [...el.classList].some(c => c !== 'tpr-lift' && c.startsWith('tpr-'))

function ownArea(box) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity
  for (const run of box.querySelectorAll('.tpr-lift__run')) {
    let up = run.parentElement
    while (up && !moves(up)) up = up.parentElement
    if (up !== box) continue
    const r = run.getBoundingClientRect()
    if (!r.width || !r.height) continue
    x0 = Math.min(x0, r.left); y0 = Math.min(y0, r.top)
    x1 = Math.max(x1, r.right); y1 = Math.max(y1, r.bottom)
  }
  return x0 === Infinity ? 0 : (x1 - x0) * (y1 - y0)
}

async function movingTexture(key) {
  const doc = await (await fetch(`/today/print/${PRINT.rev}/${key}.json`)).json()
  const host = document.createElement('div')
  host.style.cssText = `position:relative;width:${doc.w}px;height:${doc.h}px;overflow:hidden`
  document.body.appendChild(host)
  let sum = 0
  try {
    for (const name of LAYERS) {
      const layer = document.createElement('div')
      // The print at its own size: one pixel to its unit.
      layer.style.cssText = `position:absolute;inset:0;--tpr-zoom:1;--tpr-w:${doc.w};--tpr-h:${doc.h}`
      layer.innerHTML = `<svg viewBox="0 0 ${doc.w} ${doc.h}" style="position:absolute;inset:0;width:100%;height:100%">${doc.layers[name]}</svg>`
      host.appendChild(layer)
      layer.innerHTML = `<div class="tpr-lift__root">${liftLayer(layer.firstChild)}</div>`
      for (const box of layer.querySelectorAll('.tpr-lift')) {
        if (moves(box)) sum += ownArea(box)
      }
    }
  } finally {
    host.remove()
  }
  return sum / (doc.w * doc.h)
}

describe('the print asks the compositor for no more than it can keep', () => {
  for (const device of DEVICES) {
    it(`every ${device} print`, async () => {
      const over = []
      for (const name of PRINTS) {
        const frames = await movingTexture(`${name}-${device}`)
        if (frames > BUDGET) over.push(`${name}: ${frames.toFixed(2)} frames`)
      }
      expect(over).toEqual([])
    }, 60000)
  }
})
