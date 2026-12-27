# 辞書, the public reference (plan 365)

What Tsuji teaches, as pages anyone can open: a page per grammar point, a
page per kanji of N5 and N4, the lists of each JLPT level, the two kana
charts, in English, French, Spanish and Indonesian. They are here to be
found by a search engine and to answer whoever arrives.
`docs/seo/plan.md` has the why, the waves and the figures to watch.

Like the landing page it is a static site outside `src/`: none of the
app's CSS rules apply, and it wears the landing page's tokens and its two
styles. **Its pages are not committed.** The web build writes them, about
4,000 files in three seconds.

| File | What it is |
|---|---|
| `config.mjs` | The languages, the addresses, which kanji have a page, the sitemaps. |
| `points.json` | Each grammar point's romaji and its address, written by hand. |
| `bank.json` | What only the backend can work out: furigana, what a point is written on, the kanji's facts. Written by `python -m scripts.reference_bank`. |
| `content.mjs` | Reads the catalogue, the decks, `bank.json` and KanjiVG, and joins them. |
| `strings.mjs` | The pages' own words, in the four languages. |
| `render.mjs` | A function a kind of page. |
| `reference.css`, `client.js` | The look, and the one script: it sounds a kana and tells the app the language read. |
| `site.mjs` | Every file as `{path: () => text}`: pages, maps, 404, the stylesheet and script named by their content. |
| `plugin.mjs` | Vite's side: writes them in the web build, draws one on request in `npm run dev`. |

## Seeing a page

`npm run dev`, then `/fr/jlpt`, `/en/grammar/te-wa-ikemasen`,
`/id/hiragana`. The site is read once when the server starts: restart it
after a change here.

## When the content changes

```bash
cd backend
python -m scripts.reference_bank           # after a change to the grammar catalogue or the kanji deck
python -m scripts.reference_bank --check   # what tests/test_reference_bank.py asks
```

The decks and the lessons are read as they are at every build, so a
corrected gloss needs nothing. A new grammar point needs its line in
`points.json` first (its romaji, and an address nobody has); the test says
so.

## Addresses

An address is a promise: search engines and other sites hold it.

- **A slug never changes**, even where a better one turns up. When a
  pattern is renamed, its line in `points.json` moves to the new pattern
  and keeps its slug.
- A point or a kanji that leaves the course leaves a redirect to its
  level's list in `vercel.json`, permanent.
- A segment (`grammaire`, `kosakata`) is part of every address under it,
  so it is as fixed.
- Two points that would share a slug: the higher level carries its level
  (`to-n4`).

## What an arrival notes

Each page tells the device its kind, never its address (`page` in
`render.mjs`, one of `src/lib/arrival.js`'s `PAGES`), and `boarding_done`
carries it beside the source: that is how we know which pages bring
learners. A new kind of page is a new value there, in `events.VALUES`, in
`track.js` and in the three languages of `public/privacy.html`.

## What holds it

`src/reference.test.js` renders every page and reads it as a crawler
does: no dead link, no title twice, titles and descriptions that fit a
result, the four languages naming one another, nothing thin, the maps
whole. `src/vercel.rewrites.test.js` has the routing: a page is a
folder's `index.html`, and an address under a language with no page is a
404 rather than the app.

## A new language

It joins `LANGS` once every part the pages print is whole in it
(`translations.WRITTEN` in the backend, which the same content is held
to), with its `SEGMENTS`, its `STRINGS` and its place in `vercel.json`'s
fallback and `pwa.workbox.js`'s lists.
