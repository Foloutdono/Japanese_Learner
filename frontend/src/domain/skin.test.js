import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { CHROME_COLOR, DEFAULT_SKIN, SKINS, chromeColor } from './skin'
import { VALUES } from '../lib/track'
import en from '../locales/en'
import fr from '../locales/fr'
import es from '../locales/es'
import id from '../locales/id'

// 衣替え (plan 358): the two styles, and the copies of them that cannot
// import this module.
const HTML = readFileSync(new URL('../../index.html', import.meta.url), 'utf8')

describe('the app\'s styles', () => {
  it('are the station, which is what the app wears unasked, and Dream lake', () => {
    expect(SKINS).toEqual(['station', 'dream'])
    expect(DEFAULT_SKIN).toBe('station')
  })

  it('are named and said in every language', () => {
    for (const t of [en, fr, es, id]) {
      for (const key of ['skin', 'skinHint', 'brdStyleQ', 'brdStyleHint']) expect(t[key], key).toBeTruthy()
      expect(Object.keys(t.skinName)).toEqual(SKINS)
      expect(Object.keys(t.skinSays)).toEqual(SKINS)
      expect(t.brdStop.style).toBeTruthy()
    }
  })

  it('are put on by the first paint, from the store\'s own key, with this module\'s colours', () => {
    const boot = HTML.slice(HTML.indexOf("localStorage.getItem('jp-theme')"), HTML.indexOf('localStorage can throw'))
    expect(boot).toContain("var skin = localStorage.getItem('jp-skin')")
    // Unasked, it is the landing page's own, for who comes from there.
    expect(boot).toContain("var dream = skin === 'dream' || (!skin && /[?&](board|signin)\\b/.test(location.search))")
    expect(boot).toContain("setAttribute('data-skin', 'dream')")
    const said = boot.match(/#[0-9a-f]{6}/g)
    expect(said).toEqual([
      CHROME_COLOR.dream.light, CHROME_COLOR.dream.dark,
      CHROME_COLOR.station.light, CHROME_COLOR.station.dark,
    ])
  })

  it('colour the browser\'s own chrome, the dark one where the theme is not known', () => {
    expect(chromeColor('dream', 'light')).toBe(CHROME_COLOR.dream.light)
    expect(chromeColor('dream', null)).toBe(CHROME_COLOR.dream.dark)
    expect(chromeColor('a-style-of-another-year', 'light')).toBe(CHROME_COLOR.station.light)
  })

  it('are what the trail may say', () => {
    expect([...VALUES.session_start.skin].sort()).toEqual([...SKINS].sort())
    expect([...VALUES.boarding_done.skin].sort()).toEqual([...SKINS].sort())
    for (const skin of SKINS) expect([...VALUES.setting_change.value]).toContain(skin)
  })
})
