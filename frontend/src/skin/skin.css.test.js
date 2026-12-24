import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'

// ── 衣替え — a style may not touch the other (plan 360) ──────────
// The station carries no attribute and is drawn by the sheet as it always
// was. What Dream lake adds is two stretches of index.css, the phone's
// and the desk's own, and every rule in them opens on the attribute: a
// rule that forgot it would restyle the station for everybody, and no
// screenshot of Dream lake would show it.
const CSS = readFileSync(new URL('../index.css', import.meta.url), 'utf8')
const between = (open, close) => {
  const from = CSS.indexOf(open)
  const to = CSS.indexOf(close, from)
  expect(from, open).toBeGreaterThan(-1)
  expect(to, close).toBeGreaterThan(from)
  return CSS.slice(from, to)
}
const LAKE = between('/* ═══ 夢 — Dream lake (plan 360)', '/* ═══ 夢 — end of Dream lake ═══ */')
const DESK = between('/* ── 夢 — Dream lake on the desk (plan 360) ──', '/* ── 夢 — end of Dream lake on the desk ── */')

// A stretch's rules: [selector, the at-rules it stands in]. Comments and
// strings go first (a data: url holds braces and semicolons).
function rules(css) {
  const bare = css.replace(/\/\*[\s\S]*?\*\//g, '').replace(/"[^"]*"/g, m => (m === '"dream"' || m === '"light"' || m === '"dark"' ? m : '""'))
  const found = []
  const stack = []
  let head = ''
  for (const ch of bare) {
    if (ch === '{') {
      const sel = head.trim().replace(/\s+/g, ' ')
      stack.push(sel)
      if (!sel.startsWith('@') && !stack.some(s => s.startsWith('@keyframes'))) found.push([sel, stack.slice(0, -1)])
      head = ''
    } else if (ch === '}') { stack.pop(); head = '' } else if (ch === ';') head = ''
    else head += ch
  }
  expect(stack).toEqual([])
  return found
}
// A selector list's parts, a comma inside a :is() or :not() left alone.
function parts(sel) {
  const out = ['']
  let deep = 0
  for (const ch of sel) {
    if (ch === '(') deep++
    if (ch === ')') deep--
    if (ch === ',' && deep === 0) out.push('')
    else out[out.length - 1] += ch
  }
  return out.map(s => s.trim())
}

// Drawn by its own component alone, which the station never renders
// (ui/ChromeNumber), and a wrapper's stand-in that says "not here".
const ITS_OWN = /^\.chrome-num(__d)?\b/
const NEUTRAL = new Set(['.pvp-pagebox'])

describe('Dream lake\'s share of the sheet', () => {
  it.each([['the phone\'s and everybody\'s', () => LAKE], ['the desk\'s', () => DESK]])('opens every rule on the attribute: %s', (_, css) => {
    const strays = rules(css()).flatMap(([sel]) => parts(sel)).filter(s => (
      !s.startsWith(':root[data-skin="dream"]') && !ITS_OWN.test(s) && !NEUTRAL.has(s)
    ))
    expect(strays).toEqual([])
    expect(rules(css()).length).toBeGreaterThan(50)
  })

  it('is the only place that asks for it', () => {
    const rest = CSS.replace(LAKE, '').replace(DESK, '').replace(/\/\*[\s\S]*?\*\//g, '')
    expect(rest).not.toContain('data-skin')
  })

  // A token only this style has is nothing at all in the station.
  it('keeps its own tokens to itself', () => {
    const rest = CSS.replace(LAKE, '').replace(DESK, '').replace(/\/\*[\s\S]*?\*\//g, '')
    const declared = css => new Set([...css.matchAll(/(?:^|[;{\s])(--[\w-]+)\s*:/g)].map(m => m[1]))
    const station = declared(rest)
    const its = [...declared(LAKE + DESK)].filter(name => !station.has(name))
    expect(its).toContain('--r-frame')
    const bare = [...rest.matchAll(/var\(\s*(--[\w-]+)\s*\)/g)].map(m => m[1])
    expect(bare.filter(name => its.includes(name))).toEqual([])
  })

  it('never shouts', () => {
    expect((LAKE + DESK).replace(/\/\*[\s\S]*?\*\//g, '')).not.toContain('!important')
  })
})
