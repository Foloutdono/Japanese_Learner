// ── 辻 — `npm run landing`: the landing pages, regenerated (plan 167) ──
// Writes the two pages under public/landing/, the Latin faces beside
// them, and the site's sitemap.xml and robots.txt. The output is
// committed, as public/privacy.html is: Vite copies public/ into the
// build untouched, so the deployment needs no step of its own, and a
// test (src/landing.test.js) fails when the committed pages drift from
// what this script would write. Run it after changing anything in
// frontend/landing/ or a deck the page counts.
//
// And the demos' sounds, public/landing/voices.js: the app's own recipes
// (src/lib/audio/recipes.js), bundled by scripts/voices-bundle.mjs as the
// loudness meter and the listening panel bundle them, so a card turned
// on the page is the card turned in the app. A change to the palette is
// a change to this file too: run the build after one.
import { mkdirSync, writeFileSync, copyFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { DEFAULT_LANG, PAGES, SITE_ORIGIN, mediaBase } from './config.mjs'
import { readFacts } from './content.mjs'
import { STATION_FACES, DREAM_FACES, renderPage } from './page.mjs'
import { voicesBundle } from '../scripts/voices-bundle.mjs'
import { SITEMAPS } from '../reference/config.mjs'

const root = new URL('../', import.meta.url)
const out = path => fileURLToPath(new URL(path, root))

function write(path, text) {
  mkdirSync(dirname(out(path)), { recursive: true })
  writeFileSync(out(path), text)
}

/** Every file the build writes, as { path: text }: the test compares
 *  these to the committed ones without writing anything. */
export function landingFiles() {
  const facts = readFacts()
  const media = mediaBase()
  const files = {}
  for (const page of Object.values(PAGES)) files[page.out] = renderPage(page.lang, facts, media)
  const alternates = Object.values(PAGES)
    .map(p => `    <xhtml:link rel="alternate" hreflang="${p.lang}" href="${SITE_ORIGIN}${p.path}"/>`)
    .concat(`    <xhtml:link rel="alternate" hreflang="x-default" href="${SITE_ORIGIN}${PAGES[DEFAULT_LANG].path}"/>`).join('\n')
  // The site's map is an index: these pages', and the reference's, which
  // the web build writes (reference/site.mjs), one a language and a kind.
  files['public/sitemap.xml'] = `<?xml version="1.0" encoding="UTF-8"?>
<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${['/sitemap-pages.xml', ...SITEMAPS].map(path => `  <sitemap><loc>${SITE_ORIGIN}${path}</loc></sitemap>`).join('\n')}
</sitemapindex>
`
  files['public/sitemap-pages.xml'] = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${Object.values(PAGES).map(p => `  <url>
    <loc>${SITE_ORIGIN}${p.path}</loc>
${alternates}
  </url>`).join('\n')}
</urlset>
`
  files['public/robots.txt'] = `User-agent: *
Allow: /
Disallow: /api/

Sitemap: ${SITE_ORIGIN}/sitemap.xml
`
  return files
}

/** The demos' voices, as the build writes them: the test compares. */
export async function landingVoices() {
  return { 'public/landing/voices.js': `${await voicesBundle({ dream: true })}\n` }
}

// The Latin faces the page sets its words in, copied from the package
// the app already loads them from (src/main.jsx).
const FACES = ['400', '500', '700'].map(w => `space-grotesk-latin-${w}-normal.woff2`)

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  for (const [path, text] of Object.entries({ ...landingFiles(), ...(await landingVoices()) })) {
    write(path, text)
    console.log(`wrote ${path}`)
  }
  mkdirSync(out('public/landing/fonts'), { recursive: true })
  const faces = [...FACES, ...[...STATION_FACES, ...DREAM_FACES].map(([, file]) => file)]
  for (const face of faces) {
    copyFileSync(out(`node_modules/@fontsource/${face.split('-latin-')[0]}/files/${face}`), out(`public/landing/fonts/${face}`))
  }
  console.log(`copied ${faces.length} faces to public/landing/fonts/`)
}
