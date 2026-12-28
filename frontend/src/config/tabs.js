// ── 改札口 — the five gates, and every section behind them ────
// The mobile chrome (plan 068) has one navigation: a tab bar with five
// gates, each a page of the app in walking order. Everything a learner
// can go to is a SECTION behind one of those gates — a line on the
// Learn map, a platform on Practice, the dictionary and its analyzer,
// the halls behind the pass, or today's run. This file is both lists:
// the tabs, and the section registry the tabs group.
//
// The registry used to be config/navLinks.js, keyed by `scope` for a
// home grid and a burger menu. Both retired with the chrome; the
// section entries themselves survive unchanged in meaning — an icon,
// a title, a description, a path, a line colour — because everything
// that draws a place (a wall-map line, a plate, a roundel, the gate
// cutscene, a ledger row) still asks this list for it.
//
// Each section keeps its line colour from the --line-* family
// (index.css :root), so a section keeps the same identity wherever
// it is rendered. That family exists for exactly this and nothing
// else — see the --line-* block in index.css for the reasoning.
//
// Paths are the mobile routes (App.jsx): a section lives UNDER its
// tab's root, so the tab bar can tell which gate is lit from the
// pathname alone. The old top-level paths (/kana, /decks, /exam …)
// redirect there; they were live and are bookmarked. `clip` names
// the section's announcement in public/sounds/announcements — the
// clips predate the routes and keep their names.

import { patternArt } from '../skin/art'
import { identityFor } from './identity'

export const TAB_IDS = ['learn', 'practice', 'today', 'dictionary', 'profile']

/**
 * The five gates, in bar order. `label` is the word in the learner's
 * language — the gate's name everywhere it is written out, and its
 * accessible name in the bar. The glyph beside it is drawn from `id`
 * (components/chrome/GateIcon.jsx).
 *
 * Each carried a kanji here too (学習 実践 本日 辞書 定期券), which
 * the bar set where a pictogram goes. It printed both, and in French
 * the words were wider than the gates: the bar draws the pictogram
 * and captions only the gate you are on. Nothing else ever read the
 * kanji, so the field went with the row of captions.
 */
export function getTabs(t) {
  return [
    { id: 'learn',      path: '/learn',      label: t.tabLearn },
    { id: 'practice',   path: '/practice',   label: t.tabPractice },
    { id: 'today',      path: '/today',      label: t.tabToday },
    { id: 'dictionary', path: '/dictionary', label: t.tabDictionary },
    { id: 'profile',    path: '/profile',    label: t.tabProfile },
  ]
}

// ── 机 — the same five, down a rail (plan 113) ──
// The desk chrome (components/chrome/DeskRail.jsx, ≥1100px) lists the
// gates top to bottom, and a column has no thumb to put Today under: it
// opens the list, the way `/` opens on it. TAB_IDS is still the phone's
// row and the order the sideways flick walks — the rail has no sideways
// flick, so the two orders never meet on one screen.
export const DESK_TAB_IDS = ['today', 'learn', 'practice', 'dictionary', 'profile']

/** The five gates in the rail's order — getTabs, re-read top to bottom. */
export function getDeskTabs(t) {
  const byId = Object.fromEntries(getTabs(t).map(tab => [tab.id, tab]))
  return DESK_TAB_IDS.map(id => byId[id])
}

// ── 対戦 — the duels, the desk's sixth gate (plan 279) ──
// The owner's call: on the desk the duels stand beside the other main
// modes, a gate of the rail's own -- a pictogram and its word -- after
// Practice. The phone has no room for a sixth gate and opens them from a
// door in the holder (E1, the Elo under it, L1), and the desk's holder is
// whole in the window with room for neither (plan 248). The path stays
// the phone's, behind the pass, so a bookmark and the trail's route
// patterns read it unchanged; on the desk the pass's gate is not lit
// while the duels' is, as with a place (plan 269). Since plan 359 the
// hall holds the solo games too, under the duels, and the gate says
// Games: the phone has them on Practice's other side.
export const DESK_DUELS_PATH = '/profile/duels'

/** The rail's gates, top to bottom: the five, and the duels after Practice. */
export function getDeskGates(t) {
  const gates = getDeskTabs(t)
  const at = gates.findIndex(g => g.id === 'practice') + 1
  return [...gates.slice(0, at), { id: 'duels', path: DESK_DUELS_PATH, label: t.games?.title }, ...gates.slice(at)]
}

/** The gate `pathname` lights on the rail: the duels' for their hall and
 *  what stands behind it, else the tab bar's. */
export function deskGateFor(pathname) {
  return inSection(pathname ?? '', DESK_DUELS_PATH) ? 'duels' : tabFor(pathname ?? '')
}

// ── 所 — the four places beside the gates (plan 269) ──
// On the desk the analyser, the library (the learner's decks and
// everyone's, one screen), the statistics and the settings are places
// of their own, listed under the gates past a hairline rather than
// hung as stations under 辞書, 学習 and 定期券 (the owner's pick A of the
// canvas "Tsuji — the desk's chrome and its four new places"). Their
// paths stay the phone's, behind their gates, so a bookmark, the trail's
// route patterns and the guides read them unchanged; on the desk a gate
// is not lit while a place behind it is. `icon` names the pictogram
// (components/chrome/GateIcon.jsx), `guide` the stop that points at the
// row (the profile's guide, plan 143). The phone's chrome is untouched.
export const DESK_PLACE_IDS = ['analyzer', 'library', 'stats', 'settings']

/** The four places in the rail's order: a path, a title, a pictogram. */
export function getDeskPlaces(t) {
  return [
    { id: 'analyzer', path: '/dictionary/analyzer', title: t.analyzerTitle },
    { id: 'library',  path: '/learn/decks',         title: t.library },
    { id: 'stats',    path: '/profile/stats',       title: t.statistics, guide: 'profile.stats' },
    { id: 'settings', path: '/profile/settings',    title: identityFor('/profile/settings', t).title, guide: 'profile.settings' },
  ]
}

/** The place `pathname` stands in on the desk, or null. */
export function deskPlaceFor(pathname, t = {}) {
  return getDeskPlaces(t).find(p => inSection(pathname ?? '', p.path)) ?? null
}

/**
 * What a gate has behind it on the desk: its sections, minus the one the
 * gate itself is (Today's queue, the dictionary) and minus the places
 * (above), which the rail lists on their own. A station's page prints
 * them beside its name (components/chrome/Bar.jsx, plan 370); until then
 * they stood under the lit gate in the rail.
 */
export function getDeskSections(tabId, t) {
  const root = `/${tabId}`
  const places = getDeskPlaces(t)
  return getSections(tabId, t)
    .filter(s => s.path !== root && !places.some(p => p.path === s.path))
    .map(s => ({ path: s.path, title: s.title }))
}

/**
 * Whether the desk's rail already has a door to `path` (plan 114): a
 * gate (the duels' among them) or a place. A screen's ‹ way out to one
 * of those is a second door to the same place on the desk, and the Bar
 * drops it (components/chrome/Bar.jsx). A gate's station is not one since
 * plan 370: the way back up to it is the crumb over the page's name.
 */
export function onDeskRail(path) {
  return DESK_TAB_IDS.some(id => path === `/${id}`)
    || path === DESK_DUELS_PATH
    || getDeskPlaces({}).some(p => p.path === path)
}

/** Whether `pathname` is standing in the section at `path` (or behind it). */
export function inSection(pathname, path) {
  return pathname === path || pathname.startsWith(`${path}/`)
}

// A three-figure count is wider than the gate it sits on, and the
// difference between 239 and 312 due is not a difference anyone acts
// on: past a hundred the number is "a lot". Shared by the tab bar and
// the rail, so the two chromes print the same figure.
export const DUE_CAP = 99

/** The due count as a gate prints it: the number, or `99+`. */
export function dueBadge(due) {
  return due > DUE_CAP ? `${DUE_CAP}+` : String(due)
}

/** Which gate a pathname is behind, or null (the dev routes). */
export function tabFor(pathname) {
  const root = '/' + (pathname.split('/')[1] ?? '')
  const id = root.slice(1)
  return TAB_IDS.includes(id) ? id : null
}

/**
 * The gate `step` places along the bar from the one `pathname` is
 * behind, as a path — or null when there is none. What the sideways
 * flick (hooks/useGateSwipe) is asking. Three rules, each a decision:
 *
 *  - From ANYWHERE behind a gate, not from the gate screen alone: the
 *    lit gate is the answer wherever you are standing under the
 *    chrome, so the flick is one rule on every screen that has a tab
 *    bar rather than a gesture that works on five screens and is dead
 *    on forty. It lands on the GATE, not on the sibling station — a
 *    swipe from `/learn/vocab/N5` opens Practice, and the gate is
 *    where the next choice is made. Owner's call, this session; it
 *    was gate screens only for a day.
 *  - The bar's own order, because that is the order on screen: a flick
 *    left goes where the gate to the right of the lit one is.
 *  - It does not WRAP. Past Learn and past Profile there is no next
 *    gate — wrapping would turn one over-eager flick into a jump
 *    across the whole app, and would make the bar's row a lie.
 */
export function gateBeside(pathname, step) {
  const here = tabFor(pathname ?? '')
  if (!here) return null
  const next = TAB_IDS[TAB_IDS.indexOf(here) + step]
  return next ? `/${next}` : null
}

function sections(t) {
  return [
    // ── 学習 — the lines on the map ──
    { icon: 'あ',   title: t.kanaTitle,       desc: t.kanaDesc,       path: '/learn/kana',    clip: 'kana', color: 'var(--line-kana)',    tab: 'learn' },
    { icon: '単語', title: t.vocabTitle,      desc: t.vocabDesc,      path: '/learn/vocab',   clip: 'vocab', color: 'var(--line-vocab)',   tab: 'learn' },
    { icon: '漢字', title: t.kanjiTitle,      desc: t.kanjiDesc,      path: '/learn/kanji',   clip: 'kanji', color: 'var(--line-kanji)',   tab: 'learn' },
    { icon: '文法', title: t.grammarTitle,    desc: t.grammarDesc,    path: '/learn/grammar', clip: 'grammar', color: 'var(--line-grammar)', tab: 'learn' },
    { icon: '教材', title: t.decksTitle,      desc: t.decksDesc,      path: '/learn/decks',   clip: 'decks', color: 'var(--line-decks)',   tab: 'learn' },
    // 基礎 — the basics course (plan 186g): N5's first stretch, a plate
    // on the Learn gate while an N5 learner rides it. A station (the
    // bar, the door and the title find it here) but no line: its cards
    // are the four lines' own, so it wears no line's pigment, and it is
    // on no gate's list nor the rail -- `tab: 'basics'` is no gate. The
    // Learn gate hangs its plate itself (screens/LearnScreen.jsx).
    { icon: '基礎', title: t.basicsTitle,     desc: t.basicsDesc,     path: '/learn/basics',  color: 'var(--basics-ink)', tab: 'basics' },

    // ── 実践 — the seven platforms, in three groups (plan 290) ──
    // The phone's gate hangs them under three captions (the owner's
    // pick D4 of the canvas "Tsuji — the practice gate"), and this is
    // their order everywhere, the desk's rail and plates included:
    // `group` is the caption a platform stands under. What it takes in
    // (understand), what it makes (express), and the paper that tests
    // both (test). PRACTICE_GROUPS below is the captions' order.
    //
    // ── understand: reading, comprehension, dictation ──
    { icon: '読書', title: t.readingTitle,    desc: t.readingDesc,    path: '/practice/reading',       clip: 'reading', color: 'var(--line-reading)', tab: 'practice', group: 'understand' },
    { icon: '理解', title: t.readingComprehensionTitle, desc: t.readingComprehensionDesc, path: '/practice/comprehension', clip: 'reading-comprehension', color: 'var(--line-rikai)', tab: 'practice', group: 'understand' },
    // 書取 — dictation: a clip is played (twice, and no more) and the
    // learner writes down what was said. The one section on this tab
    // whose prompt is not text, and so the one the machine grades
    // rather than the learner — see screens/DictationRun.jsx.
    //
    // No `clip`: the announcements in public/sounds/announcements are
    // recordings, and there is no 書取 one to play. playAnnouncement
    // does nothing for a section without it, which is the same silence
    // 統計 and 本日 depart in.
    { icon: '書取', title: t.dictationTitle, desc: t.dictationDesc, path: '/practice/dictation', color: 'var(--line-kakitori)', tab: 'practice', group: 'understand' },
    // ── express: translation, composition, conversation ──
    // Translation mode: given a phrase in the UI's foreign language,
    // type the Japanese translation; the deck's reference translation
    // plus an LLM analysis help you judge your own attempt.
    { icon: '翻訳', title: t.translationTitle, desc: t.translationDesc, path: '/practice/translation', clip: 'translation', color: 'var(--line-honyaku)', tab: 'practice', group: 'express' },
    // 作文 — composition (plan 125): the learner is handed a grammar
    // point and writes a sentence that uses it; the detector says
    // whether the point is there, the tutor reads the sentence back,
    // and the learner grades it — see screens/CompositionRun.jsx. No
    // `clip`, for dictation's reason: there is no recording to play.
    { icon: '作文', title: t.compositionTitle, desc: t.compositionDesc, path: '/practice/composition', color: 'var(--line-sakubun)', tab: 'practice', group: 'express' },
    // 会話 — conversation (plan 217): someone speaks to the learner in
    // a place and they answer -- choosing among three replies, writing
    // what they are told to say, saying it out loud (plan 375), or freely,
    // the other person played by the model (screens/ConversationRun.jsx). Chosen by scene and by
    // grade, so its station is its own (screens/ConversationStation.jsx)
    // rather than the sentence platforms'. No `clip`, for dictation's
    // reason.
    { icon: '会話', title: t.conversationTitle, desc: t.conversationDesc, path: '/practice/conversation', color: 'var(--line-kaiwa)', tab: 'practice', group: 'express' },
    // 練習帳 — the kanji drill sheet (plan 353): five kanji, sixteen
    // cells each, traced then written from memory, and a sheet to keep
    // and share. It wears the kanji line's pigment: what it makes is
    // the kanji line's own writing, on a platform of its own. Chosen by
    // the kanji's source alone (screens/DrillStation.jsx); no `clip`,
    // for dictation's reason.
    { icon: '練習', title: t.drillTitle, desc: t.drillDesc, path: '/practice/drill', color: 'var(--line-kanji)', tab: 'practice', group: 'express' },
    // 発話 — Speaking (plan 371): one platform for every exercise said
    // out loud. 即答, quick answer, is a sentence in the learner's
    // language to say in Japanese before a ring empties
    // (screens/SpeakingRun.jsx); 復唱, shadowing, a line said after Tsuji
    // until the two melodies meet (screens/ShadowRun.jsx, plan 372). They
    // board from this one platform (domain/practiceGate.EXERCISES) rather
    // than hanging one each. No `clip`, for dictation's reason.
    { icon: '発話', title: t.speakingTitle, desc: t.speakingDesc, path: '/practice/speaking', color: 'var(--line-hatsuwa)', tab: 'practice', group: 'express' },
    // ── test: the mock exam, last on both gates ──
    // Generated mock exams (vocab/grammar/reading/listening, built to
    // the official JLPT blueprint but never copied from a real past
    // paper) — see src/exam/. Last, so the desk's paper, two plates
    // wide, takes what the last row leaves (PracticeScreen's Specimens).
    { icon: '模試', title: t.examTitle, desc: t.examDesc, path: '/practice/exam', clip: 'exam', color: 'var(--line-exam)', tab: 'practice', group: 'test' },

    // ── 辞書 — the dictionary, and the analyzer behind its door ──
    { icon: '辞書', title: t.dictionaryTitle, desc: t.dictionaryDesc, path: '/dictionary',          clip: 'dictionary', color: 'var(--line-jisho)',   tab: 'dictionary' },
    // 解析 — one station, three platforms: typed text, a photo, a video's
    // subtitles. Was two board rows (/phrase-analyzer and /video) until
    // plan 027; they always produced the same thing — a Passage of
    // Sentences — and CONTEXT.md's own definition of Passage lists all
    // three sources as one act. See screens/AnalyzerScreen.jsx.
    { icon: '解析', title: t.analyzerTitle,   desc: t.analyzerDesc,   path: '/dictionary/analyzer', clip: 'analyzer', color: 'var(--line-kaiseki)', tab: 'dictionary' },

    // ── 定期券 — the halls behind the pass ──
    // 統計 — the numbers behind all of it, and the one section that
    // belongs to the learner rather than to the language: the profile
    // opens onto it from its ledger of records. Sakura-iro was the one
    // pigment nothing visible had claimed.
    { icon: '統計', title: t.statistics, desc: t.statsDesc, path: '/profile/stats', color: 'var(--accent8)', tab: 'profile' },

    // ── 本日 — the daily queue (see screens/TodayScreen) ──
    // --accent2 rather than a --line-* pigment: every one of those is
    // claimed by a line or a platform, and gold is what the gate has
    // always been painted in.
    { icon: '本日', title: t.todayTitle, desc: t.todayDesc, path: '/today', color: 'var(--accent2)', tab: 'today' },
  ]
}

/** The practice gate's captions, in their order (plan 290): each
 *  practice section names its own in `group`. */
export const PRACTICE_GROUPS = ['understand', 'express', 'test']

// 和柄 — the pattern each line's pigment is printed in (plan 369): the block
// its plate opens on (station/LinePlate), and nothing else about it. Told
// apart by shape as well as by colour, so no two that hang together share one.
const PATTERN = {
  '/learn/basics': 'shippo', '/learn/kana': 'asanoha', '/learn/vocab': 'seigaiha', '/learn/kanji': 'kikko',
  '/learn/grammar': 'yagasuri', '/learn/decks': 'uroko',
  '/practice/reading': 'tatewaku', '/practice/comprehension': 'shippo', '/practice/dictation': 'seigaiha',
  '/practice/translation': 'yagasuri', '/practice/composition': 'kagome', '/practice/conversation': 'asanoha',
  '/practice/drill': 'kikko', '/practice/exam': 'ichimatsu',
  // The solo games share one pigment, so their shapes do all the telling.
  '/practice/games/crossword': 'ichimatsu', '/practice/games/mystery': 'kagome', '/practice/games/karuta': 'asanoha',
  '/practice/games/shiritori': 'seigaiha', '/practice/games/pieces': 'kikko', '/practice/games/cross': 'shippo',
}
export const linePattern = path => patternArt(PATTERN[path] ?? 'uroko')

/** The sections behind one gate, in order. */
export function getSections(tabId, t) {
  return sections(t).filter(s => s.tab === tabId)
}

/** The halls behind the profile screen — today, the statistics alone. */
export function getProfileHalls(t) {
  return getSections('profile', t)
}

/**
 * Every section regardless of tab — for sectionFor() in
 * config/stations.js, the one consumer that needs to resolve a path
 * to its colour/title/icon whether or not that section is meant to be
 * BROWSED to.
 */
export function getAllSections(t) {
  return sections(t)
}

/**
 * A lane's line colour, keyed by what the lane IS rather than by a
 * route — 'kana'/'vocab'/'kanji'/'grammar' for a section lane,
 * 'personal' for anyone's own deck.
 *
 * The daily queue does not navigate to a section, so it cannot reach
 * these through sectionFor(); it needs the pigment for a lane row, a
 * filter chip and (since plan 060) the card being answered. It lives
 * HERE, beside the table it has to agree with.
 *
 * Values are `var(--line-*)` strings, not hex: they are written into
 * a CSS custom property, so they must stay late-bound and follow the
 * theme.
 */
export const LINE_COLOR = {
  kana:     'var(--line-kana)',
  vocab:    'var(--line-vocab)',
  kanji:    'var(--line-kanji)',
  grammar:  'var(--line-grammar)',
  personal: 'var(--line-decks)',
}
