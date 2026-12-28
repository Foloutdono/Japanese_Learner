import { useState, useEffect, useCallback, useRef } from 'react'
import { useNavigate, useLocation, useParams } from 'react-router-dom'
import { apiFetch, apiJson } from '../lib/api'
import { saveBlob } from '../lib/platform'
import { useLang } from '../LangContext'
import { playUi } from '../lib/audio'
import { track } from '../lib/track'
import { Bar, Leave } from '../components/chrome/Bar'
import { DeskDock } from '../components/chrome/DeskDock'
import { useDeckModes } from '../hooks/useDeckModes'
import { useBoxSize } from '../hooks/useBoxWidth'
import { useDesk } from '../hooks/useDesk'
import { Chip, Seg } from '../components/chrome/Console'
import { GateButton } from '../components/ui/GateButton'
import { Sheet } from '../components/chrome/Sheet'
import { useTodaySummary } from '../stores/today'
import { dueByDeck, laneCount } from '../domain/lanes'
import { board } from '../stores/boarding'
import Empty from '../components/ui/Empty'
import { Loading } from '../components/ui/Loading'
import ImportCardsMenu from '../components/decks/ImportCardsMenu'
import { ChoiceField, LongField, PairsField, ReadingOfField } from '../components/decks/CardFormFields'
import { pairRows } from '../components/decks/importCards'
import BrowseCardsMenu, { BrowseCardsDock } from '../components/decks/BrowseCardsMenu'
import { deckTypeOf } from '../components/decks/deckTypes'
import { MoreRow } from '../components/decks/MoreRow'
import { StrokeRail } from '../components/dictionary/RadicalIndex'
import { ImportIcon, ExportIcon, CheckCircleIcon, CrossIcon, CheckIcon, ChevronIcon, TrashIcon, CardIcon, LightbulbIcon, PencilIcon, PlusIcon, SearchIcon, BooksIcon, FollowIcon } from '../components/ui/Icons'
import { composing } from '../lib/keyGuards'
import { errorKey } from '../domain/duel'

// The name the export endpoint chose, out of its Content-Disposition.
// Two forms arrive (RFC 6266): `filename*=UTF-8''...` percent-encoded,
// and a plain ASCII `filename="..."` fallback. The encoded one is
// preferred because a Japanese deck name survives only there — the
// fallback deliberately degrades to the deck id. Returns null rather
// than guessing, so the caller can name the file itself.
function filenameFromDisposition(header) {
  if (!header) return null
  const encoded = /filename\*\s*=\s*UTF-8''([^;]+)/i.exec(header)
  if (encoded) {
    try {
      return decodeURIComponent(encoded[1].trim())
    } catch {
      // A malformed percent-sequence should not lose the download; fall
      // through to the ASCII parameter, which is always well-formed.
    }
  }
  const plain = /filename\s*=\s*"([^"]*)"/i.exec(header)
  return plain ? plain[1] : null
}

// Mirrors decks.py's SOURCE_FOR_TYPE / _allowed_sources / _allows_custom
// exactly — kept in sync by hand since it's this small. This is only
// ever used to shape the UI (hide/show buttons, restrict the Browse
// tabs); decks.py enforces the real rule server-side regardless of
// what the frontend shows.
//
// A deck has ONE STRUCTURE, and it decides both halves: which app cards
// can be browsed in, and which personal cards can be written. `standard`
// is a plain front/back pair with no app source behind it; `mixed` (plan
// 215) and `lyrics` (plan 264) take every source's cards, and write
// front/back pairs.
const SOURCE_FOR_TYPE = {
  kanji: ['kanji'], vocab: ['vocab'], grammar: ['grammar'],
  mixed: ['kana', 'kanji', 'vocab', 'grammar'],
  lyrics: ['kana', 'kanji', 'vocab', 'grammar'],
}
const STRUCTURES = ['standard', 'kanji', 'vocab', 'grammar', 'mixed', 'lyrics']

// A browsed-in card is tagged with the pigment of the section it came
// from — the same colours components/decks/deckTypes.js gives the deck
// types, so "this card is from 漢字" reads identically wherever it's
// shown.
const SOURCE_COLOR = {
  kana: 'var(--line-kana)',
  kanji: 'var(--line-kanji)',
  vocab: 'var(--line-vocab)',
  grammar: 'var(--line-grammar)',
}

function allowedSourcesFor(type) {
  return SOURCE_FOR_TYPE[type] ?? []
}

// EVERY structure accepts hand-written cards — of its own structure.
// This used to be the inverse: it returned false for kanji/vocab/grammar,
// so "Add card" was hidden on precisely the decks where a personal card
// of that kind belongs. A kanji deck was the one place you could not
// write your own kanji card.
function allowsCustomFor(type) {
  return STRUCTURES.includes(type)
}

// ── The radical field ─────────────────────────────────────────
// A kanji card carries the Kangxi radical NUMBER, and nobody remembers
// that 言 is 149 — so this shows the glyphs and stores the number.
//
// Reuses GET /api/dictionary/radicals, which the dictionary's browse-by-
// radical grid already serves, grouped by stroke count. That endpoint is
// scoped to radicals with at least one kanji in the app's own deck; a
// personal card may well use one outside that subset, so it is asked with
// ?all=true and falls back to whatever it returns.
//
// It reaches for the index's own control too: every stroke count as one
// box of 18-pixel glyphs in a 260px scroller was the same question the
// dictionary asks — which radical? — answered by asking the learner to
// scroll past two hundred of them. It is the StrokeRail and one stroke
// count at a time now (components/dictionary/RadicalIndex.jsx), which
// is the same instrument at the same size in all three places it is
// asked. Not the RadicalGrid itself: a form field is choosing a glyph,
// not reading an index, so it keeps its own small cell and prints no
// figure under it.
function RadicalField({ label, value, onChange, session }) {
  const { t } = useLang()
  const [groups, setGroups] = useState(null)
  const [open, setOpen]     = useState(false)
  const [stroke, setStroke] = useState(null)

  useEffect(() => {
    apiFetch('/api/dictionary/radicals?all=true', session)
      .then(r => r.json())
      .then(d => setGroups(d.groups ?? []))
      .catch(() => setGroups([]))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const chosen = groups
    ?.flatMap(g => g.radicals)
    .find(r => r.number === Number(value))

  // The page the picker opens on: the chosen radical's own stroke
  // count, so re-opening the field lands where the last choice was
  // made rather than back at 1画.
  const at = Math.max(0, (groups ?? [])
    .findIndex(g => g.stroke_count === (stroke ?? chosen?.stroke_count)))
  const group = groups?.[at]

  return (
    <div className="deckdetail-form__group">
      <div className="deckdetail-form__label">{label} *</div>
      <button type="button" onClick={() => setOpen(o => !o)}
        className="field deckdetail-form__input deckdetail-form__radical-btn">
        {chosen
          ? <span><span lang="ja">{chosen.char}</span> · {chosen.number}</span>
          : <span className="deckdetail-form__placeholder">{t.pickRadical}</span>}
      </button>
      {open && (
        <div className="radical-picker">
          {/* The three dots while the index is on its way; the box
              stays empty if it never arrives, as it did before. */}
          {!group && groups == null && <Loading />}
          {group && <StrokeRail groups={groups} active={group.stroke_count} onPick={setStroke} t={t} />}
          <div className="radical-picker__grid">
            {(group?.radicals ?? []).map(r => (
              <button key={r.number} type="button" lang="ja"
                title={`${r.number}`}
                className={`radical-picker__cell${Number(value) === r.number ? ' radical-picker__cell--on' : ''}`}
                onClick={() => { onChange(r.number); setOpen(false) }}>
                {r.char}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

// Same combined cap study/structures.py enforces on save (kanji.readings'
// own quiz-side ReadingsInput.jsx carries the identical number for the
// same reason — see that component's comment) — checked here too so the
// form itself stops offering "+" before a save would silently trim the
// overflow instead.
const MAX_READINGS = 15

// The import's rows per request: under the batch route's MAX_BATCH.
const IMPORT_SLICE = 200

// ── The readings field (personal kanji cards) ─────────────────
// Two groups the learner grows one row at a time, mirroring
// kanji.readings' own quiz widget (components/study/ReadingsInput.jsx)
// almost exactly — this is the WRITE side of that same shape, so a
// personal kanji card can be studied with kanji.readings the same way
// an app one is: type every on'yomi/kun'yomi you know, submit, see
// what you got. `value` is {on: string[], kun: string[]}; `onChange`
// always receives the whole object back.
function ReadingsField({ label, value, onChange }) {
  const { t } = useLang()
  const on  = value?.on  ?? []
  const kun = value?.kun ?? []
  const total = on.length + kun.length
  const full  = total >= MAX_READINGS

  function setRow(kind, i, v) {
    const rows = kind === 'on' ? on : kun
    onChange({ on, kun, [kind]: rows.map((r, j) => (j === i ? v : r)) })
  }
  function addRow(kind) {
    if (full) return
    const rows = kind === 'on' ? on : kun
    onChange({ on, kun, [kind]: [...rows, ''] })
  }
  function removeRow(kind, i) {
    const rows = kind === 'on' ? on : kun
    onChange({ on, kun, [kind]: rows.filter((_, j) => j !== i) })
  }

  const GROUPS = [
    { kind: 'on',  label: t.readingsOn,  rows: on },
    { kind: 'kun', label: t.readingsKun, rows: kun },
  ]

  return (
    <div className="deckdetail-form__group">
      <div className="deckdetail-form__label">{label} *</div>
      {GROUPS.map(g => (
        <div key={g.kind} className="readings-field__group">
          <div className="readings-field__label">{g.label}</div>
          {g.rows.map((v, i) => (
            <div key={i} className="readings-field__row">
              <input
                value={v}
                onChange={e => setRow(g.kind, i, e.target.value)}
                placeholder={t.readingsPlaceholder}
                className="field deckdetail-form__input"
                lang="ja"
              />
              <button
                type="button"
                onClick={() => removeRow(g.kind, i)}
                className="readings-field__remove"
                aria-label={t.delete}
                title={t.delete}
              >
                <CrossIcon size={12} />
              </button>
            </div>
          ))}
          {!full && (
            <button type="button" onClick={() => addRow(g.kind)} className="deckdetail-form__addline">
              + {g.label}
            </button>
          )}
        </div>
      ))}
      {full && <div className="readings-field__cap">{t.readingsCap}</div>}
    </div>
  )
}

// ── 机 — the page beside the shelf (plan 154) ──
// On the desk a deck is opened beside the shelf's list
// (screens/DecksScreen.jsx), which renders this as its page: `pane`
// drops the screen's own <main> and bar, and `deckId` names the deck
// the shelf has open. The three callbacks tell the shelf what it lists:
// the card count as it changes (`onCount`), a deck that left it
// (`onGone`, deleted or unfollowed) and one that joined it (`onChanged`,
// a copy taken). The page itself is one column on the desk, the gate
// (or the card form, Browse or More in its place) over the cards --
// there is no second column left beside a list and a page.
// The desk's page (plan 154): its cards' four states, and how many of
// its cards it lists before the way to all of them.
const FIG_KEYS = ['due', 'new', 'learning', 'mastered']
const PREVIEW_CARDS = 6
// The gate's switch (plan 179): the day's lanes, beside the deck's modes.
const RIDE_TODAY = 'today'
// Below these the page is too short or too narrow for the whole gate:
// it keeps its switch, its count and its button, so the cards keep
// their room. The width is where the row of tools gives its quieter
// words up to their icons (three half side columns and their two
// gaps); the height, the head, the whole gate, the row of tools and
// four rows of the table, with the page's gaps between them.
const COMPACT_BELOW_W = 564
const COMPACT_BELOW_H = 720

export default function DeckDetailScreen({ session, deckId, pane = false, onCount, onGone, onChanged }) {
  const navigate        = useNavigate()
  const params          = useParams()
  const deck_id         = deckId ?? params.deck_id
  const { state, pathname } = useLocation()
  const { t, lang }     = useLang()
  const desk            = useDesk()

  // Falls back to fetching the deck when opened without router state
  // (a refresh, a direct link) — needed now that a deck's `type`
  // actually restricts what can be added to it, so the UI has to know
  // it reliably rather than silently defaulting to "allow everything"
  // whenever state happens to be missing.
  const [deck, setDeck] = useState(state?.deck ?? null)

  const loadDeck = useCallback(() => {
    apiFetch(`/api/decks/${deck_id}`, session)
      .then(r => r.json())
      .then(d => { if (!d?.error) setDeck(d) })
      .catch(() => {})
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [deck_id])

  useEffect(() => {
    // Keyed on deck_id, and it has to CLEAR before it loads.
    //
    // This screen does not unmount when one deck id becomes another —
    // same route, different param — so whatever was in state stays on
    // screen under the new id until the fetch lands. Nothing used to
    // navigate deck-to-deck, so nothing noticed; "make it mine" does it
    // on every use, and showed the followed deck's author, its
    // withdrawn warning and its follower chips over the fresh copy.
    //
    // The router state is trusted only when it is about THIS deck and
    // carries a role: the shelf passes the row it already has (no
    // flash, no round trip), a refresh or a direct link passes nothing.
    const carried = state?.deck
    const usable = carried && String(carried.id) === String(deck_id) && carried.role
      ? carried
      : null
    // eslint-disable-next-line react-hooks/set-state-in-effect -- adopting or clearing the deck IS the synchronisation with the route param, not a derived-state reset.
    setDeck(usable)
    if (!usable) loadDeck()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [deck_id])

  // A followed deck is READ-ONLY here. The server enforces it (403 on
  // every write), and the screen must not offer what the server will
  // refuse — "Make it mine" is the door, and it is the one thing the
  // chip row offers instead.
  const isFollower = deck?.role === 'follower'
  const withdrawn  = Boolean(deck?.withdrawn)

  const allowedSources = isFollower ? [] : allowedSourcesFor(deck?.type)
  const allowCustom    = !isFollower && allowsCustomFor(deck?.type)
  const dt             = deckTypeOf(deck?.type, t)

  const [cards, setCards]           = useState([])
  const [loading, setLoading]       = useState(true)
  const [adding, setAdding]         = useState(false)
  const [editing, setEditing]       = useState(null)
  const [form, setForm]             = useState({})
  const [notes, setNotes]           = useState('')
  // The card shapes, fetched rather than duplicated: the add-card form is
  // GENERATED from the same spec the API validates against, so a field
  // added on the backend appears here without a matching edit. See
  // study/structures.py and GET /api/decks/structures.
  const [structures, setStructures] = useState(null)
  const [showImport, setShowImport] = useState(false)
  const [importResult, setImportResult] = useState(null)
  const [showBrowse, setShowBrowse] = useState(false)
  const [selectMode, setSelectMode] = useState(false)
  const [selected, setSelected]     = useState(new Set())
  const [confirmingDelete, setConfirmingDelete] = useState(false)
  // The open editor's own deletion, asked in the same sheet.
  const [confirmingCard, setConfirmingCard] = useState(false)
  // The desk's card table past its first rows (plan 154).
  const [showAll, setShowAll] = useState(false)
  // The More sheet (plan 071): import, export and the deck's own
  // deletion, which used to sit on the shelf's card.
  const [moreOpen, setMoreOpen] = useState(false)
  const [confirmingDeck, setConfirmingDeck] = useState(false)
  // The follower's two irreversibles, each behind its own ask.
  const [confirmingUnfollow, setConfirmingUnfollow] = useState(false)
  const [confirmingMine, setConfirmingMine] = useState(false)
  const today = useTodaySummary().data
  const dueToday = dueByDeck(today).get(String(deck_id)) ?? 0
  // 机 (plan 154): the deck's own lanes of the day's queue, which its
  // filled button rides -- the Today run narrowed to them, every card
  // it will serve (due and new) counted on the button.
  const deckLanes = (today?.lanes ?? []).filter(l => l.kind === 'personal' && String(l.deck_id) === String(deck_id))
  const rideCount = deckLanes.reduce((n, l) => n + laneCount(l), 0)

  function ride() {
    playUi('click-screen-selection')
    const lanes = deckLanes.map(l => l.id).join(',')
    board(() => navigate(`/today/run?lanes=${encodeURIComponent(lanes)}`, { state: { from: pathname } }))
  }

  // One DELETE however often the confirm is pressed (plan 211): a ref,
  // so two presses in one frame cannot both pass.
  const deletingRef = useRef(false)
  const [deleting, setDeleting] = useState(false)
  function deleteDeck() {
    if (deletingRef.current) return
    deletingRef.current = true
    setDeleting(true)
    playUi('click-screen-selection')
    apiFetch(`/api/decks/${deck_id}`, session, { method: 'DELETE' })
      .then(() => { onGone?.(deck_id); navigate('/learn/decks') })
      .catch(() => setConfirmingDeck(false))
      .finally(() => { deletingRef.current = false; setDeleting(false) })
  }

  // ── The library, from the deck's own page ───────────────────
  const [busy, setBusy] = useState(false)
  // The library reads a deck before it takes it in (plan 310, the
  // owner's pick B of the three drawn): a refusal keeps the sheet open
  // and says there which field it was -- the name, with its field to
  // change it in, since no other screen renames a deck; the description;
  // or a card, by its front, with the way to its editor, which says it
  // again (`refusedCard`, C's line). Never the word itself.
  const [refusal, setRefusal] = useState(null)
  const [renameTo, setRenameTo] = useState('')
  const [refusedCard, setRefusedCard] = useState(null)
  const refusedDeckCard = refusal?.field === 'card'
    ? cards.find(c => c.origin === 'custom' && c.id === refusal.card_id)
    : null

  function publish(on) {
    if (busy) return
    setBusy(true)
    playUi('click-screen-selection')
    send(on)
  }

  // The request itself, for publish() and for the rename that publishes.
  function send(on) {
    setRefusal(null)
    apiFetch(`/api/decks/${deck_id}/publish`, session, { method: on ? 'POST' : 'DELETE' })
      .then(async r => {
        const body = await r.json().catch(() => null)
        if (on && body?.detail?.code === 'content_refused') {
          setRefusal(body.detail)
          setRenameTo(deck?.name ?? '')
          setBusy(false)
          return
        }
        if (!r.ok) throw new Error(`publish ${r.status}`)
        track(on ? 'deck_publish' : 'deck_unpublish', on
          ? { structure: deck?.type, cards: cards.length }
          : { structure: deck?.type, followers: body?.followers ?? 0 })
        setMoreOpen(false)
        setBusy(false)
        loadDeck()
      })
      .catch(() => { setBusy(false); setMoreOpen(false) })
  }

  function renameAndPublish() {
    const name = renameTo.trim()
    if (!name || busy) return
    setBusy(true)
    playUi('click-screen-selection')
    apiFetch(`/api/decks/${deck_id}`, session, { method: 'PATCH', body: JSON.stringify({ name }) })
      .then(r => (r.ok ? r.json() : Promise.reject(r)))
      .then(renamed => {
        setDeck(d => ({ ...d, name: renamed?.name ?? name }))
        onChanged?.()
        send(true)
      })
      .catch(() => setBusy(false))
  }

  function openRefusedCard() {
    const card = refusedDeckCard
    if (!card) return
    playUi('click-screen-selection')
    closeMore()
    startEdit(card)
    setRefusedCard(card.id)
  }

  function unfollow() {
    if (busy) return
    setBusy(true)
    playUi('click-screen-selection')
    apiFetch(`/api/decks/${deck_id}/subscribe`, session, { method: 'DELETE' })
      .then(() => { onGone?.(deck_id); navigate('/learn/decks') })
      .catch(() => { setBusy(false); setConfirmingUnfollow(false) })
  }

  // The unfollow's second way out (plan 310, the owner's pick): a
  // follower meets the author here, not in the library, and a block ends
  // the follow anyway (study/duel_friends.block), so it stands beside it.
  const [blockFailed, setBlockFailed] = useState(null)
  function unfollowAndBlock() {
    if (busy || !deck?.author) return
    setBusy(true)
    setBlockFailed(null)
    playUi('click-screen-selection')
    apiJson('/api/pvp/blocks', session, { method: 'POST', body: JSON.stringify({ username: deck.author }) })
      .then(() => { onGone?.(deck_id); navigate('/learn/decks') })
      .catch(e => { setBusy(false); setBlockFailed(errorKey(e)) })
  }

  function makeItMine() {
    if (busy) return
    setBusy(true)
    playUi('click-screen-selection')
    apiFetch(`/api/decks/${deck_id}/detach`, session, { method: 'POST' })
      .then(r => r.json())
      .then(copy => {
        if (!copy?.id) throw new Error('detach failed')
        track('deck_detach', {
          structure: deck?.type, cards: cards.length, withdrawn,
        })
        onChanged?.()
        navigate(`/learn/decks/${copy.id}`, { replace: true, state: { deck: copy } })
      })
      .catch(() => { setBusy(false); setConfirmingMine(false) })
  }

  // Everything transient, cleared when one deck id becomes another.
  //
  // The deck and its cards are reloaded above; this is the rest of the
  // screen — which sheet is open, what is selected, whether a request
  // is in flight. None of it ever mattered before, because nothing
  // navigated from one deck to another without unmounting. "Make it
  // mine" does, and it left `busy` true and its own confirm sheet
  // standing over the fresh copy: the next action on that screen —
  // publishing it — returned at `if (busy)` and looked like a dead
  // button.
  useEffect(() => {
    /* eslint-disable react-hooks/set-state-in-effect -- this IS the route param's synchronisation; see the deck effect above. */
    setBusy(false)
    setMoreOpen(false)
    setRefusal(null)
    setRefusedCard(null)
    setConfirmingDeck(false)
    setConfirmingMine(false)
    setConfirmingUnfollow(false)
    setBlockFailed(null)
    setConfirmingDelete(false)
    setConfirmingCard(false)
    setSelectMode(false)
    setSelected(new Set())
    setAdding(false)
    setEditing(null)
    setImportResult(null)
    setExportError(false)
    // The shelf beside the page (plan 154) swaps one deck for another
    // on every click, so the last deck's cards must not stand under the
    // next one's name while its own load.
    setCards([])
    setLoading(true)
    setShowAll(false)
    /* eslint-enable react-hooks/set-state-in-effect */
  }, [deck_id])


  // [deck_id], not []: see the deck effect above — the cards belong to
  // a deck id, and this screen outlives a change of one.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { fetchCards() }, [deck_id])

  // The shelf's row counts what the page lists, as cards come and go.
  useEffect(() => {
    if (cardsOf.current === String(deck_id)) onCount?.(deck_id, cards.length)
  }, [cards, deck_id, onCount])

  // Stable identities so ImportCardsMenu/BrowseCardsMenu's useDialog
  // doesn't re-run its focus-on-open effect (and steal focus) on every
  // re-render of this screen while one of them is open.
  const closeImport = useCallback(() => setShowImport(false), [])
  const closeBrowse = useCallback(() => setShowBrowse(false), [])
  // The same for More, whose dock on the desk (DeskDock) keys its Esc
  // on it. Closing More also drops a deletion that was being asked.
  const closeMore = useCallback(() => { setMoreOpen(false); setConfirmingDeck(false); setRefusal(null) }, [])

  // Fetched rather than linked: the endpoint needs the bearer token, and
  // a bare <a href> to /api/... sends no Authorization header, so it
  // would 401 — or, with DEV_USER_ID set locally, quietly succeed as the
  // dev user and look like it worked everywhere it doesn't.
  const [exporting, setExporting] = useState(false)
  const [exportError, setExportError] = useState(false)

  async function exportDeck() {
    playUi('click-mode-selection')
    setExportError(false)
    setExporting(true)
    try {
      const res = await apiFetch(`/api/decks/${deck_id}/export?lang=${lang}`, session)
      if (!res.ok) throw new Error(`export failed: ${res.status}`)
      const blob = await res.blob()
      // The server already sanitised this — a deck name is user-authored
      // and frequently Japanese, so it arrives percent-encoded. A
      // download on the web, the share sheet in the shell (plan 076;
      // lib/platform.js keeps Safari's next-tick revoke).
      const filename = filenameFromDisposition(res.headers.get('Content-Disposition'))
        || `deck-${deck_id}.csv`
      await saveBlob(blob, filename)
    } catch {
      setExportError(true)
    } finally {
      setExporting(false)
    }
  }

  // The deck the listed cards belong to, and the deck open now: an
  // answer for a deck already swapped out (plan 154) is dropped.
  const openDeck = useRef(deck_id)
  openDeck.current = deck_id
  const cardsOf = useRef(null)

  function fetchCards() {
    const id = deck_id
    // In the learner's language: an app card's gloss is served, not stored.
    apiFetch(`/api/decks/${id}/cards?lang=${lang}`, session)
      .then(r => r.json())
      .then(data => {
        if (String(openDeck.current) !== String(id)) return
        cardsOf.current = String(id)
        setCards(data.cards || [])
        setLoading(false)
      })
      // Same fix as DecksScreen's fetchDecks — a failed request used
      // to leave `loading` true forever instead of settling into the
      // (empty) card list / Empty.
      .catch(() => setLoading(false))
  }

  // Custom cards are keyed by their own numeric id; app-sourced cards
  // (added via Browse) have no id of their own — they're identified
  // by (source, raw_id) instead — so every card in the combined list
  // needs one stable key regardless of where it came from.
  function cardKey(card) {
    return card.origin === 'app' ? `app:${card.source}:${card.raw_id}` : `custom:${card.id}`
  }

  function deleteCard(card) {
    if (card.origin === 'app') {
      const params = new URLSearchParams({ source: card.source, raw_id: card.raw_id })
      return apiFetch(`/api/decks/${deck_id}/cards/app?${params.toString()}`, session, { method: 'DELETE' })
    }
    return apiFetch(`/api/decks/${deck_id}/cards/${card.id}`, session, { method: 'DELETE' })
  }

  // The spec for THIS deck, or null until it arrives. A deck holds one
  // structure, so there is nothing for the learner to pick.
  const structure = structures?.find(x => x.key === (deck?.type ?? 'standard'))
    ?? structures?.find(x => x.key === 'standard')
    ?? null

  useEffect(() => {
    apiFetch('/api/decks/structures', session)
      .then(r => r.json())
      .then(d => setStructures(d.structures ?? []))
      .catch(() => setStructures([]))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  function blankForm(spec) {
    const out = {}
    for (const f of spec?.fields ?? []) {
      if (f.kind === 'lines') out[f.key] = ['']
      else if (f.kind === 'pairs') out[f.key] = [{ [f.parts[0]]: '', [f.parts[1]]: '' }]
      else if (f.kind === 'readings') out[f.key] = { on: [''], kun: [''] }
      else out[f.key] = ''
    }
    return out
  }

  function resetForm() { setForm(blankForm(structure)); setNotes('') }

  function setField(key, value) { setForm(f => ({ ...f, [key]: value })) }

  function setLine(key, i, value) {
    setForm(f => ({ ...f, [key]: (f[key] ?? []).map((v, j) => (j === i ? value : v)) }))
  }

  function addLine(key) { setForm(f => ({ ...f, [key]: [...(f[key] ?? []), ''] })) }

  /** Whether every required field carries something — mirrors
   *  structures.missing_required, which is what actually enforces it. */
  function formComplete() {
    return (structure?.fields ?? []).every(f => {
      if (!f.required) return true
      const v = form[f.key]
      if (f.kind === 'readings') {
        return (v?.on ?? []).some(x => x.trim()) || (v?.kun ?? []).some(x => x.trim())
      }
      if (f.kind === 'pairs') return (v ?? []).some(r => String(r[f.parts[0]] ?? '').trim())
      return Array.isArray(v) ? v.some(x => x.trim()) : String(v ?? '').trim()
    })
  }

  // On the desk the form, Browse, More and the platforms take turns in
  // one column (plans 115, 120): opening one gives the column to it.
  //
  // And its chip gives it back (plan 123): the lit Add, Browse or More,
  // pressed again, returns the column to the platforms -- the lit Add
  // used to reopen the form, emptied, over the card half written in it.
  // A new card's form keeps what was typed in it until it is saved or
  // cancelled: closing the column and coming back finds it as it was
  // left. An edit's fields are never a new card's draft.
  function startAdd() {
    if (desk && adding && !editing) { setAdding(false); return }
    if (!desk || editing || !formTyped()) resetForm()
    setEditing(null)
    setRefusedCard(null)
    setAdding(true)
    if (desk) { setShowBrowse(false); closeMore() }
  }

  /** Whether the form holds anything typed (the desk's kept draft). */
  function formTyped() {
    const typed = v => (v && typeof v === 'object' ? Object.values(v).flat().some(typed) : String(v ?? '').trim() !== '')
    return typed(notes) || Object.values(form).some(typed)
  }

  // The dock's ✕ or Esc (the desk's): the column goes back to the
  // platforms, a new card's draft kept, an edit let go.
  function closeForm() {
    setAdding(false)
    if (editing) { setEditing(null); resetForm() }
  }

  // 机 (plan 123): a deck just made on the desk arrives with `add`, and
  // its first card's form stands open in the side. The flag is spent at
  // once, so Back and Forward onto this entry do not open it again.
  // Beside the shelf (plan 154) the page arrives from another deck, whose
  // cards stand until this one's land: it waits for this deck's own.
  const arrivedToAdd = desk && Boolean(state?.add)
  const cardsHere = cardsOf.current === String(deck_id)
  useEffect(() => {
    if (!arrivedToAdd || loading || !cardsHere || isFollower || cards.length > 0) return
    // eslint-disable-next-line react-hooks/set-state-in-effect -- opening the form is the arrival's one instruction, carried in router state and read once the cards have loaded.
    startAdd()
    navigate(`/learn/decks/${deck_id}`, { replace: true, state: { deck: state.deck } })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [arrivedToAdd, loading, cardsHere])

  function startEdit(card) {
    const fields = { ...(card.fields ?? {}) }
    for (const f of structure?.fields ?? []) {
      if (f.kind === 'pairs') {
        const rows = pairRows(fields[f.key], f.parts)
        fields[f.key] = rows.length ? rows : undefined
      }
    }
    const blank = blankForm(structure)
    setForm(Object.fromEntries(Object.keys({ ...blank, ...fields }).map(k => [k, fields[k] ?? blank[k]])))
    setNotes(card.notes || '')
    setEditing(card.id)
    setRefusedCard(null)
    setAdding(true)
    if (desk) { setShowBrowse(false); closeMore() }
  }

  // On a phone the form opens over the list, so a card pressed far down
  // it would open its editor out of sight: the page is carried up to it
  // (its scroll-margin clears the HUD). Smoothly, unless the phone has
  // asked for stillness. The desk's form is held in view by its slot.
  const formRef = useRef(null)
  useEffect(() => {
    if (desk || editing == null) return
    const el = formRef.current
    if (!el?.scrollIntoView) return
    const still = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    el.scrollIntoView({ block: 'start', behavior: still ? 'auto' : 'smooth' })
  }, [desk, editing])

  function openBrowse() {
    playUi('click-mode-selection')
    if (desk && showBrowse && !adding) { closeBrowse(); return }
    setShowBrowse(true)
    if (desk) { setAdding(false); closeMore() }
  }

  function openMore() {
    playUi('click-mode-selection')
    if (desk && moreOpen) { closeMore(); return }
    setMoreOpen(true)
    if (desk) { setAdding(false); setShowBrowse(false) }
  }

  // One save per press (plan 211): Enter held in the notes, or a double
  // click, posted the card as many times. A ref, so two presses in one
  // frame cannot both pass; the state draws the button.
  const savingRef = useRef(false)
  const [saving, setSaving] = useState(false)
  const saved = () => { savingRef.current = false; setSaving(false) }

  function saveCard() {
    if (!formComplete() || savingRef.current) return
    savingRef.current = true
    setSaving(true)
    const body = JSON.stringify({ fields: form, notes })
    // A refused save (a 400 names what is missing) used to be read as
    // the card itself and put in the list, as a row of nothing. A deck
    // others read is read again on every save (plan 310): its refusal
    // is said in the form, on the card.
    const refusedAs = editing ?? 'new'
    const ok = async r => {
      if (r.ok) { setRefusedCard(null); return r.json() }
      const said = r.status === 422 ? await r.json().catch(() => null) : null
      if (said?.detail?.code === 'content_refused') setRefusedCard(refusedAs)
      throw r
    }
    if (editing) {
      apiFetch(`/api/decks/${deck_id}/cards/${editing}`, session, {
        method: 'PUT',
        body,
      })
        .then(ok)
        .then(updated => {
          setCards(prev => prev.map(c => (c.origin === 'custom' && c.id === editing) ? { ...updated, origin: 'custom' } : c))
          setAdding(false)
          setEditing(null)
          resetForm()
        })
        .catch(() => {})
        .finally(saved)
    } else {
      apiFetch(`/api/decks/${deck_id}/cards`, session, {
        method: 'POST',
        body,
      })
        .then(ok)
        .then(card => { setCards(prev => [...prev, card]); resetForm() })
        .catch(() => {})
        .finally(saved)
    }
  }

  // The editor's Delete: the card it has open, without a trip through
  // Select. One DELETE however often the confirm is pressed (plan 211).
  const editedCard = editing != null ? cards.find(c => c.origin === 'custom' && c.id === editing) : null
  const deletingCardRef = useRef(false)
  function deleteEdited() {
    if (!editedCard || deletingCardRef.current) return
    deletingCardRef.current = true
    playUi('click-screen-selection')
    const card = editedCard
    deleteCard(card)
      .then(r => {
        if (!r.ok) return
        const key = cardKey(card)
        setCards(prev => prev.filter(c => cardKey(c) !== key))
        setSelected(prev => { if (!prev.has(key)) return prev; const next = new Set(prev); next.delete(key); return next })
        setAdding(false)
        setEditing(null)
        resetForm()
      })
      .catch(() => {})
      .finally(() => { deletingCardRef.current = false; setConfirmingCard(false) })
  }

  function toggleSelect(key) {
    setSelected(prev => {
      const next = new Set(prev)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })
  }

  // `cards.length > 0` guards the empty deck, where "none selected" and
  // "all selected" are the same number and the tick would open on.
  const allSelected = cards.length > 0 && selected.size === cards.length

  function toggleSelectAll() {
    setSelected(allSelected ? new Set() : new Set(cards.map(cardKey)))
  }

  function exitSelectMode() { setSelectMode(false); setSelected(new Set()); setConfirmingDelete(false) }

  async function deleteSelected() {
    // Asked in the app's own sheet (see confirmingDelete), the same one
    // a single card and the deck itself are asked in — never the
    // browser's confirm(), which was the last OS-native surface here.
    playUi('click-screen-selection')
    setConfirmingDelete(false)
    // The editor cannot outlive the card it edits: deleting the row you
    // have open would leave the form saving to an id the server no
    // longer knows.
    if (editing != null && selected.has(`custom:${editing}`)) {
      setAdding(false)
      setEditing(null)
      resetForm()
    }
    for (const card of cards) {
      if (!selected.has(cardKey(card))) continue
      await deleteCard(card)
    }
    setCards(prev => prev.filter(c => !selected.has(cardKey(c))))
    exitSelectMode()
  }

  // The dialog's whole rows, already in this deck's fields
  // (components/decks/importCards.js), in slices of the batch route's
  // size. What the dialog left out (`skipped`) and what the server
  // refused are both counted, so the banner says what landed. `apps` are
  // the rows the learner put on the app's own card instead of a written
  // one (importMatches.js): linked through /cards/app, a card the deck
  // already held counting as skipped, not landed.
  async function handleImport(rows, skipped = 0, apps = []) {
    let inserted = 0
    let linked = 0
    let refused = 0
    for (let i = 0; i < rows.length; i += IMPORT_SLICE) {
      const slice = rows.slice(i, i + IMPORT_SLICE)
      try {
        const r = await apiFetch(`/api/decks/${deck_id}/cards/batch`, session, {
          method: 'POST',
          body: JSON.stringify({ cards: slice }),
        })
        if (!r.ok) { refused += slice.length; continue }
        const body = await r.json()
        inserted += body.inserted ?? 0
        refused += (body.errors ?? []).length
      } catch {
        refused += slice.length
      }
    }
    for (let i = 0; i < apps.length; i += IMPORT_SLICE) {
      const slice = apps.slice(i, i + IMPORT_SLICE)
      try {
        const r = await apiFetch(`/api/decks/${deck_id}/cards/app`, session, {
          method: 'POST',
          body: JSON.stringify({ cards: slice }),
        })
        if (!r.ok) { refused += slice.length; continue }
        const added = (await r.json()).added ?? 0
        linked += added
        refused += slice.length - added
      } catch {
        refused += slice.length
      }
    }
    setImportResult({ inserted: inserted + linked, linked, skipped: skipped + refused })
    setShowImport(false)
    fetchCards()
  }

  // Which of the app's own cards the dialog's rows may mean, one list per
  // row (POST /import/match reads, adds nothing). A plain front/back deck
  // holds no app card, so the dialog is not given the means to ask.
  const matchRows = useCallback(async rows => {
    const found = []
    for (let i = 0; i < rows.length; i += IMPORT_SLICE) {
      const r = await apiFetch(`/api/decks/${deck_id}/import/match`, session, {
        method: 'POST',
        body: JSON.stringify({ cards: rows.slice(i, i + IMPORT_SLICE), lang }),
      })
      if (!r.ok) return null
      const body = await r.json()
      if (!body.available) return null
      found.push(...body.rows)
    }
    return found
  }, [deck_id, session, lang])

  const addLabel = String(t.addCard).replace(/^\+\s*/, '')

  // Add / Edit form: in its slot on a phone, in the second column on
  // the desk (plan 114), where it stands beside the cards it adds to.
  // On the desk it stands in the column's dock (plan 123), whose caption
  // says what the phone's label says.
  const cardForm = adding && (
    <div className="form deckdetail-form" ref={formRef}>
      {!desk && (
        <span className="form__label">
          {editing ? t.editCard : t.newCard}
        </span>
      )}
      {refusedCard != null && refusedCard === (editing ?? 'new') && (
        <p className="deckdetail-form__refused" role="alert">{t.cardRefused}</p>
      )}
      <div className="deckdetail-form__fields">
        {/* One input per field the structure declares. A kanji card
            asks for four things and a standard card for two, from
            one definition rather than a branch per deck type. */}
        {(structure?.fields ?? []).map(f => {
          const label = t[`field_${f.key}`] ?? f.key
          if (f.kind === 'lines') {
            const rows = form[f.key] ?? ['']
            return (
              <div key={f.key} className="deckdetail-form__group">
                <div className="deckdetail-form__label">{label}</div>
                {rows.map((v, i) => (
                  <input key={i} value={v}
                    onChange={e => setLine(f.key, i, e.target.value)}
                    placeholder={label}
                    className="field deckdetail-form__input" />
                ))}
                <button type="button" onClick={() => addLine(f.key)}
                  className="deckdetail-form__addline">+ {label}</button>
              </div>
            )
          }
          if (f.kind === 'pairs') {
            return <PairsField key={f.key} field={f} value={form[f.key]} onChange={v => setField(f.key, v)} />
          }
          if (f.kind === 'long') {
            return <LongField key={f.key} field={f} value={form[f.key]} onChange={v => setField(f.key, v)} />
          }
          if (f.kind === 'choice') {
            return <ChoiceField key={f.key} field={f} value={form[f.key]} onChange={v => setField(f.key, v)} />
          }
          if (f.reads) {
            return (
              <ReadingOfField key={f.key} field={f} value={form[f.key]} of={form[f.reads]}
                onChange={v => setField(f.key, v)} />
            )
          }
          if (f.picker === 'radical') {
            return (
              <RadicalField key={f.key} label={label} session={session}
                value={form[f.key]} onChange={v => setField(f.key, v)} />
            )
          }
          if (f.kind === 'readings') {
            return (
              <ReadingsField key={f.key} label={label}
                value={form[f.key]} onChange={v => setField(f.key, v)} />
            )
          }
          return (
            <input key={f.key} value={form[f.key] ?? ''}
              onChange={e => setField(f.key, e.target.value)}
              placeholder={t[`fieldHint_${f.key}`] ?? (f.required ? `${label} *` : label)}
              aria-label={label}
              className="field deckdetail-form__input" />
          )
        })}
        {/* notes is on every structure and never shown during a
            card — unlike the `hint` it replaces, which appeared
            mid-quiz as help nobody asked for. */}
        <input value={notes} onChange={e => setNotes(e.target.value)}
          placeholder={t.notesPlaceholder}
          onKeyDown={e => e.key === 'Enter' && !composing(e) && saveCard()}
          className="field deckdetail-form__input" />
      </div>
      <div className="form__row">
        {/* Cancel first, Save last: the row is right-aligned now
            (see .deckdetail-form__actions), so the confirming
            action sits at the edge the eye and the thumb both end
            on, and the order matches DeckDetail.dc.html:144-147.
            Neither carries a class of its own any more — 052 left
            them one for `flex: 1`, and dropping the stretch left
            nothing this file needs to say about them. */}
        <button onClick={() => { setAdding(false); setEditing(null); resetForm() }}
          className="btn-secondary">
          {t.cancel}
        </button>
        {editedCard && (
          <button type="button" aria-haspopup="dialog"
            onClick={() => { playUi('click-mode-selection'); setConfirmingCard(true) }}
            className="btn-secondary btn-secondary--danger">
            <TrashIcon size={14} /> {t.delete}
          </button>
        )}
        <button onClick={saveCard} disabled={!formComplete() || saving}
          className="btn-primary">
          {editing ? t.save : t.addCard}
        </button>
      </div>
    </div>
  )

  // What More holds (plan 071): the cards in and out, and the deck into
  // the library. A sheet on a phone; on the desk it opens in the gate's
  // place (plans 120, 179), where the row of tools already carries the
  // cards in and out. One list of rows, each a glyph and its word, the
  // library's saying where the deck stands; the deletion a list of its
  // own at the end, in the danger's ink, arming the question that fills.
  const moreRow = (key, icon, label, onClick, opts = {}) => (
    <MoreRow key={key} icon={icon} label={label} onClick={onClick} {...opts} />
  )
  const libraryRow = cards.length > 0 && deck?.visibility !== 'public'
    ? moreRow('publish', <BooksIcon size={16} />, t.libraryPublish, () => publish(true), { hint: t.libraryPublishHint, disabled: busy })
    : deck?.visibility === 'public'
      ? moreRow('unpublish', <CrossIcon size={16} />, t.libraryUnpublish, () => publish(false), { hint: t.libraryPublished, disabled: busy })
      : null
  // B (plan 310): under the row that was tapped, why the library said
  // no, and the way to change it.
  const refusalRows = refusal && (
    refusal.field === 'name' ? (
      <>
        <span className="sheet__q sheet__q--danger" role="alert">{t.libraryRefusedName}</span>
        <input value={renameTo} onChange={e => setRenameTo(e.target.value)}
          onKeyDown={e => e.key === 'Enter' && !composing(e) && renameAndPublish()}
          placeholder={t.deckNamePlaceholder} aria-label={t.deckNamePlaceholder}
          className="field" maxLength={120} />
        <button type="button" className="btn-primary" disabled={busy || !renameTo.trim()} onClick={renameAndPublish}>
          {t.libraryRename}
        </button>
      </>
    ) : refusal.field === 'card' ? (
      <>
        <span className="sheet__q sheet__q--danger" role="alert">{t.libraryRefusedCard(refusedDeckCard?.front)}</span>
        {refusedDeckCard && (
          <button type="button" className="btn-secondary" onClick={openRefusedCard}>{t.libraryOpenCard}</button>
        )}
      </>
    ) : (
      <span className="sheet__q sheet__q--danger" role="alert">{t.libraryRefusedDescription}</span>
    )
  )
  const moreRows = withCards => {
    const rows = [
      withCards && allowCustom && moreRow('import', <ImportIcon size={16} />, t.import, () => { setMoreOpen(false); setShowImport(true) }),
      withCards && cards.length > 0 && moreRow('export', <ExportIcon size={16} />, t.export, () => { setMoreOpen(false); exportDeck() }, { disabled: exporting }),
      libraryRow,
    ].filter(Boolean)
    return (
      <>
        {rows.length > 0 && <div className="more-list">{rows}</div>}
        {refusal && !confirmingDeck && refusalRows}
        {!confirmingDeck && (
          <div className="more-list">
            {moreRow('delete', <TrashIcon size={16} />, t.deleteDeck, () => { playUi('click-mode-selection'); setConfirmingDeck(true) }, { danger: true })}
          </div>
        )}
      </>
    )
  }

  // What both layouts draw: a follower's doors, the selection's
  // console and the import/export banners.
  const followerActs = (
    <div className="chip-row deckdetail-acts">
      <Chip onClick={() => { playUi('click-mode-selection'); setConfirmingMine(true) }}
        aria-haspopup="dialog" disabled={busy}>
        <PlusIcon size={14} />{t.libraryMakeMine}
      </Chip>
      <Chip onClick={() => { playUi('click-mode-selection'); setConfirmingUnfollow(true) }}
        aria-haspopup="dialog" disabled={busy}>
        <CrossIcon size={14} />{withdrawn ? t.libraryRemove : t.libraryUnfollow}
      </Chip>
      {cards.length > 0 && (
        <Chip onClick={exportDeck} disabled={exporting}>
          <ExportIcon size={14} />{t.export}
        </Chip>
      )}
    </div>
  )

  const selectConsole = (
    <div className="select-console" role="group" aria-label={t.select}>
      <div className="select-console__top">
        <button
          type="button"
          className="select-console__all"
          aria-pressed={allSelected}
          onClick={() => { playUi('click-mode-selection'); toggleSelectAll() }}
        >
          <span className={`card-row__tick${allSelected ? ' card-row__tick--on' : ''}`} aria-hidden="true">
            {allSelected && <CheckIcon size={11} />}
          </span>
          {allSelected ? t.deselectAll : t.selectAll}
        </button>
        <span className="select-console__count">
          <span className="select-console__fig">{selected.size}</span>
          <span className="select-console__total">/ {cards.length}</span>
        </span>
      </div>
      <div className="select-console__acts">
        <Chip
          className="chip--danger"
          disabled={selected.size === 0}
          onClick={() => { playUi('click-mode-selection'); setConfirmingDelete(true) }}
        >
          <TrashIcon size={14} />{t.delete}
        </Chip>
        <Chip onClick={() => { playUi('click-mode-selection'); exitSelectMode() }}>
          <CrossIcon size={14} />{t.cancel}
        </Chip>
      </div>
    </div>
  )

  const banners = (
    <>
      {/* Import success banner */}
      {importResult && (
        <div className="deckdetail-import-banner">
          <div className="deckdetail-import-banner__text">
            <CheckCircleIcon size={15} /> {importResult.inserted} {t.cards}
            {importResult.linked > 0 && ` · ${t.importLinked.replace('{n}', importResult.linked)}`}
            {importResult.skipped > 0 && ` · ${t.importSkipped.replace('{n}', importResult.skipped)}`}
          </div>
          <button onClick={() => setImportResult(null)} className="deckdetail-import-banner__close" aria-label={t.close}>
            <CrossIcon size={14} />
          </button>
        </div>
      )}

      {/* A failed export is otherwise completely silent — the browser
          simply never offers a file, which reads as a dead button. */}
      {exportError && (
        <div className="deckdetail-import-banner deckdetail-import-banner--error">
          <div className="deckdetail-import-banner__text">
            <CrossIcon size={15} /> {t.exportFailed}
          </div>
          <button onClick={() => setExportError(false)} className="deckdetail-import-banner__close" aria-label={t.close}>
            <CrossIcon size={14} />
          </button>
        </div>
      )}
    </>
  )

  // ── 机 — the deck's page beside the shelf (plan 154) ──────────
  // The deck named in its head with More; then 改札, the gate (plan
  // 179, the owner's pick B of four directions drawn for "the buttons
  // are the main problem"): one panel holding the run -- what it rides
  // as a switch (the day's lanes of this deck, while it has any, then
  // each of its modes), how many cards that is today, the deck's cards
  // by state as a bar and four figures, and the gate itself, the
  // screen's one action. Under it the cards, with what acts on them in
  // one row over the table -- add, import, export, select -- and the
  // deck's own library and deletion behind More. The card form and
  // Browse open under the row that opened them, More in the gate's own
  // place, under the head's ···.
  const modes = useDeckModes(desk && !loading ? deck_id : null, session, cards.length > 0)
  const [deckBox, deckSize] = useBoxSize(desk)
  // Narrow: the row's quieter tools are their icons and a card's
  // reading goes under its word. Compact (narrow, or short): the gate
  // keeps its switch, its count and its button, and drops the rest.
  const narrow = deckSize != null && deckSize.width < COMPACT_BELOW_W
  // Its height means the window's only beside the shelf (`pane`), where
  // the page is held to it; on its own the page is as tall as it is.
  const compact = narrow || (pane && deckSize != null && deckSize.height < COMPACT_BELOW_H)
  const laneFor = mode => deckLanes.filter(l => l.mode === mode).reduce((n, l) => n + laneCount(l), 0)
  const figs = { due: 0, new: 0, learning: 0, mastered: 0 }
  for (const card of cards) figs[FIG_KEYS.includes(card.state) ? card.state : 'new'] += 1
  const canBrowse = allowedSources.length > 0
  const canAdd = !isFollower && (allowCustom || canBrowse)
  const addOpen = (adding && !editing) || (showBrowse && !adding)

  // What the gate rides: the day's lanes first while the deck has any
  // (the Today run narrowed to them), else its first mode; the switch
  // keeps the learner's pick for as long as it is still offered.
  const [rideKey, setRideKey] = useState(null)
  const rideOptions = [
    ...(rideCount > 0 ? [{ key: RIDE_TODAY, label: t.deckToday }] : []),
    ...(modes ?? []).map(m => ({ key: m.key, label: m.label })),
  ]
  const rideOn = rideOptions.some(o => o.key === rideKey) ? rideKey : rideOptions[0]?.key
  const rideMode = modes?.find(m => m.key === rideOn)
  const rideN = rideOn === RIDE_TODAY ? rideCount : laneFor(rideOn)

  function boardMode(mode) {
    playUi('click-screen-selection')
    board(() => navigate(`/learn/decks/${deck_id}/study/${mode}`, { state: { deck } }))
  }

  function depart() {
    if (rideOn === RIDE_TODAY) ride()
    else if (rideOn) boardMode(rideOn)
  }

  // Add cards: the catalogue where the deck browses one, else the form;
  // pressed again, the slot goes back to the gate.
  function openAdd() {
    if (adding && !editing) { playUi('click-mode-selection'); closeForm(); return }
    if (showBrowse) { openBrowse(); return }
    if (canBrowse) openBrowse()
    else { playUi('click-mode-selection'); startAdd() }
  }

  const addWays = canBrowse && allowCustom && !editing && (
    <div className="dk-ways" role="group" aria-label={t.deckAddCards}>
      <Chip on={showBrowse && !adding} onClick={() => { if (!showBrowse || adding) openBrowse() }}><SearchIcon size={14} />{t.browseBtn}</Chip>
      <Chip on={adding} onClick={() => { if (!adding) { playUi('click-mode-selection'); startAdd() } }}><PlusIcon size={14} />{t.deckWriteCard}</Chip>
    </div>
  )

  // More on the desk holds what the row of tools does not: the deck in
  // the library, and its deletion, which asks in a dialog of its own.
  // It opens in the gate's place, under the ··· that opened it.
  const morePanel = desk && moreOpen && !adding && !showBrowse && (
    <DeskDock title={t.deckMore} className="desk-more" onClose={closeMore}>
      {moreRows(false)}
    </DeskDock>
  )

  const deskSlot = !desk ? null
    : adding ? (
      <>
        {addWays}
        <DeskDock title={editing ? t.editCard : t.newCard} className="desk-cardform" onClose={closeForm} initialFocus="input, textarea">
          {cardForm}
        </DeskDock>
      </>
    )
      : showBrowse ? (
        <>
          {addWays}
          <BrowseCardsDock deckId={deck_id} deckType={deck?.type} session={session} onAdded={fetchCards} onClose={closeBrowse} />
        </>
      )
      : null

  // 改札: the switch across the panel, the run's count and the deck's
  // states beside the gate under it.
  const gate = desk && !loading && cards.length > 0 && rideOptions.length > 0 && !deskSlot && !morePanel && (
    <section className={`dk-gate${compact ? ' dk-gate--compact' : ''}${narrow ? ' dk-gate--narrow' : ''}`} aria-label={t.study} style={{ '--line-color': dt.color }}>
      <Seg full className="dk-gate__modes" label={t.study} value={rideOn} options={rideOptions}
        onChange={key => { playUi('click-mode-selection'); setRideKey(key) }} />
      {!compact && (
        <p className="dk-gate__desc">{rideOn === RIDE_TODAY ? t.deckTodayDesc : rideMode?.desc}</p>
      )}
      <div className="dk-gate__run">
        <div className="dk-gate__figs">
          <p className="dk-gate__count"><b>{rideN}</b><span>{t.deckToStudy(rideN)}</span></p>
          {!compact && (
            <>
              <div className="dk-gate__bar" aria-hidden="true">
                {FIG_KEYS.map(k => figs[k] > 0 && <i key={k} className={`dk-gate__part dk-gate__part--${k}`} style={{ flexGrow: figs[k] }} />)}
              </div>
              <div className="dk-figs">
                {FIG_KEYS.map(k => (
                  <span key={k} className={`dk-fig dk-fig--${k}${figs[k] === 0 ? ' dk-fig--none' : ''}`}>
                    <b className="dk-fig__n">{figs[k]}</b>
                    <span className="dk-fig__cap">{t.deckFigs[k]}</span>
                  </span>
                ))}
              </div>
            </>
          )}
        </div>
        <GateButton label={t.study} onClick={depart} className="dk-gate__go" />
      </div>
    </section>
  )

  const listedCards = selectMode || showAll ? cards : cards.slice(0, PREVIEW_CARDS)
  // The row's quieter tools print their icon alone on a narrow page,
  // their word kept for the name and the tooltip.
  const quiet = word => (narrow ? { 'aria-label': word, title: word } : {})

  const deskBody = desk && (
    <>
      <header className="dk-head" style={{ '--line-color': dt.color }}>
        <span className="wmap-roundel dk-head__roundel" lang="ja" aria-hidden="true">{dt.glyph}</span>
        <span className="dk-head__names">
          <span className="dk-head__cap">
            {dt.label} · {t.cardsCount(cards.length)}
            {deck?.author && <> · {t.libraryBy(deck.author)}</>}
          </span>
          <h2 className="dk-head__name">{deck?.name ?? t.deckFallbackTitle}</h2>
        </span>
        {!isFollower && (
          <Chip on={moreOpen} onClick={openMore} aria-label={t.deckMore} title={t.deckMore} className="dk-tool dk-head__more">
            <span className="chip__dots" aria-hidden="true">···</span>
          </Chip>
        )}
      </header>

      {withdrawn && (
        <p className="lib-warning" role="status">
          <span className="lib-warning__lead">{t.libraryWithdrawn}</span>
          {t.libraryWithdrawnHint}
        </p>
      )}

      {isFollower && followerActs}

      {morePanel || gate}

      {/* What acts on the cards, in one row over them. */}
      {!isFollower && !loading && (canAdd || cards.length > 0) && (
        <div className="dk-tools" role="group" aria-label={t.cards}>
          <span className="dk-tools__cap">{t.cards}</span>
          {canAdd && (
            <Chip on={addOpen} onClick={openAdd} className="dk-tool"><PlusIcon size={14} />{narrow ? addLabel : t.deckAddCards}</Chip>
          )}
          {allowCustom && (
            <Chip onClick={() => { playUi('click-mode-selection'); closeMore(); setShowImport(true) }} aria-haspopup="dialog" className="dk-tool" {...quiet(t.import)}>
              <ImportIcon size={14} />{!narrow && t.import}
            </Chip>
          )}
          {cards.length > 0 && (
            <Chip onClick={exportDeck} disabled={exporting} aria-pressed={undefined} className="dk-tool" {...quiet(t.export)}>
              <ExportIcon size={14} />{!narrow && t.export}
            </Chip>
          )}
          {cards.length > 0 && (
            <Chip on={selectMode} onClick={() => { playUi('click-mode-selection'); if (selectMode) exitSelectMode(); else setSelectMode(true) }}
              className="dk-tool" {...quiet(t.select)}>
              <PencilIcon size={14} />{!narrow && t.select}
            </Chip>
          )}
        </div>
      )}

      {selectMode && selectConsole}
      {banners}

      {/* The one part of the page that scrolls, so the head and the gate
          over it never leave the window. */}
      <div className="dk-scroll">
        {/* An edit's form follows the table down (sticky): a card opened
            far down the list keeps its form in view while it scrolls. */}
        {(deskSlot || adding) && <div className={`desk-deck__slot${editing ? ' desk-deck__slot--edit' : ''}`}>{deskSlot}</div>}

        {loading && <Loading />}

        {!loading && cards.length === 0 && !adding && (
          <Empty icon={<CardIcon size={40} />} message={t.noCards} hint={t.addFirstCard} className="deckdetail-empty" />
        )}

        {!loading && cards.length > 0 && (
          <div className={`dk-cards${narrow ? ' dk-cards--stacked' : ''}`}>
            {listedCards.map(card => {
              const key = cardKey(card)
              const isSel = selected.has(key)
              const opens = !isFollower && (selectMode || card.origin === 'custom')
              const Body = opens ? 'button' : 'div'
              const bodyProps = opens
                ? {
                  type: 'button',
                  onClick: selectMode ? () => toggleSelect(key) : () => startEdit(card),
                  'aria-pressed': selectMode ? isSel : undefined,
                }
                : {}
              const state = FIG_KEYS.includes(card.state) ? card.state : 'new'
              return (
                <Body key={key} className={`dk-card${isSel ? ' dk-card--selected' : ''}`} {...bodyProps}>
                  {selectMode && (
                    <span className={`card-row__tick${isSel ? ' card-row__tick--on' : ''}`} aria-hidden="true">
                      {isSel && <CheckIcon size={11} />}
                    </span>
                  )}
                  <span className="dk-card__jp" lang="ja">{card.front}</span>
                  <span className="dk-card__kana" lang="ja">{card.kana}</span>
                  <span className="dk-card__gloss">{card.back}</span>
                  <span className={`dk-card__state dk-card__state--${state}`}>{t.deckCardState[state]}</span>
                </Body>
              )
            })}
          </div>
        )}
        {!loading && !selectMode && !showAll && cards.length > PREVIEW_CARDS && (
          <button type="button" className="dk-all" onClick={() => { playUi('click-mode-selection'); setShowAll(true) }}>
            {t.deckAllCards(cards.length)} ›
          </button>
        )}
      </div>
    </>
  )

  // The page under the bar: one column on a phone and on the desk.
  const body = (
    <>
      {/* The deck, named on its own page: the same roundel, glyph and
          pigment as its card on the shelf, the figures, and the one
          filled action. */}
      <div className="deck-identity" style={{ '--rail': dt.color }}>
        <span className="wmap-roundel deck-identity__roundel" lang="ja" aria-hidden="true" style={{ '--line-color': dt.color }}>{dt.glyph}</span>
        <span className="deck-identity__names">
          <h2 className="deck-identity__name">{deck?.name ?? t.deckFallbackTitle}</h2>
          <span className="deck-identity__meta">
            {dt.label} · {t.cardsCount(cards.length)}
            {/* Whose deck this is, on the page you study it from and not
                only on the card you found it by. A followed deck's
                content is someone else's, and that is worth saying
                where its cards are. */}
            {deck?.author && <> · <span className="lib-card__author">{t.libraryBy(deck.author)}</span></>}
            {dueToday > 0 && <> · <span className="deck-identity__due">{t.todayDue(dueToday)}</span></>}
          </span>
        </span>
        {/* The gate, as on the desk's page and Today (plan 179). */}
        <GateButton
          label={t.study}
          className="deck-identity__study"
          onClick={() => { playUi('click-screen-selection'); navigate(`/learn/decks/${deck_id}/study`, { state: { deck } }) }}
        />
      </div>

      {/* Warn, then vanish. The author has deleted this deck; it is
          still here only so the people following it can take a copy
          before it is collected. Study still works — that is the whole
          point of the grace period. */}
      {withdrawn && (
        <p className="lib-warning" role="status">
          <span className="lib-warning__lead">{t.libraryWithdrawn}</span>
          {t.libraryWithdrawnHint}
        </p>
      )}

      {/* The chip row: what you can do to the deck. Select swaps it
          for the selection's own console (below). */}
      {!selectMode && isFollower && followerActs}

      {!selectMode && !isFollower && (
        <div className="chip-row deckdetail-acts">
          {allowCustom && (
            <Chip onClick={() => { playUi('click-mode-selection'); startAdd() }}><PlusIcon size={14} />{addLabel}</Chip>
          )}
          {allowedSources.length > 0 && (
            <Chip onClick={openBrowse}><SearchIcon size={14} />{t.browseBtn}</Chip>
          )}
          {cards.length > 0 && (
            <Chip onClick={() => { playUi('click-mode-selection'); setSelectMode(true) }}><CheckIcon size={14} />{t.select}</Chip>
          )}
          {/* A sheet on a phone; on the desk, the page's (plans 120, 154). */}
          <Chip onClick={openMore} aria-haspopup="dialog">
            <span className="chip__dots" aria-hidden="true">···</span>{t.deckMore}
          </Chip>
        </div>
      )}

      {/* ── The selection console ──────────────────────────────
          The four controls used to be a bare .chip-row: a caption, a
          chip, a filled Delete and a Cancel, all four different
          shapes, wrapping into a ragged two lines on a phone with the
          destructive one the largest object on the screen — and a
          second FILLED button on a screen that already has ▶ Study,
          which DESIGN.md allows exactly one of.

          It is the console's own grammar instead (Decks, Dictionary,
          Today): one panel, two rows on a hairline. Row 1 is the
          choice — the tick that takes all of them, and how many are
          held, pinned right as a figure. Row 2 is what you can do
          with them, two chips sharing the width. The tick is the same
          mark the rows below carry, so "all of them" and "this one"
          are visibly the same act.

          Delete is a ghost here and fills only in the sheet that asks
          — the same escalation the deck's own deletion uses, and now
          the same sheet-shaped question for all three of them. */}
      {selectMode && selectConsole}

      {banners}

        {/* Add / Edit form — one input per field the structure
            declares (GET /api/decks/structures), on the canvas's form. */}
        {adding && !desk && cardForm}

        {loading && <Loading />}

        {!loading && cards.length === 0 && !adding && (
          <Empty icon={<CardIcon size={40} />} message={t.noCards} hint={t.addFirstCard} className="deckdetail-empty" />
        )}

        {/* The cards as rows: the entry at the size the app shows
            Japanese everywhere else, the reading under it, the meaning
            beside. A hand-written card opens its editor; a browsed-in
            one is read-only here (its SRS progress is shared with the
            rest of the app) and wears the level it was filed under.
            Either is taken out of the deck through Select: one tick or
            twenty, and one ask for the lot. */}
        {!loading && cards.length > 0 && (
          <div className="card-list">
            {cards.map(card => {
              const key   = cardKey(card)
              const isSel = selected.has(key)
              // The row's BODY is what you press — its own tick in
              // select mode, a hand-written card's editor otherwise.
              // A followed deck's rows open nothing: the editor behind
              // them writes to the author's card, which the server
              // refuses. Offering it and then failing is worse than not
              // offering it.
              const opens = !isFollower && (selectMode || card.origin === 'custom')
              const Body = opens ? 'button' : 'div'
              const bodyProps = opens
                ? {
                  type: 'button',
                  onClick: selectMode ? () => toggleSelect(key) : () => startEdit(card),
                  'aria-pressed': selectMode ? isSel : undefined,
                }
                : {}
              return (
                <div key={key} className={`card-row${isSel ? ' card-row--selected' : ''}`}>
                  <Body className="card-row__body" {...bodyProps}>
                    {selectMode && (
                      <span className={`card-row__tick${isSel ? ' card-row__tick--on' : ''}`} aria-hidden="true">
                        {isSel && <CheckIcon size={11} />}
                      </span>
                    )}
                    <span className="card-row__front">
                      <span className="card-row__jp" lang="ja">{card.front}</span>
                      {card.kana && <span className="card-row__kana" lang="ja">{card.kana}</span>}
                    </span>
                    <span className="card-row__back">
                      {card.back}
                      {(card.hint || card.notes) && (
                        <span className="card-row__note">
                          {card.hint && <><LightbulbIcon size={11} /> {card.hint}</>}
                          {card.hint && card.notes ? ' · ' : ''}
                          {card.notes}
                        </span>
                      )}
                    </span>
                    {/* The level alone. The source was printed beside it
                        ("VOCABULARY · N5") until the badge was costing a
                        third of the row on a phone — and saying what the
                        deck's own type already says, in a deck that only
                        accepts one source. The pigment still names it,
                        which is how a mixed deck's rows tell apart. */}
                    {card.origin === 'app' && (
                      <span
                        className="card-row__badge"
                        style={{ '--rail': SOURCE_COLOR[card.source] ?? 'var(--text-secondary)' }}
                      >
                        {card.level
                          || ({ kana: t.kanaType, kanji: t.kanjiType, vocab: t.vocabType, grammar: t.grammarType }[card.source] ?? card.source)}
                      </span>
                    )}
                    {!selectMode && card.origin === 'custom' && (
                      <ChevronIcon direction="right" size={14} className="card-row__go" />
                    )}
                  </Body>
                </div>
              )
            })}
          </div>
        )}

    </>
  )

  // Beside the shelf (plan 154) the page is the shelf's: its <main>, its
  // bar, and no way up to a shelf that is already on the screen.
  const Frame = pane ? PaneFrame : ScreenFrame
  return (
    <Frame t={t}>
      {desk ? <div className="desk-deck" ref={deckBox}>{deskBody}</div> : body}

      {/* The More sheet: what the shelf's card used to carry. */}
      <Sheet open={confirmingMine} onClose={() => setConfirmingMine(false)}
        title={t.libraryMakeMine} sub={deck?.name ?? t.deckFallbackTitle} icon={ImportIcon} line="var(--line-decks)" initialFocus=".btn-secondary">
        <span className="sheet__q">{t.libraryMakeMineConfirm}</span>
        <button type="button" className="btn-primary" disabled={busy} onClick={makeItMine}>
          {t.libraryMakeMine}
        </button>
        <button type="button" className="btn-secondary" onClick={() => setConfirmingMine(false)}>
          {t.cancel}
        </button>
      </Sheet>

      <Sheet open={confirmingUnfollow} onClose={() => { setConfirmingUnfollow(false); setBlockFailed(null) }}
        title={withdrawn ? t.libraryRemove : t.libraryUnfollow} sub={deck?.name ?? t.deckFallbackTitle}
        icon={FollowIcon} line="var(--line-decks)" initialFocus=".btn-secondary">
        <span className="sheet__q">
          {withdrawn ? t.libraryRemoveConfirm : t.libraryUnfollowConfirm}
        </span>
        {blockFailed && <span className="sheet__q sheet__q--danger" role="alert">{t[blockFailed]}</span>}
        <button type="button" className="btn-primary btn-primary--danger" disabled={busy}
          onClick={unfollow}>
          {withdrawn ? t.libraryRemove : t.libraryUnfollow}
        </button>
        {!withdrawn && deck?.author && (
          <button type="button" className="btn-secondary btn-secondary--danger" disabled={busy}
            onClick={unfollowAndBlock}>
            {t.libraryUnfollowBlock(deck.author)}
          </button>
        )}
        <button type="button" className="btn-secondary" onClick={() => { setConfirmingUnfollow(false); setBlockFailed(null) }}>
          {t.cancel}
        </button>
      </Sheet>

      <Sheet open={moreOpen && !desk} onClose={closeMore} title={deck?.name ?? t.deckFallbackTitle} icon={BooksIcon} line="var(--line-decks)">
        {moreRows(true)}
        {confirmingDeck && (
          <>
            <span className="sheet__q">
              {deck?.followers > 0
                ? t.libraryDeleteFollowed(deck.followers)
                : t.deleteDeckConfirm}
            </span>
            <button type="button" className="btn-primary btn-primary--danger" disabled={deleting} onClick={deleteDeck}>
              <TrashIcon size={14} /> {t.delete}
            </button>
            <button type="button" className="btn-secondary" onClick={() => setConfirmingDeck(false)}>{t.cancel}</button>
          </>
        )}
      </Sheet>

      {/* On the desk More is a column (above), so the deck's own
          deletion asks in a dialog of its own, as the three other
          irreversibles here do (plan 120). */}
      <Sheet open={desk && confirmingDeck} onClose={() => setConfirmingDeck(false)}
        title={t.deleteDeck} sub={deck?.name ?? t.deckFallbackTitle} icon={TrashIcon} line="var(--line-decks)" initialFocus=".btn-secondary">
        <span className="sheet__q">
          {deck?.followers > 0
            ? t.libraryDeleteFollowed(deck.followers)
            : t.deleteDeckConfirm}
        </span>
        <button type="button" className="btn-primary btn-primary--danger" disabled={deleting} onClick={deleteDeck}>
          <TrashIcon size={14} /> {t.delete}
        </button>
        <button type="button" className="btn-secondary" onClick={() => setConfirmingDeck(false)}>{t.cancel}</button>
      </Sheet>

      {/* The selection's deletion, asked in the same sheet — the count
          stands where one card puts its own front, because that is
          what is about to go. It was a question squeezed into the
          toolbar between two chips, which is the one deletion of the
          three the app asked a different way. */}
      <Sheet
        open={confirmingDelete}
        onClose={() => setConfirmingDelete(false)}
        title={t.delete}
        sub={t.cardsCount(selected.size)}
        icon={TrashIcon}
        line="var(--line-decks)"
        initialFocus=".btn-secondary"
      >
        <span className="sheet__q">{t.deleteCardsConfirm}</span>
        <button type="button" className="btn-primary btn-primary--danger" onClick={deleteSelected}>
          <TrashIcon size={14} /> {t.delete}
        </button>
        <button type="button" className="btn-secondary" onClick={() => setConfirmingDelete(false)}>{t.cancel}</button>
      </Sheet>

      {/* The open card's deletion, from its editor: its front stands
          where the selection puts its count. */}
      <Sheet
        open={confirmingCard && Boolean(editedCard)}
        onClose={() => setConfirmingCard(false)}
        title={t.delete}
        sub={editedCard?.front ?? ''}
        icon={TrashIcon}
        line="var(--line-decks)"
        initialFocus=".btn-secondary"
      >
        <span className="sheet__q">{t.deleteCardConfirm}</span>
        <button type="button" className="btn-primary btn-primary--danger" onClick={deleteEdited}>
          <TrashIcon size={14} /> {t.delete}
        </button>
        <button type="button" className="btn-secondary" onClick={() => setConfirmingCard(false)}>{t.cancel}</button>
      </Sheet>

      {showImport && (
        <ImportCardsMenu structure={structure} onImport={handleImport}
                         onMatch={deck?.type && deck.type !== 'standard' ? matchRows : undefined}
                         onClose={closeImport} />
      )}

      {showBrowse && !desk && (
        <BrowseCardsMenu
          deckId={deck_id}
          deckType={deck?.type}
          session={session}
          onAdded={fetchCards}
          onClose={closeBrowse}
        />
      )}
    </Frame>
  )
}
function ScreenFrame({ t, children }) {
  return (
    <main id="main-content" className="learn" style={{ '--line-color': 'var(--line-decks)' }}>
      <Bar
        code="KZ"
        color="var(--line-decks)"
        title={t.decks}
        aside={<Leave to={'/learn/decks'}>{t.leaveDecks}</Leave>}
      />
      {children}
    </main>
  )
}

function PaneFrame({ children }) {
  return <>{children}</>
}
