// ── What a colour is read on ──
// The station's surfaces are printed (plan 368): a sheet is a tone under
// its fibres, a bar is the sky graded, a chip that is on is gold leaf. A
// guard that composites background-color alone reads straight through them
// to the page. This reads the paint itself: every stop of every gradient
// laid over what is under it, and hands back the lightest and the darkest
// ground the element can stand on. A picture (url()) is passed over: the
// papers' fibres are a few hundredths of white, and a view is never read on.

import views from '../components/chrome/views.json'

const canvas = document.createElement('canvas')
canvas.width = canvas.height = 4
const ctx = canvas.getContext('2d', { willReadFrequently: true })

/** `colour` laid over the opaque `[r, g, b]`. */
export function over(colour, [r, g, b]) {
  ctx.globalAlpha = 1
  ctx.fillStyle = `rgb(${r}, ${g}, ${b})`
  ctx.fillRect(0, 0, 4, 4)
  ctx.fillStyle = colour
  ctx.fillRect(0, 0, 4, 4)
  return Array.from(ctx.getImageData(0, 0, 1, 1).data).slice(0, 3)
}

export const luminance = ([r, g, b]) => {
  const f = v => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4 }
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b)
}
export const contrast = (a, b) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}

/** A comma list cut at its own commas, never inside a function. */
export function cut(list) {
  const out = []
  let depth = 0, from = 0
  for (let i = 0; i < list.length; i++) {
    if (list[i] === '(') depth++
    else if (list[i] === ')') depth--
    else if (list[i] === ',' && !depth) { out.push(list.slice(from, i).trim()); from = i + 1 }
  }
  out.push(list.slice(from).trim())
  return out
}

const COLOUR = /rgba?\([^()]*\)|color\([^()]*\)|hsla?\([^()]*\)|#[0-9a-f]{3,8}\b|\btransparent\b/gi

// Where the words of an element stand: a wipe is strongest at a print's
// head, and what is written under it is not read on that.
function linesOf(el) {
  const range = document.createRange()
  range.selectNodeContents(el)
  const box = range.getBoundingClientRect()
  return box.height ? box : el.getBoundingClientRect()
}

/** The colours a gradient has: every stop of it, or, for one that runs
 *  straight down or up, only those between `from` and `to` of a `height`px box. */
export function stopsOf(image, height = 0, from = 0, to = height) {
  if (!/gradient\(/.test(image)) return []
  const inside = image.slice(image.indexOf('(') + 1, image.lastIndexOf(')'))
  const parts = cut(inside)
  const up = /^(0deg|to top)$/.test(parts[0])
  const down = /^linear-gradient/.test(image) && (up || parts[0].match(COLOUR) || /^(180deg|to bottom)$/.test(parts[0]))
  const all = image.match(COLOUR) || []
  if (!down || !height) return all
  const stops = []
  for (const part of parts) {
    const colour = part.match(COLOUR)?.[0]
    if (!colour) continue
    const at = part.slice(part.indexOf(colour) + colour.length).trim().split(/\s+/).filter(Boolean)
    // A place this does not read (a calc()): every stop, the safe answer.
    if (at.some(a => !/^-?[\d.]+(px|%)$/.test(a))) return all
    for (const a of at.length ? at : [null]) stops.push({ colour, at: a === null ? null : parseFloat(a) / (a.endsWith('%') ? 100 : height) })
  }
  if (stops[0].at === null) stops[0].at = 0
  if (stops.at(-1).at === null) stops.at(-1).at = 1
  for (let i = 1; i < stops.length; i++) {
    if (stops[i].at !== null) continue
    let k = i
    while (stops[k].at === null) k++
    for (let n = i; n < k; n++) stops[n].at = stops[i - 1].at + (stops[k].at - stops[i - 1].at) * (n - i + 1) / (k - i + 1)
  }
  const strip = document.createElement('canvas')
  strip.width = 1
  strip.height = 200
  const paint = strip.getContext('2d', { willReadFrequently: true })
  const wash = up ? paint.createLinearGradient(0, 200, 0, 0) : paint.createLinearGradient(0, 0, 0, 200)
  let last = 0
  for (const s of stops) { last = Math.min(1, Math.max(last, s.at)); wash.addColorStop(last, s.colour) }
  paint.fillStyle = wash
  paint.fillRect(0, 0, 1, 200)
  const row = y => Math.min(199, Math.max(0, Math.round((y / height) * 199)))
  const [a, b] = [row(from), row(to)]
  return [0, 0.25, 0.5, 0.75, 1].map(k => {
    const [r, g, bl, alpha] = paint.getImageData(0, Math.round(a + (b - a) * k), 1, 1).data
    return `rgba(${r}, ${g}, ${bl}, ${alpha / 255})`
  })
}

const clear = c => !c || c === 'transparent' || /^rgba\(.*, 0\)$/.test(c)
const extremes = set => {
  const by = [...set].sort((a, b) => luminance(a) - luminance(b))
  return by.length < 3 ? by : [by[0], by.at(-1)]
}

/** What one element paints, over each ground in `under`, where `lines` stand. */
function painted(node, under, lines) {
  const style = getComputedStyle(node)
  let set = under
  if (!clear(style.backgroundColor)) set = set.map(g => over(style.backgroundColor, g))
  if (style.backgroundImage === 'none') return set
  const sizes = cut(style.backgroundSize)
  const repeats = cut(style.backgroundRepeat)
  const images = cut(style.backgroundImage)
  const box = node.getBoundingClientRect()
  // The first layer is the top one: from the last up.
  for (let i = images.length - 1; i >= 0; i--) {
    const whole = /^(auto|cover|100% 100%|100%)$/.test(sizes[i % sizes.length])
    const stops = stopsOf(images[i], whole ? box.height : 0, lines.top - box.top, lines.bottom - box.top)
    if (!stops.length) continue
    // A layer cut to a part of the box leaves the ground beside it as it was.
    const part = !whole && /no-repeat/.test(repeats[i % repeats.length])
    set = extremes([...(part ? set : []), ...set.flatMap(g => stops.map(c => over(c, g)))])
  }
  return set
}

/** The grounds under `el`: its own paint included, or its parent's up. */
export function groundsOf(el, { own = true } = {}) {
  const chain = []
  const lines = linesOf(el)
  for (let n = own ? el : el.parentElement; n; n = n.parentElement) chain.push(n)
  return chain.reduceRight((set, node) => painted(node, set, lines), [[255, 255, 255]])
}

/** The view behind a stage (StationView), from `from` to `to` pixels down
 *  the screen: the sky of every season's print, held as close as the sheet
 *  holds it, under the band wiped over its head, where a run's own head is
 *  written. */
export function skyBetween(from, to) {
  const root = document.documentElement
  const was = root.dataset.chrome
  root.dataset.chrome = 'stage'
  const view = document.createElement('div')
  view.className = 'view'
  const print = document.createElement('span')
  print.className = 'view__print'
  view.append(print)
  document.body.append(view)
  const height = view.getBoundingClientRect().height
  const drawn = height * parseFloat(getComputedStyle(print).backgroundSize.split(' ').at(-1)) / 100
  const wash = cut(getComputedStyle(view, '::after').backgroundImage).reverse()
  const hour = root.getAttribute('data-theme') === 'light' ? 'day' : 'night'
  const set = Object.entries(views.skies).filter(([name]) => name.endsWith(hour)).flatMap(([, sky]) => {
    view.style.backgroundImage = sky
    const under = stopsOf(getComputedStyle(view).backgroundImage, drawn, from, to).map(c => over(c, [255, 255, 255]))
    return wash.reduce((grounds, layer) => {
      const stops = stopsOf(layer, height, from, to)
      return stops.length ? extremes(grounds.flatMap(g => stops.map(c => over(c, g)))) : grounds
    }, under)
  })
  view.remove()
  if (was === undefined) delete root.dataset.chrome
  else root.dataset.chrome = was
  return extremes(set)
}
