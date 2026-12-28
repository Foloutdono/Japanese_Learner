// 和柄 — the patterns a line's plate is printed with (plan 369): each a tile
// of white lines, laid over the line's pigment in the stylesheet
// (--line-pattern). Drawn from their constructions, so a tile meets itself
// on every side.
const n = v => String(Math.round(v * 100) / 100)
const tile = (w, h, body, stroke = 1) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${n(w)}" height="${n(h)}" viewBox="0 0 ${n(w)} ${n(h)}"><g fill="none" stroke="#fff" stroke-width="${stroke}">${body}</g></svg>\n`

// 七宝 — rings that share their quarters.
function shippo() {
  const ring = (x, y) => `<circle cx="${x}" cy="${y}" r="11"/>`
  return tile(22, 22, [[0, 0], [22, 0], [0, 22], [22, 22], [11, 11]].map(([x, y]) => ring(x, y)).join(''))
}

// 青海波 — fans of the sea, each row over the last: an arc is drawn only
// where the fans of the rows below leave it bare.
function seigaiha() {
  const R = 12, STEP = 6
  const covers = [[-R, STEP], [R, STEP], [0, 2 * STEP]]
  const bare = (r, a) => {
    const x = r * Math.cos(a), y = -r * Math.sin(a)
    return covers.every(([dx, dy]) => Math.hypot(x - dx, y - dy) >= R - 0.4)
  }
  let body = ''
  for (let row = 0; row < 5; row++) {
    for (let col = -1; col < 3; col++) {
      const cx = col * 2 * R + (row % 2 ? 0 : R), cy = row * STEP
      for (const r of [11.4, 8, 4.6]) {
        const on = Array.from({ length: 181 }, (_, i) => bare(r, Math.PI * i / 180))
        for (let i = 0; i < 181; i++) {
          if (!on[i] || on[i - 1]) continue
          let j = i
          while (on[j + 1]) j++
          if (j - i < 3) continue
          const at = d => `${n(cx + r * Math.cos(Math.PI * d / 180))} ${n(cy - r * Math.sin(Math.PI * d / 180))}`
          body += `M${at(i)}A${r} ${r} 0 0 0 ${at(j)}`
        }
      }
    }
  }
  return tile(2 * R, 2 * STEP, `<path d="${body}"/>`)
}

// 麻の葉 — the hemp leaf: triangles, each joined to its middle.
function asanoha() {
  const side = 28, high = side * Math.sqrt(3) / 2
  let d = ''
  const leaf = pts => {
    const mx = (pts[0][0] + pts[1][0] + pts[2][0]) / 3, my = (pts[0][1] + pts[1][1] + pts[2][1]) / 3
    d += `M${pts.map(p => p.map(n).join(' ')).join('L')}Z`
    for (const [x, y] of pts) d += `M${n(mx)} ${n(my)}L${n(x)} ${n(y)}`
  }
  for (let row = 0; row < 2; row++) {
    for (let col = -1; col < 2; col++) {
      const x = col * side + (row ? side / 2 : 0), y = row * high
      leaf([[x, y], [x + side, y], [x + side / 2, y + high]])
      leaf([[x + side / 2, y + high], [x + side * 1.5, y + high], [x + side, y]])
    }
  }
  return tile(side, 2 * high, `<path d="${d}"/>`, 0.9)
}

// 亀甲 — the tortoise's shell, a hexagon in each hexagon.
function kikko() {
  const r = 9, w = r * Math.sqrt(3)
  let d = ''
  const hex = (cx, cy, k) => { d += `M${[0, 1, 2, 3, 4, 5].map(i => `${n(cx + k * Math.sin(Math.PI * i / 3))} ${n(cy - k * Math.cos(Math.PI * i / 3))}`).join('L')}Z` }
  for (const [cy, off] of [[0, 0], [1.5 * r, w / 2], [3 * r, 0]]) for (const col of [-1, 0, 1]) for (const k of [r, r * 0.52]) hex(col * w + off, cy, k)
  return tile(w, 3 * r, `<path d="${d}"/>`, 0.9)
}

// 矢絣 — the arrow's feathers.
function yagasuri() {
  return tile(28, 26, '<g fill="#fff" stroke="none"><path fill-opacity=".55" d="M0 0L7 6V26L0 20ZM7 6L14 0V20L7 26Z"/><path fill-opacity=".9" d="M14 13L21 19V39L14 33ZM21 19L28 13V33L21 39ZM14 -13L21 -7V13L14 7ZM21 -7L28 -13V7L21 13Z"/></g>')
}

// 立涌 — steam, rising.
function tatewaku() {
  return tile(20, 32, '<path d="M4 0C0 8 0 8 4 16S8 24 4 32M16 0C20 8 20 8 16 16S12 24 16 32"/>', 1.2)
}

// 籠目 — the basket's weave.
function kagome() {
  const a = 20, h = a * Math.sqrt(3)
  let d = `M0 ${n(h / 4)}H${a}M0 ${n(3 * h / 4)}H${a}`
  for (let k = -1; k < 3; k++) d += `M${k * a} 0L${(k + 1) * a} ${n(h)}M${k * a} 0L${(k - 1) * a} ${n(h)}`
  return tile(a, h, `<path d="${d}"/>`)
}

// 鱗 — scales. 市松 — the check.
const uroko = () => tile(18, 16, '<path fill="#fff" fill-opacity=".8" stroke="none" d="M0 16L9 0L18 16Z"/>')
const ichimatsu = () => tile(20, 20, '<path fill="#fff" fill-opacity=".7" stroke="none" d="M0 0H10V10H0ZM10 10H20V20H10Z"/>')

export const patterns = () => ({
  asanoha: asanoha(), ichimatsu: ichimatsu(), kagome: kagome(), kikko: kikko(), seigaiha: seigaiha(),
  shippo: shippo(), tatewaku: tatewaku(), uroko: uroko(), yagasuri: yagasuri(),
})
