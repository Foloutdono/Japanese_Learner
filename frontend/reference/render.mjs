// ── 辞書 — the reference pages, rendered (plan 365) ────────────────
// One function a kind of page, each returning what `document_` sets in
// the frame: the head search engines read, the header, the trail of
// crumbs, the sheet, the way into the app, the footer. Plain documents:
// every word is in the HTML, and the one script only sounds a kana and
// tells the app the language read here (client.js).
import { flagSvg } from '../src/components/ui/flags.js'
import { formulaLines, inline, readUse, SHORT_RUN } from '../src/components/study/lessonText.js'
import { kanaToRomaji } from '../src/lib/romaji.js'
import { CHROME_COLOR } from '../src/domain/skin.js'
import { BOARD_ENTRY, CONTACT, PAGES as LANDING } from '../landing/config.mjs'
import { arrivalScript, badges, CHEVRON, esc, FACE_PRELOADS, mark, safeJson, THEME, typo, url } from '../landing/page.mjs'
import {
  CHARTS, HOMES, KINDS, LANG_NAMES, LANGS, LEVELS, NUMBERS, OG_LOCALES, paths, X_DEFAULT,
} from './config.mjs'
import { STRINGS } from './strings.mjs'

// ── Text ──

/** A string of the page's language, typeset and escaped. */
const say = (lang, s) => esc(typo(lang, s))
const ja = (s, cls = '') => `<span lang="ja"${cls ? ` class="${cls}"` : ''}>${s}</span>`

// What a result prints before it is cut: about 60 Latin letters of a
// title and 155 of a description, a Japanese character as wide as two.
const WIDE = /[\u3000-\u30ff\u3400-\u9fff\uff00-\uffef]/
export const widthOf = s => [...s].reduce((n, c) => n + (WIDE.test(c) ? 2 : 1), 0)
export const TITLE_WIDTH = 64
export const DESCRIPTION_WIDTH = 170
/** The first of `forms`, longest first, that fits; the last one if none does. */
const fit = (forms, width) => forms.find(s => widthOf(s) <= width) ?? forms.at(-1)

/** A marked string (reference_bank.ruby) as parts: {text, reading?, lit?}. */
function parts(marked) {
  const out = []
  let lit = false
  for (const m of marked.matchAll(/\{([^|}]+)\|([^}]*)\}|([<>])|([^{<>]+)/g)) {
    if (m[3]) lit = m[3] === '<'
    else out.push(m[1] ? { text: m[1], reading: m[2], lit } : { text: m[4], lit })
  }
  return out
}

const rubyPart = p => (p.reading ? `<ruby>${esc(p.text)}<rt>${esc(p.reading)}</rt></ruby>` : esc(p.text))

/** Parts as furigana, a run that is lit in one <b>. */
function furigana(list) {
  let out = ''
  let open = false
  for (const p of list) {
    if (Boolean(p.lit) !== open) { out += open ? '</b>' : '<b>'; open = !open }
    out += rubyPart(p)
  }
  return out + (open ? '</b>' : '')
}
const ruby = marked => furigana(parts(marked))

// ── A lesson's text, in the shapes the app gives it (lessonText.js) ──

function prose(lang, text) {
  return inline(typo(lang, text)).map(p => {
    const body = p.ja ? `<span lang="ja"${p.text.length <= SHORT_RUN ? ' class="hold"' : ''}>${esc(p.text)}</span>` : esc(p.text)
    return p.strong ? `<strong>${body}</strong>` : body
  }).join('')
}

const formsOf = (lang, forms) => forms.map(f =>
  `<span class="form">${ja(esc(f.ja))}${f.gloss ? ` <small>${prose(lang, f.gloss)}</small>` : ''}</span>`).join(' ')

function use(lang, text) {
  const shape = readUse(typo(lang, text))
  if (shape?.table) {
    return `<li>${shape.table.map(r => `<span class="row"><span>${prose(lang, r.label)}</span> <span>${formsOf(lang, r.forms)}</span></span>`).join('')}</li>`
  }
  if (shape) return `<li>${prose(lang, shape.say)}<span class="forms">${formsOf(lang, shape.forms)}</span></li>`
  return `<li>${prose(lang, text)}</li>`
}

function step(lang, text) {
  const blocks = []
  for (const line of text.split('\n')) {
    if (line.startsWith('- ')) {
      const last = blocks.at(-1)
      if (Array.isArray(last)) last.push(line.slice(2))
      else blocks.push([line.slice(2)])
    } else if (line.trim()) blocks.push(line)
  }
  return blocks.map(b => Array.isArray(b) ? `<ul class="uses">${b.map(it => use(lang, it)).join('')}</ul>` : `<p>${prose(lang, b)}</p>`).join('')
}

// ── A kanji's readings ──

const HYPHEN = /-/g
/** た.べる as た(べる), a prefix's or a suffix's hyphen as 〜; the
 *  same reading cut two ways (う.まれる, うま.れる) once. */
function readings(list) {
  const seen = new Set()
  return list.filter(r => {
    const key = r.replace(/[.-]/g, '')
    return !seen.has(key) && seen.add(key)
  }).map(r => ({
    text: r.replace(HYPHEN, '〜').replace(/^([^.]+)\.(.+)$/, '$1($2)'),
    romaji: kanaToRomaji(r.replace(/[.-]/g, '')),
  }))
}
const firstMeaning = meaning => meaning.split(';')[0].trim()

// ── The frame ──

const REFERENCE_SHARE = lang => (LANDING[lang] ?? LANDING.en).ogImage

function header(lang, T, at, here) {
  const nav = [[paths.index(lang), T.reference], ...CHARTS.map(c => [paths.chart(lang, c), T.charts[c]])]
    .map(([to, label]) => `<a href="${to}"${to === here ? ' aria-current="page"' : ''}>${esc(label)}</a>`).join('')
  const langs = LANGS.map(code => code === lang
    ? `<li><a aria-current="page" lang="${code}">${flagSvg(code)}${LANG_NAMES[code]}</a></li>`
    : `<li><a href="${at(code)}" hreflang="${code}" lang="${code}">${flagSvg(code)}${LANG_NAMES[code]}</a></li>`).join('')
  return `<header class="top"><div class="wrap top__in"><a class="brand" href="${HOMES[lang]}" aria-label="${esc(T.home)}">${mark(28)}<span>Tsuji</span></a>`
    + `<nav class="nav" aria-label="Tsuji">${nav}</nav>`
    + `<details class="lmenu"><summary aria-label="${esc(`${T.langLabel} · ${LANG_NAMES[lang]}`)}">${flagSvg(lang)}<span>${lang.toUpperCase()}</span>${CHEVRON}</summary><ul>${langs}</ul></details>`
    + `<a class="go" href="${BOARD_ENTRY}" data-board aria-label="${say(lang, T.boardAria)}">${esc(T.board)}</a></div></header>`
}

function trail(lang, T, crumbs) {
  return `<nav class="trail" aria-label="${esc(T.crumbs)}"><ol>${crumbs.map((c, k) => k === crumbs.length - 1
    ? `<li aria-current="page">${c.html ?? esc(c.name)}</li>`
    : `<li><a href="${c.path}">${esc(c.name)}</a></li>`).join('')}</ol></nav>`
}

function way(lang, T, body) {
  return `<section class="way"><h2>${say(lang, T.cta.title)}</h2><p>${say(lang, body)}</p>`
    + `<p class="way__go"><a class="go go--big" href="${BOARD_ENTRY}" data-board aria-label="${say(lang, T.boardAria)}">${esc(T.board)}</a><small>${say(lang, T.boardSub)}</small></p>`
    + `${badges({ lang, badges: { ...T.badges, soon: {} } })}</section>`
}

function footer(lang, T) {
  const links = [
    ...LEVELS.map(l => [paths.level(lang, l), T.level.h1(l)]),
    ...CHARTS.map(c => [paths.chart(lang, c), T.charts[c]]),
    [`/privacy?lang=${lang}`, T.privacy],
    [`mailto:${CONTACT}`, T.contact],
  ].map(([to, label]) => `<a href="${to}">${esc(label)}</a>`).join('')
  return `<footer class="foot"><div class="wrap"><nav aria-label="Tsuji">${links}</nav><p>${say(lang, T.credits)}</p></div></footer>`
}

/** Before and after a page in its row. */
function rail(lang, T, before, after) {
  const side = (it, label, cls) => (it ? `<a class="${cls}" href="${it.path}"><small>${esc(label)}</small>${it.html}</a>` : '<span></span>')
  return `<nav class="rail" aria-label="${esc(`${T.before} · ${T.after}`)}">${side(before, T.before, 'is-before')}${side(after, T.after, 'is-after')}</nav>`
}

/**
 * The whole document. `at(lang)` is this page's address in each
 * language, `crumbs` its trail (the last one itself), `teaches` what a
 * search engine is told it teaches, `page` its kind as an arrival notes it
 * (src/lib/arrival.PAGES).
 */
function document_({ lang, at, title, description, crumbs, body, cta, teaches, level, assets, plainSheet, page }) {
  const T = STRINGS[lang]
  const here = at(lang)
  const t = typo(lang, fit(title, TITLE_WIDTH))
  const d = typo(lang, fit(description, DESCRIPTION_WIDTH))
  const alternates = LANGS.map(code => `<link rel="alternate" hreflang="${code}" href="${url(at(code))}">`).join('')
    + `<link rel="alternate" hreflang="x-default" href="${url(at(X_DEFAULT))}">`
  const share = url(REFERENCE_SHARE(lang))
  const graph = [
    {
      '@type': 'BreadcrumbList',
      itemListElement: crumbs.map((c, k) => ({ '@type': 'ListItem', position: k + 1, name: c.name, item: url(c.path) })),
    },
    {
      '@type': 'LearningResource',
      '@id': url(here), url: url(here), name: t, description: d, inLanguage: lang,
      teaches, ...(level ? { educationalLevel: `JLPT ${level}` } : {}),
      learningResourceType: 'reference', isAccessibleForFree: true,
      publisher: { '@type': 'Organization', '@id': url('/#organization'), name: 'Tsuji', url: url('/') },
    },
  ]
  return `<!doctype html>
<html lang="${lang}" data-skin="dream">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${esc(t)}</title>
<meta name="description" content="${esc(d)}">
<meta name="robots" content="max-image-preview:large">
<link rel="canonical" href="${url(here)}">
${alternates}
<meta name="theme-color" content="${CHROME_COLOR.dream.dark}">
<meta name="color-scheme" content="dark light">
<meta property="og:type" content="article">
<meta property="og:site_name" content="Tsuji">
<meta property="og:title" content="${esc(t)}">
<meta property="og:description" content="${esc(d)}">
<meta property="og:url" content="${url(here)}">
<meta property="og:locale" content="${OG_LOCALES[lang]}">
<meta property="og:image" content="${share}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="/favicon.ico" sizes="48x48">
<link rel="icon" href="/pwa-64x64.png" type="image/png" sizes="64x64">
<link rel="apple-touch-icon" href="/apple-touch-icon-180x180.png">
${FACE_PRELOADS}
<script>${arrivalScript(page)}</script>
<script>${THEME}</script>
<link rel="stylesheet" href="${assets.css}">
<script type="application/ld+json">${safeJson(JSON.stringify({ '@context': 'https://schema.org', '@graph': graph }))}</script>
<script type="module" src="${assets.js}"></script>
</head>
<body>
<a class="skip" href="#main">${esc(T.skip)}</a>
${header(lang, T, at, here)}
<div class="wrap">
${trail(lang, T, crumbs)}
<main id="main" class="sheet${plainSheet ? ` ${plainSheet}` : ''}">
${body}
</main>
${way(lang, T, cta)}
</div>
${footer(lang, T)}
</body>
</html>
`
}

const num = (lang, n) => new Intl.NumberFormat(NUMBERS[lang]).format(n)
const section = (title, html, cls = '') => `<section${cls ? ` class="${cls}"` : ''}><h2>${title}</h2>${html}</section>`

// ── The pages ──
// Each entry: {kind: the sitemap it is listed in, at(lang), render(lang, assets)}.

function counts(c, lang, level) {
  return { kanji: num(lang, c.kanjiOf(level).length), words: num(lang, c.words[level].length), points: num(lang, c.pointsOf(level).length) }
}

function indexPage(c) {
  const at = lang => paths.index(lang)
  return { kind: 'jlpt', at, render: (lang, assets) => {
    const T = STRINGS[lang]
    const total = {
      kanji: num(lang, c.kanji.length), points: num(lang, c.points.length),
      words: num(lang, LEVELS.reduce((n, l) => n + c.words[l].length, 0)),
    }
    const rows = LEVELS.map(level => {
      const n = counts(c, lang, level)
      return `<tr><th scope="row"><a href="${paths.level(lang, level)}">JLPT ${level}</a></th>`
        + `${[['kanji', n.kanji], ['vocab', n.words], ['grammar', n.points]].map(([kind, k]) => `<td><a href="${paths.list(lang, level, kind)}" aria-label="${esc(`${T.kinds[kind]} JLPT ${level}`)}">${k}</a></td>`).join('')}</tr>`
    }).join('')
    const body = `<h1>${say(lang, T.index.h1)}</h1><p class="lead">${say(lang, T.index.lead)}</p>`
      + `<table class="levels"><thead><tr><th scope="col">${esc(T.index.level)}</th>${KINDS.map(k => `<th scope="col">${esc(T.kinds[k])}</th>`).join('')}</tr></thead><tbody>${rows}</tbody></table>`
      + `<p class="note">${say(lang, T.official)}</p>`
      + section(say(lang, T.index.kana), `<p>${say(lang, T.index.kanaLead)}</p><p class="doors">${CHARTS.map(name =>
        `<a class="door" href="${paths.chart(lang, name)}">${ja(name === 'hiragana' ? 'あいう' : 'アイウ')}<span>${esc(T.charts[name])}</span></a>`).join('')}</p>`)
    return document_({
      lang, at, assets, body, page: 'list', title: T.index.title, description: T.index.description(total),
      crumbs: [{ name: 'Tsuji', path: HOMES[lang] }, { name: T.reference, path: at(lang) }],
      cta: T.cta.list, teaches: T.index.h1,
    })
  } }
}

function levelPage(c, level) {
  const at = lang => paths.level(lang, level)
  return { kind: 'jlpt', at, render: (lang, assets) => {
    const T = STRINGS[lang]
    const n = counts(c, lang, level)
    const exam = c.exam[level]
    const all = kind => `<p class="more"><a href="${paths.list(lang, level, kind)}">${say(lang, T.level.all[kind]({ kanji: n.kanji, vocab: n.words, grammar: n.points }[kind]))}</a></p>`
    const k = LEVELS.indexOf(level)
    const side = l => l && { path: paths.level(lang, l), html: `JLPT ${l}` }
    const body = `<h1>${esc(T.level.h1(level))}</h1><p class="lead">${say(lang, T.level.leads[level])}</p>`
      + section(esc(T.kinds.kanji), `<p class="glyphs">${c.kanjiOf(level).slice(0, 24).map(x => glyph(lang, x)).join('')}</p>${all('kanji')}`)
      + section(esc(T.kinds.vocab), `${wordTable(lang, T, c.words[level].slice(0, 12))}${all('vocab')}`)
      + section(esc(T.kinds.grammar), `${pointTable(lang, T, c.pointsOf(level).slice(0, 12))}${all('grammar')}`)
      + section(say(lang, T.level.exam), `<table><thead><tr><th scope="col">${esc(T.level.paper)}</th><th scope="col">${esc(T.level.time)}</th></tr></thead><tbody>`
        + exam.papers.map(([paper, minutes]) => `<tr><th scope="row">${esc(T.level.papers[paper])}</th><td>${esc(T.level.minutes(minutes))}</td></tr>`).join('')
        + `</tbody></table><p>${say(lang, T.level.pass(exam.pass, exam.of))} ${say(lang, T.level.each[Object.keys(exam.each).length === 2 ? 'two' : 'three'])}</p>`)
      + `<p class="note">${say(lang, T.official)}</p>`
      + rail(lang, T, side(LEVELS[k - 1]), side(LEVELS[k + 1]))
    return document_({
      lang, at, assets, body, level, page: 'list', title: T.level.title(level), description: T.level.description(level, n),
      crumbs: [{ name: 'Tsuji', path: HOMES[lang] }, { name: T.reference, path: paths.index(lang) }, { name: `JLPT ${level}`, path: at(lang) }],
      cta: T.cta.list, teaches: `JLPT ${level}`,
    })
  } }
}

const glyph = (lang, x) => (x.page
  ? `<a href="${paths.kanji(lang, x.code)}" title="${say(lang, firstMeaning(x[lang]))}" lang="ja">${x.char}</a>`
  : `<span title="${say(lang, firstMeaning(x[lang]))}" lang="ja">${x.char}</span>`)

const heads = (lang, list) => `<thead><tr>${list.map(h => `<th scope="col">${say(lang, h)}</th>`).join('')}</tr></thead>`

// A word written in kana is its own reading, and says it once.
const HAS_KANJI = /[\u3400-\u9fff々]/
const wordRow = (lang, w, tail = '') => `<tr><td lang="ja">${esc(w.written)}</td><td lang="ja">${HAS_KANJI.test(w.written) ? esc(w.readings.join('、')) : ''}</td><td>${say(lang, w.meaning[lang])}${tail}</td></tr>`

const wordTable = (lang, T, words) => `<table class="words">${heads(lang, T.list.vocab.heads)}<tbody>${words.map(w => wordRow(lang, w)).join('')}</tbody></table>`

const pointTable = (lang, T, points) => `<table class="points">${heads(lang, T.list.grammar.heads)}<tbody>${points.map(p =>
  `<tr><td><a href="${paths.point(lang, p.slug)}" lang="ja">${esc(p.pattern)}</a></td><td>${esc(p.romaji)}</td><td>${say(lang, p.meaning[lang])}</td></tr>`).join('')}</tbody></table>`

const kanjiTable = (lang, T, kanji) => {
  const some = list => esc(readings(list).slice(0, 4).map(r => r.text).join('、'))
  return `<table class="chars">${heads(lang, T.list.kanji.heads)}<tbody>${kanji.map(x =>
    `<tr><td lang="ja">${x.page ? `<a href="${paths.kanji(lang, x.code)}">${x.char}</a>` : x.char}</td><td lang="ja">${some(x.on)}</td><td lang="ja">${some(x.kun)}</td><td>${say(lang, x[lang])}</td></tr>`).join('')}</tbody></table>`
}

// The words of a level are read a hundred at a time.
const PART = 100

function listPage(c, level, kind) {
  const at = lang => paths.list(lang, level, kind)
  return { kind: 'jlpt', at, render: (lang, assets) => {
    const T = STRINGS[lang]
    const L = T.list[kind]
    const rows = { kanji: () => c.kanjiOf(level), vocab: () => c.words[level], grammar: () => c.pointsOf(level) }[kind]()
    const n = num(lang, rows.length)
    let list
    if (kind === 'vocab') {
      list = Array.from({ length: Math.ceil(rows.length / PART) }, (_, k) => {
        const part = rows.slice(k * PART, (k + 1) * PART)
        return section(say(lang, L.part(num(lang, k * PART + 1), num(lang, k * PART + part.length))), wordTable(lang, T, part), 'part')
      }).join('')
    } else list = kind === 'kanji' ? kanjiTable(lang, T, rows) : pointTable(lang, T, rows)
    const others = KINDS.filter(k => k !== kind).map(k => `<a href="${paths.list(lang, level, k)}">${esc(`${T.kinds[k]} JLPT ${level}`)}</a>`)
    const levels = LEVELS.filter(l => l !== level).map(l => `<a href="${paths.list(lang, l, kind)}">${esc(`${T.kinds[kind]} JLPT ${l}`)}</a>`)
    const body = `<h1>${say(lang, L.h1(level, n))}</h1><p class="lead">${say(lang, L.lead)}</p>${list}`
      + `<p class="note">${say(lang, T.official)}</p><p class="also">${[...others, ...levels].join('')}</p>`
    return document_({
      lang, at, assets, body, level, page: 'list', title: L.title(level, n), description: L.description(level, n),
      crumbs: [{ name: 'Tsuji', path: HOMES[lang] }, { name: T.reference, path: paths.index(lang) },
        { name: `JLPT ${level}`, path: paths.level(lang, level) }, { name: T.kinds[kind], path: at(lang) }],
      cta: T.cta.list, teaches: `${T.kinds[kind]} JLPT ${level}`,
    })
  } }
}

/** A point's titles, longest first: with its whole pattern, then with
 *  the first of its forms alone (〜てくれない of 〜てくれない／〜てもらえない). */
function pointTitles(T, p) {
  const [pattern] = p.pattern.split('／')
  const [romaji] = p.romaji.split(' / ')
  return pattern === p.pattern
    ? T.point.title(p.pattern, p.romaji, p.level)
    : [...T.point.title(p.pattern, p.romaji, p.level).slice(0, -1), ...T.point.title(`${pattern}…`, romaji, p.level)]
}

function pointPage(c, p) {
  const at = lang => paths.point(lang, p.slug)
  return { kind: 'grammar', at, render: (lang, assets) => {
    const T = STRINGS[lang]
    const by = kind => p.steps.filter(s => s.kind === kind).map(s => step(lang, s[lang])).join('')
    const door = q => `<a href="${paths.point(lang, q.slug)}" lang="ja">${esc(q.pattern)}</a>`
    const made = list => `<ul class="rivals">${list.map(q => `<li>${door(q)} <span>${say(lang, q.meaning[lang])}</span></li>`).join('')}</ul>`
    const formula = formulaLines(parts(p.ruby.s[lang])).map(line => `<p class="formula">${furigana(line)}</p>`).join('')
    const side = q => q && { path: paths.point(lang, q.slug), html: ja(esc(q.pattern)) }
    const body = `<h1><span lang="ja" class="pattern">${ruby(p.ruby.p)}</span> <span class="romaji">${esc(p.romaji)}</span></h1>`
      + `<p class="lead">${say(lang, p.meaning[lang])}</p>`
      + `<p class="chips"><a href="${paths.list(lang, p.level, 'grammar')}">JLPT ${p.level}</a>${p.register ? `<span>${esc(T.registers[p.register])}</span>` : ''}</p>`
      + section(esc(T.gl.structure), formula)
      + section(esc(T.gl.rule), by('rule'))
      + (p.parts ? section(esc(T.gl.madeOf), made(p.parts.map(x => c.byPattern.get(x)))) : '')
      + section(esc(T.gl.use), by('use'))
      + section(esc(T.gl.careful), by('careful'), 'careful')
      + section(say(lang, T.point.examples), `<ol class="examples">${p.examples.map(ex =>
        `<li><p lang="ja">${ruby(ex.ruby)}</p><p>${say(lang, ex[lang])}</p></li>`).join('')}</ol>`)
      + section(say(lang, T.gl.confuse), `<ul class="rivals">${p.compare.map(r =>
        `<li>${door(c.byPattern.get(r.pattern))} <span>${prose(lang, r[lang])}</span></li>`).join('')}</ul>`)
      + (p.wholes.length ? section(esc(T.gl.combines), made(p.wholes)) : '')
      + `<p class="more"><a href="${paths.list(lang, p.level, 'grammar')}">${say(lang, T.point.list(p.level))}</a></p>`
      + rail(lang, T, side(p.before), side(p.after))
    return document_({
      lang, at, assets, body, level: p.level, page: 'grammar',
      title: pointTitles(T, p),
      description: T.point.description(p.pattern, p.romaji, p.level, p.meaning[lang], p.examples.length),
      crumbs: [{ name: 'Tsuji', path: HOMES[lang] }, { name: T.reference, path: paths.index(lang) },
        { name: `JLPT ${p.level}`, path: paths.level(lang, p.level) },
        { name: T.kinds.grammar, path: paths.list(lang, p.level, 'grammar') },
        { name: p.pattern, html: ja(esc(p.pattern)), path: at(lang) }],
      cta: T.cta.point, teaches: `${p.pattern} (${p.romaji})`,
    })
  } }
}

// ── Strokes ──

const sign = (paths_, numbers = []) => `<svg viewBox="0 0 109 109" aria-hidden="true" focusable="false">${paths_.map(d => `<path d="${d}"/>`).join('')}`
  + `${numbers.map(([x, y], k) => `<text x="${x}" y="${y}">${k + 1}</text>`).join('')}</svg>`

const WORDS_SHOWN = 12
const SENTENCES_SHOWN = 6

/** The sentences a kanji's page prints: the lowest level's first, the
 *  shortest first, a grammar point once. */
function chosen(sentences) {
  const seen = new Set()
  const points = new Set()
  const order = [...sentences].sort((a, b) => LEVELS.indexOf(a.point.level) - LEVELS.indexOf(b.point.level) || a.jp.length - b.jp.length)
  const pick = order.filter(s => !seen.has(s.jp) && !points.has(s.point.pattern) && seen.add(s.jp) && points.add(s.point.pattern))
  return pick.slice(0, SENTENCES_SHOWN)
}

function kanjiPage(c, x) {
  const at = lang => paths.kanji(lang, x.code)
  const { paths: strokes, numbers } = c.strokes(x.code)
  const on = readings(x.on)
  const kun = readings(x.kun)
  const words = [...x.words].sort((a, b) => LEVELS.indexOf(a.level) - LEVELS.indexOf(b.level) || a.rank - b.rank).slice(0, WORDS_SHOWN)
  const sentences = chosen(x.sentences)
  const steps = strokes.map((_, k) => `<svg viewBox="0 0 109 109">${strokes.slice(0, k + 1).map((__, i) => `<use href="#s${i}"/>`).join('')}</svg>`).join('')
  // The kanji is what is lit here, not the sentence's grammar point.
  const lit = marked => furigana(parts(marked).map(p => ({ ...p, lit: p.text.includes(x.char) && Boolean(p.reading) })))
  return { kind: 'kanji', at, render: (lang, assets) => {
    const T = STRINGS[lang]
    const K = T.kanji
    const meaning = x[lang]
    const first = firstMeaning(meaning)
    const said = list => list.map(r => `<span class="said">${ja(esc(r.text))} <small>${esc(r.romaji)}</small></span>`).join(' ')
    const short = list => list.slice(0, 2).map(r => `${r.text.replace(/〜/g, '')} ${r.romaji}`).join(', ')
    const side = q => q && { path: paths.kanji(lang, q.code), html: `${ja(q.char, 'big')} <span>${say(lang, firstMeaning(q[lang]))}</span>` }
    const facts = [
      [K.meaning, say(lang, meaning.replaceAll('; ', ', '))],
      on.length ? [K.on, said(on)] : null,
      kun.length ? [K.kun, said(kun)] : null,
      [K.strokes, String(x.strokes)],
      [K.level, `<a href="${paths.list(lang, x.level, 'kanji')}">JLPT ${x.level}</a>`],
    ].filter(Boolean).map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${v}</dd></div>`).join('')
    const body = `<div class="char"><div class="char__sign">${sign(strokes, numbers)}</div><div><h1><span lang="ja">${x.char}</span> <span class="gloss">${say(lang, first)}</span></h1><dl>${facts}</dl></div></div>`
      + section(say(lang, K.order), `<svg class="defs" aria-hidden="true"><defs>${strokes.map((d, k) => `<path id="s${k}" d="${d}"/>`).join('')}</defs></svg>`
        + `<div class="steps" role="img" aria-label="${say(lang, K.orderAria(x.char, x.strokes))}">${steps}</div>`)
      + section(say(lang, K.words(x.char)), `<table class="words">${heads(lang, T.list.vocab.heads)}<tbody>${words.map(w => wordRow(lang, w, ` <small>${w.level}</small>`)).join('')}</tbody></table>`)
      + section(say(lang, K.sentences(x.char)), `<ol class="examples">${sentences.map(s =>
        `<li><p lang="ja">${lit(s.ruby)}</p><p>${say(lang, s[lang])} <a href="${paths.point(lang, s.point.slug)}" lang="ja">${esc(s.point.pattern)}</a></p></li>`).join('')}</ol>`)
      + `<p class="more"><a href="${paths.list(lang, x.level, 'kanji')}">${say(lang, K.list(x.level))}</a></p>`
      + rail(lang, T, side(x.before), side(x.after))
    return document_({
      lang, at, assets, body, level: x.level, page: 'kanji',
      title: K.title(x.char, first), description: K.description(x.char, meaning.split('; ').slice(0, 3).join(', '), short(on) || short(kun), short(on) ? short(kun) : '', x.strokes, x.level),
      crumbs: [{ name: 'Tsuji', path: HOMES[lang] }, { name: T.reference, path: paths.index(lang) },
        { name: `JLPT ${x.level}`, path: paths.level(lang, x.level) },
        { name: T.kinds.kanji, path: paths.list(lang, x.level, 'kanji') },
        { name: x.char, html: ja(x.char), path: at(lang) }],
      cta: T.cta.kanji, teaches: `${x.char} (${first})`,
    })
  } }
}

// ── The kana charts ──

const VOWELS = ['a', 'i', 'u', 'e', 'o']
const VOICED = new Set(['g', 'z', 'd', 'b', 'p'])
const code5 = c => c.codePointAt(0).toString(16).padStart(5, '0')

function chartPage(c, name) {
  const at = lang => paths.chart(lang, name)
  const rowsOf = list => Object.values(Object.groupBy(list, k => k.group))
  const key = k => `<button type="button" data-clip="${esc(k.sound)}">${ja(k.kana)}<small>${esc(k.romaji)}</small></button>`
  // A row's signs under their vowels; ん, a syllable of its own, first.
  const grid = (rows, vowels) => `<table class="kana"><thead><tr>${vowels.map(v => `<th scope="col">${v}</th>`).join('')}</tr></thead><tbody>${rows.map(row => {
    const under = Object.fromEntries(row.map(k => [vowels.includes(k.romaji.at(-1)) ? k.romaji.at(-1) : vowels[0], k]))
    return `<tr>${vowels.map(v => `<td>${under[v] ? key(under[v]) : ''}</td>`).join('')}</tr>`
  }).join('')}</tbody></table>`
  const { basic, combos, long } = c.kana[name]
  const plainRows = rowsOf(basic.filter(k => !VOICED.has(k.group)))
  const voicedRows = rowsOf(basic.filter(k => VOICED.has(k.group)))
  const joined = rowsOf(combos.filter(k => k.group.endsWith('_combo')))
  // The borrowed sounds, a consonant a row: ティ and トゥ on one.
  const borrowed = Object.values(Object.groupBy(combos.filter(k => k.group.endsWith('_foreign')), k => k.group[0]))
  const strokes = basic.filter(k => !VOICED.has(k.group))
    .map(k => { const s = c.strokes(code5(k.kana)); return `<figure>${sign(s.paths, s.numbers)}<figcaption>${ja(k.kana)} ${esc(k.romaji)}</figcaption></figure>` }).join('')
  return { kind: 'jlpt', at, render: (lang, assets) => {
    const T = STRINGS[lang]
    const C = T.chart
    const other = CHARTS.find(n => n !== name)
    const note = text => `<p>${prose(lang, text)}</p>`
    const body = `<h1>${esc(C.h1[name])}</h1><p class="lead">${prose(lang, C.lead[name])}</p><p class="tap" hidden>${say(lang, C.tap)}</p>`
      + section(say(lang, C.basic), grid(plainRows, VOWELS) + note(C.basicNote[name]))
      + section(say(lang, C.voiced), grid(voicedRows, VOWELS) + note(C.voicedNote[name]))
      + section(say(lang, C.combos), grid(joined, ['a', 'u', 'o']) + (borrowed.length ? grid(borrowed, VOWELS) : '') + note(C.combosNote[name]))
      + section(say(lang, C.long), `<p class="longs">${long.map(key).join('')}</p>${note(C.longNote[name])}`)
      + section(say(lang, C.order), `<p>${say(lang, C.orderNote)}</p><div class="signs">${strokes}</div>`)
      + `<p class="more"><a href="${paths.chart(lang, other)}">${say(lang, C.other[name])}</a></p>`
    return document_({
      lang, at, assets, body, page: 'kana', title: C.title[name], description: C.description[name],
      crumbs: [{ name: 'Tsuji', path: HOMES[lang] }, { name: T.reference, path: paths.index(lang) }, { name: T.charts[name], path: at(lang) }],
      cta: T.cta.chart, teaches: T.charts[name],
    })
  } }
}

/** Every page of the reference, each once: its address and its text come
 *  by language. */
export function pages(c) {
  return [
    indexPage(c),
    ...CHARTS.map(name => chartPage(c, name)),
    ...LEVELS.flatMap(level => [levelPage(c, level), ...KINDS.map(kind => listPage(c, level, kind))]),
    ...c.points.map(p => pointPage(c, p)),
    ...c.kanjiPages.map(x => kanjiPage(c, x)),
  ]
}

/** What an address with no page is answered: the four languages, the one
 *  the address names shown alone. */
export function missingPage(assets) {
  const one = lang => {
    const M = STRINGS[lang].missing
    return `<section lang="${lang}" data-lang="${lang}"><h1>${esc(M.title)}</h1><p>${say(lang, M.body)}</p><p class="more"><a href="${paths.index(lang)}">${say(lang, M.link)}</a></p></section>`
  }
  return `<!doctype html>
<html lang="${X_DEFAULT}" data-skin="dream">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>404 | Tsuji</title>
<meta name="robots" content="noindex">
<meta name="theme-color" content="${CHROME_COLOR.dream.dark}">
<link rel="icon" href="/favicon.ico" sizes="48x48">
<script>${arrivalScript()}</script>
<script>${THEME}</script>
<link rel="stylesheet" href="${assets.css}">
<script type="module" src="${assets.js}"></script>
</head>
<body>
<header class="top"><div class="wrap top__in"><a class="brand" href="/" aria-label="Tsuji">${mark(28)}<span>Tsuji</span></a></div></header>
<div class="wrap"><main id="main" class="sheet missing">${LANGS.map(one).join('')}</main></div>
</body>
</html>
`
}

