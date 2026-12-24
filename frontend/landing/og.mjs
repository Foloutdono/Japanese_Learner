// ── `npm run landing:og`: the share cards, 1200 × 630 (plans 167, 360) ──
// Renders public/landing/og-fr.jpg, og-en.jpg and og-es.jpg in Chromium:
// the page's own front, the lake by night with its train, and over its
// sky the mark, the name, the page's h1 and the domain. Run it after
// changing the h1, the domain or the picture; the JPEGs are committed (a
// PNG of the picture is over what some messengers preview).
// Chromium comes from Playwright; where its own download is missing,
// point CHROMIUM_PATH at a Chromium binary.
import { writeFileSync, mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { chromium } from 'playwright'
import { MARK_INK, MARK_ROAD } from '../src/components/ui/markPaths.js'
import { DREAM_NIGHT } from './tokens.mjs'
import { PAGES, SITE_ORIGIN } from './config.mjs'
import { readFacts } from './content.mjs'
import { STRINGS } from './strings.mjs'
import { typo } from './page.mjs'

const DREAM_FRONT = '/skin/dream/2/front-night.webp'
const file = path => pathToFileURL(fileURLToPath(new URL(path, import.meta.url))).href

const face = (family, weight, name) => `@font-face{font-family:'${family}';font-weight:${weight};src:url(${file(`../public/landing/fonts/${name}.woff2`)}) format('woff2')}`

function card(lang, h1) {
  return `<!doctype html><html lang="${lang}"><head><meta charset="utf-8">
<style>
${face('Rounded', 700, 'm-plus-rounded-1c-latin-700-normal')}
${face('Rounded', 800, 'm-plus-rounded-1c-latin-800-normal')}
body{margin:0}
.og{width:1200px;height:630px;box-sizing:border-box;position:relative;overflow:hidden;padding:54px 72px;background:linear-gradient(180deg,rgba(3,12,64,.42),transparent 54%),url(${file(`../public${DREAM_FRONT}`)}) 50% 100%/1200px auto no-repeat;color:${DREAM_NIGHT['--text-primary']};font-family:Rounded,sans-serif}
.name{display:flex;align-items:center;gap:16px;font-weight:800;font-size:38px;line-height:1}
h1{margin:26px 0 0;max-width:980px;font-weight:800;font-size:62px;line-height:1.12;letter-spacing:-.01em;text-wrap:balance;text-shadow:0 2px 18px rgba(2,10,50,.55)}
.domain{display:inline-block;margin-top:28px;padding:11px 24px;border-radius:999px;font-weight:800;font-size:23px;line-height:1;color:#0f2300;background:linear-gradient(180deg,#eaffb0 0,#c3f54e 46%,#9be21a 52%,#b9f04a 100%);box-shadow:inset 0 1px 0 rgba(255,255,255,.9),0 6px 20px rgba(158,226,30,.45)}
</style></head><body><div class="og">
<div class="name"><svg width="60" height="60" viewBox="0 0 1000 1000"><path d="${MARK_ROAD}" fill="${DREAM_NIGHT['--accent2']}"/><path d="${MARK_INK}" fill="#fff"/></svg>Tsuji</div>
<h1>${h1}</h1>
<div class="domain">${new URL(SITE_ORIGIN).host}</div>
</div></body></html>`
}

const facts = readFacts()
const dir = mkdtempSync(join(tmpdir(), 'tsuji-og-'))
const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {})
const page = await browser.newPage({ viewport: { width: 1200, height: 630 } })
for (const p of Object.values(PAGES)) {
  const t = STRINGS[p.lang](facts)
  const html = join(dir, `og-${p.lang}.html`)
  writeFileSync(html, card(p.lang, typo(p.lang, t.hero.h1)))
  await page.goto(pathToFileURL(html).href, { waitUntil: 'load' })
  await page.evaluate(() => document.fonts.ready)
  const out = fileURLToPath(new URL(`../public${p.ogImage}`, import.meta.url))
  await page.screenshot({ path: out, type: 'jpeg', quality: 90, clip: { x: 0, y: 0, width: 1200, height: 630 } })
  console.log(`wrote public${p.ogImage}`)
}
await browser.close()
