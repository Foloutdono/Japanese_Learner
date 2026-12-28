// ── 辻 — the landing page, rendered to static HTML (plan 167) ──
// One function per section, each returning markup; `renderPage` puts
// them together with the head, the inlined stylesheet and the data the
// client script (public/landing/landing.js) reads. The page is whole
// without that script: every word, figure and card is in the HTML, and
// the script only turns the demos and the footage on.
import { readFileSync } from 'node:fs'
import { MARK_INK, MARK_ROAD } from '../src/components/ui/markPaths.js'
import { flagSvg } from '../src/components/ui/flags.js'
import { RATING_SCALES } from '../src/domain/ratingScales.js'
import { CHROME_COLOR } from '../src/domain/skin.js'
import { ARRIVAL_KEY, ASSISTANT, NOT_ARRIVED, REFERRAL_KEY, SRC_SHAPE } from '../src/lib/arrival.js'
import { DARK, LIGHT, SCALE, FONTS, DREAM_NIGHT, DREAM_LIT, DREAM_DAY, DREAM_FONTS, block } from './tokens.mjs'
import {
  SITE_ORIGIN, PAGES, DEFAULT_LANG, APP_ENTRY, BOARD_ENTRY, SIGNIN_ENTRY, STORES, CONTACT,
  PRESENTATION, CLIPS, DREAM_CLIPS, RHYTHMS, DEFAULT_RHYTHM, sessionKey, LANG_NAMES,
} from './config.mjs'
import { LEVELS, EXAM_N5, arrivals, spanOf, kanjiStrokes } from './content.mjs'
import { STRINGS, CARDS, TOKENS, EXAM_OPTIONS, REPLIES, DUEL, CROSSWORD, SHELF } from './strings.mjs'
import { PAGE_GLYPHS } from './fonts/glyphs.mjs'
import { CHARTS, paths } from '../reference/config.mjs'
import { STRINGS as REFERENCE } from '../reference/strings.mjs'

// ── Text ──

const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }
export const esc = s => String(s).replace(/[&<>"']/g, c => ESC[c])

/** The typography both languages share (the curly apostrophe) and the
 *  one French adds: a no-break space before : ; ? ! and inside « ». */
export function typo(lang, s) {
  let out = String(s).replace(/(\p{L})'(\p{L})/gu, '$1’$2')
  if (lang === 'fr') out = out.replace(/ ([:;?!»])/g, ' $1').replace(/« /g, '« ')
  return out
}

// Japanese inside a line of prose is never cut (DESIGN.md): the
// analyser's note sets keep-all, which holds a form's kana together but
// still breaks after the 〜 that opens it; a word joiner holds that too.
const holdJa = s => String(s).replace(/〜(?=[\u3040-\u30ff\u4e00-\u9fff])/g, '〜\u2060')

// ── Pieces ──

// The four-button bar's qualities, worst first: each key wears its
// quality's ink (.q1, .q2 …), as the app's bar does: Easy blue, Correct plain.
const BAR_QUALITIES = [...RATING_SCALES.simple.qualities].reverse()
// Today has the dictionary's gold; the duels and the games, no line of
// their own, the page's --line-play (landing.css, dream.css).
const pigment = line => `var(--line-${line === 'today' ? 'jisho' : line})`

export function mark(size, cls = '') {
  return `<svg class="mark ${cls}" width="${size}" height="${size}" viewBox="0 0 1000 1000" aria-hidden="true" focusable="false">`
    + `<path class="mark__road" d="${MARK_ROAD}"/><path d="${MARK_INK}" fill="currentColor"/></svg>`
}

const PLAY = '<svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" focusable="false"><path d="M7 4.5v15l13-7.5z"/></svg>'

const APPLE = '<svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path fill="currentColor" d="M16.4 12.6c0-2.4 2-3.6 2.1-3.7-1.1-1.7-2.9-1.9-3.5-1.9-1.5-.2-2.9.9-3.7.9-.8 0-1.9-.9-3.2-.8-1.6 0-3.1 1-4 2.4-1.7 3-.4 7.4 1.2 9.8.8 1.2 1.8 2.5 3 2.4 1.2 0 1.7-.8 3.1-.8 1.5 0 1.9.8 3.2.8 1.3 0 2.2-1.2 3-2.4.9-1.4 1.3-2.7 1.3-2.8 0 0-2.5-1-2.5-3.9zM14 5.5c.7-.8 1.1-1.9 1-3-1 0-2.1.7-2.8 1.5-.6.7-1.2 1.8-1 2.9 1.1.1 2.1-.6 2.8-1.4z"/></svg>'

const PLAY_STORE = '<svg width="22" height="24" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M3.6 2.2 13.4 12 3.6 21.8c-.4-.2-.6-.6-.6-1.1V3.3c0-.5.2-.9.6-1.1z" fill="#00d2ff"/><path d="m16.8 8.6-3.4 3.4-9.8-9.8c.3-.2.8-.2 1.2 0z" fill="#00f076"/><path d="m16.8 15.4-12 6.4c-.4.2-.9.2-1.2 0l9.8-9.8z" fill="#ff3a44"/><path d="m20.3 10.5c.9.5.9 1.8 0 2.4l-3.5 2.5-3.4-3.4 3.4-3.4z" fill="#ffd400"/></svg>'

/** A store badge: a link once the listing exists, "coming soon" and no
 *  link before it (config.mjs's STORES). */
function badge(t, store) {
  const url = STORES[store]
  const icon = store === 'appStore' ? APPLE : PLAY_STORE
  const [top, name] = t.badges[store]
  const small = url ? top : t.badges.soon[store]
  const inner = `${icon}<span><span class="badge__s">${esc(typo(t.lang, small))}</span><span class="badge__b">${esc(typo(t.lang, name))}</span></span>`
  return url
    ? `<a class="badge" href="${esc(url)}" rel="noopener" data-store="${store}">${inner}</a>`
    : `<span class="badge badge--soon" role="img" aria-label="${esc(typo(t.lang, `${small} ${name}`))}">${inner}</span>`
}

export const badges = t => `<div class="badges">${badge(t, 'appStore')}${badge(t, 'googlePlay')}</div>`

// Every Embarquer says what it costs under its word (the owner's pick D
// of the canvas "Tsuji — la landing, gratuit"), so the fare is read where
// the visitor presses rather than in the note under it.
function gate(t, cls = '') {
  return `<a class="gate ${cls}" href="${BOARD_ENTRY}" data-board aria-label="${esc(typo(t.lang, t.boardAria))}">`
    + '<span class="gate__reader" aria-hidden="true"><i class="gate__rip"></i><i class="gate__rip"></i><span class="wave"><i></i><i></i><i></i></span></span>'
    + `<span class="gate__word">${esc(t.board)}<span class="gate__sub">${esc(typo(t.lang, t.boardSub))}</span></span></a>`
}

const ring = (glyph, line, cls = '') =>
  `<span class="ring ${cls}" style="--c:${pigment(line)}" lang="ja">${esc(glyph)}</span>`

function head2(t, h2, body, id, extra = '') {
  return `<div class="head2 cols" data-stagger><div><h2 class="h2" id="${id}-h">${esc(typo(t.lang, h2))}</h2></div>`
    + `<div class="head2__end"><p class="body">${esc(typo(t.lang, body))}</p>${extra}</div></div>`
}

// ── The stops ──
// The page is the gold line the hero's road starts: every section is a
// stop on it. Its sign stands where a hairline stood -- the stop's
// number in a ring, its name, the rail laid across as the section
// arrives with a train running it once, and the next stop, a door on.
// The sign of the section being read is lit (landing.js). The way in
// at the page's foot is the terminus, 終.
const STOPS = ['presentation', 'lines', 'line', 'method', 'features', 'jlpt', 'tools', 'fare', 'faq', 'way']
const stopName = (t, key) => (key === 'way' ? t.terminus : t[key].kicker)
// The sound switch's two faces: the speaker with its waves, and struck.
const SPEAKER = '<svg class="top__sound-on" width="20" height="20" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M15.5 9a4 4 0 0 1 0 6M18.2 6.5a7.5 7.5 0 0 1 0 11" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>'
  + '<svg class="top__sound-off" width="20" height="20" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M16 9.5l5 5M21 9.5l-5 5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>'

export const CHEVRON = '<svg class="lmenu__chev" width="12" height="12" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M6 9l6 6 6-6" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/></svg>'
const ONWARD = '<svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M5 12h13M13 6l6 6-6 6" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>'

function stop(t, key) {
  const k = STOPS.indexOf(key)
  const next = STOPS[k + 1]
  const mark = key === 'presentation' ? '<svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" focusable="false"><path d="M7 4.5v15l13-7.5z"/></svg>'
    : key === 'way' ? '<span lang="ja">終</span>' : String(k).padStart(2, '0')
  const to = next ? stopName(t, next) : ''
  return `<div class="wrap"><div class="stop${next ? '' : ' stop--end'}" data-reveal data-stop="${t.ids[key]}">`
    + `<span class="stop__ring fig" aria-hidden="true">${mark}</span>`
    + `<span class="stop__name">${esc(typo(t.lang, stopName(t, key)))}</span>`
    + '<span class="stop__rail" aria-hidden="true"><i></i><b></b></span>'
    + (next ? `<a class="stop__next" href="#${t.ids[next]}" aria-label="${esc(typo(t.lang, t.nextTo(to)))}"><span class="stop__word">${esc(t.next)}</span><span class="stop__to">${esc(typo(t.lang, to))}</span>${ONWARD}</a>` : '')
    + '</div></div>'
}

const clock = s => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
const isoDuration = s => `PT${Math.floor(s / 60) ? `${Math.floor(s / 60)}M` : ''}${s % 60 ? `${s % 60}S` : ''}`

// ── The crossroads (the hero's map, from 1100px) ──
// The hub at (276, 300) in a 660 × 600 box, seven lines out of it at a
// radius of 200. The gold road coming in from the left edge is not
// drawn here: it is the gate row's own lane from Embarquer, run on under
// the map to the hub's ring (landing.css), so it has no joint.
const ROADS = [
  { line: 'kana', glyph: 'あ', x: 276, y: 100, at: 'top' },
  { line: 'vocab', glyph: '語', x: 417, y: 159, at: 'right' },
  { line: 'kanji', glyph: '漢', x: 476, y: 300, at: 'right' },
  { line: 'grammar', glyph: '文', x: 417, y: 441, at: 'right' },
  { line: 'reading', glyph: '読', x: 276, y: 500, at: 'bottom' },
  { line: 'honyaku', glyph: '訳', x: 135, y: 441, at: 'left' },
  { line: 'kakitori', glyph: '書', x: 135, y: 159, at: 'left' },
]

function crossroads(t) {
  // Each road is drawn out of the hub (pathLength 1, its dash offset run
  // down by the stylesheet), then its station lands, then a light runs
  // along it now and again: a train leaving the crossroads.
  const lines = ROADS.map((r, k) => `<line class="map__line" pathLength="1" x1="276" y1="300" x2="${r.x}" y2="${r.y}" style="--c:${pigment(r.line)};--k:${k}"/>`).join('')
  const trains = ROADS.map((r, k) => `<line class="map__train" pathLength="100" x1="276" y1="300" x2="${r.x}" y2="${r.y}" style="--c:${pigment(r.line)};--k:${k}"/>`).join('')
  const stations = ROADS.map(r => {
    const name = esc(typo(t.lang, t.hero.stations[r.line]))
    const label = {
      top: `<text class="map__name" x="${r.x}" y="${r.y - 40}" text-anchor="middle">${name}</text>`,
      bottom: `<text class="map__name" x="${r.x}" y="${r.y + 54}" text-anchor="middle">${name}</text>`,
      right: `<text class="map__name" x="${r.x + 40}" y="${r.y + 5}">${name}</text>`,
      left: `<text class="map__name" x="${r.x - 40}" y="${r.y + 5}" text-anchor="end">${name}</text>`,
    }[r.at]
    return `<g class="map__stn" style="--c:${pigment(r.line)};--k:${ROADS.indexOf(r)}"><circle class="map__ring" cx="${r.x}" cy="${r.y}" r="26"/>`
      + `<text class="map__glyph" x="${r.x}" y="${r.y + 7}" text-anchor="middle" lang="ja">${r.glyph}</text>${label}</g>`
  }).join('')
  return '<svg class="map__art" viewBox="0 0 660 600" aria-hidden="true" focusable="false">'
    + `<g class="map__lines">${lines}${trains}</g>`
    + '<g class="map__hubs"><circle class="map__hub" cx="276" cy="300" r="66"/>'
    + `<svg x="234" y="258" width="84" height="84" viewBox="0 0 1000 1000"><path class="mark__road" d="${MARK_ROAD}"/><path class="map__ink" d="${MARK_INK}"/></svg></g>`
    + `${stations}</svg>`
}

// ── The orbit (Dream lake's crossroads) ──
// The same seven lines as orbs round 辻, which stands in chrome in the
// ring of a disc (dream.css): beside the words on the desk, over them on
// a phone. Three down the right, three up the left and one at the foot, so
// every name stands outside the ring and none runs over the disc. Hidden in
// the station, whose map is the one above.
function orbit(t) {
  const stops = ROADS.map((r, k) => {
    const a = ((k + 0.5) / ROADS.length) * 2 * Math.PI - Math.PI / 2
    const at = f => `${+(50 + 44 * f(a)).toFixed(2)}%`
    const side = k < 3 ? 'right' : k > 3 ? 'left' : 'foot'
    return `<span class="orbit__stop orbit__stop--${side}" style="--x:${at(Math.cos)};--y:${at(Math.sin)};--k:${k}">${ring(r.glyph, r.line)}<span class="orbit__name">${esc(typo(t.lang, t.hero.stations[r.line]))}</span></span>`
  }).join('')
  return `<div class="orbit" aria-hidden="true"><span class="orbit__track"></span><span class="orbit__disc"></span><span class="orbit__mark"></span>${stops}</div>`
}

// ── Sections ──

// The languages, each beside its flag (plan 302): the desktop's switch
// FR · EN · ES, and on a phone, where three do not fit beside the sign-in,
// a menu of them by name. A <details>, so it opens without the script,
// which only closes it on a tap outside or Escape.
function langMenu(t) {
  const items = Object.keys(PAGES).map(code => code === t.lang
    ? `<li><a aria-current="page" lang="${code}">${flagSvg(code)}${esc(LANG_NAMES[code])}</a></li>`
    : `<li><a href="${PAGES[code].path}" hreflang="${code}" lang="${code}">${flagSvg(code)}${esc(LANG_NAMES[code])}</a></li>`).join('')
  return `<details class="lmenu" data-lmenu><summary aria-label="${esc(`${t.langLabel} · ${LANG_NAMES[t.lang]}`)}">`
    + `${flagSvg(t.lang)}<span>${t.lang.toUpperCase()}</span>${CHEVRON}</summary><ul class="lmenu__list">${items}</ul></details>`
}

function header(t) {
  const nav = t.nav.map(([key, label]) => `<a href="#${t.ids[key]}" data-spy="${t.ids[key]}">${esc(typo(t.lang, label))}</a>`).join('')
  const langs = Object.keys(PAGES).map(code => code === t.lang
    ? `<a aria-current="page" lang="${code}">${flagSvg(code)}${code.toUpperCase()}</a>`
    : `<a href="${PAGES[code].path}" hreflang="${code}" lang="${code}">${flagSvg(code)}${code.toUpperCase()}</a>`).join('')
  return `<header class="top" data-top><span class="top__rail" aria-hidden="true"></span><div class="wrap top__in">`
    + `<a class="brand" href="${PAGES[t.lang].path}" aria-label="${esc(t.home)}">${mark(32)}<span class="brand__name">Tsuji</span></a>`
    + `<nav class="nav" aria-label="${esc(t.navLabel)}">${nav}</nav>`
    // The demos' sounds: drawn by the script alone, which alone plays them.
    + `<div class="top__end"><button type="button" class="top__sound" data-sound aria-pressed="true" aria-label="${esc(t.sound)}" title="${esc(t.sound)}" hidden>${SPEAKER}</button>`
    + `<nav class="seg langs" aria-label="${esc(t.langLabel)}">${langs}</nav>`
    + langMenu(t)
    + `<a class="ghost top__signin" href="${SIGNIN_ENTRY}" data-board>${esc(t.signIn)}</a>`
    // The way in, kept in reach once the hero's gate has scrolled away.
    + `<a class="top__board" href="${BOARD_ENTRY}" data-board data-top-board tabindex="-1" aria-hidden="true">${esc(t.board)}</a></div>`
    + '</div></header>'
}

// The first window: the hero, and the figures as its foot (landing.css,
// "The first window"). One section, so a landing on #top holds both.
function hero(t, live) {
  const h = t.hero
  const [front, back] = [h.rolls.slice(0, 5), h.rolls.slice(5)]
  const LINES = ['kana', 'vocab', 'kanji', 'grammar', 'kana', 'reading', 'honyaku', 'kakitori', 'kaiseki', 'exam']
  const roll = (cards, offset, cls) => `<div class="roll ${cls}">${cards.map(([g, name], k) =>
    `<div class="demo" style="--c:${pigment(LINES[k + offset])}"><span class="demo__g${g === '駅' ? ' serif' : ''}" lang="ja">${esc(g)}</span><span class="demo__t">${esc(typo(t.lang, name))}</span></div>`).join('')}</div>`
  return `<section class="hero" id="top"><div class="wrap hero__in">`
    + `${mark(56, 'hero__mark')}${orbit(t)}`
    + `<p class="cap hero__kicker">${esc(typo(t.lang, h.kicker))}</p>`
    + `<h1 class="h1">${esc(typo(t.lang, h.h1))}</h1>`
    + `<p class="lead hero__lead">${esc(typo(t.lang, h.lead))}</p>`
    + `<div class="rolls" aria-hidden="true">${roll(front, 0, '')}${roll(back, 5, 'roll--back')}</div>`
    + `<p class="hero__tagline">${esc(typo(t.lang, h.tagline))}</p>`
    + `<div class="hero__gate">${gate(t)}<span class="road" aria-hidden="true"></span><div class="map">${crossroads(t)}</div></div>`
    + badges(t)
    + `<a class="watch" href="#${t.ids.presentation}" data-watch${live ? '' : ' hidden'}><span class="watch__play" aria-hidden="true">${PLAY}</span>${esc(typo(t.lang, h.watch))} · ${clock(PRESENTATION.seconds)}</a>`
    // A separator keeps to the word before it, so a wrapped note never
    // opens its second line on a dot.
    + `<p class="hero__note">${esc(typo(t.lang, h.note(STORES))).replace(/ · /g, '\u00a0· ')}</p>`
    + `<a class="hero__cue" href="#${t.ids.lines}"><span>${esc(h.cue)}</span><svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M12 5v13M6 12l6 6 6-6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg></a>`
    + `</div>${figures(t)}</section>`
}

function figures(t) {
  // A figure that is a number counts up to itself as it comes into view.
  const count = value => {
    const n = Number(String(value).replace(/[^\d]/g, ''))
    return /^[\d\s,.\u202f\u00a0]+$/.test(value) && n > 9 ? ` data-count="${n}"` : ''
  }
  const cells = t.figures.map(([value, label], k) =>
    `<div class="figure${k > 2 ? ' figure--wide' : ''}"><span class="fig figure__n"${count(value)}>${esc(value)}</span><span class="capxs">${esc(typo(t.lang, label))}</span></div>`).join('')
  return `<section class="figures" aria-label="${esc(t.figuresLabel)}"><div class="wrap"><div class="lattice figures__grid" data-reveal>${cells}</div></div></section>`
}

function presentation(t, media, live) {
  const p = t.presentation
  const art = ROADS.map(r => {
    const x = 620 + (r.x - 276) * 0.85
    const y = 320 + (r.y - 300) * 0.85
    return `<line x1="620" y1="320" x2="${x}" y2="${y}" style="stroke:${pigment(r.line)}"/><circle cx="${x}" cy="${y}" r="20" style="stroke:${pigment(r.line)}"/>`
  }).join('')
  const chapters = p.chapters.map((name, k) =>
    `<li><button type="button" data-seek="${PRESENTATION.chapters[k]}"><i></i>${esc(typo(t.lang, name))}</button></li>`).join('')
  return `<section class="sec" id="${t.ids.presentation}" aria-labelledby="${t.ids.presentation}-h" data-presentation${live ? '' : ' hidden'}>${stop(t, 'presentation')}<div class="wrap">`
    + head2(t, p.h2, p.body, t.ids.presentation)
    + `<div class="player-room"><div class="player" data-reveal data-src="${esc(media)}/${PRESENTATION.file}" data-lang="${t.lang}">`
    + `<svg class="player__art" viewBox="0 0 1240 698" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false"><line x1="300" y1="320" x2="620" y2="320" class="player__road"/>${art}</svg>`
    + `<button type="button" class="play" data-play aria-label="${esc(typo(t.lang, `${p.play}, ${clock(PRESENTATION.seconds)}`))}">${PLAY}</button>`
    + `<div class="player__bar"><ol class="chapters" aria-label="${esc(p.chaptersLabel)}">${chapters}</ol>`
    + `<span class="player__meta"><span class="cc" title="${esc(p.captions)}">CC · FR · EN</span><span class="fig">${clock(PRESENTATION.seconds)}</span></span></div>`
    + '</div></div></div></section>'
}

function lines(t) {
  const L = t.lines
  const P = L.plates
  const chips = list => list.map(c => `<span class="chip">${esc(typo(t.lang, c))}</span>`).join('')
  const stops = `<span class="stops" role="img" aria-label="${esc(typo(t.lang, P.vocab.stops))}" style="--c:${pigment('vocab')}">${LEVELS.map((_, k) => `${k ? '<b></b>' : ''}<i${k ? '' : ' class="on"'}></i>`).join('')}</span>`
  const plate = (line, glyph, p, spec, foot) => `<article class="plate" style="--c:${pigment(line)}">`
    + `<div class="plate__head">${ring(glyph, line, 'plate__ring')}<div><p class="plate__reading" lang="ja">${p.reading}</p><h3 class="h3"><span class="plate__full">${esc(typo(t.lang, p.h3))}</span><span class="plate__tile" aria-hidden="true">${esc(typo(t.lang, t.hero.stations[line]))}</span></h3></div></div>`
    // A phone's plate is a tile: its name, its count and one line.
    + `<p class="plate__short"><b><span class="fig">${esc(p.count[0])}</span> ${esc(typo(t.lang, p.count[1]))}</b>${esc(typo(t.lang, p.short))}</p>`
    + `<p class="body plate__body">${esc(typo(t.lang, p.body))}</p>`
    + `<div class="plate__foot">${foot}</div>`
    + `<div class="specimen plate__spec">${spec}</div></article>`
  const stage = (key, word) => `<span class="stage st-${key}">${esc(word)}</span>`
  const k = t.method.stages
  return `<section class="sec lines" id="${t.ids.lines}" aria-labelledby="${t.ids.lines}-h">${stop(t, 'lines')}<div class="wrap">`
    + head2(t, L.h2, L.body, t.ids.lines)
    + '<div class="plates" data-stagger>'
    + plate('kana', 'あ', P.kana, `${stage('learning', k.learning)}<span class="spec__glyph" lang="ja">あ</span><span class="spec__gloss">${esc(P.kana.gloss)}</span>`, chips(P.kana.chips))
    + plate('vocab', '語', P.vocab, `${stage('new', k.new)}<span class="spec__reading" lang="ja">でんしゃ</span><span class="spec__word" lang="ja">電車</span><span class="spec__gloss">${esc(P.vocab.gloss)}</span>`, stops)
    + plate('kanji', '漢', P.kanji, `${stage('mastered', k.mastered)}<span class="spec__word spec__word--kanji serif" lang="ja">駅</span><span class="spec__line"><span class="spec__reading spec__reading--flat">${holdJa(esc(typo(t.lang, P.kanji.strokes)))}</span><span class="spec__gloss">${esc(P.kanji.gloss)}</span></span>`, chips(P.kanji.chips))
    + plate('grammar', '文', P.grammar, `<span class="spec__pattern" lang="ja">〜ている</span><span class="spec__sentence" lang="ja">雨が降っている。</span><span class="spec__trans">${esc(typo(t.lang, P.grammar.gloss))}</span>`, chips(P.grammar.chips))
    + '</div></div></section>'
}

function line(t, facts) {
  const L = t.line
  const etas = Object.fromEntries(RHYTHMS.map(m => [m, arrivals(facts, m).map(a => typo(t.lang, L.span(spanOf(a.days))))]))
  // Each pace with where it takes you: the desk sets the four as
  // services, each with its arrival at the terminus and that ride to
  // scale, the slowest the whole bar (hidden from a screen reader, which
  // hears the timetable say it again for the pace picked).
  const last = LEVELS.at(-1)
  const rhythms = RHYTHMS.map(m => `<button type="button" data-per="${m}" aria-pressed="${m === DEFAULT_RHYTHM}"${m === DEFAULT_RHYTHM ? ' class="on"' : ''}>`
    + `<span>${esc(L.rhythm(m))}</span><span class="seg__to" aria-hidden="true"><span class="fig">${last}</span>${esc(etas[m].at(-1))}</span>`
    + `<span class="seg__ride" aria-hidden="true" style="--ride:${+(RHYTHMS[0] / m).toFixed(3)}"></span></button>`).join('')
  // The counts as their figures, so the desk can set them in columns.
  const parts = s => s.split(' · ').map(p => `<span>${esc(p)}</span>`).join('<span class="lrow__sep"> · </span>')
  const rows = LEVELS.map((level, k) => {
    const data = RHYTHMS.map(m => ` data-per-${m}="${esc(etas[m][k])}"`).join('')
    const l = facts.levels[level]
    return `<li class="lrow"><span class="lrow__stop${k === LEVELS.length - 1 ? ' lrow__stop--end' : ''}"></span><span class="fig lrow__code">${level}</span>`
      + `<span class="lrow__counts"><span class="lrow__long">${parts(L.counts(l))}</span><span class="lrow__short">${esc(L.countsShort(l))}</span></span>`
      + `<span class="fig lrow__eta" data-eta${data}>${esc(etas[DEFAULT_RHYTHM][k])}</span></li>`
  }).join('')
  return `<section class="sec sec--band" id="${t.ids.line}" aria-labelledby="${t.ids.line}-h">${stop(t, 'line')}<div class="wrap split split--line cols">`
    + `<div class="split__copy" data-stagger><h2 class="h2" id="${t.ids.line}-h">${esc(typo(t.lang, L.h2))}</h2>`
    + `<p class="body">${esc(typo(t.lang, L.body))}</p>`
    + `<div class="seg" role="group" aria-label="${esc(L.rhythmsLabel)}" data-rhythms data-nudge>${rhythms}</div>`
    + `<p class="body body--small">${esc(typo(t.lang, L.note))}</p></div>`
    + `<div class="plate plate--line" style="--c:var(--accent2)" data-reveal><div class="line__head"><h3 class="h3">${esc(L.plate)}</h3><span class="capxs" data-at>${esc(L.at(DEFAULT_RHYTHM))}</span></div>`
    + `<ol class="lrows"><li class="lrow"><span class="lrow__stop lrow__stop--here"></span><span class="lrow__code lrow__kana" lang="ja">かな</span>`
    + `<span class="lrow__counts lrow__counts--here"><span>${esc(L.kana)}</span><span class="lrow__sep"> · </span><b>${esc(typo(t.lang, L.here))}</b></span><span class="capxs">${esc(L.start)}</span></li>${rows}</ol></div>`
    + '</div></section>'
}

function method(t) {
  const M = t.method
  const card = CARDS[0]
  // The day's 42 cards, line by line: the bar's shares, and on the desk
  // each line's count under it (the features' Today screen deals the same).
  const lanes = [['kana', 8], ['vocab', 18], ['kanji', 10], ['grammar', 6]]
  const rotations = [-6, 4, -3, 0, 7, -5, 2]
  const stamps = [...M.stamps].map((d, k) => k === 3
    ? `<span class="stamp stamp--miss" lang="ja">${d}</span>`
    : `<span class="stamp" style="--turn:${rotations[k]}deg" lang="ja">${d}</span>`).join('')
  const ratings = M.ratings.map((word, k) =>
    `<button type="button" class="q${BAR_QUALITIES[k]}" data-rate="${k}" disabled><span class="rbar__dot"></span><span class="rbar__w">${esc(word)}</span><span class="rbar__t">${esc(M.due(card.due[k]))}</span></button>`).join('')
  // The day as one ticket: its count and length, each line's share, and
  // the week's stamps at its foot.
  return `<section class="sec" id="${t.ids.method}" aria-labelledby="${t.ids.method}-h">${stop(t, 'method')}<div class="wrap split split--method cols">`
    + `<div class="split__copy" data-stagger><h2 class="h2" id="${t.ids.method}-h">${esc(typo(t.lang, M.h2))}</h2>`
    + `<p class="body">${esc(typo(t.lang, M.body))}</p>`
    + `<div class="card day"><div class="day__top"><span class="day__count"><span class="fig">${M.day.count}</span> ${esc(typo(t.lang, M.day.unit))}</span>`
    + `<span class="seg seg--still" role="img" aria-label="${esc(typo(t.lang, `${M.day.lengthLabel}${t.lang === 'fr' ? ' : ' : ': '}50`))}">${M.day.lengths.map(v => `<span${v === '50' ? ' class="on"' : ''}>${esc(v)}</span>`).join('')}</span></div>`
    + `<div class="day__bars" role="img" aria-label="${esc(M.day.sharesLabel)}">${lanes.map(([l, n]) => `<span class="bar" style="--c:${pigment(l)};flex-grow:${n}"></span>`).join('')}</div>`
    + `<div class="day__lanes"><ul>${lanes.map(([l, n]) => `<li style="--c:${pigment(l)}"><i></i><span>${esc(typo(t.lang, t.hero.stations[l]))}</span><b class="fig">${n}</b></li>`).join('')}</ul></div>`
    + `<div class="stamps"><div class="stamps__row" data-reveal role="img" aria-label="${esc(typo(t.lang, M.stampsLabel))}">${stamps}</div><span class="body body--small">${esc(typo(t.lang, M.stampsNote))}</span></div></div>`
    + `<p class="body body--small">${esc(typo(t.lang, M.reminder))}</p></div>`
    + `<div class="stagebox" data-trial data-reveal role="group" aria-label="${esc(typo(t.lang, M.trial))}">`
    + `<div class="stagebox__top"><span class="capxs" data-trial-pos>${esc(M.trialPos(1, CARDS.length))}</span><span class="capxs" data-trial-kind>${esc(M.kinds[card.kind])}</span></div>`
    // Both faces are in the page and the card turns between them: the
    // back is hidden from a screen reader until it faces the learner.
    + `<div class="flip" data-card tabindex="-1"><div class="flip__inner">`
    + `<button type="button" class="qcard qcard--front" data-flip data-nudge aria-label="${esc(M.flipAria)}">`
    + `<span class="qcard__stage st-${card.stage}" data-face="stage">${esc(M.stages[card.stage])}</span>`
    + `<span class="qcard__glyph${card.serif ? ' serif' : ''}" lang="ja" data-face="glyph">${esc(card.glyph)}</span>`
    + `<span class="qcard__hint">${esc(M.flip)}</span><span class="qcard__band"><i data-face="band" style="width:${card.progress * 100}%"></i></span></button>`
    + '<div class="qcard qcard--back" aria-hidden="true">'
    + `<span class="qcard__stage st-${card.stage}" data-face="stage">${esc(M.stages[card.stage])}</span>`
    + `<span class="qcard__reading" lang="ja" data-face="reading">${esc(card.reading)}</span>`
    + `<span class="qcard__glyph${card.serif ? ' serif' : ''}" lang="ja" data-face="glyph">${esc(card.glyph)}</span>`
    + `<span class="qcard__meaning" data-face="meaning">${esc(typo(t.lang, M.cards[0].meaning))}</span>`
    + `<span class="qcard__example" lang="ja" data-face="example">${esc(card.example)}</span>`
    + `<span class="qcard__trans" data-face="translation">${esc(typo(t.lang, M.cards[0].translation))}</span>`
    + `<span class="qcard__band"><i data-face="band" style="width:${card.progress * 100}%"></i></span></div>`
    + '</div></div>'
    + `<div class="rbar" role="group" aria-label="${esc(typo(t.lang, M.rateLabel))}">${ratings}</div>`
    + `<div class="lvl"><span class="fig">${esc(M.level)}</span><span class="lvl__track"><i data-xp-bar></i></span><span class="fig lvl__xp" data-xp>${esc(M.xp(0))}</span><span class="lvl__gain fig" aria-hidden="true" data-xp-gain>${esc(M.xp(1))}</span></div>`
    + `<p class="sr" aria-live="polite" data-trial-live></p>`
    + '</div></div></section>'
}

// 駅's fourteen strokes, for the kanji screen's stroke order.
const STATION_STROKES = kanjiStrokes('099c5')

// A kana card's clip, where the app plays it from: the set's revision is
// read off the app's own playback.js, so a remade set (a new KANA_REV)
// reaches the page at its next build rather than a year of cache later.
const KANA_REV = readFileSync(new URL('../src/lib/audio/playback.js', import.meta.url), 'utf8')
  .match(/export const KANA_REV = '([^']+)'/)[1]
const kanaClip = sound => `/sounds/kanas/${sound}.mp3?v=${KANA_REV}`

// ── The feature screens, drawn (plan 167) ──
// Until a clip is filmed its slot shows the app's own screen for that
// feature, drawn from the same pieces as the rest of the page: the bar
// with the line's roundel, the card or the sentence, and the floor --
// the rating bar, Check, Explain, or the day's gate. A clip, once it is
// in the bucket, plays over it (landing.js).
function mockScreen(t, clip, on) {
  const M = t.mock
  const f = t.features.items[clip.id]
  const ty = x => esc(typo(t.lang, x))
  const bar = count => `<div class="mock__bar">${ring(clip.glyph, clip.line, 'mock__ring')}<span class="mock__title">${ty(f.name)}</span>`
    + `${count ? `<span class="mock__count fig">${count}</span>` : ''}</div>`
  const rate = (due, pressed = -1) => `<div class="mock__rate">${t.method.ratings.map((w, k) =>
    `<span class="q${BAR_QUALITIES[k]}${k === pressed ? ' is-pressed' : ''}"><i class="rbar__dot"></i><b>${esc(w)}</b>${due ? `<small>${esc(t.method.due(due[k]))}</small>` : ''}</span>`).join('')}</div>`
  const button = label => `<span class="mock__btn">${esc(label)}</span>`
  const card = (inner, stage, progress) => `<div class="mk-card"><span class="qcard__stage st-${stage}">${esc(t.method.stages[stage])}</span>${inner}`
    + `<span class="qcard__band"><i style="width:${progress * 100}%"></i></span></div>`
  const choices = (list, cls = '') => `<span class="mk-choices ${cls}" lang="ja">${list.map((c, k) => `<b class="${k === 0 ? 'is-right' : ''}">${c}</b>`).join('')}</span>`
  const screens = {
    aujourdhui: () => {
      const lanes = [['kana', 8], ['vocab', 18], ['kanji', 10], ['grammar', 6]]
      return [bar(''),
        `<div class="mk-today"><span class="mk-today__n fig">${t.method.day.count}</span><span class="mk-today__u">${ty(t.method.day.unit)}</span>`
        + `<span class="mk-bars">${lanes.map(([l, n]) => `<span class="bar" style="--c:${pigment(l)};flex-grow:${n}"></span>`).join('')}</span>`
        + `<span class="capxs mk-today__cap">${ty(M.lanes)}</span><ul class="mk-lanes">${lanes.map(([l, n]) =>
          `<li style="--c:${pigment(l)}"><i></i><span>${ty(t.hero.stations[l])}</span><b class="fig">${n}</b></li>`).join('')}</ul></div>`,
        `<span class="mock__gate"><span class="gate__reader"><span class="wave"><i></i><i></i><i></i></span></span><b>${esc(M.depart)}</b></span>`]
    },
    kana: () => [bar('8 / 20'),
      card(`<span class="mk-card__glyph" lang="ja">あ</span><span class="qcard__hint">${ty(t.method.flip)}</span>`, 'learning', CARDS[2].progress),
      rate(CARDS[2].due)],
    vocabulaire: () => [bar('3 / 18'),
      card(`<span class="qcard__reading" lang="ja">でんしゃ</span><span class="mk-card__word" lang="ja">電車</span><span class="qcard__meaning">${ty(t.method.cards[1].meaning)}</span>`
        + `<span class="mk-card__ex" lang="ja">電車で行きます。</span>`, 'learning', CARDS[1].progress),
      rate(CARDS[1].due, 2)],
    kanji: () => [bar('5 / 10'),
      `<div class="mk-kanji"><span class="mk-strokes" aria-hidden="true"><svg viewBox="0 0 109 109">${STATION_STROKES.map((d, k) =>
        `<path pathLength="1" d="${d}" style="--s:${k}"/>`).join('')}</svg></span>`
      + `<span class="capxs">${ty(M.traced)}</span><span class="mk-kanji__meta"><span class="chip chip--small" lang="ja">エキ</span>`
      + `<span class="chip chip--small">${ty(M.strokes(STATION_STROKES.length))}</span><span class="chip chip--small">${ty(t.lines.plates.kanji.gloss)}</span></span></div>`,
      rate(null)],
    grammaire: () => [bar('2 / 6'),
      `<div class="mk-gram"><span class="mk-gram__pattern" lang="ja">〜ている</span><span class="mk-gram__rule">${ty(t.method.cards[3].meaning)}</span>`
      + `<span class="capxs">${ty(M.fill)}</span><span class="mk-gram__q" lang="ja">雨が降って<i class="mk-gram__blank">いる</i>。</span>`
      + `<span class="mk-gram__opts" lang="ja"><b class="is-right">いる</b><b>ある</b><b>おく</b></span></div>`,
      button(M.check)],
    pratique: () => [bar('4 / 10'),
      `<div class="mk-read"><span class="mk-read__jp" lang="ja">駅で友達を待っています。</span><span class="capxs">${ty(M.field)}</span>`
      + `<span class="mk-field"><span class="mk-field__typed">${esc(M.typed)}</span></span></div>`,
      button(M.check)],
    conversation: () => [bar('2 / 6'),
      '<div class="mk-talk" lang="ja"><b>いらっしゃいませ。お一人ですか。</b><b class="is-me">はい、一人です。</b><b>カウンターでもいいですか。</b></div>',
      choices(REPLIES, 'mk-choices--said')],
    analyseur: () => [bar(''),
      `<div class="mk-anl"><span class="mk-video" aria-hidden="true"><i></i></span><span class="mk-sub" lang="ja">${TOKENS.map(w => `<b class="${w.gram ? 'is-gram' : ''}">${w.surface}</b>`).join('')}。</span>`
      + `<ol class="mk-points">${t.tools.points.map(([pt, g], k) => `<li><span class="num">${k + 1}</span><b lang="ja">${pt}</b><span>${ty(g)}</span></li>`).join('')}</ol></div>`,
      button(M.explain)],
    examen: () => [bar(t.jlpt.timer),
      `<div class="mk-exam"><span class="mk-exam__q" lang="ja">この <u>駅</u> は とても 大きいです。</span>`
      + `<span class="mk-exam__opts" lang="ja">${EXAM_OPTIONS.map((o, k) => `<b class="${k === 0 ? 'is-right' : ''}"><i>${k + 1}</i>${o}</b>`).join('')}</span></div>`,
      `<span class="mk-progress"><span class="capxs">${ty(M.question(1, EXAM_N5.questions))}</span><span class="mk-progress__bar"><i></i></span></span>`],
    bibliotheque: () => [bar(''),
      `<div class="mk-shelf" lang="ja">${SHELF.map(([g, title, l]) => `<span class="mk-shelf__item" style="--c:${pigment(l)}"><span class="mk-video"><b class="serif">${g}</b></span><span>${title}</span></span>`).join('')}</div>`, ''],
    duels: () => [bar('1:50'),
      `<div class="mk-duel">${[['Ren', 244, .3], [M.you, 850, .68]].map(([who, points, at], k) =>
        `<span class="mk-track${k ? ' is-me' : ''}" style="--at:${at}"><span>${esc(who)}</span><b class="fig">${points}</b><i></i></span>`).join('')}`
      + `<span class="mk-duel__ask"><span class="mk-duel__combo fig">${M.combo}</span><b class="serif" lang="ja">${DUEL.kanji}</b></span></div>`,
      choices(DUEL.choices)],
    jeux: () => {
      const cells = new Map()
      CROSSWORD.forEach(([word, row, col, across], w) => [...word].forEach((kana, k) => {
        const here = w === CROSSWORD.length - 1
        const at = `${row + (across ? 0 : k) + 1} / ${col + (across ? k : 0) + 1}`
        if (!cells.has(at)) cells.set(at, here ? `<b class="is-here" style="grid-area:${at};--k:${k}"><i>${kana}</i></b>` : `<b style="grid-area:${at}">${kana}</b>`)
      }))
      return [bar(`4 / ${CROSSWORD.length}`),
        `<div class="mk-cross" lang="ja">${[...cells.values()].join('')}</div>`,
        `<span class="mk-clue"><b>${ty(M.clue)}</b><small>${ty(M.squares([...CROSSWORD.at(-1)[0]].length))}</small></span>`]
    },
  }
  const [head, body, foot] = screens[clip.id]()
  return `<div class="mock" data-mock="${clip.id}" style="--c:${pigment(clip.line)}"${on ? '' : ' hidden'}>${head}<div class="mock__body">${body}</div><div class="mock__foot">${foot}</div></div>`
}

function features(t, media) {
  const F = t.features
  const first = CLIPS[0]
  const tabs = CLIPS.map((clip, k) => {
    const f = F.items[clip.id]
    return `<button type="button" role="tab" id="tab-${clip.id}" aria-controls="feature-panel" aria-selected="${k === 0}" tabindex="${k === 0 ? 0 : -1}" class="ftab" data-feature="${clip.id}" style="--c:${pigment(clip.line)}">`
      + `${ring(clip.glyph, clip.line, 'ftab__ring')}<span class="ftab__text"><span class="ftab__name">${esc(typo(t.lang, f.name))}</span><span class="ftab__line">${esc(typo(t.lang, f.line))}</span></span></button>`
  }).join('')
  const devices = ['phone', 'desk'].map((d, k) => `<button type="button" data-device="${d}" aria-pressed="${k === 0}"${k === 0 ? ' class="on"' : ''}>${esc(F.devices[d])}</button>`).join('')
  const f0 = F.items[first.id]
  // The stop's body is the block the script turns (.features): the
  // heading and the tabs in one column, the device in the other -- on
  // the desk a stage the column's height. Its label (the feature's
  // roundel and name, its line and the clip's caption) and the
  // Phone / Computer switch stand beside the phone, as tall as the
  // stage, or over the computer; the label's roundel and name repeat
  // the tab the panel is labelled by, so a screen reader skips them.
  // The stage carries the feature's pigment (landing.js).
  return `<section class="sec sec--band" id="${t.ids.features}" aria-labelledby="${t.ids.features}-h">${stop(t, 'features')}`
    + `<div class="wrap features cols" data-media="${esc(media)}">`
    + `<div class="features__copy" data-stagger><h2 class="h2" id="${t.ids.features}-h">${esc(typo(t.lang, F.h2))}</h2><p class="body">${esc(typo(t.lang, F.body))}</p></div>`
    + `<div class="ftabs" role="tablist" aria-label="${esc(F.tabsLabel)}" aria-orientation="vertical" data-reveal>${tabs}</div>`
    + `<div class="fpanel" role="tabpanel" id="feature-panel" aria-labelledby="tab-${first.id}" tabindex="0" style="--c:${pigment(first.line)}" data-reveal>`
    + `<div class="fpanel__head"><div class="fpanel__say">`
    + `<p class="fpanel__name" aria-hidden="true"><span class="ring fpanel__ring" lang="ja" data-clip-glyph>${esc(first.glyph)}</span><span data-clip-name>${esc(typo(t.lang, f0.name))}</span></p>`
    + `<p class="fpanel__line" data-clip-line>${esc(typo(t.lang, f0.line))}</p>`
    + `<p class="body fpanel__what" data-clip-what>${esc(typo(t.lang, f0.what))}</p></div>`
    + `<div class="seg devices" role="group" aria-label="${esc(F.devicesLabel)}" data-devices>${devices}</div></div>`
    + '<div class="frame" data-frame="phone"><div class="frame__screen clip" data-clip>'
    + CLIPS.map((clip, k) => mockScreen(t, clip, k === 0)).join('')
    + '</div><span class="frame__base"></span></div></div>'
    + '</div></section>'
}

function jlpt(t) {
  const J = t.jlpt
  const opts = EXAM_OPTIONS.map((o, k) => `<button type="button" class="opt" data-opt="${k}"><span class="opt__k">${k + 1}</span><span lang="ja">${o}</span></button>`).join('')
  // The N5 paper at a glance, from the tablet up: its three timed
  // sections laid along its ninety minutes, then the score out of 180
  // with the pass mark -- the body's figures, drawn.
  const { sections, minutes, pass, max } = EXAM_N5
  let at = 0
  const legs = sections.map(s => {
    const leg = `<li class="paper__leg" style="--at:${at / minutes};--len:${s.minutes / minutes}"><span class="paper__name" lang="ja">${s.name}</span>`
      + `<span class="fig paper__min">${esc(t.line.rhythm(s.minutes))}</span><span class="paper__bar"><i></i></span></li>`
    at += s.minutes
    return leg
  }).join('')
  const paper = '<div class="card paper">'
    + `<div class="paper__head"><span class="paper__level">${LEVELS[0]}</span><span class="fig paper__total">${esc(t.line.rhythm(minutes))}</span></div>`
    + `<ol class="paper__legs">${legs}</ol>`
    + `<div class="paper__score" style="--pass:${pass / max}"><span class="fig">0</span><span class="paper__pass"><span lang="ja">合格</span> <span class="fig">${pass}</span></span><span class="fig">${max}</span><span class="paper__scale"><i></i></span></div>`
    + '</div>'
  return `<section class="sec" id="${t.ids.jlpt}" aria-labelledby="${t.ids.jlpt}-h">${stop(t, 'jlpt')}<div class="wrap split split--exam cols">`
    + `<div class="split__copy" data-stagger><h2 class="h2" id="${t.ids.jlpt}-h">${esc(typo(t.lang, J.h2))}</h2>`
    + `<p class="body">${esc(typo(t.lang, J.body))}</p>${paper}<p class="body body--small">${esc(typo(t.lang, J.note))}</p></div>`
    + '<div class="card exam" data-exam data-reveal>'
    + `<div class="exam__top"><span class="exam__head">${ring('模', 'exam', 'exam__ring')}${esc(typo(t.lang, J.head))}</span><span class="fig exam__timer">${J.timer}</span></div>`
    // The item as the paper prints it: from the tablet up, a sheet with
    // the mondai's instruction in the app's words
    // (backend/study/exam_kanji_gen.py) over the sentence. Its last two
    // phrases are held whole (.exam__mondai span), so a line never ends
    // the instruction on 「ください。」 alone.
    + '<div class="exam__sheet"><p class="exam__mondai" lang="ja"><b>もんだい 1</b> つぎの ことばの 読み方として 最も よい ものを <span>1・2・3・4から</span> <span>一つ えらんで ください。</span></p>'
    + '<p class="exam__q" lang="ja">この <u>駅</u> は とても 大きいです。</p></div>'
    + `<div class="exam__opts" role="group" aria-label="${esc(J.optionsLabel)}" data-nudge>${opts}</div>`
    + `<div class="exam__foot"><p class="body exam__verdict" aria-live="polite" data-verdict>${esc(typo(t.lang, J.ask))}</p>`
    + `<span class="exam__progress" aria-hidden="true"><span class="fig">1 / ${EXAM_N5.questions}</span><span class="exam__track" style="--of:${EXAM_N5.questions}"><i></i></span></span></div>`
    + '</div></div></section>'
}

// The dictionary's entry plate and the analyser, side by side on the
// desk. The entry is the app's (DESIGN.md, "The entry plate"): the
// reading over the headword, the level and the stage in the corner, the
// sense, how it is written (駅's strokes beside its reading and their
// count) and the words it is used in, the kanji picked out in each. The
// analyser: the sentence on its sumi, a grammar point numbered where it
// sits, the word in focus, and the numbered grammar, the point of the
// word in focus lit (landing.js).
function tools(t) {
  const T = t.tools
  const ty = x => esc(typo(t.lang, x))
  const compounds = T.compounds.map(([a, b, reading, gloss]) => {
    const word = a === '駅' ? `<span class="hit">駅</span>${b}` : `${a}<span class="hit">駅</span>`
    return `<li class="word"><span class="word__w" lang="ja">${word}</span><span class="word__r" lang="ja">${reading}</span><span class="word__g">${ty(gloss)}</span></li>`
  }).join('')
  const [, senseN = '', sense = T.sense] = T.sense.match(/^(\d+\.)\s*(.*)$/) || []
  // "14 traits": the figure and its word, as the app's record cell sets them.
  const [strokesBefore, strokesAfter] = t.mock.strokes('\u0000').split('\u0000')
  const form = '<div class="dict__form">'
    + `<span class="dict__sheet" aria-hidden="true"><svg viewBox="0 0 109 109" focusable="false">${STATION_STROKES.map((d, k) => `<path pathLength="1" d="${d}" style="--s:${k}"/>`).join('')}</svg></span>`
    + '<span class="dict__cells">'
    + `<span class="dict__cell"><b class="dict__fig" lang="ja">エキ</b><span class="capxs">${ty(t.mock.readings)}</span></span>`
    + `<span class="dict__cell"><b class="dict__fig fig">${STATION_STROKES.length}</b><span class="capxs">${ty(`${strokesBefore}${strokesAfter}`.trim())}</span></span>`
    + '</span></div>'
  const sel = TOKENS.length - 1
  const tok = (w, k) =>
    `<button type="button" class="tok ${w.gram ? 'tok--gram' : 'tok--word'}${k === sel ? ' tok--on' : ''}" data-tok="${k}"${k === 0 ? ' data-nudge' : ''} aria-pressed="${k === sel}">`
    + `<span class="tok__r">${w.reading}</span><span class="tok__w">${w.surface}</span>${w.point ? `<span class="tok__n fig" aria-hidden="true">${w.point}</span>` : ''}</button>`
  // The full stop rides with the last word, so a narrow card never
  // wraps it onto a line of its own.
  const tokens = TOKENS.slice(0, -1).map(tok).join('')
    + `<span class="toks__last">${tok(TOKENS[sel], sel)}<span class="tok__w tok__stop">。</span></span>`
  const info = T.tokens[sel]
  const points = T.points.map(([p, g], k) => `<li data-point="${k + 1}"${k + 1 === TOKENS[sel].point ? ' class="is-lit"' : ''}><span class="num fig">${k + 1}</span><span class="points__p" lang="ja">${p}</span><span class="points__g">${ty(g)}</span></li>`).join('')
  return `<section class="sec sec--band sec--tools" id="${t.ids.tools}" aria-labelledby="${t.ids.tools}-h">${stop(t, 'tools')}<div class="wrap">`
    + head2(t, T.h2, T.body, t.ids.tools)
    + '<div class="tools cols" data-stagger>'
    + `<article class="plate dict" style="--c:var(--accent2)"><div class="dict__top"><div class="dict__word"><span class="spec__reading" lang="ja">えき</span><span class="dict__glyph serif" lang="ja">駅</span></div>`
    + `<div class="dict__tags"><span class="chip chip--small">N5</span><span class="stage st-learning">${ty(T.stage)}</span></div></div>`
    + `<p class="dict__sense">${senseN ? `<span class="dict__n fig">${senseN}</span> ` : ''}${ty(sense)}</p>${form}<ul class="words">${compounds}</ul></article>`
    + '<article class="card analyser" data-analyser>'
    + `<div class="analyser__top">${T.intakes.map((x, k) => `<span class="chip${k ? '' : ' chip--on'}">${esc(x)}</span>`).join('')}<span class="capxs analyser__tap">${ty(T.tap)}</span></div>`
    + `<div class="analyser__line"><div class="toks" lang="ja">${tokens}</div>`
    + `<p class="body analyser__trans">${ty(T.translation)}</p></div>`
    + '<div class="analyser__low">'
    + `<div class="specimen tokinfo" aria-live="polite"><div class="tokinfo__word"><span class="tokinfo__r" lang="ja" data-ti="dictReading">${TOKENS[sel].dictReading}</span><span class="tokinfo__d" lang="ja" data-ti="dict">${TOKENS[sel].dict}</span><span class="tokinfo__m" data-ti="meaning">${ty(info.meaning)}</span></div>`
    + `<div class="tokinfo__note"><span class="capxs" data-ti="kind">${ty(info.kind)}</span><span class="body body--small" data-ti="note">${holdJa(ty(info.note))}</span></div></div>`
    + `<div class="analyser__points"><p class="capxs" id="${t.ids.tools}-points">${ty(T.pointsLabel)}</p><ol class="points" aria-labelledby="${t.ids.tools}-points">${points}</ol></div>`
    + '</div></article></div></div></section>'
}

// The fare as the ticket it is: the ticket proper -- the statement,
// what it covers and what it is valid on, by name: the crossroads'
// seven (the hero's map), then the two stops the sentence also names,
// the JLPT exam and the tools (the analyser and the dictionary), under
// their signs' own names -- torn along a perforation from its stub,
// which holds what comes later, the gate and the hero's words under its
// own gate (no account, in the browser). The body's two sentences part
// at the perforation. Beside it, the four promises, each with its mark.
const FARE_STOPS = [{ line: 'exam', glyph: '模', key: 'jlpt' }, { line: 'kaiseki', glyph: '解', key: 'tools' }]
const PROMISE_MARKS = [
  // No ads, no trackers: an eye, struck.
  '<path d="M3 12s3.3-6 9-6 9 6 9 6-3.3 6-9 6-9-6-9-6z"/><circle cx="12" cy="12" r="2.6"/><path d="M4.5 4.5l15 15"/>',
  // Grammar under review: a glass over a tick.
  '<circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.4 15.4l5.1 5.1M7.6 10.6l2 2 3.4-3.8"/>',
  // Read aloud: the speaker, the header's own.
  '<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" stroke-linejoin="round"/><path d="M15.5 9a4 4 0 0 1 0 6M18.2 6.5a7.5 7.5 0 0 1 0 11"/>',
  // Your data is yours: out of the tray.
  '<path d="M12 15V4M7.5 8.5 12 4l4.5 4.5M5 13v5.5h14V13" stroke-linejoin="round"/>',
]
const promiseMark = k => `<span class="promise__mark" aria-hidden="true"><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" focusable="false">${PROMISE_MARKS[k]}</svg></span>`

function fare(t) {
  const F = t.fare
  const ty = s => esc(typo(t.lang, s))
  const [, covers = F.body, later = ''] = F.body.match(/^(.+?\.)\s+(.+)$/s) || []
  const [first, ...rest] = t.hero.note(STORES).split(' · ')
  const how = first === F.h2 ? rest.map(ty).join('\u00a0· ') : ''
  const valid = [...ROADS.map(r => [r.line, r.glyph, t.hero.stations[r.line]]), ...FARE_STOPS.map(s => [s.line, s.glyph, t[s.key].kicker])]
  const lines = valid.map(([line, glyph, name]) => `<li style="--c:${pigment(line)}"><span class="ring" aria-hidden="true" lang="ja">${esc(glyph)}</span><span class="fare__name">${ty(name)}</span></li>`).join('')
  const promises = F.promises.map(([h, p], k) => `<div>${promiseMark(k)}<h3 class="h3">${ty(h)}</h3><p class="body">${ty(p)}</p></div>`).join('')
  return `<section class="sec sec--fare" id="${t.ids.fare}" aria-labelledby="${t.ids.fare}-h">${stop(t, 'fare')}<div class="wrap fare cols" data-stagger>`
    + '<article class="card fare__card"><div class="fare__ticket">'
    + `<h2 class="h2" id="${t.ids.fare}-h">${ty(F.h2)}</h2><p class="lead fare__covers">${ty(covers)}</p>`
    + `<ul class="fare__lines">${lines}</ul></div>`
    + `<div class="fare__stub">${later ? `<p class="body body--small fare__later">${ty(later)}</p>` : ''}${gate(t, 'fare__gate')}`
    + `${how ? `<p class="fare__how">${how}</p>` : ''}</div></article>`
    + `<div class="lattice promises">${promises}</div>`
    + '</div></section>'
}

// The questions: where the open answer stands in a card, one at a time
// -- the <details> share a name, and landing.js keeps it there and takes
// it off on a phone, whose answers open each on its own. Each answer ends on
// the stop that shows it, a door back up the line: its number and its
// name, as its sign prints them. On a phone the questions are the
// accordion they are; from a tall tablet up the open answer stands in
// a card of its own, under the list or, on the desk, beside it in col B
// (landing.css), laid there from inside its <details>, so the whole
// body arrives as one block. The card is headed by its question again
// (.faq__q, the summary's own words, hidden from a screen reader, which
// has just read them), so it reads whole away from the list.
function faq(t) {
  const F = t.faq
  const ty = s => esc(typo(t.lang, s))
  const items = F.items.map(([q, a, to], k) => `<details class="faq" name="faq" data-faq${k ? '' : ' open'}><summary>${ty(q)}</summary>`
    + `<div class="faq__a"><div class="faq__q" aria-hidden="true">${ty(q)}</div><p>${ty(a)}</p>`
    + `<div class="faq__foot"><a class="faq__to" href="#${t.ids[to]}"><span class="faq__stop fig" aria-hidden="true">${String(STOPS.indexOf(to)).padStart(2, '0')}</span><span>${ty(stopName(t, to))}</span>${ONWARD}</a></div></div></details>`).join('')
  return `<section class="sec sec--band" id="${t.ids.faq}" aria-labelledby="${t.ids.faq}-h">${stop(t, 'faq')}<div class="wrap faqs cols" data-reveal>`
    + `<div class="faqs__qs"><h2 class="h2" id="${t.ids.faq}-h">${ty(F.h2)}</h2>`
    + `<div class="faqs__list">${items}</div></div></div></section>`
}

// The struck 辻 (src/components/offers/StruckMark.jsx): 十 and 辶 in
// the mark's own strokes, the first two subpaths of the ink being 十.
const INK_PARTS = MARK_INK.match(/M[^M]*/g)
const CROSS = INK_PARTS.slice(0, 2).join('')
const SHIN = INK_PARTS.slice(2).join('')

/** The app's card face up (src/components/pass/PassCard.jsx's
 *  FacePrint), in the material a new learner holds: 白, the free card.
 *  `share` is the level climbed, which fills 辶 from its foot. */
function card(t, share) {
  const P = t.pass
  return `<div class="pass pcard" role="img" aria-label="${esc(P.aria)}"><span class="pcs" aria-hidden="true"><span class="pcs__band"></span></span>`
    + '<div class="pcf" aria-hidden="true">'
    + `<svg class="pcf__seal" viewBox="0 0 1000 1000" focusable="false" style="--xp:${share}"><defs><clipPath id="pcf-xp"><rect class="pcf__bar" x="0" y="56" width="1000" height="921"/></clipPath></defs>`
    + `<g class="pcf__ink"><path d="${CROSS}"/><path d="${SHIN}"/><path d="${MARK_ROAD}"/></g>`
    + `<g class="pcf__xp" clip-path="url(#pcf-xp)"><path d="${SHIN}"/><path d="${MARK_ROAD}"/></g></svg>`
    + `<div class="pcf__row"><span class="pcf__brand"><span class="pcf__wave"><i></i><i></i><i></i></span>${esc(P.brand)}</span>`
    + `<svg class="pcf__corner" viewBox="0 0 1000 1000" focusable="false"><path class="pcf__road" d="${MARK_ROAD}"/><path d="${MARK_INK}"/></svg></div>`
    + `<span class="pcf__who"><span class="pcf__name" data-pass-name>${esc(P.name)}</span><span class="pcf__lvl fig" data-lvl="${esc(t.method.level.split(' ')[0])}">1</span></span>`
    + `<div class="pcf__row pcf__row--foot"><span class="pcf__meta">${esc(typo(t.lang, P.fare))}</span><span class="pcf__class">${esc(P.tier)}</span></div>`
    + '</div></div>'
}

function pass(t) {
  const P = t.pass
  // Three blocks: the words, the pass, the form. A tall phone and a
  // tablet stack them in that order, so the name typed prints on the pass
  // in view above the field (and above a phone's keyboard); a window
  // under the desk and short of 800px puts the form before the pass, so
  // its gate is in the first view; the desk puts the words over the form in col A and the pass in
  // col B (landing.css).
  const form = `<div class="way__form" data-stagger><div class="way__field"><label class="capxs" for="pass-name">${esc(P.nameLabel)}</label><input id="pass-name" class="field" type="text" name="given-name" autocomplete="given-name" maxlength="24" placeholder="${esc(P.name)}" data-pass-input></div>`
    + `<div class="way__gate">${gate(t)}</div>${badges(t)}</div>`
  return `<section class="sec way" id="${t.ids.way}" aria-labelledby="way-h">${stop(t, 'way')}<div class="wrap split split--way cols">`
    + `<div class="split__copy" data-stagger><h2 class="h2 way__h" id="way-h">${esc(typo(t.lang, P.h2))}</h2><p class="body">${esc(typo(t.lang, P.body))}</p></div>`
    + `<div class="way__pass" data-reveal data-tilt>${card(t, 0.22)}</div>${form}</div></section>`
}

function footer(t) {
  const F = t.footer
  const links = [
    `<a href="/privacy?lang=${t.lang}">${esc(F.privacy)}</a>`,
    CONTACT ? `<a href="mailto:${esc(CONTACT)}">${esc(F.contact)}</a>` : '',
    ...Object.keys(PAGES).filter(code => code !== t.lang)
      .map(code => `<a href="${PAGES[code].path}" hreflang="${code}" lang="${code}">${esc(LANG_NAMES[code])}</a>`),
  ].join('')
  // The reference (plan 365): the way a visitor and a search engine reach
  // its pages from the one page other sites link to.
  const { charts } = REFERENCE[t.lang]
  const reference = [...LEVELS.map(l => [paths.level(t.lang, l), `JLPT ${l}`]), ...CHARTS.map(c => [paths.chart(t.lang, c), charts[c]])]
    .map(([to, label]) => `<a href="${to}">${esc(label)}</a>`).join('')
  // The app's two styles (plan 360), worn by the page: shown by the
  // script, which alone can change them, and only the visitor's press does.
  const looks = `<div class="seg looks" role="group" aria-label="${esc(F.look)}" data-looks hidden>${Object.entries(F.looks)
    .map(([skin, name]) => `<button type="button" data-look="${skin}" aria-pressed="false">${esc(name)}</button>`).join('')}</div>`
  return `<footer class="foot"><div class="wrap foot__in"><div class="foot__start"><span class="foot__brand">${mark(28)}<span class="brand__name">Tsuji</span></span>${looks}</div>`
    + `<div class="foot__end"><nav class="foot__links" aria-label="JLPT">${reference}</nav><nav class="foot__links" aria-label="Tsuji">${links}</nav><p class="foot__credits">${esc(typo(t.lang, F.credits)).replace('KanjiVG', '<a href="https://kanjivg.tagaini.net" rel="noopener">KanjiVG</a>')}</p></div></div></footer>`
}

// ── The data the client script reads ──

function clientData(t, facts, media) {
  const M = t.method
  const ty = s => typo(t.lang, s)
  return {
    lang: t.lang,
    captions: PRESENTATION.captions.map(code => [code, LANG_NAMES[code]]),
    media,
    app: `/landing/app/${t.lang}`,
    dreamClips: DREAM_CLIPS,
    rhythm: DEFAULT_RHYTHM,
    at: Object.fromEntries(RHYTHMS.map(m => [m, ty(t.line.at(m))])),
    passName: t.pass.name,
    cards: CARDS.map((c, k) => ({
      glyph: c.glyph, serif: !!c.serif, reading: c.reading, example: c.example, clip: c.sound ? kanaClip(c.sound) : null,
      meaning: ty(M.cards[k].meaning), translation: ty(M.cards[k].translation),
      kind: M.kinds[c.kind], stage: c.stage, stageWord: M.stages[c.stage], progress: c.progress,
      due: c.due.map(M.due),
    })),
    trial: { pos: CARDS.map((_, k) => M.trialPos(k + 1, CARDS.length)), flip: M.flip, flipAria: M.flipAria, xp: [0, 1, 2, 3, 4, 5].map(M.xp) },
    tokens: TOKENS.map((w, k) => ({ ...w, ...Object.fromEntries(Object.entries(t.tools.tokens[k]).map(([key, v]) => [key, holdJa(ty(v))])) })),
    exam: { right: ty(t.jlpt.right), wrong: ty(t.jlpt.wrong) },
    features: CLIPS.map(c => ({ id: c.id, glyph: c.glyph, line: pigment(c.line), name: ty(t.features.items[c.id].name), says: ty(t.features.items[c.id].line), what: ty(t.features.items[c.id].what), play: ty(t.features.play(t.features.items[c.id].name)) })),
  }
}

// ── Search engines ──

export const url = path => `${SITE_ORIGIN}${path}`

function jsonLd(t, facts, media, live) {
  const page = PAGES[t.lang]
  const org = { '@type': 'Organization', '@id': url('/#organization'), name: 'Tsuji', url: url('/'), logo: url('/pwa-512x512.png') }
  const site = { '@type': 'WebSite', '@id': url(`${page.path}#website`), name: 'Tsuji', url: url(page.path), inLanguage: t.lang, publisher: { '@id': org['@id'] } }
  const stores = [STORES.appStore, STORES.googlePlay].filter(Boolean)
  const app = {
    '@type': 'SoftwareApplication',
    name: 'Tsuji',
    url: url(page.path),
    description: t.description,
    applicationCategory: t.appCategory,
    operatingSystem: ['Web', STORES.appStore && 'iOS', STORES.googlePlay && 'Android'].filter(Boolean).join(', '),
    inLanguage: Object.keys(PAGES),
    offers: { '@type': 'Offer', price: '0', priceCurrency: 'EUR' },
    publisher: { '@id': org['@id'] },
    ...(stores.length ? { sameAs: stores } : {}),
  }
  const faqPage = {
    '@type': 'FAQPage',
    mainEntity: t.faq.items.map(([q, a]) => ({ '@type': 'Question', name: typo(t.lang, q), acceptedAnswer: { '@type': 'Answer', text: typo(t.lang, a) } })),
  }
  const graph = [org, site, app, faqPage]
  // Only once the file is in the bucket and its date written in
  // config.mjs: a VideoObject for a missing file is a broken promise.
  if (live && PRESENTATION.uploadDate) {
    const base = `${media}/${PRESENTATION.file}`
    const starts = PRESENTATION.chapters
    graph.push({
      '@type': 'VideoObject',
      name: t.presentation.videoName,
      description: t.presentation.videoDescription,
      thumbnailUrl: `${base}.jpg`,
      contentUrl: `${base}.mp4`,
      uploadDate: PRESENTATION.uploadDate,
      duration: isoDuration(PRESENTATION.seconds),
      inLanguage: t.lang,
      hasPart: t.presentation.chapters.map((name, k) => ({
        '@type': 'Clip', name, startOffset: starts[k], endOffset: starts[k + 1] ?? PRESENTATION.seconds,
        url: `${url(page.path)}?t=${starts[k]}#${t.ids.presentation}`,
      })),
    })
  }
  return JSON.stringify({ '@context': 'https://schema.org', '@graph': graph })
}

export const safeJson = s => s.replace(/</g, '\\u003c')

// ── The stylesheet ──

// What is a lit screen in Dream lake: a specimen, a card, a paper.
const LIT = '.specimen,.qcard,.exam,.dict__form,.mk-card,.mk-field,.mk-strokes,.demo'

/** The tokens as rules: the station's by night and by day, and Dream
 *  lake's over them, `lit` the selector of what is a lit screen there.
 *  The reference pages (frontend/reference/) read the same ones. */
export function tokenSheet(lit) {
  return `:root{${block({ ...DARK, ...SCALE, ...FONTS })}}`
    + `:root[data-theme=light]{${block(LIGHT)}}`
    + `@media (prefers-color-scheme:light){:root:not([data-theme]){${block(LIGHT)}}}`
    // Dream lake over them: its night, the day's inks on every lit screen
    // and on the whole page by day.
    + `:root{--chrome:${CHROME_COLOR.station.dark}}:root[data-theme=light]{--chrome:${CHROME_COLOR.station.light}}`
    + `:root[data-skin=dream]{--chrome:${CHROME_COLOR.dream.dark};${block({ ...DREAM_NIGHT, ...DREAM_FONTS })}}`
    + `:root[data-skin=dream][data-theme=light],[data-skin=dream] :is(${lit}){${block(DREAM_LIT)}}`
    + `:root[data-skin=dream][data-theme=light]{--chrome:${CHROME_COLOR.dream.light};${block(DREAM_DAY)}}`
}

/** A stylesheet without its comments and its spacing. */
export function squeeze(css) {
  return css
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\s+/g, ' ')
    .replace(/\s*([{};,>])\s*/g, '$1')
    .replace(/:\s+/g, ':')
    .replace(/;}/g, '}')
    .trim()
}

export function styles() {
  const css = ['./landing.css', './station.css', './dream.css'].map(f => readFileSync(new URL(f, import.meta.url), 'utf8')).join('\n')
  return squeeze(tokenSheet(LIT) + css)
}

// ── The page ──

// Resolves the theme before first paint, as index.html does for the app
// (the same 'jp-theme' key, so a learner's choice follows them here), and
// the style: Dream lake, which the markup already says, or the station
// where the device keeps the app in it (stores/skin.js's 'jp-skin').
export const THEME = `(function(){var d=document.documentElement;d.classList.add('js');try{var s=localStorage.getItem('jp-theme');var t=(s==='light'||s==='dark')?s:(matchMedia('(prefers-color-scheme: light)').matches?'light':'dark');d.setAttribute('data-theme',t);var k=localStorage.getItem('jp-skin')==='station'?'station':'dream';d.setAttribute('data-skin',k);var m=document.querySelector('meta[name=theme-color]');if(m)m.setAttribute('content',${JSON.stringify(CHROME_COLOR).replace(/"/g, "'")}[k][t])}catch(e){}})()`

// ── The door to the app (plan 167) ──
// `/` is this page, so everything that used to open the app there is
// sent on to APP_ENTRY before the page paints: a learner already signed
// in (supabase-js's session in localStorage), and a sign-in's return --
// Google's and every e-mail link come back to `/` (src/lib/oauth.js's
// redirectTarget, the project's Site URL), carrying ?code, #access_token
// or an error the app reads on arrival (src/lib/authRedirect.js), so the
// query and the fragment go along. A signed-in visitor who wants the
// page itself opens `/?landing`, which holds for the rest of the tab.
const FORWARD_QUERY = ['code', 'token_hash', 'error', 'error_code', 'error_description']
const FORWARD_HASH = ['access_token', 'error', 'error_code', 'error_description']
const STAY = 'tsuji-landing'

// 入口 (plans 313, 365): the first arrival's ?src=, the HOST of the page
// that sent the visitor and the kind of page it opened on, noted on the
// device before anything forwards (src/lib/arrival.js reads it and sends
// only their classes). Its own try: a storage that refuses must not keep a
// sign-in's return from going on.
/** `page`: the kind of page this is (lib/arrival.PAGES), or null. The
 *  steps are lib/arrival.noteArrival's, on its own patterns. */
export function arrivalScript(page = null) {
  // A referral link's username, as the app's lib/arrival.noteReferral keeps it (plan 332).
  return '(function(){try{var q=new URLSearchParams(location.search),n=q.get(\'ref\');'
    + 'if((q.get(\'src\')||\'\').toLowerCase()===\'referral\'&&n&&/^[A-Za-z0-9_]{3,20}$/.test(n)&&!localStorage.getItem(\'' + REFERRAL_KEY + '\'))'
    + 'localStorage.setItem(\'' + REFERRAL_KEY + '\',n)}catch(e){}})();'
    + `(function(){try{var K='${ARRIVAL_KEY}',N=${NOT_ARRIVED},P=${JSON.stringify(page)},k=null;`
    + 'try{k=JSON.parse(localStorage.getItem(K))}catch(e){}'
    + 'if(k&&(k.src||(k.ref&&!N.test(k.ref))))return;'
    + "var q=new URLSearchParams(location.search),s=q.get('src'),r=null,w=false;"
    + `if(s===null&&${ASSISTANT}.test((q.get('utm_source')||'').toLowerCase()))s='assistant';`
    + `if(s)s=s.toLowerCase();if(!s||!${SRC_SHAPE}.test(s))s=null;`
    + 'try{r=document.referrer?new URL(document.referrer).hostname:null}catch(e){}'
    + 'if(r&&N.test(r)){r=null;w=true}'
    + 'if(!s&&!r&&(k||w||!P))return;'
    + 'localStorage.setItem(K,JSON.stringify({src:s,ref:r,page:P}))}catch(e){}})()'
}

export function forwardScript() {
  const any = (list, from) => `${JSON.stringify(list)}.some(function(k){return ${from}.has(k)})`
  return '(function(){try{var l=location,q=new URLSearchParams(l.search),h=new URLSearchParams(l.hash.slice(1));'
    + `if(q.has('landing'))sessionStorage.setItem('${STAY}','1');`
    + `if(${any(FORWARD_QUERY, 'q')}||${any(FORWARD_HASH, 'h')}`
    + `||(localStorage.getItem('${sessionKey()}')&&!sessionStorage.getItem('${STAY}')))`
    + `l.replace('${APP_ENTRY}'+l.search+l.hash)}catch(e){}})()`
}

// The station's serif, for the names (plan 369): its Latin letters, the
// Japanese staying the system's. Fetched only by a page that sets a word in
// it, the pass's name in either style.
export const STATION_FACES = [
  ['Noto Serif JP', 'noto-serif-jp-latin-700-normal.woff2', '700'],
]

// Dream lake's faces, each cut a step heavier than the weight it answers,
// as in the app (src/skin/faces.js).
export const DREAM_FACES = [
  ['M PLUS Rounded 1c', 'm-plus-rounded-1c-latin-500-normal.woff2', '100 500'],
  ['M PLUS Rounded 1c', 'm-plus-rounded-1c-latin-700-normal.woff2', '501 600'],
  ['M PLUS Rounded 1c', 'm-plus-rounded-1c-latin-800-normal.woff2', '601 900'],
  ['Zen Dots', 'zen-dots-latin-400-normal.woff2', '400'],
]

// The rounded face's Japanese, cut to what this page prints (fonts/cut.py):
// the page's alone, since a reference page prints any kanji and half a word
// in it would read worse than the system's face whole.
const codes = [...PAGE_GLYPHS].map(g => `U+${g.codePointAt(0).toString(16)}`).join(',')
const PAGE_FACE = `@font-face{font-family:'Tsuji Rounded';font-style:normal;font-weight:400 900;font-display:swap;src:url(/landing/fonts/m-plus-rounded-1c-page-700-normal.woff2) format('woff2');unicode-range:${codes}}`

/** The Latin faces of the two styles, from public/landing/fonts/. */
export const FACE_RULES = ['400', '500', '700'].map(w => `@font-face{font-family:'Space Grotesk';font-style:normal;font-weight:${w};font-display:swap;src:url(/landing/fonts/space-grotesk-latin-${w}-normal.woff2) format('woff2')}`).join('')
  + [...STATION_FACES, ...DREAM_FACES].map(([family, file, weight]) => `@font-face{font-family:'${family}';font-style:normal;font-weight:${weight};font-display:swap;src:url(/landing/fonts/${file}) format('woff2')}`).join('')

// Dream lake's two weights ahead; the station's are asked for by its rules.
export const FACE_PRELOADS = ['700', '800'].map(w => `<link rel="preload" href="/landing/fonts/m-plus-rounded-1c-latin-${w}-normal.woff2" as="font" type="font/woff2" crossorigin>`).join('')

export function renderPage(lang, facts, media) {
  const t = STRINGS[lang](facts)
  const page = PAGES[lang]
  const live = Boolean(PRESENTATION.uploadDate)
  const alternates = Object.values(PAGES).map(p => `<link rel="alternate" hreflang="${p.lang}" href="${url(p.path)}">`).join('')
    + `<link rel="alternate" hreflang="x-default" href="${url(PAGES[DEFAULT_LANG].path)}">`
  return `<!doctype html>
<html lang="${lang}" data-skin="dream">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${esc(typo(lang, t.title))}</title>
<meta name="description" content="${esc(typo(lang, t.description))}">
<link rel="canonical" href="${url(page.path)}">
${alternates}
<meta name="robots" content="max-image-preview:large">
<meta name="theme-color" content="${CHROME_COLOR.dream.dark}">
<meta name="color-scheme" content="dark light">
<meta property="og:type" content="website">
<meta property="og:site_name" content="Tsuji">
<meta property="og:title" content="${esc(typo(lang, t.ogTitle))}">
<meta property="og:description" content="${esc(typo(lang, t.description))}">
<meta property="og:url" content="${url(page.path)}">
<meta property="og:locale" content="${page.ogLocale}">
${Object.values(PAGES).filter(p => p.lang !== lang).map(p => `<meta property="og:locale:alternate" content="${p.ogLocale}">`).join('\n')}
<meta property="og:image" content="${url(page.ogImage)}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="${esc(typo(lang, t.ogAlt))}">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="/favicon.ico" sizes="48x48">
<link rel="icon" href="/pwa-64x64.png" type="image/png" sizes="64x64">
<link rel="apple-touch-icon" href="/apple-touch-icon-180x180.png">
${FACE_PRELOADS}
<script>${arrivalScript('home')}</script><script>${forwardScript()}</script>
<script>${THEME}</script>
<style>${FACE_RULES}${PAGE_FACE}${styles()}</style>
<script type="application/ld+json">${safeJson(jsonLd(t, facts, media, live))}</script>
<script type="module" src="/landing/landing.js"></script>
</head>
<body>
<a class="skip" href="#main">${esc(t.skip)}</a>
${header(t)}
<main id="main">
${hero(t, live)}
${presentation(t, media, live)}
${lines(t)}
${line(t, facts)}
${method(t)}
${features(t, media)}
${jlpt(t)}
${tools(t)}
${fare(t)}
${faq(t)}
${pass(t)}
</main>
${footer(t)}
<script type="application/json" id="landing-data">${safeJson(JSON.stringify(clientData(t, facts, media)))}</script>
</body>
</html>
`
}
