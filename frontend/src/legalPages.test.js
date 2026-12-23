import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { flagSvg } from './components/ui/flags.js'
import { DREAM_DAY, DREAM_LIT, DREAM_NIGHT } from '../landing/tokens.mjs'

// ── The privacy policy and the account-deletion page (plan 302) ──
// Two static pages in public/, written by hand, each with its switch
// between the three languages. Their flags are copies of the app's
// (components/ui/flags.js), pasted as SVG because nothing builds these
// pages: this holds every copy to the one the app draws, so a flag
// changed there cannot stay old here.

const read = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8')
const LANGS = { fr: 'Français', en: 'English', es: 'Español' }

describe.each(['public/privacy.html', 'public/delete-account.html'])('%s', path => {
  const html = read(path)
  const nav = html.slice(html.indexOf('<nav class="lang"'), html.indexOf('</nav>', html.indexOf('<nav class="lang"')))

  it('switches between every language, each beside the app’s own flag', () => {
    for (const [code, name] of Object.entries(LANGS)) {
      // The flag, then the name (the privacy policy's pill also carries
      // the code it shows under 360px instead).
      const after = nav.slice(nav.indexOf(flagSvg(code)) + flagSvg(code).length)
      expect(nav, code).toContain(flagSvg(code))
      expect(after.replace('<span class="lang__name">', '').startsWith(name), code).toBe(true)
      expect(html, `#${code}`).toContain(`<section id="${code}" lang="${code}">`)
    }
    expect(nav.match(/<svg /g)).toHaveLength(Object.keys(LANGS).length)
  })

  // The landing page they stand beside opens in Dream lake (plan 358):
  // so do they, for a visitor, over the station's paper they carry.
  it('wears the landing page\'s style for a visitor, the station\'s for whoever keeps it', () => {
    const script = html.match(/<script>([\s\S]*?)<\/script>/)[1]
    const worn = (kept, light = false) => {
      const attrs = {}
      const localStorage = Object.assign(Object.create({ getItem: key => kept[key] ?? null }), kept)
      new Function('document', 'localStorage', 'matchMedia', script)(
        { documentElement: { setAttribute: (name, value) => { attrs[name] = value } } }, localStorage, () => ({ matches: light }))
      return attrs
    }
    expect(worn({})).toEqual({ 'data-theme': 'dark', 'data-skin': 'dream' })
    expect(worn({ 'jp-skin': 'dream', 'jp-theme': 'light', 'sb-x-auth-token': '{}' })).toEqual({ 'data-theme': 'light', 'data-skin': 'dream' })
    expect(worn({ 'jp-skin': 'station' }, true)).toEqual({ 'data-theme': 'light' })
    expect(worn({ 'sb-x-auth-token': '{}' })).toEqual({ 'data-theme': 'dark' })
    expect(html.indexOf('/landing/legal.css')).toBeGreaterThan(html.indexOf('</style>'))
  })
})

it('the legal pages\' Dream lake is written in the app\'s own inks', () => {
  const css = read('public/landing/legal.css')
  const block = head => css.slice(css.indexOf(`${head} {`), css.indexOf('}', css.indexOf(`${head} {`)))
  for (const [head, tokens] of [[':root[data-skin="dream"]', DREAM_NIGHT], [':root[data-skin="dream"][data-theme="light"]', { ...DREAM_LIT, ...DREAM_DAY }]]) {
    for (const [name, token] of [['--bg', '--bg-main'], ['--ink', '--text-primary'], ['--dim', '--text-secondary'], ['--gold', '--accent2']]) {
      expect(block(head), `${head} ${name}`).toContain(`${name}: ${tokens[token]};`)
    }
  }
})
