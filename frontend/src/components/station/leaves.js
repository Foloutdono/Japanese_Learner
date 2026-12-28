// 屏風 — a folding screen's geometry (plan 370, FoldingScreen.jsx): all of it
// in percent of the screen, so nothing is measured.

/** Where each leaf stands: [{ x, w }] in percent. */
export function leavesOf(widths) {
  const total = widths.reduce((a, b) => a + b, 0)
  let at = 0
  return widths.map(w => {
    const leaf = { x: (at / total) * 100, w: (w / total) * 100 }
    at += w
    return leaf
  })
}

export const pct = n => `${Math.round(n * 1000) / 1000}%`

/** The screen's outline: up at every other fold, from the first edge. */
export function outline(leaves) {
  const edges = [...leaves.map(l => l.x), 100]
  const top = edges.map((x, i) => `${pct(x)} ${i % 2 ? 'var(--byobu-z)' : '0'}`)
  const foot = edges.map((x, i) => `${pct(x)} ${i % 2 ? 'calc(100% - var(--byobu-z))' : '100%'}`).reverse()
  return `polygon(${[...top, ...foot].join(', ')})`
}
