import { startTransition, useState, useEffect, useLayoutEffect, useRef, useMemo, Fragment, createContext, useContext } from 'react'
import { useNavigate, useSearchParams, useLocation } from 'react-router-dom'
import { drillPath } from '../domain/drill'
import { board } from '../stores/boarding'
import { apiFetch } from '../lib/api'
import { keepCachedJson, lastCachedJson } from '../lib/cachedJson'
import { GATE_PATHS } from '../lib/warm'
import { countUse } from '../lib/screenTrail'
import { useMining } from '../components/analysis/useMining'
import { useFavorites } from '../hooks/useFavorites'
import { useLang } from '../LangContext'
import { playUi } from '../lib/audio'
import { splitReadingTokens } from '../components/study/Readings'
import { firstGloss } from '../components/study/gloss'
import {
	TYPE_META, isKanaType, entryKey,
	DictionaryDetail, LevelBadge,
	DictionaryLookupSheet, DictionaryLookupBody,
} from '../components/dictionary/DictionaryDetail'

// ── 机 — the dock on the desk (plan 114) ──
// What DetailDock needs to know on a computer and nowhere else: the
// entry a door in it led to (which opens INTO the dock rather than over
// the screen) and how to step back out of it. Null below the desk's
// line, where the dock is a sheet that closes and a door opens a sheet
// of its own.
const DeskDockContext = createContext(null)

// A lookup's identity: what the sheet and the docked body are keyed on,
// so a second door starts its own stack.
const lookupKey = l => l.id ?? `${l.category}:${l.term}:${l.kana ?? ''}`

// The catalogue card's stage: the SRS status folded onto the three
// stages the card can draw. A due card is still in progress; an unknown
// status draws no stage at all, and the card's edge stays its own
// hairline (index.css, .dict-entry-card::after).
function stageOf(status) {
	if (status === 'mastered') return 'mastered'
	if (status === 'learning' || status === 'due') return 'learning'
	if (status === 'new') return 'new'
	return null
}

// How far along its stage's edge a tile fills (plan 147): the card's
// progress from new to mastered (domain/cardProgress), as the study
// card's band draws it. A card in progress with no figure keeps the
// whole edge it always had.
function bandStyle(entry) {
	const stage = stageOf(entry.status?.status)
	const value = stage ? cardProgress(stage, entry.status?.progress) : null
	return value == null ? undefined : { '--card-band': value }
}
import { LEVEL_COLORS } from '../components/dictionary/levelColors'
import { FuriganaParts } from '../components/study/Readings'
import { pickPlateReadings } from '../domain/readingPick'
import { cardProgress } from '../domain/cardProgress'
import { Way, Ways } from '../components/station/Ways'
import { DeskHead } from '../components/chrome/DeskHead'
import { Leave, DeskCrumb } from '../components/chrome/Bar'
import { Guide } from '../components/guide/Guide'
import { useGuide } from '../hooks/useGuide'
import { isDesk, useDesk } from '../hooks/useDesk'
import { useGridWalk } from '../hooks/useGridWalk'
import { shutProps, useDoors } from '../hooks/useDoors'
import { shutLine } from '../domain/doors'
import { isOut, useOut } from '../lib/reach'
import { Console, ConsoleTop, Chips, Chip, ConsoleIndex } from '../components/chrome/Console'
import { stationFor } from '../config/stations'
import { SOURCES } from '../components/analysis/sources'
import { TextLinesIcon, CameraIcon, VideoIcon, SongIcon, StarIcon, SlidersIcon } from '../components/ui/Icons'
import { Loading } from '../components/ui/Loading'
import { RadicalGrid, BlockMark } from '../components/dictionary/RadicalIndex'
import Empty from '../components/ui/Empty'
import { composing } from '../lib/keyGuards'
import { dialogOpen } from '../lib/dialogOpen'

const DICTIONARY_COLOR = 'var(--line-jisho)'
const ANALYZER_COLOR = 'var(--line-kaiseki)'
// A platform's glyph on the analyzer's door, keyed by the registry
// (components/analysis/sources.js) so a fourth intake cannot get a
// door with nothing drawn on it.
const INTAKE_GLYPHS = { text: TextLinesIcon, photo: CameraIcon, video: VideoIcon, song: SongIcon }

const LIMIT = 50
// The whole of one syllabary, in one page. See fetchPage.
const SYLLABARY_LIMIT = 200

// The four collections, in their own line colours (canvas Dictionary).
// "vocab" is the whole vocabulary: the app's own curated JLPT deck
// first, then the rest of JMdict by frequency (routes/dictionary.py).
// The pool used to sit beside it as a fifth chip of its own, which
// meant searching the vocabulary and finding nothing proved only that
// you had looked in the smaller of two collections — you had to know
// the other one existed before you could conclude the word was not in
// the app. One collection, one search, and the levelled words a course
// actually teaches still come first.
//
// "grammar" is the 文法 line's 355 points as entries (routes/dictionary.py's
// _grammar_collection), between the content collections and the two
// kana charts, in the line's own pine.
function categoriesFor(t) {
	return [
		['kanji',    t.dictKanji,    'var(--line-kanji)'],
		['vocab',    t.dictVocab,    'var(--line-vocab)'],
		['grammar',  t.dictGrammar,  'var(--line-grammar)'],
		['hiragana', t.dictHiragana, 'var(--line-kana)'],
		['katakana', t.dictKatakana, 'var(--line-rikai)'],
	]
}

const LEVELS = ['N5', 'N4', 'N3', 'N2', 'N1']

// The collections filed on the JLPT level, which get the console's
// second row of chips (the way the 部 chip shows under kanji). The two
// syllabary charts are fixed sets and have no level to be on.
//
// For kanji and vocabulary a level means THE APP'S OWN DECK at that
// level: the KANJIDIC and JMdict pools behind those collections carry
// no level at all — that is why their tiles draw no badge — so picking
// one narrows 13,131 characters to the 103 the course teaches at N5,
// and 220,865 words to its 667. Which is the point: an unlevelled
// collection answers "does this word exist", a levelled one answers
// "is this word on my next exam", and only the second is a shelf you
// can read end to end.
const LEVELLED = ['kanji', 'vocab', 'grammar']

// The learner's own shelf (plan 093): the entries the ★ on a plate
// kept, across every collection, newest first. A sixth chip on the
// collections row rather than a mode of one of them, because what it
// holds spans all five — and it is filed on no level and answers no
// query, so under it the console prints neither the level row nor the
// field. It is served by routes/favorites.py in the catalogue's own
// row shape, so the grid under it is the same grid.
const FAVORITES = 'favorites'

// How strictly a query means itself, and where it is looked for
// (routes/dictionary.py's `match` and `field`; study/search_match.py).
// Every term used to be a substring of everything, so "sun" found
// Sunday, misunderstanding and 寸法 (すんぽう, whose reading starts with
// the romaji すん). The defaults are the strict reading — a whole word
// of a gloss, a whole reading for romaji — and are never sent, so a
// request that says nothing is the backend's default too.
const MATCHES = ['word', 'start', 'any']
const FIELDS  = ['all', 'japanese', 'meaning']
const SEARCH_DEFAULTS = { match: 'word', field: 'all' }
// A per-viewer convenience, so wrapped: a private window or blocked
// storage is the default and nothing worse.
const SEARCH_KEY = 'dict.search'
function loadSearchOpts() {
	try {
		const saved = JSON.parse(localStorage.getItem(SEARCH_KEY) || '{}')
		return {
			match: MATCHES.includes(saved.match) ? saved.match : SEARCH_DEFAULTS.match,
			field: FIELDS.includes(saved.field) ? saved.field : SEARCH_DEFAULTS.field,
		}
	} catch {
		return { ...SEARCH_DEFAULTS }
	}
}
function saveSearchOpts(opts) {
	try { localStorage.setItem(SEARCH_KEY, JSON.stringify(opts)) } catch { /* the default next time */ }
}

// Route: /dictionary — under the shell (plan 073: the canvas's
// Dictionary). The bar, the analyzer's door, the console with the
// collections and the field, then the catalogue: a grid of entry
// cards, the radical index, or the syllabary charts. An entry opens
// in the dock (a full-screen plate on a phone, a column beside the
// catalogue on a wide screen — see .dict-dock).
export default function DictionaryScreen({ session }) {
	const { t, lang } = useLang()
	const navigate = useNavigate()
	const analyzerStation = stationFor('/dictionary/analyzer')
	const doors = useDoors()
	const shutAnalyzer = doors('/dictionary/analyzer')

	// The door, and its four intakes. `?intake=` is the analyzer's own
	// deep link (screens/AnalyzerScreen.jsx reads it once, on mount):
	// the platform is a mode of one screen, not a page of its own, so it
	// travels as a query rather than a path.
	function openAnalyzer(intake = null) {
		playUi('click-screen-selection')
		navigate(intake ? `/dictionary/analyzer?intake=${intake}` : '/dictionary/analyzer')
	}
	const CATEGORIES = categoriesFor(t)

	// The screen's own deep link: `?category=grammar&level=N5` is where
	// the 文法 station's "browse the points" door lands (GrammarScreen),
	// so the collection and the level come from the URL once, on mount,
	// and are state from then on — the address is not rewritten as the
	// learner moves between chips. Anything unrecognised is the default.
	const [sp] = useSearchParams()
	// A query asked from a page's head (plan 370, chrome/HeadSearch): a lone
	// kanji is looked for among the kanji, anything else among the words.
	const [asked] = useState(useLocation().state?.query ?? '')
	const initialCategory = asked ? (/^\p{Script=Han}$/u.test(asked) ? 'kanji' : 'vocab') : (CATEGORIES.some(([key]) => key === sp.get('category')) || sp.get('category') === FAVORITES)
		? sp.get('category') : 'kanji'
	const initialLevel = LEVELLED.includes(initialCategory) && LEVELS.includes(sp.get('level')) ? sp.get('level') : null
	// 予熱 (plan 292): the catalogue as the gate opens on it -- kanji, every
	// level, no query -- is drawn at once on the last answer kept
	// (lib/warm.js asks it behind Today; every opening keeps its own) and
	// asked again quietly behind it, with no loading line over it.
	const opening = GATE_PATHS.catalogue(lang)
	const [warmed] = useState(() => (
		initialCategory === 'kanji' && !initialLevel && !asked ? lastCachedJson(opening, session) : undefined
	))

	// The plate's add-to-deck roundel (a grammar entry's one action)
	// writes through the same mining the analyzer uses; one instance
	// for the screen, remembering the last deck chosen per kind.
	const mining = useMining(session)
	// The shelf, once for the screen: every plate's ★ and every tile's
	// mark read it (hooks/useFavorites). `shelf` below is the same
	// instance with one thing added — while the shelf itself is the
	// catalogue, letting an entry go takes its tile off the grid, and
	// keeping one again puts the grid back the way the server orders it.
	const favorites = useFavorites(session)

	const [mode, setMode]             = useState('search') // 'search' | 'radical'
	const [query, setQuery]           = useState(asked)
	const [category, setCategory]     = useState(initialCategory) // 'kanji' | 'vocab' | 'grammar' | 'hiragana' | 'katakana'
	// The JLPT level the grammar collection is narrowed to; null is every level.
	const [level, setLevel]           = useState(initialLevel)
	const [results, setResults]       = useState(() => warmed?.results ?? [])
	const [loading, setLoading]       = useState(false)
	const [loadingMore, setLoadingMore] = useState(false)
	const [page, setPage]             = useState(0)
	const [hasMore, setHasMore]       = useState(() => warmed?.has_more ?? true)
	// The page asked for was not to be had, for want of a connection (plan
	// 374): said in its place, and asked for again once there is one.
	const [cut, setCut]               = useState(false)
	const [total, setTotal]           = useState(() => warmed?.total ?? 0)
	// The spelling the answer is actually for, when a query that found
	// nothing was retried against the nearest word the catalogue holds.
	const [corrected, setCorrected]   = useState(null)
	// The search's strictness and field. Mirrored in a ref because
	// fetchPage is called in the same breath as the setter, before the
	// state can be read (the level has the same problem and an argument).
	const [searchOpts, setSearchOpts] = useState(loadSearchOpts)
	const searchOptsRef = useRef(searchOpts)
	// The options row is folded behind a toggle in the field: four rows
	// of chips over the catalogue was too much on a phone for a setting
	// most searches never touch. Closed on arrival.
	const [optsOpen, setOptsOpen]     = useState(false)
	// The desk's dock stands open on the page's first row (fetchPage).
	const [selected, setSelected]     = useState(() => (isDesk() ? warmed?.results?.[0] ?? null : null))
	// The entry a door inside the open panel leads to: a word from a
	// kanji's ledger, a kanji from a word's, a kana's twin, a grammar
	// point's rival. It opens as a lookup sheet stacked over the dock —
	// the same sheet a quiz opens over a run — so the catalogue under it
	// does not move. `{ term, kana, category }` for a word, a character
	// or a kana; `{ id, category: 'grammar' }` for a point (plan 087's
	// rival was the first door to open this way, plan 090 gave the other
	// three the same sheet — see openEntry).
	const [lookup, setLookup]         = useState(null)

	// Radical browsing
	// The same for every learner: the one kept is good for the visit.
	const [radicalGroups, setRadicalGroups]     = useState(() => lastCachedJson(GATE_PATHS.radicals, session)?.groups ?? null)
	const [loadingRadicals, setLoadingRadicals] = useState(false)
	const [selectedRadical, setSelectedRadical] = useState(null) // number | null

	const debounceRef = useRef(null)
	const observerRef = useRef(null)
	const sentinelRef = useRef(null)
	// 机: the left page, whose scroll the catalogue is read in.
	const listRef     = useRef(null)
	const searchRef   = useRef(null)
	// The latest page-0 request's number. Two searches in flight can
	// answer out of order — a slow "た" landing after a fast "たべ" — and
	// the older answer used to overwrite the newer one's results (and,
	// on the desk, re-point the dock). Only the latest is applied.
	const pageSeq     = useRef(0)
	// The latest request's abort (plan 211): a new page 0 drops what the
	// last one is still waiting on, rather than letting the server
	// answer a collection, a level or a spelling the learner has left.
	const pageAbort   = useRef(null)
	// The catalogue as the arrow keys see it (the key handler is bound
	// once, so it reads the current rows through this).
	const navRef      = useRef({ results: [], selected: null })
	const desk        = useDesk()

	// The picker's rows, by Kangxi number: the glyph, the stroke count
	// of the group it sat in, and how many kanji it files — what the
	// selected-radical mark prints.
	const radicalByNumber = useMemo(() => {
		const map = {}
		;(radicalGroups || []).forEach(g => g.radicals.forEach(r => {
			map[r.number] = { char: r.char, strokes: g.stroke_count, count: r.kanji_count }
		}))
		return map
	}, [radicalGroups])


	useEffect(() => {
		fetchPage(0, query, category, null, level, Boolean(warmed))
		if (!radicalGroups) loadRadicalGrid()
	}, [])

	// ── Keyboard ──
	// "/" jumps to the field from anywhere on the page and Escape
	// closes the open entry — the two things you do constantly in a
	// dictionary and previously had to reach for the mouse to do.
	// Guarded on the event target so "/" typed into the field itself
	// (or any other input on the page) still types a slash. None of it
	// runs under a dialog -- the deck picker, a door's sheet, the guide:
	// the dialog's Esc is the dialog's alone, and "/" or an arrow there
	// used to reach the catalogue behind it -- nor on a chord, so Alt/⌘+←
	// is the browser's Back again (plan 123).
	useEffect(() => {
		function onKey(e) {
			if (e.metaKey || e.ctrlKey || e.altKey || dialogOpen()) return
			const typing = /^(INPUT|TEXTAREA)$/.test(e.target.tagName) || e.target.isContentEditable
			// ↓ from the search field steps into the words, on the open
			// one (plan 123): the list is one tab stop, walked by key.
			if (e.key === 'ArrowDown' && isDesk() && e.target === searchRef.current && !composing(e)) {
				const tile = document.querySelector('.desk-words > [tabindex="0"]')
				if (tile) {
					e.preventDefault()
					tile.focus()
				}
				return
			}
			if (e.key === '/' && !typing) {
				e.preventDefault()
				searchRef.current?.focus()
				searchRef.current?.select()
			} else if (e.key === 'Escape' && !composing(e)) {
				if (typing && e.target === searchRef.current) e.target.blur()
				// On the desk the dock is the catalogue's standing
				// companion, not a panel that was opened (plan 114):
				// Escape steps out of a door opened in it, and never
				// empties it.
				else if (isDesk()) setLookup(null)
				else setSelected(null)
			} else if (!typing && isDesk() && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
				// ←/→ walk the dock through the catalogue, the tiles'
				// own order — a reference tool's two most-used moves.
				const { results: rows, selected: here } = navRef.current
				if (!rows.length) return
				const at = here ? rows.findIndex(r => entryKey(r) === entryKey(here)) : -1
				const next = rows[Math.min(rows.length - 1, Math.max(0, at + (e.key === 'ArrowRight' ? 1 : -1)))]
				if (next) {
					e.preventDefault()
					setLookup(null)
					setSelected(next)
				}
			}
		}
		window.addEventListener('keydown', onKey)
		return () => window.removeEventListener('keydown', onKey)
	}, [])

	useEffect(() => { navRef.current = { results, selected } }, [results, selected])
	// Arrived by the rail's "/" (components/chrome/DeskRail.jsx, plan
	// 114): the learner pressed the search key, so the field is where
	// they meant to land.
	const focusSearch = useLocation().state?.focusSearch
	useEffect(() => {
		if (focusSearch) searchRef.current?.focus()
	}, [focusSearch])
	// A tile chosen from the keyboard is brought into view.
	useEffect(() => {
		if (!desk || !selected) return
		listRef.current?.querySelector('[aria-current="true"]')?.scrollIntoView?.({ block: 'nearest' })
	}, [desk, selected])

	useEffect(() => {
		if (observerRef.current) observerRef.current.disconnect()
		observerRef.current = new IntersectionObserver(entries => {
			if (entries[0].isIntersecting && hasMore && !loadingMore && !loading) {
				loadMore()
			}
		}, { threshold: 0.1 })
		if (sentinelRef.current) observerRef.current.observe(sentinelRef.current)
		return () => observerRef.current?.disconnect()
	}, [hasMore, loadingMore, loading, page, query, category, selectedRadical, level])

	// Below 1100px the dock is not a dock at all — it becomes a centred
	// modal, and full-screen below 700px (see .dict-dock's own media
	// queries). Preselecting there would drop a sheet over the chart the
	// moment the tab opened, so the learner would have to dismiss the
	// panel before they could see what it was a panel ABOUT. There is no
	// empty space to fill at those widths either, which is the only
	// reason the preselect exists.
	// The dock's split is the desk's (hooks/useDesk, plan 113).
	const hasSideDock = isDesk

	// `lvl` is the collection's JLPT level — the state's value unless the
	// caller is changing it in the same breath (switchLevel, the mount),
	// since a setState is not readable until the next render. `quiet` is
	// the opening asked again under the answer kept: no loading line, and
	// the desk's open entry left where the learner has it.
	function fetchPage(p, q, cat, rad, lvl = level, quiet = false) {
		if (p > 0) setLoadingMore(true)
		else if (!quiet) setLoading(true)
		if (p === 0) {
			pageSeq.current += 1
			// A page 0 asked by a chip or a mode supersedes a typed search
			// still waiting out its debounce, which would otherwise land
			// after it with the parameters of the moment it was typed
			// (plan 211); the query it was for is already in `q`.
			clearTimeout(debounceRef.current)
			pageAbort.current?.abort()
		}
		const seq = pageSeq.current
		const controller = new AbortController()
		pageAbort.current = controller

		// A syllabary is small and fixed — 113 hiragana and 125 katakana,
		// counting the voiced rows, the yōon, the long vowels and (in
		// katakana) the borrowed sounds — so one page holds all of it and
		// the chart never has to page or infinite-scroll. 200 is the most
		// the endpoint will serve (routes/dictionary.py), and it is the
		// number here so that adding a set to kana_data.py cannot quietly
		// truncate the chart the way raising it past 100 once did.
		const limit = (cat === 'hiragana' || cat === 'katakana') ? SYLLABARY_LIMIT : LIMIT
		const params = new URLSearchParams({ q, page: p, limit, lang, category: cat })
		if (rad != null) params.set('radical', rad)
		// Not while browsing by radical: that index is served whole, deck
		// and pool together in stroke order (routes/dictionary.py), and a
		// level would have to cut the pool half out of a list whose whole
		// point is that it is the complete one. The chips are hidden in
		// that mode for the same reason.
		if (LEVELLED.includes(cat) && lvl && rad == null) params.set('level', lvl)
		// Only what differs from the default, and only with a query: the
		// browse has nothing to be strict about.
		if (q) {
			const { match, field } = searchOptsRef.current
			if (match !== SEARCH_DEFAULTS.match) params.set('match', match)
			if (field !== SEARCH_DEFAULTS.field) params.set('field', field)
		}

		// The shelf is its own endpoint, answering in the same shape: a
		// page of rows, newest first, no query and no level to send.
		const url = cat === FAVORITES
			? `/api/dictionary/favorites?${new URLSearchParams({ page: p, limit, lang })}`
			: `/api/dictionary?${params.toString()}`
		apiFetch(url, session, { signal: controller.signal })
			.then(r => r.json())
			.then(data => {
				if (url === opening && Array.isArray(data?.results)) keepCachedJson(url, session, data)
				if (seq !== pageSeq.current) return
				const newResults = data.results || []
				// 足跡 (plan 218): a search that answered, counted -- never
				// what was searched for.
				if (p === 0 && q) countUse('dictionary', 'search')
				if (p === 0) setResults(newResults)
				else setResults(prev => [...prev, ...newResults])
				setTotal(data.total)
				setHasMore(data.has_more)
				// The word the backend answered with when the one typed
				// found nothing (routes/dictionary.py's `corrected`). Null
				// on every other request, which is all of them but a typo.
				setCorrected(data.corrected || null)
				setPage(p)
				setCut(false)
				setLoading(false)
				setLoadingMore(false)
				// This used to also carry an `autoSelectChar`: the three
				// jumps (a kanji's word, a word's kanji, a kana's twin)
				// re-searched the catalogue and needed the row they had
				// landed on picked out of the results and opened. They open
				// over the catalogue now and search nothing (openEntry).
				//
				// Where the dock stands beside the catalogue (the desk), it
				// is always open, on the page's first row. It began with the
				// syllabary charts — five columns and no wider, an obvious
				// first cell (あ / ア) and empty space beside them until
				// something was clicked — and since plan 114 it is every
				// collection: a catalogue beside an empty column is a
				// phone's layout on a computer. It follows every new page 0
				// (a collection, a level, a search) and clears when there is
				// nothing to show. Only the FIRST page, so loading more rows
				// never moves a selection the learner made.
				if (p === 0 && hasSideDock()) {
					if (quiet) {
						setSelected(prev => (prev ? newResults.find(r => entryKey(r) === entryKey(prev)) ?? prev : newResults[0] ?? null))
					} else {
						setLookup(null)
						setSelected(newResults[0] ?? null)
					}
				}
			})
			// A failed page used to leave the loading line up for good.
			.catch(() => {
				if (seq !== pageSeq.current) return
				setLoading(false)
				setLoadingMore(false)
				if (!isOut()) return
				setCut(true)
				setHasMore(false)
				if (p === 0) {
					setResults([])
					setSelected(null)
				}
			})
	}

	function loadRadicalGrid() {
		setLoadingRadicals(true)
		apiFetch(GATE_PATHS.radicals, session)
			.then(r => r.json())
			.then(data => {
				if (Array.isArray(data?.groups)) keepCachedJson(GATE_PATHS.radicals, session, data)
				setRadicalGroups(data.groups || [])
				setLoadingRadicals(false)
			})
			.catch(() => setLoadingRadicals(false))
	}

	function onSearch(e) {
		const q = e.target.value
		setQuery(q)
		setSelected(null)
		setPage(0)
		setHasMore(true)
		clearTimeout(debounceRef.current)
		debounceRef.current = setTimeout(() => {
			if (mode === 'radical') {
				if (selectedRadical != null) fetchPage(0, q, 'kanji', selectedRadical)
			} else {
				fetchPage(0, q, category, null)
			}
		}, 300)
	}

	function switchCategory(cat) {
		if (cat === category) return
		// Same sound the study screens use for choosing a mode — this
		// is the same kind of act, so it should not have its own.
		playUi('click-mode-selection')
		setCategory(cat)
		setSelected(null)
		setPage(0)
		setHasMore(true)
		// The syllabary categories hide the search box entirely (see
		// isSyllabary) — if a query was left over from kanji/vocab
		// search, keeping it would silently filter the chart down to a
		// handful of cells with no visible input to explain why.
		const isSyl = cat === 'hiragana' || cat === 'katakana'
		if (isSyl) setQuery('')
		// Radical browsing only exists under the kanji tab now (see the
		// sub-toggle below) — leaving it behind a stale mode === 'radical'
		// would otherwise show an empty radical grid under vocab/kana.
		if (cat !== 'kanji' && mode === 'radical') {
			setMode('search')
			setSelectedRadical(null)
		}
		// A level is cleared on every move between collections. N5 in the
		// vocabulary and N5 in the kanji are different shelves, and a level
		// carried across silently narrows a collection the learner has
		// only just arrived at — or, under a syllabary, narrows nothing
		// visible and then narrows again on the way back.
		setLevel(null)
		fetchPage(0, isSyl ? '' : query, cat, null, null)
	}

	// The console's second row: one JLPT level, or all of them. The query
	// stays — a learner narrowing "〜て" to N4 is still looking for "〜て",
	// and one narrowing "water" to N5 still wants water.
	function switchLevel(lvl) {
		if (lvl === level) return
		playUi('click-mode-selection')
		setLevel(lvl)
		setSelected(null)
		setPage(0)
		setHasMore(true)
		fetchPage(0, query, category, null, lvl)
	}

	// The options row under the field: the query stays, the answer is
	// asked again under the new rule.
	function switchSearchOpt(key, value) {
		if (searchOptsRef.current[key] === value) return
		playUi('click-mode-selection')
		const next = { ...searchOptsRef.current, [key]: value }
		searchOptsRef.current = next
		setSearchOpts(next)
		saveSearchOpts(next)
		setSelected(null)
		setPage(0)
		setHasMore(true)
		if (mode === 'radical') {
			if (selectedRadical != null) fetchPage(0, query, 'kanji', selectedRadical)
		} else {
			fetchPage(0, query, category, null)
		}
	}

	function switchToSearchMode() {
		if (mode === 'search') return
		setMode('search')
		setSelectedRadical(null)
		setSelected(null)
		setQuery('')
		setPage(0)
		setHasMore(true)
		fetchPage(0, '', category, null)
	}

	function switchToRadicalMode() {
		if (mode === 'radical') return
		setMode('radical')
		setSelectedRadical(null)
		setSelected(null)
		setResults([])
		// The radical index is the complete one, in stroke order, and a
		// level cannot be applied to it (see fetchPage). Dropped rather
		// than ignored, so the chips and the list agree.
		setLevel(null)
		if (!radicalGroups) loadRadicalGrid()
	}

	function pickRadical(number) {
		setSelectedRadical(number)
		setSelected(null)
		setQuery('')
		setPage(0)
		setHasMore(true)
		fetchPage(0, '', 'kanji', number)
	}

	function backToRadicalGrid() {
		setSelectedRadical(null)
		setSelected(null)
		setResults([])
	}

	// Jump straight to a radical's results from the detail panel, even if
	// the picker grid itself was never opened this session.
	function jumpToRadical(number) {
		setCategory('kanji')
		setMode('radical')
		setSelectedRadical(number)
		setSelected(null)
		setQuery('')
		setPage(0)
		setHasMore(true)
		fetchPage(0, '', 'kanji', number)
	}

	// ── A door in the panel opens the entry, not the catalogue ──
	// The words a kanji is read in, the kanji a word is built from and
	// a kana's twin were all JUMPS: the collection switched, the field
	// was rewritten with the character, the result list was thrown away
	// and re-fetched, and the panel reopened on whichever row came back
	// matching. Four things moved to answer "what is 土?", and the shelf
	// the reader was standing at — their search, their level chip, their
	// place in a six-hundred-row list — was gone, with no way back to it
	// but typing it again.
	//
	// The entry opens over the catalogue instead, in the lookup sheet a
	// quiz card opens mid-review (DictionaryLookupSheet): the doors
	// inside it stack on each other with ‹ walking back through them,
	// and the panel underneath, the search behind it and the scroll
	// position are all still there when the ✕ closes it. One question,
	// one answer, nothing moved to deliver it. Plan 090.
	//
	// The radical figure is the one door that still moves the catalogue,
	// because what it opens is a MODE of the catalogue — the 部 index —
	// rather than an entry; jumpToRadical stays a jump, and the sheet
	// closes itself on the way there.
	//
	// `kana` is the row's reading, and callers hand over both halves of
	// a word so the sheet lands on the one that was tapped: a written
	// form alone cannot say which 工場 was meant (see
	// useDictionaryLookup). The jump this replaces searched the written
	// form and opened whatever came back first.
	function openEntry(term, category, kana) {
		if (!term) return
		setLookup({ term, category, kana })
	}

	// The same sheet by card id, for a grammar point's rival (plan 087).
	function openGrammar(rawId) {
		if (!rawId) return
		setLookup({ id: rawId, category: 'grammar' })
	}

	// An example sentence, broken down, in the same sheet (plan 214).
	function openSentence(ex) {
		if (!ex?.jp) return
		setLookup({ category: 'sentence', term: ex.jp, tr: ex.tr ?? ex.en })
	}

	// The one card this entry is, in every mode it owes — what the
	// panel's "review this card" boards when the record says the card
	// is due (plan 089). The run is the Today run, filtered to one id
	// (routes/today.py's `only`), so the rating bar, the fare and the
	// finish are the ones the learner already knows rather than a
	// second review surface built for one card.
	function reviewCard(rawId) {
		navigate(`/today/run?only=${encodeURIComponent(rawId)}`)
	}

	// A tile is chosen: the dock shows it, stepping out of any door that
	// was open in it (a door opens into the dock only on the desk).
	function pickEntry(entry) {
		setLookup(null)
		setSelected(entry)
	}

	// The shelf as the plates and tiles see it (see `favorites` above).
	// Off the shelf, a toggle is the hook's own. On it, the grid is the
	// shelf: a tile let go leaves at once — the panel stays, so the
	// star can be pressed again — and an entry kept again goes back to
	// the head, which is where the server files the newest. Moved in
	// place rather than refetched: a fetch would raise the loader over
	// the grid and take the open panel down with it for a beat, to draw
	// the same rows it had.
	const shelf = {
		...favorites,
		toggle: async entry => {
			const on = await favorites.toggle(entry)
			if (category === FAVORITES && on != null) {
				const others = prev => prev.filter(e => entryKey(e) !== entryKey(entry))
				setResults(prev => (on ? [entry, ...others(prev)] : others(prev)))
				setTotal(n => Math.max(0, n + (on ? 1 : -1)))
			}
			return on
		},
	}

	// What the desk's dock needs to open a door inside itself (see
	// DeskDockContext): the door that is open, the way back out, and the
	// shell's own doors, which the docked lookup offers as the sheet did.
	const deskDock = {
		lookup,
		exit: () => setLookup(null),
		session,
		mining,
		favorites: shelf,
		onRadicalClick: jumpToRadical,
		onReview: reviewCard,
	}

	const out = useOut()
	useEffect(() => {
		if (cut && !out) fetchPage(0, query, category, selectedRadical, level)
	}, [cut, out])

	function loadMore() {
		fetchPage(page + 1, query, category, selectedRadical)
	}

	const showingRadicalGrid = mode === 'radical' && selectedRadical == null
	// Hiragana/katakana get the classic gojūon chart instead of the
	// paginated card grid — both sets are small and fixed (~71 entries
	// each including voiced rows), so there's nothing to page through
	// and a search box over a 71-symbol table adds little.
	const isSyllabary = mode === 'search' && (category === 'hiragana' || category === 'katakana')
	const isShelf = category === FAVORITES
	// The search options exist wherever there is a field to type into.
	const hasSearchOpts = !isSyllabary && !isShelf && !showingRadicalGrid
	const searchOptsSet = searchOpts.match !== SEARCH_DEFAULTS.match || searchOpts.field !== SEARCH_DEFAULTS.field

	// 案内 — once the first page of the catalogue has painted (plan 100).
	const guide = useGuide('dictionary', !loading && results.length > 0)

	// 机: the entry's page, across from the whole catalogue (plan 370). Below
	// the desk the results still carry their own dock, the sheet it becomes
	// there.
	const dock = desk && selected && !showingRadicalGrid && (
		<DetailDock
			entry={selected}
			onRadicalClick={jumpToRadical} onKanjiClick={char => openEntry(char, 'kanji')}
			onVocabClick={(k, r) => openEntry(k || r, 'vocab', r)} onGrammarClick={openGrammar}
			onSentenceClick={openSentence}
			onKanaClick={(k, type) => openEntry(k, type)} onReview={reviewCard}
			mining={mining} favorites={shelf}
		/>
	)

	// ── The console (canvas) ──
	// The five collections as chips in their own line colours, and
	// the field itself across the bottom with the count in its slot
	// — the dots stand in for the figure until it exists (plan 067)
	// — and, at the field's trailing edge, the 部 index under the
	// kanji collection (a word can span several radicals, and kana
	// have none at all).
	//
	// The index was a sixth chip in the row above, where it read as
	// a sixth collection — a shelf beside the kanji rather than a
	// second way of reading the one already chosen — and where it
	// put a control that appears under one collection into the row
	// you pick the collection FROM, so that row changed length as
	// you moved along it. It is a toggle in the field now, which is
	// where the other way of asking the same question already
	// lives.
	const collections = (
		<Chips label={t.dictCollections} className="dict-collections" guide="dict.chips">
			{CATEGORIES.map(([key, label, color]) => (
				<Chip key={key} on={category === key} color={color} onClick={() => switchCategory(key)}>
					{label}
				</Chip>
			))}
			{/* The shelf, last on the row (plan 093). It wears no
			    line pigment: the five are places and this one is the
			    learner's (DESIGN.md, "Three families"), so its on
			    state washes in the ambient ink instead. The star is
			    its glyph, drawn rather than set — the roundel a
			    section chip carries is for a character. */}
			<Chip
				className="dict-fav-chip"
				on={isShelf}
				color="var(--text-primary)"
				onClick={() => switchCategory(FAVORITES)}
			>
				<StarIcon size={12} filled={isShelf} />
				{t.dictFavorites}
			</Chip>
		</Chips>
	)
	// The levels, under the three collections filed on them
	// (LEVELLED). The JLPT level is the axis the whole
	// catalogue is already ordered by, and every one of the
	// three is a long wall without it: 355 grammar points,
	// 13,131 characters, 220,865 words. A second row of the
	// same chips, not a second control: each level in its own
	// tint (the catalogue cards' badge), "all" in 辞書's.
	//
	// Not anywhere in the radical MODE, grid or results:
	// that index is the complete one, deck and pool in stroke
	// order, and it is not a thing a level can cut (see
	// fetchPage). Hidden rather than shown-and-inert — a chip
	// that narrowed nothing would be the smaller problem; the
	// larger one is that switchLevel refetches without a
	// radical, so a level picked over a radical's results
	// would silently drop the radical.
	const levels = LEVELLED.includes(category) && mode !== 'radical' && (
		<Chips label={t.dictLevels} className="dict-levels">
			<Chip on={level == null} color={DICTIONARY_COLOR} onClick={() => switchLevel(null)}>
				{t.dictLevelAll}
			</Chip>
			{LEVELS.map(lvl => (
				<Chip key={lvl} on={level === lvl} color={LEVEL_COLORS[lvl]} onClick={() => switchLevel(lvl)}>
					{lvl}
				</Chip>
			))}
		</Chips>
	)
	// How the query is read: how strictly (a whole word, the
	// start of one, anywhere) and where (everything, the
	// Japanese alone, the meaning alone). Two groups on one row
	// under the same hairline as the levels, opened from the
	// toggle in the field (searchToggle below).
	const searchOptions = optsOpen && hasSearchOpts && (
		<div className="dict-search-opts">
			<Chips label={t.dictMatch}>
				{MATCHES.map(key => (
					<Chip key={key} on={searchOpts.match === key} color={DICTIONARY_COLOR} onClick={() => switchSearchOpt('match', key)}>
						{t.dictMatchOptions[key]}
					</Chip>
				))}
			</Chips>
			<Chips label={t.dictField}>
				{FIELDS.map(key => (
					<Chip key={key} on={searchOpts.field === key} color={DICTIONARY_COLOR} onClick={() => switchSearchOpt('field', key)}>
						{t.dictFieldOptions[key]}
					</Chip>
				))}
			</Chips>
		</div>
	)
	// The FIELD is hidden while browsing the plain radical grid
	// (there is nothing to type at an index of 214 glyphs, and
	// what would be typed is not what a radical is filed under)
	// and shown again once a radical is picked, to narrow its
	// characters further. The ROW stays either way, because the
	// toggle is in it and is the only way back out; it holds the
	// toggle alone, riding the trailing edge the way a lone
	// action rides row 1's. The whole row is hidden for the
	// syllabary categories: nothing to search on a fixed chart,
	// and no radical to read a kana by.
	//
	// The count slot holds a figure, not a wait: while a search is in
	// flight it says nothing rather than running three gold dots
	// beside the placeholder, where they read as a stray second
	// loader. The one wait for this moment is ResultsSection's
	// <Loading /> under the console. On a narrow screen it is not
	// printed at all (index.css, .console__toggle): the figure is
	// the first thing to give when the row runs out of room, and
	// the toggle beside it is a control.
	//
	// No autoFocus: the field used to take focus on arrival, and
	// on a phone that opens the keyboard over the catalogue the
	// learner came to look at. The screen is a shelf to browse at
	// least as often as a box to type in, so the one thing it did
	// on arrival was hide itself. Both ways in are unchanged — tap
	// the field, or press "/" (the keyboard effect above).
	const field = !isSyllabary && !isShelf && (
		<ConsoleIndex
			field={!showingRadicalGrid}
			inputRef={searchRef}
			value={query}
			onChange={onSearch}
			onClear={() => onSearch({ target: { value: '' } })}
			placeholder={mode === 'radical' ? t.dictionaryPlaceholderRadical
				: category === 'grammar' ? t.dictionaryPlaceholderGrammar
				: t.dictionaryPlaceholder}
			clearLabel={t.close}
			count={loading ? null : t.dictionaryResults(total)}
			toggle={<>
				{/* The search options' door. Lit while the row is
				    open, and while a setting is not the default even
				    with the row folded, so a stricter or looser
				    search never hides behind a closed toggle. */}
				{hasSearchOpts && (
					<Chip
						className="console__toggle dict-opts-toggle"
						on={optsOpen || searchOptsSet}
						aria-expanded={optsOpen}
						color={DICTIONARY_COLOR}
						title={t.dictSearchOptions}
						aria-label={t.dictSearchOptions}
						data-guide="dict.options"
						onClick={() => { playUi('click-mode-selection'); setOptsOpen(open => !open) }}
					>
						<SlidersIcon size={16} />
					</Chip>
				)}
				{category === 'kanji' && (
				/* The glyph alone. 部 is the name of the thing —
				   DESIGN.md, "a body that names itself" — and the
				   word beside it bought nothing a learner reading a
				   kanji dictionary does not already have, at the
				   price of two thirds of the field it stands in.
				   The name is still there for a pointer (title) and
				   for a screen reader (aria-label), which are the
				   two readers the glyph does not serve. */
				<Chip
					className="console__toggle dict-radical-toggle"
					on={mode === 'radical'}
					color={DICTIONARY_COLOR}
					title={t.dictModeRadical}
					aria-label={t.dictModeRadical}
					onClick={() => (mode === 'radical' ? switchToSearchMode() : switchToRadicalMode())}
				>
					<span lang="ja" aria-hidden="true">部</span>
				</Chip>
				)}
			</>}
		/>
	)

	// もしかして — the search answered a question the learner did
	// not quite ask: what they typed found nothing, so it was
	// retried against the nearest word this catalogue holds
	// (backend study/search_match.py). Saying so is not optional.
	// A page of results for a word nobody typed, with no line to
	// explain it, is a dictionary that looks like it cannot spell.
	// One line, the corrected word in ink, and no "did you mean?"
	// — the correction has already happened; offering it as a
	// question would be asking about something already done.
	const correction = corrected && !loading && (
		<p className="dict-corrected" role="status">
			{t.dictCorrectedFor} <b>{corrected}</b>
		</p>
	)
	// Selected-radical header — one rail: the way back, the radical
	// itself in the line's ink, its number and stroke count as the
	// tracked caption, the kanji it files at the far end, one
	// hairline under all of it. No title of its own; the glyph is
	// the name (DESIGN.md, "a body that names itself").
	const radicalHead = mode === 'radical' && selectedRadical != null && (() => {
		const r = radicalByNumber[selectedRadical]
		const strokes = r ? `${r.strokes} ${r.strokes === 1 ? t.dictStrokeSingular : t.dictStrokesPlural}` : null
		const number = t.dictRadicalNumber ? t.dictRadicalNumber(selectedRadical) : `radical #${selectedRadical}`
		// On the desk the way back is a crumb over the header
		// (plan 115), as it is over every other page.
		const back = <Leave onClick={backToRadicalGrid}>{t.dictBackToRadicals}</Leave>
		return (
			<>
			{desk && <DeskCrumb leave={back} />}
			<div className="dict-radical-header">
				{desk ? null : back}
				<span className="dict-radical-header__mark">
					<span className="dict-radical-header__glyph" lang="ja">{r?.char ?? '?'}</span>
					<span className="dict-radical-header__cap">{strokes ? `${number} · ${strokes}` : number}</span>
					{r && <span className="dict-radical-header__tally">{r.count}</span>}
				</span>
			</div>
			</>
		)
	})()
	// The radical picker, or the results (a search's, or a radical's kanji).
	const catalogue = showingRadicalGrid ? (
		<RadicalGrid
			groups={radicalGroups}
			loading={loadingRadicals}
			onPick={pickRadical}
			t={t}
		/>
	) : isSyllabary && !cut ? (
		<SyllabaryGrid
			results={results}
			loading={loading}
			selected={selected}
			setSelected={pickEntry}
			onRadicalClick={jumpToRadical}
			onKanjiClick={char => openEntry(char, 'kanji')}
			onVocabClick={(k, r) => openEntry(k || r, 'vocab', r)}
			onKanaClick={(k, type) => openEntry(k, type)}
			onReview={reviewCard}
			mining={mining}
			favorites={shelf}
			accentColor={TYPE_META[category]?.color}
			t={t}
		/>
	) : (
		<ResultsSection
			loading={loading}
			loadingMore={loadingMore}
			hasMore={hasMore}
			cut={cut}
			results={results}
			total={total}
			query={query}
			selected={selected}
			setSelected={pickEntry}
			sentinelRef={sentinelRef}
			onRadicalClick={jumpToRadical}
			onKanjiClick={char => openEntry(char, 'kanji')}
			onVocabClick={(k, r) => openEntry(k || r, 'vocab', r)}
			onKanaClick={(k, type) => openEntry(k, type)}
			onGrammarClick={openGrammar}
			onSentenceClick={openSentence}
			onReview={reviewCard}
			mining={mining}
			favorites={shelf}
			shelf={isShelf}
			t={t}
		/>
	)

	// 机 — an open book (plan 370, the owner's pick A): the page's name with
	// the field beside it, the collections and the levels as one quiet line,
	// and under them two pages, the words on the left and the entry on the
	// right, each with its own scroll. The analyser's door is the rail's here.
	// The radical index has no entry to show, so its page is the whole spread;
	// the kana charts are the thing to see, so theirs is the wide one.
	if (desk) {
		// Nothing found, or an empty shelf: one page says so.
		const nothing = !loading && (cut || !isSyllabary) && results.length === 0
		const spread = showingRadicalGrid || nothing ? ' desk-tome--whole' : isSyllabary ? ' desk-tome--chart' : ''
		return (
			<main id="main-content" className="dictionary dictionary--desk" style={{ '--line-color': DICTIONARY_COLOR }}>
				{guide.open && <Guide gate="dictionary" onEnd={guide.onEnd} />}
				<DeskHead title={t.dictionaryTitle}>
					{field && <div className="desk-ask-word" data-guide="dict.console">{field}</div>}
				</DeskHead>
				<div className="desk-ways">
					<Ways label={t.dictCollections} guide="dict.chips">
						{CATEGORIES.map(([key, label]) => (
							<Way key={key} on={category === key} onClick={() => switchCategory(key)}>{label}</Way>
						))}
						<Way on={isShelf} onClick={() => switchCategory(FAVORITES)}>
							<StarIcon size={14} filled={isShelf} />
							{t.dictFavorites}
						</Way>
					</Ways>
					{levels && (
						<Ways label={t.dictLevels}>
							<Way on={level == null} onClick={() => switchLevel(null)}>{t.dictLevelAll}</Way>
							{LEVELS.map(lvl => <Way key={lvl} on={level === lvl} onClick={() => switchLevel(lvl)}>{lvl}</Way>)}
						</Ways>
					)}
				</div>
				{optsOpen && hasSearchOpts && (
					<div className="desk-ways desk-ways--how">
						<Ways label={t.dictMatch}>
							{MATCHES.map(key => <Way key={key} on={searchOpts.match === key} onClick={() => switchSearchOpt('match', key)}>{t.dictMatchOptions[key]}</Way>)}
						</Ways>
						<Ways label={t.dictField}>
							{FIELDS.map(key => <Way key={key} on={searchOpts.field === key} onClick={() => switchSearchOpt('field', key)}>{t.dictFieldOptions[key]}</Way>)}
						</Ways>
					</div>
				)}
				<DeskDockContext.Provider value={deskDock}>
					<div className={`desk-tome desk-tome--dict${spread}`}>
						<div className="desk-tome__a" ref={listRef}>
							{correction}
							{radicalHead}
							{catalogue}
						</div>
						{!showingRadicalGrid && !nothing && (dock || <div className="desk-tome__b" />)}
					</div>
				</DeskDockContext.Provider>
			</main>
		)
	}

	return (
		<main id="main-content" className="dictionary" style={{ '--line-color': DICTIONARY_COLOR }}>
			{guide.open && <Guide gate="dictionary" onEnd={guide.onEnd} />}
			{/* No bar: the gate's head came off the four gates on the owner's
			    call (2026-09-20, see LearnScreen.jsx). The name stays as the
			    screen's clipped <h1>. */}
			<h1 className="sr-only">{t.dictionaryTitle}</h1>

			{/* The analyzer, behind its door (canvas Dictionary): one row
			    naming the section and its four intakes. The pass tag the
			    canvas draws on it stays out until a purchase flow exists
			    (plan 069, HAS_STORE). */}
			<div className="anl-door" data-guide="dict.analyzer">
				<button type="button" className="anl-door__open" {...shutProps(shutAnalyzer, () => openAnalyzer())}>
					<span className="wmap-roundel anl-door__roundel" style={{ '--line-color': ANALYZER_COLOR }} aria-hidden="true">{analyzerStation.code}</span>
					<span className="anl-door__names">
						<span className="anl-door__title">{t.analyzerTitle}</span>
						<span className="anl-door__desc">{t.analyzerDoorSub}</span>
					</span>
				</button>
				{/* The four intakes are the doors they draw: a tap on the
				    camera opens the analyzer standing on 写真, not on 文字
				    with the camera one more tap away. Siblings of the
				    door's own button, never inside it — a button in a
				    button is invalid HTML, and browsers resolve it by
				    dropping one of the two. */}
				<span className="anl-door__intakes">
					{SOURCES.map(source => {
						const Glyph = INTAKE_GLYPHS[source.key]
						return (
							<button
								key={source.key}
								type="button"
								className="anl-door__intake"
								data-intake={source.key}
								aria-label={t[source.label]}
								{...shutProps(shutAnalyzer, () => openAnalyzer(source.key))}
							>
								<Glyph className="svg" />
							</button>
						)
					})}
				</span>
			</div>

			<Console guide="dict.console">
				<ConsoleTop>
					{collections}
					{levels}
					{searchOptions}
				</ConsoleTop>
				{field}
			</Console>

			{correction}
			{radicalHead}
			{catalogue}
			{/* The entry a door led to, over the catalogue rather than in
			    place of it (see openEntry). Keyed on what it was opened on,
			    so a second door from the panel underneath starts its own
			    stack instead of pushing onto the last one's. It gets the
			    radical and the run because this shell has both — the 部 index
			    is a mode of the catalogue under it, and a run is somewhere to
			    board from a screen that is not itself a run. */}
			{lookup && (
				<DictionaryLookupSheet
					key={lookupKey(lookup)}
					term={lookup.term} kana={lookup.kana} id={lookup.id} category={lookup.category} tr={lookup.tr}
					session={session} mining={mining} favorites={shelf} over
					onRadicalClick={jumpToRadical}
					onReview={reviewCard}
					onClose={() => setLookup(null)}
				/>
			)}
		</main>
	)
}


// The radical index (StrokePad, RadicalTile, RadicalGrid) lives in
// components/dictionary/RadicalIndex.jsx since plan 086, when the kanji
// station started asking the same question as a study source.

// ── Results grid + detail panel (shared by search mode and radical results) ──

// What the footer counts: the one kind of entry on screen, else a neutral word,
// so a vocabulary search never reads "kanji displayed".
function displayedLabel(t, results) {
	const kinds = new Set(results.map((e) => e.type))
	if (kinds.size !== 1) return t.displayedEntries
	const [kind] = kinds
	if (kind === 'kanji') return t.displayedKanji
	if (kind === 'vocab') return t.displayedWords
	if (kind === 'grammar') return t.displayedPoints
	return t.displayedEntries
}

// Cards get one gloss, not the whole list. This used to split on ';'
// alone, which meant a vocab entry (comma-separated — see splitGlosses)
// never matched and the card printed the entire packed string:
// "to appear,to leave" rather than "To appear".
function shortMeaning(meaning) {
	return firstGloss(meaning)
}

function shortKana(kana, type) {
	if (!kana || isKanaType(type)) return ''
	if (type === 'vocab') return kana.split(';')[0].trim()
	// Kanji: whole reading tokens, never a raw character slice. Cutting
	// at a fixed character count used to sever a reading mid-token and
	// leave the separator dangling — 山 showed "サン・", 語 showed
	// "ゴ・か" — because '・' and the following reading's first
	// character both count as characters like any other.
	//
	// The two are the PLATE's two: the first on'yomi and the first
	// kun'yomi (domain/readingPick), not the first two of the list. The
	// deck orders on readings before kun, so a slice off the front spent
	// both slots in one register — 山 printed サン・セン and never said
	// やま, 土 printed ド・ト and never said つち. One reading from each
	// register says more about a character than two from one, which is
	// the rule the entry's own plate already follows.
	//
	// The '.'/'~' okurigana markers KANJIDIC2 carries (かた.る — the る
	// is a suffix, not part of the kanji's own reading) are dropped for
	// the card: it's a glance at how the character sounds, and the
	// detail panel's own reading list keeps them for anyone who wants
	// the precise form.
	return pickPlateReadings(splitReadingTokens(kana), 2)
		.map(token => token.replace(/[.~]/g, ''))
		.join('・')
}

// ── The reading rides on the headword ────────────────────
// The card printed its reading as a line ABOVE the word, which put a
// second register over every tile — and over a kana-only entry it
// printed the word twice (テープレコーダー over テープレコーダー). It is
// furigana now, on the characters it belongs to:
//
//   a word   the backend's own per-kanji alignment (study/furigana.py,
//            already on every catalogue row as `furigana`) — the same
//            parts the entry's plate sets over its headword
//   a kanji  its first two readings over the character, the pair
//            shortKana already picks for this card
//   kana     nothing: a reading over its own spelling says nothing
//
// Owner's call; the plate downstairs is unchanged.
function cardFurigana(entry) {
	if (entry.type === 'kanji') {
		// A character that is a word on its own is read as that word:
		// 山 is やま here, not サン・やま (routes/dictionary.py sends
		// `word_reading` from the deck — see study/kanji_words.py). A
		// character that is not a word keeps its two readings, one from
		// each register, and the plate prints the whole list either way.
		const reading = entry.word_reading || shortKana(entry.kana, entry.type)
		return reading ? [{ text: entry.kanji, reading }] : null
	}
	return entry.furigana?.some(part => part.reading) ? entry.furigana : null
}

// The dock's focusable controls, in order: where a door is found again
// once the entry it belongs to is back.
const doorsIn = node => [...node.querySelectorAll('button:not([disabled]), a[href], input, [tabindex="0"]')]

// ── The detail dock ──────────────────────────────────────
// One node, two presentations. On a wide screen it is a sticky column
// standing beside the catalogue — you scan and read at the same time,
// which is the whole point of a reference tool and something a modal
// structurally cannot do. Below 1100px the same node reflows into the
// centred sheet it has always been.
//
// It carries its own scroll (see .dict-dock), which is precisely what
// the original side panel got wrong and why it was replaced by a
// modal: a panel pinned to the viewport cannot hold an entry with a
// dozen senses and a page of examples. Sticky + its own overflow can.
//
// On the desk (plan 114, DeskDockContext) it is the catalogue's standing
// companion rather than a panel that was opened: no ✕, and a door in the
// entry opens INTO the dock (DictionaryLookupBody, the lookup sheet's own
// body) with ✕ stepping back out to this entry — the catalogue, the
// search and the scroll never move and nothing covers them.
function DetailDock({ entry, onClose, onRadicalClick, onKanjiClick, onVocabClick, onGrammarClick, onSentenceClick, onKanaClick, onReview, mining, favorites }) {
	const deskDock = useContext(DeskDockContext)
	const navigate = useNavigate()
	const dockRef = useRef(null)
	const lookup = deskDock?.lookup ?? null
	const docked = deskDock != null
	// A door opened: the dock reads from the top, and holds the focus the
	// door took with it when it went (the lookup's plate comes when its
	// fetch does). Stepped back out of (plan 123): the entry comes back
	// scrolled where it was read, the door that opened the lookup focused
	// again -- it used to reopen at the top with the focus on the page's
	// body. Another entry reads from the top.
	const back = useRef({ scroll: 0, index: -1 })
	const was = useRef({ lookup: null, entry })
	useLayoutEffect(() => {
		const dock = dockRef.current
		const before = was.current
		was.current = { lookup, entry }
		if (!docked || !dock) return undefined
		if (!lookup && before.lookup && before.entry === entry) {
			const { scroll, index } = back.current
			dock.scrollTop = scroll
			const active = document.activeElement
			if (!active || active === document.body || active === dock) doorsIn(dock)[index]?.focus({ preventScroll: true })
			// The entry's own sections can land a frame late.
			const raf = requestAnimationFrame(() => { if (dock.scrollTop !== scroll) dock.scrollTop = scroll })
			return () => cancelAnimationFrame(raf)
		}
		dock.scrollTop = 0
		if (lookup && !before.lookup) dock.focus({ preventScroll: true })
		if (!lookup) back.current = { scroll: 0, index: -1 }
		return undefined
	}, [docked, lookup, entry])
	// Where the entry is read, and which of its doors has the focus.
	const remember = docked && !lookup ? {
		onScroll: () => { back.current.scroll = dockRef.current.scrollTop },
		// A press reads it again: the scroll event waits for a frame.
		onClickCapture: () => { back.current.scroll = dockRef.current.scrollTop },
		onFocus: e => { back.current.index = doorsIn(dockRef.current).indexOf(e.target) },
	} : {}
	return (
		<>
			{/* Only painted in sheet mode — on a desktop nothing is
			    covered, so there is nothing to dim. */}
			{!docked && <div className="dict-dock__scrim" onClick={onClose} aria-hidden="true" />}
			<aside className={docked ? 'desk-tome__b' : 'dict-dock'} ref={dockRef} tabIndex={docked ? -1 : undefined} {...remember}>
				{lookup ? (
					<DictionaryLookupBody
						key={lookupKey(lookup)}
						term={lookup.term} kana={lookup.kana} id={lookup.id} category={lookup.category} tr={lookup.tr}
						session={deskDock.session} mining={deskDock.mining} favorites={deskDock.favorites}
						onRadicalClick={deskDock.onRadicalClick}
						onReview={deskDock.onReview}
						onExit={deskDock.exit}
						page
					/>
				) : (
				<DictionaryDetail
					entry={entry}
					page={docked}
					onClose={docked ? undefined : onClose}
					onRadicalClick={onRadicalClick}
					onKanjiClick={onKanjiClick}
					onVocabClick={onVocabClick}
					onGrammarClick={onGrammarClick}
					onSentenceClick={onSentenceClick}
					onKanaClick={onKanaClick}
					onReview={onReview}
					onDrill={entry.type === 'kanji' && /^N[1-5]$/.test(entry.level ?? '')
						? () => board(() => navigate(drillPath({ chars: entry.kanji }), { state: { from: `${window.location.pathname}${window.location.search}` } }))
						: undefined}
					mining={mining}
					favorites={favorites}
				/>
				)}
			</aside>
		</>
	)
}

// The tile's headword: what --len counts and what prints large. A
// grammar point's is its pattern.
function cardHeadword(entry) {
	return entry.type === 'grammar' ? entry.pattern : (entry.kanji || entry.kana || ' ')
}

// 予熱 (plan 292, the owner's call): a page is fifty cards and a phone
// shows a dozen, so the catalogue draws a screenful first and the rest
// a frame later, each in the meantime a card's empty place (index.css,
// .dict-entry-card--pending): the page is its full length from the
// first frame, the sentinel where it will stay, and nothing moves when
// the cards come. Counted generously: the grid's columns at the
// window's width (.dict-grid: two on a phone, one per 168px from 560px)
// by the rows its height holds, and a row more -- a card's 149px, or
// the 74px of a word's row on the desk, where they stand one a line.
const ROW_PX = { card: 149, list: 74 }
function screenful(desk) {
	if (typeof window === 'undefined') return Infinity
	const width = window.innerWidth
	const columns = desk ? 1 : width < 560 ? 2 : Math.max(1, Math.floor(width / 168))
	const rows = Math.ceil(window.innerHeight / (desk ? ROW_PX.list : ROW_PX.card)) + 1
	return columns * rows
}

/** How many of `results` to draw now: a screenful when a new page has
 *  just come (by its first entry, so a page asked again or a page more
 *  draws whole), every one from the frame after. */
function useScreenfulFirst(results, desk) {
	const head = results.length ? entryKey(results[0]) : null
	const [wholeFor, setWholeFor] = useState(null)
	const whole = wholeFor === head
	useEffect(() => {
		if (whole) return undefined
		let timer = 0
		const frame = requestAnimationFrame(() => {
			timer = setTimeout(() => startTransition(() => setWholeFor(head)))
		})
		return () => {
			cancelAnimationFrame(frame)
			clearTimeout(timer)
		}
	}, [whole, head])
	return whole ? results.length : Math.min(results.length, screenful(desk))
}

// 机 — a word on the book's left page (plan 370): the word in the serif, its
// reading over its meaning, its level at the line's end with how far the
// learner has come under it. A point of grammar is its pattern over its
// gloss.
function DeskWord({ entry, stage, selected, kept, guide, tabIndex, onOpen }) {
	const { t } = useLang()
	const isGrammar = entry.type === 'grammar'
	const word = cardHeadword(entry)
	const reading = isGrammar || isKanaType(entry.type) ? '' : (entry.word_reading || shortKana(entry.kana, entry.type))
	return (
		<button
			type="button"
			className={`desk-word${isGrammar ? ' desk-word--point' : ''}${stage ? ` desk-word--${stage}` : ''}`}
			style={{ '--len': [...word].length, ...bandStyle(entry) }}
			data-guide={guide}
			tabIndex={tabIndex}
			aria-current={selected ? 'true' : undefined}
			onClick={onOpen}
		>
			<span className="desk-word__jp" lang="ja">{word}</span>
			<span className="desk-word__says">
				{reading && reading !== word && <span className="desk-word__read" lang="ja">{reading}</span>}
				<span className="desk-word__means">{isGrammar ? entry.meaning : shortMeaning(entry.meaning)}</span>
			</span>
			<span className="desk-word__end">
				{kept && <span className="desk-word__kept"><StarIcon size={12} /><span className="sr-only">{t.dictFavorite}</span></span>}
				{entry.level}
				{stage && <span className="sr-only">{t[stage]}</span>}
			</span>
		</button>
	)
}

function ResultsSection({
	loading, loadingMore, hasMore, cut, results, total, query,
	selected, setSelected, sentinelRef, onRadicalClick, onKanjiClick, onVocabClick, onGrammarClick, onSentenceClick,
	onKanaClick, onReview, mining, favorites, shelf = false, t,
}) {
	const desk = useDesk()
	const navigate = useNavigate()
	// 机 (plan 123): the catalogue is one tab stop, the open tile, and
	// the arrows walk it as a grid -- a page was fifty tab stops, and
	// the dock beside it was reached only by tabbing through all of them
	// (and the more they loaded). A move opens the tile it lands on.
	const onGridWalk = useGridWalk(desk, i => setSelected(results[i]))
	const drawn = useScreenfulFirst(results, desk)
	const stopKey = desk && results.length
		? entryKey(selected && results.some(r => entryKey(r) === entryKey(selected)) ? selected : results[0])
		: null
	// 机 (plan 115): a search that finds nothing is often not a word but
	// a sentence pasted in, and the analyser is the tool for that. On
	// the desk, a query of two Japanese characters or more that found no
	// entry offers to take it there — the draft filled and analysed on
	// arrival (AnalyzerScreen's handoff) — rather than three steps on
	// two screens.
	const typed = query.trim()
	const analysable = desk && !shelf && /[\u3040-\u30ff\u3400-\u9fff]/.test(typed) && [...typed].length >= 2
	const analyseQuery = () => navigate('/dictionary/analyzer', { state: { draft: typed } })

	return (
		<>
			{loading && <Loading />}

			{/* An empty shelf names the one thing that fills it — the
			    star — where an empty search names the word that found
			    nothing (components/ui/Empty). */}
			{!loading && results.length === 0 && (
				cut ? <Empty icon={null} message={shutLine({ id: 'catalogue' }, t)} /> : shelf
					? <Empty icon={<StarIcon size={28} filled={false} />} message={t.dictFavoritesEmpty} hint={t.dictFavoritesHint} />
					: <Empty icon={null} message={`${t.noResults} « ${query} »`} action={analysable ? { label: t.dictAnalyseSentence, onClick: analyseQuery } : undefined} />
			)}

			{!loading && results.length > 0 && (
				<div className="dict-layout">

					{/* The catalogue (canvas): reading above, headword large,
					    meaning below — the three registers a 駅名標 carries, in
					    the order it carries them — with the level in its corner
					    and the stage along the card's bottom edge. */}
					<div className="dict-results-wrap">
						<div className={desk ? 'desk-words' : 'dict-grid'} onKeyDown={onGridWalk} aria-keyshortcuts={desk ? 'ArrowLeft ArrowRight ArrowUp ArrowDown Home End' : undefined}>
							{results.map((entry, i) => {
								if (i >= drawn) {
									return <div key={entryKey(entry)} className={desk ? 'desk-word desk-word--pending' : 'dict-entry-card dict-entry-card--pending'} aria-hidden="true" />
								}
								const stage = stageOf(entry.status?.status)
								const isSelected = Boolean(selected && entryKey(selected) === entryKey(entry))
								if (desk) {
									return (
										<DeskWord
											key={entryKey(entry)}
											entry={entry} stage={stage} selected={isSelected}
											kept={Boolean(favorites?.has(entry))}
											guide={i === 0 ? 'dict.entry' : undefined}
											tabIndex={entryKey(entry) === stopKey ? 0 : -1}
											onOpen={() => { playUi('click-menu'); setSelected(entry) }}
										/>
									)
								}
								const furigana = cardFurigana(entry)
								const isGrammar = entry.type === 'grammar'
								const headword = cardHeadword(entry)
								return (
									<button
										key={entryKey(entry)}
										type="button"
										data-guide={i === 0 ? 'dict.entry' : undefined}
										onClick={() => { playUi('click-menu'); setSelected(entry) }}
										// --len is how many characters the headword has: the
										// tile divides its own width by it and sets the word to
										// fit on one line (index.css, .dict-entry-card__char).
										// A pattern is allowed two lines instead (the tile's
										// --grammar rule), so its divisor stops at 8: past that
										// the second line is where the rest goes.
										style={{
											'--level-color': LEVEL_COLORS[entry.level] ?? 'var(--text-secondary)',
											'--len': isGrammar ? Math.min([...headword].length, 8) : [...headword].length,
											...bandStyle(entry),
										}}
										className={[
											'dict-entry-card',
											isGrammar ? 'dict-entry-card--grammar' : '',
											stage ? `dict-entry-card--${stage}` : '',
											isSelected ? 'dict-entry-card--selected' : '',
										].filter(Boolean).join(' ')}
									>
										<LevelBadge level={entry.level} />
										{/* A kept entry carries the star in the corner the badge
										    leaves free: at tile size it is the one mark that says
										    "you have this one", in the ambient ink like the badge
										    beside it, with the word for a screen reader. */}
										{favorites?.has(entry) && (
											<span className="dict-entry-card__fav">
												<StarIcon size={12} />
												<span className="sr-only">{t.dictFavorite}</span>
											</span>
										)}
										{/* The stage is the card's bottom edge now (index.css,
										    .dict-entry-card::after) — but an edge is a colour, and
										    a colour is not a word: the tile keeps the word where a
										    screen reader can still read it. The dictionary's own
										    plate prints it in full. */}
										{stage && <span className="sr-only">{t[stage]}</span>}
										<span className="dict-entry-card__char" lang="ja">
											{furigana
												? <FuriganaParts parts={furigana} />
												: headword}
										</span>
										{/* A grammar gloss is a phrase ("the copula: is/am/are"),
										    not a list of glosses, so it prints whole. */}
										<span className="dict-entry-card__meaning">
											{isGrammar ? entry.meaning : shortMeaning(entry.meaning)}
										</span>
									</button>
								)
							})}
						</div>

						{/* Infinite scroll sentinel */}
						<div ref={sentinelRef} className="dict-sentinel">
							{loadingMore && (
								<div className="dict-sentinel__text">
									<Loading inline />
								</div>
							)}
							{!hasMore && results.length > 0 && (
								<div className="dict-sentinel__text">
									{cut ? shutLine({ id: 'catalogue' }, t) : `${total} ${displayedLabel(t, results)}`}
								</div>
							)}
						</div>
					</div>

					{/* On the desk the screen stands the dock beside the whole
					    catalogue instead (DeskColumns, plan 128). */}
					{selected && !desk && (
						<DetailDock
							entry={selected} onClose={() => { playUi('click-close-menu'); setSelected(null) }}
							onRadicalClick={onRadicalClick} onKanjiClick={onKanjiClick} onVocabClick={onVocabClick}
							onGrammarClick={onGrammarClick} onSentenceClick={onSentenceClick} onKanaClick={onKanaClick} onReview={onReview}
							mining={mining} favorites={favorites}
						/>
					)}
				</div>
			)}
		</>
	)
}

// BlockMark: components/dictionary/RadicalIndex.jsx (plan 086).

// ── Syllabary chart (hiragana/katakana) ──────────────────
// The classic gojūon table: rows are consonant groups, columns are
// the five vowels a-i-u-e-o. Separate tables rather than one merged
// block, the layout real textbooks use: 五十音, 濁音, 拗音, 長音, and
// for katakana 外来音.
//
// The rows and columns are not labelled. They were — あ行 か行 さ行 down
// the side, あ い う え お with their romaji across the top — and the
// labels said what the first cell of each row and column already says,
// in a second column and a second row of type wrapped around every
// chart. The grid IS the label: か行 is the row that starts か. Owner's
// call, this session.
const MAIN_ROWS    = ['vowels', 'k', 's', 't', 'n', 'h', 'm', 'y', 'r', 'w']
const VOICED_ROWS  = ['g', 'z', 'd', 'b', 'p']
// 拗音 — a full-size kana with a small や/ゆ/よ after it. Unvoiced rows
// first, then the voiced ones, the same order 五十音 and 濁音 are in.
const YOON_ROWS    = ['k_combo', 's_combo', 't_combo', 'n_combo', 'h_combo',
                      'm_combo', 'r_combo', 'g_combo', 'z_combo', 'b_combo', 'p_combo']
// 外来音 — katakana only, one row per base kana (backend/content/
// kana_data.py groups them that way so they do not collide here).
const FOREIGN_ROWS = ['f_foreign', 'ti_foreign', 'tu_foreign', 'di_foreign',
                      'du_foreign', 'w_foreign', 'v_foreign']
// 長音 in hiragana: a vowel held by a second kana. Row is the first,
// column the second — えい is え's い. Most of that matrix does not
// occur, and the holes are the lesson.
const LONG_ROWS    = ['a_long', 'i_long', 'u_long', 'e_long', 'o_long']
const VOWEL_COLS   = ['a', 'i', 'u', 'e', 'o']
// The yōon chart is three columns, not five: や ゆ よ are the only kana
// that follow, so there is no い or え column to leave empty.
const YOON_COLS    = ['a', 'u', 'o']

// Column placement comes from the entry's own romaji rather than its
// position within its row-group: y/w rows skip columns for sounds
// that don't exist (no "yi", "ye", "wi", "wu", "we"), so counting
// 0/1/2 within the group would misalign them under the wrong vowel.
function vowelOf(romaji) {
	const last = romaji?.[romaji.length - 1]
	return VOWEL_COLS.includes(last) ? last : null
}

// 机 (plan 128): on the desk a cell carries where the learner stands on
// its kana, as a catalogue tile's edge does -- in progress, or mastered --
// and nothing for one not yet met. A phone's cells are as they were.
function cellStage(entry, desk) {
	const stage = desk ? stageOf(entry.status?.status) : null
	return stage === 'learning' || stage === 'mastered' ? ` syllabary-cell--${stage}` : ''
}

function SyllabaryTable({ rows, cols, title, byGroup, narrow = false, tail, selected, setSelected, desk = false }) {
	return (
		<div className="syllabary-table-wrap">
			{/* The chart's mark, then the chart. The mark named it in both
			    languages until 2026-09-21 (五十音 MAIN SYLLABARY); the
			    Japanese half captioned a chart rather than naming a place,
			    so what is left is the name a learner can act on. The grid
			    carries the same name for a screen reader, which reads the
			    group rather than the sign. On the desk, where every chart
			    stands at once, the charts go unmarked (plan 128, the
			    owner's cut): the grid still carries its name. */}
			{!desk && <BlockMark name={title} />}
			<div
				className={`syllabary-table${narrow ? ' syllabary-table--narrow' : ''}`}
				role="group"
				aria-label={title}
			>
				{rows.map(group => {
					const entries = byGroup[group] ?? []
					return (
						<Fragment key={group}>
							{cols.map(v => {
								const entry = entries.find(e => vowelOf(e.romaji) === v)
								// A sound that does not exist (yi, ye, wi, wu, we)
								// gets nothing at all. It used to get a dash,
								// which is a mark saying "look here" over the one
								// thing on the chart there is nothing to see.
								if (!entry) {
									return <div key={v} className="syllabary-gap" aria-hidden="true" />
								}
								const isSelected = selected && entryKey(selected) === entryKey(entry)
								return (
									<button
										key={v}
										type="button"
										onClick={() => { playUi('click-menu'); setSelected(entry) }}
										style={desk ? bandStyle(entry) : undefined}
										className={`syllabary-cell syllabary-cell--kana${isSelected ? ' syllabary-cell--selected' : ''}${cellStage(entry, desk)}`}
									>
										<span className="syllabary-cell__char">{entry.kana}</span>
										<span className="syllabary-cell__romaji">{entry.romaji}</span>
									</button>
								)
							})}
						</Fragment>
					)
				})}

				{/* 撥音 — ん belongs to this chart and to no vowel column, so
				    it sits alone on a last row of its own rather than
				    floating underneath the table as an orphan. */}
				{tail && (
					<button
						type="button"
						onClick={() => setSelected(tail)}
						style={desk ? bandStyle(tail) : undefined}
						className={`syllabary-cell syllabary-cell--kana${selected && entryKey(selected) === entryKey(tail) ? ' syllabary-cell--selected' : ''}${cellStage(tail, desk)}`}
					>
						<span className="syllabary-cell__char">{tail.kana}</span>
						<span className="syllabary-cell__romaji">{tail.romaji}</span>
					</button>
				)}
			</div>
		</div>
	)
}

function SyllabaryGrid({ results, loading, selected, setSelected, onRadicalClick, onKanjiClick, onVocabClick, onKanaClick, onReview, mining, favorites, accentColor, t }) {
	const desk = useDesk()
	const byGroup = useMemo(() => {
		const map = {}
		results.forEach(e => { (map[e.group] ??= []).push(e) })
		return map
	}, [results])

	const nSolo = byGroup.n_solo?.[0] ?? null

	// 長音 is one chart in hiragana and a different one in katakana,
	// because the two spell it differently. Hiragana holds the vowel
	// with a second kana — えい, おう, ああ — so it needs the whole
	// あ→お matrix and the holes in it. Katakana writes one bar however
	// long the vowel and whatever it is (アー イー ウー エー オー), so it
	// is a single row, and a row that is the whole chart needs no head.
	const kataLong = Boolean(byGroup.long)
	const longRows = kataLong ? ['long'] : LONG_ROWS
	const hasYoon    = YOON_ROWS.some(g => byGroup[g]?.length)
	const hasForeign = FOREIGN_ROWS.some(g => byGroup[g]?.length)
	const hasLong    = longRows.some(g => byGroup[g]?.length)

	if (loading) return <Loading />

	const table = (rows, cols, title, extra = {}) => (
		<SyllabaryTable
			rows={rows} cols={cols} title={title} byGroup={byGroup}
			selected={selected} setSelected={setSelected} desk={desk} {...extra}
		/>
	)
	const charts = {
		main: table(MAIN_ROWS, VOWEL_COLS, t.syllabaryMain, { tail: nSolo }),
		long: hasLong && table(longRows, VOWEL_COLS, t.syllabaryLong),
		voiced: table(VOICED_ROWS, VOWEL_COLS, t.syllabaryVoiced),
		yoon: hasYoon && table(YOON_ROWS, YOON_COLS, t.syllabaryYoon, { narrow: true }),
		foreign: hasForeign && table(FOREIGN_ROWS, VOWEL_COLS, t.syllabaryForeign),
	}
	// A phone's two columns keep the teaching order (below). The desk's
	// three hold every chart on one screen (plan 128): the five-column
	// charts two by two, the long vowels with whichever column they
	// balance -- katakana's one bar under 五十音, hiragana's matrix under
	// 濁音 -- and 拗音's three columns alone.
	const columns = !desk
		? [['main', 'long'], ['voiced', 'yoon', 'foreign']]
		: kataLong
			? [['main', 'long'], ['voiced', 'foreign'], ['yoon']]
			: [['main'], ['voiced', 'long'], ['yoon']]

	return (
		<div className="dict-layout">
			<div className="dict-results-wrap">
				{/* Two columns of charts, side by side once there is room. A
				    五十音 table is five columns wide and no wider — stacked,
				    it left two thirds of a desktop empty and pushed 濁音
				    below the fold, when the two are meant to be read
				    against each other.

				    Which chart goes in which column is settled by the order
				    they stack in on a phone, where there is only one column
				    and the order IS the teaching order: 五十音, then the
				    long vowels it makes, then 濁音, 拗音 and the borrowed
				    sounds that build on those. Hiragana comes out of that
				    at sixteen rows a side; katakana's second column runs
				    on past the first, because 外来音 is its alone and it
				    has to sit after 拗音 rather than before it. Balancing
				    that would mean two orders — one for the columns, one
				    for the stack — and the phone's is the one that has to
				    be right. */}
				<div className="syllabary-chart-group" style={{ '--syl-accent': accentColor }}>
					{columns.map(names => (
						<div key={names.join()} className="syllabary-col">
							{names.map(name => charts[name] && <Fragment key={name}>{charts[name]}</Fragment>)}
						</div>
					))}
				</div>
			</div>

			{/* Beside the whole catalogue on the desk (DeskColumns). */}
			{selected && !desk && (
				<DetailDock
					entry={selected} onClose={() => { playUi('click-close-menu'); setSelected(null) }}
					onRadicalClick={onRadicalClick} onKanjiClick={onKanjiClick} onVocabClick={onVocabClick}
					onKanaClick={onKanaClick} onReview={onReview} mining={mining} favorites={favorites}
				/>
			)}
		</div>
	)
}