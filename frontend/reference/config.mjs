// ── 辞書 — the public reference's settings (plan 365) ──────────────
// Where every page of the reference is served and which pages there are.
// An address here is a promise: search engines, links and bookmarks hold
// it, so one that has shipped is never changed, only redirected
// (README.md, "Addresses").

// The four languages the catalogue, the decks and the kanji are written
// whole in (backend/translations WRITTEN): a page is never half English.
export const LANGS = ['en', 'fr', 'es', 'id']

// What a reader whose language is none of these is shown: English, as
// the app itself starts (src/lib/locale.js).
export const X_DEFAULT = 'en'

export const LANG_NAMES = { en: 'English', fr: 'Français', es: 'Español', id: 'Indonesia' }
export const OG_LOCALES = { en: 'en_GB', fr: 'fr_FR', es: 'es_ES', id: 'id_ID' }
export const NUMBERS = { en: 'en-GB', fr: 'fr-FR', es: 'es-419', id: 'id-ID' }

export const LEVELS = ['N5', 'N4', 'N3', 'N2', 'N1']
export const KINDS = ['kanji', 'vocab', 'grammar']
export const CHARTS = ['hiragana', 'katakana']

// A kind's word in an address, in the page's language and plain ASCII.
export const SEGMENTS = {
  en: { kanji: 'kanji', vocab: 'vocabulary', grammar: 'grammar' },
  fr: { kanji: 'kanji', vocab: 'vocabulaire', grammar: 'grammaire' },
  es: { kanji: 'kanji', vocab: 'vocabulario', grammar: 'gramatica' },
  id: { kanji: 'kanji', vocab: 'kosakata', grammar: 'tata-bahasa' },
}

// The levels whose kanji have a page each. The first wave is N5 and N4
// (docs/seo/plan.md, "The waves"): N3 and up open once Search Console
// shows most of these indexed.
export const KANJI_PAGE_LEVELS = ['N5', 'N4']
// A kanji has a page only where the course has enough to show under it:
// this many uses, its words and the catalogue's sentences together, and
// at least one of each.
export const KANJI_MIN_USES = 6

// The site's own home in each language, where one is written: the
// landing page's (landing/config.mjs, PAGES), else the reference's.
export const HOMES = { en: '/en', fr: '/', es: '/es', id: '/id/jlpt' }

// ── Addresses ──
export const paths = {
  index: lang => `/${lang}/jlpt`,
  level: (lang, level) => `/${lang}/jlpt/${level.toLowerCase()}`,
  list: (lang, level, kind) => `/${lang}/jlpt/${level.toLowerCase()}/${SEGMENTS[lang][kind]}`,
  chart: (lang, name) => `/${lang}/${name}`,
  point: (lang, slug) => `/${lang}/${SEGMENTS[lang].grammar}/${slug}`,
  // The character's code point, as KanjiVG names its file: an address
  // with the character in it is a row of percent signs wherever it is pasted.
  kanji: (lang, code) => `/${lang}/kanji/${code.replace(/^0+/, '')}`,
}

// ── Sitemaps ──
// One a language and a kind of page, so Search Console's coverage reads
// by group: which kind is indexed, in which language.
export const SITEMAP_KINDS = ['jlpt', 'grammar', 'kanji']
export const sitemapPath = (lang, kind) => `/sitemap-${lang}-${kind}.xml`
export const SITEMAPS = LANGS.flatMap(lang => SITEMAP_KINDS.map(kind => sitemapPath(lang, kind)))
