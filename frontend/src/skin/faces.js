// ── 書体 — Dream lake's faces (plan 358) ───────────────────────
// Three faces, fetched only by who wears the style (stores/skin.js
// imports this file when it is put on, and at boot when it already is):
// M PLUS Rounded 1c for everything read, Zen Dots for the figures,
// DotGothic16 for the small captions a console set in pixels. All three
// under the SIL Open Font License (Credits, THIRD_PARTY_NOTICES.md).
import '@fontsource/zen-dots/latin-400.css'
import '@fontsource/dotgothic16/400.css'
import ranges from '@fontsource/m-plus-rounded-1c/unicode.json'
import cut500 from '@fontsource/m-plus-rounded-1c/files/m-plus-rounded-1c-latin-500-normal.woff2?url'
import cut700 from '@fontsource/m-plus-rounded-1c/files/m-plus-rounded-1c-latin-700-normal.woff2?url'
import cut800 from '@fontsource/m-plus-rounded-1c/files/m-plus-rounded-1c-latin-800-normal.woff2?url'
import cut900 from '@fontsource/m-plus-rounded-1c/files/m-plus-rounded-1c-latin-900-normal.woff2?url'

// The Latin cuts stand a step heavier than the weight they answer: a
// console set its words thick, and the sheet's weights were chosen for a
// face that is bolder at the same number. Said once here, for every rule
// that asks for a 600 or a 700.
const LATIN = [[cut500, '100 500'], [cut700, '501 600'], [cut800, '601 700'], [cut900, '701 900']]

// The rounded face's Japanese in one weight, for every weight asked: a
// weight of its own per cut would be 2.7 MB each, and a family whose 700
// alone holds Japanese is passed over at 800, where only its Latin is.
// So it is a family apart, behind the Latin one in --font-display. Its
// slices are declared here from the package's own table and, like the
// Noto ones, each is fetched the first time a page draws a glyph of it.
const files = import.meta.glob('../../node_modules/@fontsource/m-plus-rounded-1c/files/*-700-normal.woff2', {
  eager: true, query: '?url', import: 'default',
})

if (typeof FontFace !== 'undefined' && document.fonts?.add) {
  for (const [url, weight] of LATIN) {
    document.fonts.add(new FontFace('M PLUS Rounded 1c', `url(${url}) format("woff2")`, { weight, unicodeRange: ranges.latin, display: 'swap' }))
  }
  for (const [path, url] of Object.entries(files)) {
    const slice = /m-plus-rounded-1c-(.+)-700-normal\.woff2$/.exec(path)[1]
    const unicodeRange = ranges[slice] ?? ranges[`[${slice}]`]
    if (!unicodeRange || slice.startsWith('latin')) continue
    document.fonts.add(new FontFace('Tsuji Rounded', `url(${url}) format("woff2")`, { weight: '400 900', unicodeRange, display: 'swap' }))
  }
}
