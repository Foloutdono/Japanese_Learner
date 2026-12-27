import { describe, it, expect } from 'vitest'
import { existsSync, readFileSync } from 'node:fs'
import { SITE_ORIGIN } from '../landing/config.mjs'
import { HOMES, KANJI_PAGE_LEVELS, LANGS, LEVELS, paths, SITEMAPS, X_DEFAULT } from '../reference/config.mjs'
import { content } from '../reference/content.mjs'
import { DESCRIPTION_WIDTH, TITLE_WIDTH, widthOf } from '../reference/render.mjs'
import { KANA_REV, referenceSite } from '../reference/site.mjs'
import { STRINGS } from '../reference/strings.mjs'
import { PAGES } from './lib/arrival.js'
import { DREAM_REV, STATION_REV } from './skin/art.js'
import en from './locales/en/index.js'
import fr from './locales/fr/index.js'
import es from './locales/es/index.js'
import id from './locales/id/index.js'

// The public reference (plan 365, frontend/reference/): every page the web
// build writes, rendered and read as a search engine reads it. What is
// held here is what a crawler punishes and nobody looking at one page
// would see: a dead link, two pages under one title, a page with nothing
// on it, a language that names an address no page answers.

const LOCALES = { en, fr, es, id }
const { files, addresses } = referenceSite()
const open = address => files.get(addresses.get(address))()
const pub = path => existsSync(new URL(`../public${path}`, import.meta.url))
const un = s => s.replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&')

// Each page once: the head, the links and the words of its sheet.
const read = [...addresses.keys()].map(address => {
  const html = open(address)
  const one = re => un(html.match(re)?.[1] ?? '')
  const main = html.slice(html.indexOf('<main'), html.indexOf('</main>'))
  return {
    address,
    lang: address.split('/')[1],
    title: one(/<title>([^<]+)<\/title>/),
    description: one(/<meta name="description" content="([^"]+)"/),
    canonical: one(/<link rel="canonical" href="([^"]+)"/),
    alternates: Object.fromEntries([...html.matchAll(/hreflang="([^"]+)" href="(https:[^"]+)"/g)].map(m => [m[1], m[2]])),
    robots: one(/<meta name="robots" content="([^"]+)"/),
    data: JSON.parse(html.match(/<script type="application\/ld\+json">(.*?)<\/script>/s)[1]),
    links: [...html.matchAll(/ (?:href|src)="(\/[^"?#]*)/g)].map(m => m[1]),
    h1: html.match(/<h1\b/g)?.length ?? 0,
    text: main.replace(/<rt>.*?<\/rt>/g, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' '),
  }
})
const bad = (list, say = p => p.address) => list.slice(0, 8).map(say)

describe('the reference, as a search engine reads it', () => {
  it('has a page per grammar point and per kanji of its levels, in every language', () => {
    const { points, kanjiPages } = content()
    for (const lang of LANGS) {
      for (const p of points) expect(addresses.has(paths.point(lang, p.slug)), p.pattern).toBe(true)
      for (const x of kanjiPages) expect(addresses.has(paths.kanji(lang, x.code)), x.char).toBe(true)
    }
    expect(points.length).toBeGreaterThan(700)
    expect(new Set(kanjiPages.map(x => x.level))).toEqual(new Set(KANJI_PAGE_LEVELS))
    expect(addresses.size).toBe(LANGS.length * (1 + 2 + LEVELS.length * 4 + points.length + kanjiPages.length))
  })

  it('says its own kind to an arrival, never its address (lib/arrival.js)', () => {
    const { points, kanjiPages } = content()
    const kinds = new Map(LANGS.flatMap(lang => [
      ...points.map(p => [paths.point(lang, p.slug), 'grammar']),
      ...kanjiPages.map(x => [paths.kanji(lang, x.code), 'kanji']),
      ...['hiragana', 'katakana'].map(name => [paths.chart(lang, name), 'kana']),
    ]))
    const wrong = [...addresses.keys()].filter(address => !open(address).includes(`P="${kinds.get(address) ?? 'list'}"`))
    expect(wrong.slice(0, 8)).toEqual([])
    for (const kind of [...kinds.values(), 'list']) expect(PAGES).toContain(kind)
  })

  it('leaves no link that leads nowhere', () => {
    const vercel = JSON.parse(readFileSync(new URL('../vercel.json', import.meta.url), 'utf8'))
    const routed = new Set(vercel.rewrites.map(r => r.source))
    const dead = new Set()
    for (const p of read) {
      for (const to of p.links) {
        if (!addresses.has(to) && !files.has(to) && !pub(to) && !routed.has(to) && to !== '/app') dead.add(`${to} (on ${p.address})`)
      }
    }
    expect([...dead].slice(0, 8)).toEqual([])
  })

  it('titles and describes every page in what a result prints, and no two alike', () => {
    expect(bad(read.filter(p => !p.title || widthOf(p.title) > TITLE_WIDTH), p => p.title)).toEqual([])
    expect(bad(read.filter(p => !p.description || widthOf(p.description) > DESCRIPTION_WIDTH), p => p.description)).toEqual([])
    for (const key of ['title', 'description']) {
      const seen = new Map()
      const twice = []
      for (const p of read) {
        if (seen.has(p[key])) twice.push(`${p.address} = ${seen.get(p[key])}`)
        seen.set(p[key], p.address)
      }
      expect(twice.slice(0, 8), key).toEqual([])
    }
  })

  it('names its own address, and the same page in the other languages', () => {
    const at = new Map(read.map(p => [p.canonical, p]))
    expect(bad(read.filter(p => p.canonical !== `${SITE_ORIGIN}${p.address}`))).toEqual([])
    for (const p of read) {
      expect(Object.keys(p.alternates).sort(), p.address).toEqual([...LANGS, 'x-default'].sort())
      expect(p.alternates[p.lang], p.address).toBe(p.canonical)
      expect(p.alternates['x-default'], p.address).toBe(p.alternates[X_DEFAULT])
      // Said both ways, or a search engine reads neither.
      for (const lang of LANGS) expect(at.get(p.alternates[lang])?.alternates, p.address).toEqual(p.alternates)
    }
  })

  it('has one heading, something to read, and nothing a template left empty', () => {
    expect(bad(read.filter(p => p.h1 !== 1))).toEqual([])
    expect(bad(read.filter(p => p.text.length < 400), p => `${p.address} ${p.text.length}`)).toEqual([])
    expect(bad(read.filter(p => /undefined|\[object|\bNaN\b|\bnull\b/.test(p.title + p.description + p.text)))).toEqual([])
    expect(bad(read.filter(p => /noindex/.test(p.robots)))).toEqual([])
  })

  it('tells a search engine the way to it, step by step', () => {
    for (const p of read) {
      const [trail, page] = p.data['@graph']
      expect(trail['@type']).toBe('BreadcrumbList')
      expect(trail.itemListElement.map(i => i.position)).toEqual(trail.itemListElement.map((_, k) => k + 1))
      expect(trail.itemListElement[0].item).toBe(`${SITE_ORIGIN}${HOMES[p.lang]}`)
      expect(trail.itemListElement.at(-1).item).toBe(p.canonical)
      expect(page.inLanguage).toBe(p.lang)
    }
  })
})

describe('its maps', () => {
  it('list every page once, and the site\u2019s index lists every map', () => {
    const listed = SITEMAPS.flatMap(path => [...files.get(path)().matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => m[1]))
    expect(listed.length).toBe(addresses.size)
    expect(new Set(listed)).toEqual(new Set(read.map(p => p.canonical)))
    const index = readFileSync(new URL('../public/sitemap.xml', import.meta.url), 'utf8')
    for (const path of SITEMAPS) expect(index).toContain(`<loc>${SITE_ORIGIN}${path}</loc>`)
  })
})

describe('its words', () => {
  // A lesson read here and in the app names its parts alike.
  it('names a lesson\u2019s sections and registers as the app does', () => {
    const keys = { structure: 'glStructure', rule: 'glRule', use: 'glUse', careful: 'glCareful', confuse: 'glConfuse', madeOf: 'glMadeOf', combines: 'glCombines' }
    for (const lang of LANGS) {
      for (const [own, app] of Object.entries(keys)) expect(STRINGS[lang].gl[own], `${lang} ${own}`).toBe(LOCALES[lang][app])
      expect(STRINGS[lang].registers, lang).toEqual(LOCALES[lang].glRegister)
    }
  })

  it('are written whole in the four languages', () => {
    const shape = o => (o && typeof o === 'object' && !Array.isArray(o)
      ? Object.fromEntries(Object.entries(o).sort().map(([k, v]) => [k, shape(v)]))
      : typeof o)
    for (const lang of LANGS) expect(shape(STRINGS[lang]), lang).toEqual(shape(STRINGS.en))
  })

  it('opens each kind of page on its subject', () => {
    expect(open('/fr/grammaire/te-wa-ikemasen')).toContain('te wa ikemasen')
    expect(open('/es/kanji/99c5')).toContain('estación')
    expect(open('/id/hiragana')).toContain('data-clip="a"')
    expect(open('/en/jlpt/n5/vocabulary')).toMatch(/<h1>The \d+ JLPT N5 words/)
  })
})

describe('its files', () => {
  it('asks for pictures and sounds that are there, at the app\u2019s own revisions', () => {
    const css = files.get([...files.keys()].find(f => f.endsWith('.css')))()
    const js = files.get([...files.keys()].find(f => /^\/reference\/.*\.js$/.test(f)))()
    expect(css).toContain(`/skin/dream/${DREAM_REV}/ground-night.webp`)
    expect(css).toContain(`/skin/station/${STATION_REV}/lake-spring-night.webp`)
    for (const [, path] of css.matchAll(/url\((\/[^)]+)\)/g)) expect(pub(path), path).toBe(true)
    expect(js).toContain(`?v=${KANA_REV}`)
    for (const name of ['hiragana', 'katakana']) {
      for (const [, clip] of open(paths.chart('en', name)).matchAll(/data-clip="([^"]+)"/g)) {
        expect(pub(`/sounds/kanas/${clip}.mp3`), clip).toBe(true)
      }
    }
  })

  it('answers an address with no page in the four languages, out of the index', () => {
    const html = files.get('/404.html')()
    expect(html).toContain('<meta name="robots" content="noindex">')
    for (const lang of LANGS) expect(html).toContain(`href="${paths.index(lang)}"`)
  })
})
