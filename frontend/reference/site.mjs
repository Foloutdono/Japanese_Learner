// ── 辞書 — the reference as files (plan 365) ───────────────────────
// Every file the reference adds to the site, by its path in the build:
// the pages as <address>/index.html (Vercel serves a folder's index at
// the folder's own address), the stylesheet and the script under names
// that change with them, the sitemaps and the 404. Each is a function,
// so the dev server writes the one it is asked for and the build all of
// them (plugin.mjs).
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { SITE_ORIGIN } from '../landing/config.mjs'
import { FACE_RULES, squeeze, tokenSheet } from '../landing/page.mjs'
import { DREAM_REV, STATION_REV } from '../src/skin/art.js'
import { LANGS, SITEMAP_KINDS, sitemapPath } from './config.mjs'
import { content } from './content.mjs'
import { missingPage, pages } from './render.mjs'

const own = name => readFileSync(new URL(name, import.meta.url), 'utf8')
const stamp = text => createHash('sha256').update(text).digest('hex').slice(0, 10)

// The kana clips' revision, as the app asks for them: a clip is kept a
// year, so its address carries it.
export const KANA_REV = readFileSync(new URL('../src/lib/audio/playback.js', import.meta.url), 'utf8').match(/KANA_REV = '([^']+)'/)[1]

function assetFiles() {
  // No lit screen here: the sheet is read in its own style's inks.
  const css = squeeze(FACE_RULES + tokenSheet('.lit') + own('reference.css').replaceAll('DREAM_REV', DREAM_REV).replaceAll('STATION_REV', STATION_REV))
  const js = own('client.js').replaceAll('KANA_REV', KANA_REV)
  return {
    css: { path: `/reference/${stamp(css)}.css`, text: css },
    js: { path: `/reference/${stamp(js)}.js`, text: js },
  }
}

const sitemap = addresses => `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${addresses.map(a => `  <url><loc>${SITE_ORIGIN}${a}</loc></url>`).join('\n')}
</urlset>
`

let built = null

/** { files: Map(path -> () => text), addresses: Map(address -> path) }. */
export function referenceSite() {
  if (built) return built
  const files = new Map()
  const addresses = new Map()
  const { css, js } = assetFiles()
  const assets = { css: css.path, js: js.path }
  for (const asset of [css, js]) files.set(asset.path, () => asset.text)
  const all = pages(content())
  for (const page of all) {
    for (const lang of LANGS) {
      const address = page.at(lang)
      const path = `${address}/index.html`
      if (files.has(path)) throw new Error(`two reference pages at ${address}`)
      files.set(path, () => page.render(lang, assets))
      addresses.set(address, path)
    }
  }
  for (const lang of LANGS) {
    for (const kind of SITEMAP_KINDS) {
      files.set(sitemapPath(lang, kind), () => sitemap(all.filter(p => p.kind === kind).map(p => p.at(lang))))
    }
  }
  files.set('/404.html', () => missingPage(assets))
  built = { files, addresses, assets }
  return built
}
