import { describe, it, expect } from 'vitest'
import { readFileSync, existsSync, readdirSync, statSync } from 'node:fs'
import { DARK, LIGHT, SCALE, DREAM_NIGHT, DREAM_LIT, DREAM_DAY } from '../landing/tokens.mjs'
import { PAGE_GLYPHS } from '../landing/fonts/glyphs.mjs'
import { PAGES, SITE_ORIGIN, STORES, PRESENTATION, CLIPS, DREAM_CLIPS, dreamClip } from '../landing/config.mjs'
import { landingFiles, landingVoices } from '../landing/build.mjs'
import { STATION_FACES, DREAM_FACES, forwardScript } from '../landing/page.mjs'
import { sessionKey, APP_ENTRY, BOARD_ENTRY, SIGNIN_ENTRY } from '../landing/config.mjs'
import { STRINGS } from '../landing/strings.mjs'
import { readFacts } from '../landing/content.mjs'

// ── 辻 — the landing page (plan 167) ──
// A static page outside src/ (frontend/landing/, built by
// `npm run landing` into public/landing/), so none of the app's guards
// see it. These are its own: the tokens it copies stay the app's, the
// committed pages stay what the build writes, and what search engines
// read stays whole.

const read = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8')
const css = read('src/index.css')

/** The custom properties declared in the first block opening with `head`. */
function declared(head) {
  const start = css.indexOf(`${head} {`)
  const body = css.slice(start, css.indexOf('\n}', start)).replace(/\/\*[\s\S]*?\*\//g, '')
  return Object.fromEntries([...body.matchAll(/(--[\w-]+):\s*([^;]+);/g)]
    .map(([, name, value]) => [name, value.replace(/\s+/g, ' ').trim()]))
}

describe('the landing page', () => {
  describe('its tokens', () => {
    const root = declared(':root')
    const light = declared(':root[data-theme="light"]')

    it('are the app’s, value for value, in the dark theme and the scales', () => {
      for (const [name, value] of Object.entries({ ...DARK, ...SCALE })) {
        expect(root[name], name).toBe(value)
      }
    })

    it('are the app’s in the washi theme', () => {
      for (const [name, value] of Object.entries(LIGHT)) {
        expect(light[name], name).toBe(value)
      }
    })

    // Dream lake's (plan 360): by night, by day, and on a lit screen,
    // which is read in the day's inks at any hour.
    it.each([
      ['by night', DREAM_NIGHT, ':root[data-skin="dream"]'],
      ['by day', DREAM_DAY, ':root[data-skin="dream"][data-theme="light"]'],
      ['on a lit screen', DREAM_LIT, null],
    ])('are the app’s in Dream lake, %s', (_, tokens, head) => {
      const app = head ? declared(head) : declared(css.slice(css.indexOf(':root[data-skin="dream"][data-theme="light"],\n')).split(' {')[0])
      expect(Object.keys(tokens).length).toBeGreaterThan(5)
      for (const [name, value] of Object.entries(tokens)) expect(app[name], name).toBe(value)
    })
  })

  describe('the committed pages', () => {
    const files = landingFiles()

    // `npm run landing` writes them; a deck change or an edit under
    // frontend/landing/ that was not followed by a build fails here.
    it('are what `npm run landing` writes', () => {
      for (const [path, text] of Object.entries(files)) {
        expect(read(path), `${path} is stale: run npm run landing`).toBe(text)
      }
    })

    // The demos' voices are the app's recipes, bundled: a change to the
    // palette (src/lib/audio/recipes.js, settings.js's trims) not
    // followed by a build fails here, as a deck change does above.
    it('play the app’s own voices, as `npm run landing` bundles them', async () => {
      for (const [path, text] of Object.entries(await landingVoices())) {
        expect(read(path), `${path} is stale: run npm run landing`).toBe(text)
      }
    })

    it('carry their own fonts, scripts and share cards', () => {
      for (const path of ['public/landing/landing.js', 'public/landing/voices.js', ...Object.values(PAGES).map(p => `public${p.ogImage}`),
        ...['400', '500', '700'].map(w => `public/landing/fonts/space-grotesk-latin-${w}-normal.woff2`),
        ...[...STATION_FACES, ...DREAM_FACES].map(([, file]) => `public/landing/fonts/${file}`)]) {
        expect(existsSync(new URL(`../${path}`, import.meta.url)), path).toBe(true)
      }
    })

    // No phone has a rounded Japanese face, so Dream lake's is cut to the
    // glyphs the pages print: one the cut lacks falls back to the phone's
    // own face in the middle of a word.
    it('cut their rounded Japanese to every glyph they print', () => {
      expect(existsSync(new URL('../public/landing/fonts/m-plus-rounded-1c-page-700-normal.woff2', import.meta.url))).toBe(true)
      const printed = new Set(Object.values(PAGES).flatMap(p => read(p.out).match(/[\u2e80-\u9fff\uff00-\uffef]/g)))
      const lacking = [...printed].filter(g => !PAGE_GLYPHS.includes(g))
      expect(lacking, 'run landing/fonts/cut.py, then npm run landing').toEqual([])
      expect([...PAGE_GLYPHS].filter(g => !printed.has(g)), 'glyphs no page prints any more').toEqual([])
    })
  })

  describe.each(Object.values(PAGES))('the $lang page, as a search engine reads it', page => {
    const html = read(page.out)
    const text = (re) => html.match(re)?.[1]

    it('has a title and a description that fit a search result', () => {
      expect(text(/<title>([^<]+)<\/title>/).length).toBeLessThanOrEqual(60)
      expect(text(/<meta name="description" content="([^"]+)"/).length).toBeLessThanOrEqual(160)
      expect(html.match(/<h1\b/g)).toHaveLength(1)
    })

    it('names its canonical address and every language', () => {
      expect(text(/<link rel="canonical" href="([^"]+)"/)).toBe(`${SITE_ORIGIN}${page.path}`)
      for (const other of Object.values(PAGES)) {
        expect(html).toContain(`<link rel="alternate" hreflang="${other.lang}" href="${SITE_ORIGIN}${other.path}">`)
      }
      expect(html).toContain('hreflang="x-default"')
    })

    // Plan 302: three languages, so the phone's header lists them all in
    // a menu (the desktop's switch never fitted there), each beside its
    // flag; the one read is lit and links nowhere.
    it('offers every language in the header, each beside its flag', () => {
      const header = html.slice(html.indexOf('<header'), html.indexOf('</header>'))
      const menu = header.slice(header.indexOf('data-lmenu'), header.indexOf('</details>'))
      const others = Object.values(PAGES).filter(p => p.lang !== page.lang)
      for (const part of [header.slice(header.indexOf('class="seg langs"')), menu]) {
        expect(part).toMatch(new RegExp(`<a aria-current="page" lang="${page.lang}"><svg class="lang-flag"`))
        for (const other of others) {
          expect(part).toContain(`<a href="${other.path}" hreflang="${other.lang}" lang="${other.lang}"><svg class="lang-flag"`)
        }
      }
      expect(menu).toContain('<summary aria-label=')
      expect(header).not.toContain('top__other')
      for (const other of others) {
        expect(html).toContain(`<meta property="og:locale:alternate" content="${other.ogLocale}">`)
      }
    })

    it('describes itself in JSON-LD whose FAQ is the one on the page', () => {
      const graph = JSON.parse(text(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/))['@graph']
      const faq = graph.find(n => n['@type'] === 'FAQPage')
      const summaries = [...html.matchAll(/<summary>([^<]+)<\/summary>/g)].map(m => m[1])
      expect(faq.mainEntity.map(q => q.name)).toEqual(summaries)
      // A VideoObject only once the presentation is in the bucket.
      expect(graph.some(n => n['@type'] === 'VideoObject')).toBe(Boolean(PRESENTATION.uploadDate))
    })

    it('links every in-page anchor to a section that exists', () => {
      for (const [, id] of html.matchAll(/href="#([^"]*)"/g)) {
        expect(id, 'an empty # link').not.toBe('')
        expect(html, `#${id}`).toContain(`id="${id}"`)
      }
    })

    it('links a store badge only where the listing exists', () => {
      const linked = [...html.matchAll(/data-store="(\w+)"/g)].map(m => m[1])
      expect(linked.sort()).toEqual(Object.keys(STORES).filter(k => STORES[k]).flatMap(k => [k, k]).sort())
    })

    it('boards from every Embarquer, and opens the sign-in from Se connecter', () => {
      const doors = [...html.matchAll(/<a class="([^"]+)" href="([^"]+)" data-board/g)]
        .map(([, cls, href]) => [cls.trim().split(' ')[0], href])
      expect(doors.filter(([cls]) => cls !== 'ghost').length).toBeGreaterThan(1)
      for (const [cls, href] of doors) {
        expect(href, cls).toBe(cls === 'ghost' ? SIGNIN_ENTRY : BOARD_ENTRY)
      }
    })

    it('holds every hook the client script reaches for', () => {
      const script = read('public/landing/landing.js')
      for (const [, hook] of script.matchAll(/\[data-([a-z-]+)/g)) {
        expect(html, `data-${hook}`).toContain(`data-${hook}`)
      }
    })
  })

  // `/` is the page, so it sends on what used to open the app there.
  describe('its door to the app', () => {
    const run = ({ search = '', hash = '', session = false, stay = false } = {}) => {
      const kept = new Map(stay ? [['tsuji-landing', '1']] : [])
      let to = null
      const location = { search, hash, replace: url => { to = url } }
      const localStorage = { getItem: key => (session && key === sessionKey() ? '{"access_token":"a"}' : null) }
      const sessionStorage = { getItem: key => kept.get(key) ?? null, setItem: (key, value) => kept.set(key, value) }
      new Function('location', 'localStorage', 'sessionStorage', forwardScript())(location, localStorage, sessionStorage)
      return { to, kept }
    }

    it('lets a visitor read the page, its section links included', () => {
      expect(run().to).toBeNull()
      expect(run({ hash: '#faq' }).to).toBeNull()
      expect(run({ search: '?t=15', hash: '#presentation' }).to).toBeNull()
    })

    it('sends a signed-in learner to the app', () => {
      expect(run({ session: true }).to).toBe(APP_ENTRY)
    })

    it('sends every sign-in\u2019s return on with what it carries', () => {
      expect(run({ search: '?code=abc' }).to).toBe(`${APP_ENTRY}?code=abc`)
      expect(run({ hash: '#access_token=a&refresh_token=b&type=signup' }).to).toBe(`${APP_ENTRY}#access_token=a&refresh_token=b&type=signup`)
      expect(run({ search: '?error=access_denied&error_code=x' }).to).toBe(`${APP_ENTRY}?error=access_denied&error_code=x`)
      expect(run({ hash: '#error=server_error&error_description=d' }).to).toBe(`${APP_ENTRY}#error=server_error&error_description=d`)
    })

    it('shows a signed-in learner the page on ?landing, for the rest of the tab', () => {
      const first = run({ session: true, search: '?landing' })
      expect(first.to).toBeNull()
      expect(first.kept.get('tsuji-landing')).toBe('1')
      expect(run({ session: true, stay: true }).to).toBeNull()
    })

    it('runs in both pages\u2019 heads, before the page is drawn', () => {
      for (const page of Object.values(PAGES)) {
        const html = read(page.out)
        const at = html.indexOf(`<script>${forwardScript()}</script>`)
        expect(at, page.lang).toBeGreaterThan(0)
        expect(at, page.lang).toBeLessThan(html.indexOf('</head>'))
      }
    })
  })

  describe('its words', () => {
    const facts = readFacts()
    const fr = STRINGS.fr(facts)
    const en = STRINGS.en(facts)
    const es = STRINGS.es(facts)

    /** Every key path in `o`, functions and arrays included. */
    const shape = (o, at = '') => Object.entries(o).flatMap(([k, v]) =>
      v && typeof v === 'object' && !Array.isArray(v) ? shape(v, `${at}${k}.`) : [`${at}${k}`])

    it('say the same things in every language', () => {
      for (const t of [en, es]) {
        expect(shape(t)).toEqual(shape(fr))
        for (const key of ['figures', 'nav']) expect(t[key]).toHaveLength(fr[key].length)
        expect(t.faq.items).toHaveLength(fr.faq.items.length)
        expect(t.presentation.chapters).toHaveLength(PRESENTATION.chapters.length)
      }
    })

    it('name every clip the footage slots hold', () => {
      for (const t of [fr, en, es]) {
        expect(Object.keys(t.features.items)).toEqual(CLIPS.map(c => c.id))
      }
    })

    it('film every clip the footage slots hold (plan 283)', () => {
      const scenes = readdirSync(new URL('../landing/footage/scenes/', import.meta.url)).map(f => f.replace(/\.mjs$/, ''))
      expect(scenes.sort()).toEqual(CLIPS.map(c => c.id).sort())
    })

    // Dream lake's frame shows the app photographed, under its clip as
    // before the clips came: every one of them is there, and light.
    it('photograph every feature in Dream lake, in every language, by night and by day (plan 360)', () => {
      const wanted = CLIPS.flatMap(c => ['', '-desk'].flatMap(form => ['night', 'day'].map(hour => `${c.id}${form}-${hour}.webp`))).sort()
      for (const lang of Object.keys(PAGES)) {
        const dir = new URL(`../public/landing/app/${lang}/`, import.meta.url)
        expect(readdirSync(dir).sort(), lang).toEqual(wanted)
        for (const file of wanted) expect(statSync(new URL(file, dir)).size, `${lang}/${file}`).toBeLessThan(120_000)
      }
    })

    // The clip over the photograph is the same screen in the same
    // language at the same hour: the page asks for it by the name the
    // filming gives it (footage/film.mjs, dreamClip).
    it('ask for a Dream lake clip in the page\'s language and hour, by the name it is filmed under (plan 360)', () => {
      expect(Object.keys(DREAM_CLIPS).sort()).toEqual(['desk', 'phone'])
      expect(read('public/landing/landing.js')).toContain("if (!data.dreamClips[device === 'desk' ? 'desk' : 'phone']) return")
      expect(dreamClip('kana', { lang: 'es', theme: 'light', desk: true })).toBe('kana-dream-es-day-desk')
      expect(dreamClip('kana', { lang: 'fr', theme: 'dark' })).toBe('kana-dream-fr-night')
      expect(read('public/landing/landing.js')).toContain("${f.id}${inDream() ? `-dream-${data.lang}-${hour}` : ''}${form}")
    })

    // The film is 1080 by 2340 on a phone and 1440 by 900 on a computer.
    // Drawn at a phone's outer shape, bezel and all, the frames cut the
    // app's edges off: the logo and the last count at the desk.
    it('stand in a glass of the film\'s own shape, so none of the app is cut off (plan 360)', () => {
      const css = read('landing/landing.css')
      expect(css).toContain('--phone-w: calc((var(--phone-h) - 2 * var(--bezel)) * 6 / 13 + 2 * var(--bezel))')
      expect(6 / 13).toBeCloseTo(1080 / 2340, 5)
      expect(css).toContain('--lap-w: min(100cqw, (100cqh - 14px - 20px) * 1.6 + 20px)')
      expect(css).toContain('height: calc((var(--lap-w) - 20px) / 1.6 + 20px)')
      // Every phone frame takes the two from there, none a size of its own.
      const sized = css.split('\n').filter(l => /frame="phone"\] \.frame__screen \{.*[{;] *(width|height|border-width):/.test(l))
      expect(sized).toHaveLength(1)
      expect(sized[0]).toContain('{ width: var(--phone-w); height: var(--phone-h); border: var(--bezel) solid')
    })

    it('count the decks the app serves', () => {
      expect(facts.words).toBe(JSON.parse(read('../backend/datas/vocab/vocab_served.json')).length)
      expect(facts.grammar).toBeGreaterThan(500)
    })
  })
})
