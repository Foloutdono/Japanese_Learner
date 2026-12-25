import { useState, useCallback, useRef, useEffect, useMemo } from 'react'
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { useLang } from '../LangContext'
import { useDesk } from '../hooks/useDesk'
import { Bar, Leave } from '../components/chrome/Bar'
import { DeskSide } from '../components/chrome/DeskSide'
import { dialogOpen } from '../lib/dialogOpen'
import { Seg } from '../components/chrome/Console'
import { Sheet } from '../components/chrome/Sheet'
import { stationFor } from '../config/stations'
import { WordsFold, WordsList, WordsStrip, WordTiles } from '../components/analysis/WordsList'
import { wordRowsOf, wordTileRows, isFreshWord } from '../components/analysis/rows'
import { useAsk } from '../hooks/useAsk'
import { askContext } from '../domain/ask'
import { MineButton } from '../components/analysis/MineButton'
import { SongDeckSheet } from '../components/analysis/SongDeckSheet'
import { KeepSheet } from '../components/analysis/KeepSheet'
import { DisplaySheet } from '../components/analysis/DisplaySheet'
import { FURIGANA, readDisplay, saveDisplay } from '../components/analysis/displayPrefs'
import { SubtitleLine } from '../components/analysis/SubtitleLine'
import { Lyrics } from '../components/analysis/Lyrics'
import { PlayerBar, PlayerTrack, SongNow } from '../components/analysis/PlayerBar'
import { createPlayhead } from '../components/analysis/playhead'
import { passageTiming } from '../components/analysis/wordTimes'
import { ExplainPanel, ExplainSheet } from '../components/analysis/ExplainPanel'
import { GrammarPoints } from '../components/analysis/GrammarPoints'
import { numberedPointsOf } from '../components/analysis/grammarSpans'
import { useLight } from '../components/analysis/useLight'
import { useLineFit } from '../components/analysis/useLineFit'
import { useStageClaim } from '../stores/stage'
import { Dots } from '../components/ui/Loading'
import { DictionaryLookupSheet, DictionaryLookupBody } from '../components/dictionary/DictionaryDetail'
import { grammarLookup, lineLookup, lookupKey, tokenLookup } from '../components/analysis/lookup'
import { prefetchLookup } from '../lib/dictionaryLookup'
import { useMining } from '../components/analysis/useMining'
import { useFavorites } from '../hooks/useFavorites'
import { useAnalyzerSession } from '../components/analysis/useAnalyzerSession'
import { useLineTranslations } from '../components/analysis/useLineTranslations'
import { IntakeText } from '../components/analysis/IntakeText'
import { IntakePhoto } from '../components/analysis/IntakePhoto'
import { IntakeVideo } from '../components/analysis/IntakeVideo'
import { IntakeSong } from '../components/analysis/IntakeSong'
import { GrabTutorial, GrabTutorialDock } from '../components/analysis/GrabTutorial'
import { useBookmarkletCopy, watchUrlFor } from '../components/analysis/useBookmarkletCopy'
import { useLabelsFit } from '../hooks/useLabelsFit'
import { PassageLine } from '../components/analysis/PassageLine'
import { Notices } from '../components/analysis/Notices'
import { PassageShelf } from '../components/analysis/PassageShelf'
import { VideoLibrary } from '../components/analysis/VideoLibrary'
import { EntryLine } from '../components/analysis/EntryLine'
import { sourceFor, SOURCES, DEFAULT_SOURCE } from '../components/analysis/sources'
import { parseVideoId } from '../lib/youtube'
import { apiJson } from '../lib/api'
import { VideoPlayer } from '../components/video/VideoPlayer'
import { AudioPlayer } from '../components/video/AudioPlayer'
import { keepSong, songFile } from '../lib/songStore'
import { isSongFile, SONG_ACCEPT, songName } from '../lib/songAudio'
import { decodeGrabHash, transcriptXmlToVtt } from '../lib/captionGrab'
import { heldTooSoon } from '../lib/keyRepeat'
import { ChevronIcon, PlusIcon, CheckIcon, OpenBookIcon, TextLinesIcon, CameraIcon, VideoIcon, SearchIcon, SongIcon, SubtitleFileIcon, SlidersIcon, SlotsIcon, BooksIcon } from '../components/ui/Icons'
import { readVideoSound, saveVideoSound, DEFAULT_VIDEO_SOUND } from '../lib/videoVolume'

const KAISEKI = 'var(--line-kaiseki)'
// The three platforms' glyphs, the dictionary door's (plan 136).
const SOURCE_GLYPHS = { text: TextLinesIcon, photo: CameraIcon, video: VideoIcon, song: SongIcon }
// A link pasted where Japanese goes (plan 136): the whole field is one
// YouTube URL. The video intake takes it, since a link is not text to
// analyse.
function videoLinkIn(text) {
  const s = text.trim()
  return /^https?:\/\/\S+$/.test(s) && parseVideoId(s) ? s : null
}
// A subtitle file, by its name or its type: what a drop on the desk's
// page hands the video intake rather than the photo one. Anything else
// dropped is refused quietly (the browser would open it over the page).
const SUBTITLE_FILE = /\.(srt|vtt|ass|ssa)$/i
// 足す (plan 317b, the owner's pick E3): a phone's ways in, the rows of
// the entry line's ＋ -- each opens its platform's sheet, the subtitle
// file its picker -- named with what each takes.
const WAYS = [
  { key: 'photo', glyph: CameraIcon, title: 'sourcePhoto', hint: 'sourcePhotoHint' },
  { key: 'video', glyph: VideoIcon, title: 'sourceVideo', hint: 'sourceVideoHint' },
  { key: 'song', glyph: SongIcon, title: 'sourceSong', hint: 'sourceSongHint' },
  { key: 'subtitles', glyph: SubtitleFileIcon, title: 'entrySubtitles', hint: 'subtitleAccepted' },
]
// What the ways' subtitle file takes: the video intake's own list.
const SUBTITLE_ACCEPT = '.srt,.vtt,.ass,.ssa,.lrc,.txt,text/vtt,text/plain,text/*,application/octet-stream'
// The grab has been used on this browser (plan 136) -- a bookmark lives
// in a browser, so the browser is what remembers it. The history says
// so too, by the name the arrival gives its file (see the grab arrival).
const GRAB_USED_KEY = 'tsuji.grabUsed'
function readGrabUsed() {
  try { return window.localStorage.getItem(GRAB_USED_KEY) === '1' } catch { return false }
}
function rememberGrabUsed() {
  try { window.localStorage.setItem(GRAB_USED_KEY, '1') } catch { /* private mode: the history still says so */ }
}
const grabbedSession = h => h.kind === 'session' && Boolean(h.videoId) && h.label === `${h.videoId}.ja.vtt`
// 速度 (plan 134): the desk bar's speed, one press through the three.
const RATES = [1, 0.75, 0.5]
// A poll that jumps further than this was a seek, not playback: the
// loop and the stop at each sentence's end act on playback only, so a
// click far down the track is never dragged back or paused under the
// learner.
const PLAYBACK_STEP = 1.5
// The stop at each sentence's end (plan 134) is timed, not polled: the
// player reports its clock four times a second, and a stop made on the
// poll that finds the end already crossed let up to a quarter second of
// the NEXT sentence play -- and 追従 moved the line on to it, so the
// replay and the words were the next sentence's, not the one just
// heard. Within this much of the end (wall-clock seconds, more than one
// poll) a timer is set for the end itself...
const HOLD_LOOKAHEAD = 0.4
// ...which fires this early, the player's own pause taking a beat...
const HOLD_LEAD_MS = 80
// ...and a clock found past the end is set back this far inside it, so
// the sentence held is the one the subtitle, the words and Rejouer show.
const HOLD_INSET = 0.05
// The furigana dial's three settings (displayPrefs.FURIGANA), in the
// order the desk's one quiet button walks them.
const FURIGANA_LABEL = { all: 'furiganaAll', unknown: 'furiganaUnknown', none: 'furiganaNone' }

// ── 解析駅 — one station, three platforms ─────────────────
// The merge of PhraseAnalyzerScreen and VideoScreen (plan 027). They
// did one job through two screens: take Japanese from the world, split
// it into Sentences, take each apart. They already shared
// SentenceBreakdown, the word sheet, useMining and the deep tier, and
// duplicated the rest verbatim -- including the comment explaining why
// the sheet's close handler is a useCallback.
//
// CONTEXT.md's own definition says this is one screen: "Passage --
// what the user submits for analysis, as one act: typed text, a photo,
// a video window". One noun, three sources, one `source` field.
//
// The result is one drawing for all three sources (plan 028): the
// Passage as a 路線図, every Sentence a stop, one of them open. The
// three intakes are 改札口 (plan 029) -- the writing slip, the photo
// bench and the subtitle dock -- and exactly one of them is ever
// mounted: the platform the segmented control over the page selects.
export default function AnalyzerScreen({ session }) {
  const { t, lang } = useLang()
  const mining = useMining(session)
  // The dictionary's shelf (plan 093), so the entry a word or a point
  // opens here can be kept as it can in the dictionary: its ＋ offers
  // the favourites beside the deck.
  const favorites = useFavorites(session)
  const analyzer = useAnalyzerSession(session)
  const playerRef = useRef(null)

  // 'text' | 'photo' | 'video' -- which platform the learner is standing
  // on. The text platform from the first paint (plan 073): the canvas puts
  // the three intakes on one segmented control over the page, so there
  // is no gate to board through any more — switching is a mode switch
  // (see boardPlatform), and the Passage a platform built stays behind
  // it while you are on it.
  //
  // ?intake= is the door's deep link: the dictionary draws the three
  // platforms on the analyzer's row (screens/DictionaryScreen.jsx), and
  // a tap on the camera there means "open standing on 写真", not "open
  // on 文字 with the camera one tap further in". Read once, as the
  // initial platform — the segmented control owns the mode from then
  // on, and a key that is not one of the three is simply ignored.
  // ── Can this deployment fetch a link at all? ─────────────
  // Asked, never assumed. The fetch removed in docs/adr/0003 spent a
  // release cycle looking like the primary route while never working
  // in production ("every link i try doesnt work"), and it is a paid
  // proxy that decides -- so the server is the only thing that knows.
  //
  // False until proven otherwise, including when the probe itself
  // fails: the two ingests that always work are already on screen, so
  // the cost of guessing wrong in this direction is a hidden button
  // rather than a broken promise.
  const [linkFetch, setLinkFetch] = useState(false)
  useEffect(() => {
    let cancelled = false
    apiJson('/api/video/capabilities', session)
      .then(caps => { if (!cancelled) setLinkFetch(Boolean(caps?.linkFetch)) })
      .catch(() => {})
    return () => { cancelled = true }
  }, [session])

  const [sp] = useSearchParams()
  const [source, setSource] = useState(() => (sourceFor(sp.get('intake')) ? sp.get('intake') : DEFAULT_SOURCE))
  // The last platform actually boarded — what boardPlatform compares
  // against to tell a mode SWITCH (clear the workbench) from a
  // same-mode press (keep it).
  const lastBoardedRef = useRef(source)

  // The draft text, shared by the 文字 and 写真 platforms on purpose --
  // they were one field on one screen before the merge, and OCR output
  // the learner wants to edit by hand should survive a switch to 文字.
  // A sentence handed over by the dictionary (plan 115: a search that
  // found no entry, on the desk, offers to analyse what was typed) is
  // the draft the screen opens on, analysed once on arrival below.
  const location = useLocation()
  const navigate = useNavigate()
  const [draft, setDraft] = useState(() => location.state?.draft ?? '')
  // Whether the current draft came from OCR rather than being typed --
  // sent as the Passage's `source` on analyze (plan 016's Sentence bank
  // provenance). Reset on any direct edit, since a full retype is no
  // longer "from a photo"; a correction made through ImageInput's own
  // flow is still the same image's text and keeps it.
  const [fromImage, setFromImage] = useState(false)

  // The optional video link. Held HERE, not in the video intake, so the
  // player can read it live: a learner who uploads a file and pastes the
  // link afterwards used to get no player at all, because the session
  // had already been created without a video_id and nothing re-read it.
  const [videoUrl, setVideoUrl] = useState('')

  // 机 (plan 120): the grab's walkthrough, open in the intake's column
  // on the desk rather than over the intake, and the copy state its
  // button shares with the panel's (both are on screen at once there).
  // A phone leaves both to IntakeVideo, whose dialog it is.
  const grab = useBookmarkletCopy(t)
  const [tutorial, setTutorial] = useState(false)
  const closeTutorial = useCallback(() => setTutorial(false), [])

  // Once a Passage is ready the intake folds away, giving the breakdown
  // the screen. Reopened on demand; reset whenever a new Passage lands.
  const [intakeOpen, setIntakeOpen] = useState(true)

  // Which Token of the focused Sentence the stepper is showing. Reset on
  // every change of Sentence, or you land on token 7 of a 3-token line.
  const [tokenIndex, setTokenIndex] = useState(0)

  // 追従 — whether the line follows the video's clock. On by default,
  // because watching along is the point. Off the moment the learner
  // picks a stop by hand while the video is running: they have said
  // where they want to be, and being dragged back to the playhead
  // mid-sentence is the defect this closes.
  const [followPlayback, setFollowPlayback] = useState(true)

  // The transport bar's readouts. `playing` is the iframe's own truth
  // (VideoPlayer's onPlayingChange), never a boolean kept beside it;
  // `duration` is the video's length, which the bar runs to.
  const [playing, setPlaying] = useState(false)
  const [duration, setDuration] = useState(0)
  // 音量 — the player's sound. Read from storage on the first render
  // rather than defaulted and corrected, so a learner who turned a
  // loud track down never meets the next one at full (lib/videoVolume).
  const [sound, setSound] = useState(readVideoSound)
  // The player's clock (components/analysis/playhead): the poll the
  // follow logic rides, readable from closures that must not go stale
  // (the Space handler, the bar's play), and, carried between polls, the
  // clock the subtitle's words are lit on (字幕の流れ). Not state: the
  // bar and the subtitle subscribe to it, so the 4Hz poll renders them
  // and not this screen.
  const [playhead] = useState(() => createPlayhead({ read: () => playerRef.current?.currentTime?.() }))

  // ── The working rail (the mockup's 司令室 half) ──────────
  // Which stops the route map shows. 'all' | 'kept' | 'i1' | 'new',
  // plus a free-text search within the Passage. Client-side only: the
  // Passage is already in hand, and a fifty-stop subtitle track is
  // exactly the input these exist for.
  const [stopFilter, setStopFilter] = useState('all')
  const [stopQuery, setStopQuery] = useState('')
  // ...and whether there is a column to put it in. The rail is a
  // DESKTOP instrument (2026-09-11): below the split it used to stack
  // above the stage as a 170px window -- three stops of a Passage the
  // stepper already walks, a search field, four filter chips and a
  // bulk pin, all in the room a phone needed for the sentence itself.
  // Not hidden in CSS: a control the learner cannot see should not be
  // in the document, and PassageLine's scroll effect should not run
  // for a rail nobody can read. The split is the desk's (hooks/useDesk,
  // plan 113): the width index.css draws the two-column layout at, and
  // the width the app's second chrome starts at — one line, not three.
  const wide = useDesk()
  // 帳 (plan 136): under the desk the page is the passages and the way in
  // is one line over them; the video and photo intakes open as sheets
  // over it, and the grab's walkthrough as a dialog from the video one.
  // The dictionary's door (?intake=) opens the sheet it names.
  const [sheet, setSheet] = useState(() => (!wide && source !== 'text' ? source : null))
  // On the desk a file dropped anywhere on the page is taken (plan 136):
  // subtitles by the video intake, a picture by the photo one.
  const [dragging, setDragging] = useState(false)
  const [incomingImage, setIncomingImage] = useState(null)
  const [incomingSong, setIncomingSong] = useState(null)
  // The video intake's own drop: it holds the window a file is cut to.
  const videoDropRef = useRef(null)
  const [grabFlag, setGrabFlag] = useState(readGrabUsed)
  // ふりがな -- which readings the phrase line shows. 'unknown' is the
  // default on purpose: readings exactly where the SRS says the
  // learner still needs them, bare everywhere they've earned it.
  // Since plan 263 one of the phone's three helps (the Affichage sheet:
  // the readings, the rōmaji, the translation), remembered by this
  // browser; the desk's dial walks the same setting.
  // A change is merged into the latest settings, not the ones a sheet
  // was drawn with: two taps in one frame each keep theirs.
  const [display, setDisplay] = useState(readDisplay)
  const changeDisplay = useCallback(patch => setDisplay(prev => ({ ...prev, ...patch })), [])
  useEffect(() => { saveDisplay(display) }, [display])
  const furigana = display.furigana
  const setFurigana = walk => setDisplay(prev => ({ ...prev, furigana: walk(prev.furigana) }))
  const [displayOpen, setDisplayOpen] = useState(false)
  const closeDisplay = useCallback(() => setDisplayOpen(false), [])

  // ONE sheet over the stage (plan 096), whatever was pressed: a word
  // or a kanji opens its dictionary entry, a chip or a rule opens the
  // point's lesson -- the same plate, on the same ‹ stack. It used to
  // be two, a WordDetail for the word and this one for the rule, and
  // the word's was the poorer of the pair: the deck row's three fields
  // and the SRS record, where the dictionary carries the readings, the
  // examples, the kanji the word is built from and the ★ as well.
  // Stable so the sheet's useDialog doesn't re-run its focus-on-open
  // effect (and steal focus) on every render of this screen while it
  // is open -- see plans/README.md's plan-004 note for the bug class
  // this avoids.
  const [lookup, setLookup] = useState(null)
  const closeLookup = useCallback(() => setLookup(null), [])
  // 机 (plan 134): on the desk the result is three columns and the
  // right one is a panel with three faces since plan 242 (the owner's
  // pick C of the canvas "Tsuji analyser — the desk and Explain"), its
  // segment the way between them: the card in focus -- its entry in the
  // runs' band (plan 126), following the token the learner walks to, or
  // the door they pressed (`lookup`) -- the line's grammar, and the
  // sentence's construction, which Explain buys. `side` is the face
  // shown: 'card', 'grammar' or 'explain'. A typed Passage keeps its
  // grammar in its left column (plan 161), so its panel has two.
  const [side, setSide] = useState('card')
  // The desk's player bar and the panel's segment, each told when the
  // column it stands in is too narrow for it on one row (plan 242): the
  // desk's stylesheet answers one width only, so the boxes are measured.
  const [slabRef, barTight] = useLabelsFit('.anl-pbar')
  const [panelRef, facesTight] = useLabelsFit('.anl-faces')
  // The phone's explanation opens in a sheet (plan 134).
  const [explainOpen, setExplainOpen] = useState(false)
  // 問 after the explanation (plan 220): the runs' asking, a thread per
  // sentence, opened once the sentence has been explained.
  const asking = useAsk(session, 'analyser')
  const closeExplain = useCallback(() => setExplainOpen(false), [])
  // 歌 (plan 215): the song sheet, open over the result with the name it
  // proposes -- a video's title, read off the player as it opens.
  const [song, setSong] = useState(null)
  const closeSong = useCallback(() => setSong(null), [])
  // 保存 on a phone (plan 263): the keep sheet, the line in hand and the
  // deck it goes in, with the name the song's deck takes.
  const [keeping, setKeeping] = useState(null)
  const closeKeeping = useCallback(() => setKeeping(null), [])
  // The phone's dock opens the line's grammar or its words as a sheet
  // (plan 219).
  const [dock, setDock] = useState(null)
  const closeDock = useCallback(() => setDock(null), [])
  // The text desk's words, folded to one line under the sumi, open as a
  // list in a sheet (plan 235, the owner's pick C).
  const [wordsOpen, setWordsOpen] = useState(false)
  const closeWords = useCallback(() => setWordsOpen(false), [])
  // Every route into a new Passage starts the focus over: the first
  // word, its own entry, the card rather than an explanation.
  const clearFocus = useCallback(() => { setLookup(null); setSide('card'); setTokenIndex(0); setExplainOpen(false); setWordsOpen(false) }, [])
  // The desk's transport (plan 134, components/analysis/PlayerBar): the
  // focused sentence on a loop, a stop at each sentence's end, the
  // speed, and the video folded away. Folded, on either width, the room
  // the picture leaves holds the Passage as lyrics (plan 316,
  // components/analysis/Lyrics): the desk's fold on its bar, the phone's
  // pull under the picture.
  const [loop, setLoop] = useState(false)
  const [pauseEach, setPauseEach] = useState(false)
  const [rate, setRate] = useState(1)
  const [videoFolded, setVideoFolded] = useState(false)
  // 歌 (plan 317): the song a song's Passage plays, as {sessionId, url}
  // -- the object URL of the learner's own file, kept on this device by
  // the session it made (lib/songStore.js), or url null where this
  // device does not have it -- and the input that picks it again.
  const [songMedia, setSongMedia] = useState(null)
  const refileRef = useRef(null)
  // The subtitle file of a phone's ways in (plan 317b).
  const subtitleRef = useRef(null)
  // The previous poll, which tells playback (a small step) from a seek.
  const lastPollRef = useRef(0)
  // The sentence the stop at each sentence's end is holding at (its
  // index), so Play goes on past it rather than stopping there again;
  // and the timer set for the end of the one playing.
  const heldRef = useRef(null)
  const holdTimerRef = useRef(null)
  const clearHoldTimer = useCallback(() => {
    clearTimeout(holdTimerRef.current)
    holdTimerRef.current = null
  }, [])
  useEffect(() => clearHoldTimer, [clearHoldTimer])
  // The clock's two inputs besides the poll. Play and pause reach the
  // playhead before the render that tells the subtitle, which reads it
  // in its layout effect. A stall to load more (VideoPlayer) is playing
  // to the bar -- Pause still pauses it -- but its clock stands: the
  // playhead does not carry it, and no stop at a sentence's end is owed
  // until it moves again (the poll sets that timer again then).
  const changePlaying = useCallback((value, moving = value) => {
    playhead.setPlaying(moving)
    if (!moving) clearHoldTimer()
    setPlaying(value)
  }, [playhead, clearHoldTimer])
  // Every seek the screen asks for goes through here: the clock stands
  // on it at once (components/analysis/playhead), rather than on where
  // the video was until a player still loading says it has moved.
  const seek = useCallback(seconds => {
    if (playerRef.current?.seekTo(seconds) !== false) playhead.seek(seconds)
  }, [playhead])
  useEffect(() => { playhead.setRate(rate) }, [playhead, rate])
  // Paused by hand, or the stop turned off: no stop is owed.
  useEffect(() => { if (!playing) clearHoldTimer() }, [playing, clearHoldTimer])
  useEffect(() => {
    if (pauseEach) return
    clearHoldTimer()
    heldRef.current = null
  }, [pauseEach, clearHoldTimer])

  // Focus lands here when a Passage arrives. It has to be a real focus
  // move, not just a scroll: the Analyze button lives INSIDE the panel
  // that folds away, so hiding it blurs the document to <body> and a
  // keyboard user's next Tab restarts from the top of the page.
  const resultsRef = useRef(null)
  // Raised when a Passage arrives, spent by the effect that focuses the
  // result. See there for why it is a flag and not a frame.
  const wantsResultFocus = useRef(false)

  const { passage, sentences, status, error, focusIndex, explaining, explainError } = analyzer
  // Which Passage this is, by what it says rather than by the object
  // holding it: an explanation arriving is MERGED into the Passage (a
  // new object, the same sentences), and the effects below that start a
  // new Passage over -- the first word, the card, the filters, 追従 and
  // the focus on the result -- used to run again on it, putting the
  // word in focus back to the first and the focus off the Explain
  // button that had just been pressed (plan 134).
  const passageKey = passage ? [passage.videoId ?? '', ...sentences.map(s => s.text)].join('\n') : null
  // Where a grammar point sits, lit across the desk's three columns (the
  // subtitle line, the numbered points, the words list and the card).
  const light = useLight(analyzer.focused)
  // 訳 (plan 235): what the player says the video is, where it knows --
  // told to a line's translation and to its explanation -- and the
  // Passage's translations, asked a block of lines at a time where the
  // Passage is kept: a video's session, a typed Passage's history row.
  const aboutVideo = useCallback(() => ({
    title: (playerRef.current?.title?.() ?? '').slice(0, 200),
    channel: (playerRef.current?.channel?.() ?? '').slice(0, 120),
  }), [])
  const translationsPath = passage?.sessionId != null
    ? `/api/video/session/${passage.sessionId}/translations`
    : passage?.historyId != null ? `/api/phrase/history/${passage.historyId}/translations` : null
  const lineTranslations = useLineTranslations({
    session,
    path: translationsPath,
    count: sentences.length,
    focusIndex,
    lang,
    about: aboutVideo,
  })
  const busy = status === 'working'
  const ready = status === 'ready' && Boolean(analyzer.focused)
  // The page is the intake until a Passage is ready, and the result
  // once one is: the canvas's AnalyzerResult, with ‹ Analyzer as the
  // way back to the intake (the Passage survives the trip — the Resume
  // row brings it back). Declared up here because the arrival effect
  // below depends on it, not only the markup at the foot of the file.
  const showResult = ready && !intakeOpen

  // The player needs an id, not a session: prefer the link the learner
  // has typed right now, fall back to whatever the session was created
  // with. This is what makes a link pasted AFTER an upload work.
  const playerVideoId = parseVideoId(videoUrl) ?? passage?.videoId ?? null
  // 歌 (plan 317): a song's Passage, its lines timed on a song heard
  // from the learner's own file. `media` is a Passage with a clock -- a
  // video's or a song's -- and `playable` one with a player to hear it
  // on: a song reopened on a device that does not keep its file has the
  // clock and no player until the file is picked again.
  const isSong = !playerVideoId && passage?.source === 'song'
  const songSessionId = isSong ? passage.sessionId : null
  const songUrl = songMedia && songMedia.sessionId === songSessionId ? songMedia.url : null
  const songLooked = songMedia != null && songMedia.sessionId === songSessionId
  const media = Boolean(playerVideoId) || isSong
  const playable = Boolean(playerVideoId) || Boolean(songUrl)
  // 歌詞 (plan 316): a video's picture folded away, its room the Passage
  // as lyrics, on either width (components/analysis/Lyrics); a song has
  // no picture, and is lyrics from the start. While they are up, a line
  // walked to -- pressed, skipped to, stepped to with ↑/↓ -- is the song
  // from there, and the lyrics go on following it.
  const lyrics = isSong || (Boolean(playerVideoId) && videoFolded)
  // The song's file looked for on this device once its Passage is open
  // (lib/songStore.js); a song just added is already in hand.
  useEffect(() => {
    if (songSessionId == null || songLooked) return undefined
    let live = true
    songFile(songSessionId).then(file => {
      if (live) setSongMedia({ sessionId: songSessionId, url: file ? URL.createObjectURL(file) : null })
    })
    return () => { live = false }
  }, [songSessionId, songLooked])
  // A song's object URL is let go of when another takes its place.
  useEffect(() => () => { if (songMedia?.url) URL.revokeObjectURL(songMedia.url) }, [songMedia])
  // 字幕の流れ: what the whole track says about when its words are said
  // (its pace, how early its subtitles come up), for the lines it did
  // not time word by word. Read once a Passage, not once a line.
  const timing = useMemo(() => passageTiming(sentences), [sentences])
  // The platform standing on. Everything about it -- its name, its
  // panel's opening line, whether 運行履歴 applies -- comes from the one
  // registry, so a fourth source is one entry there rather than five
  // edits spread across two files. See components/analysis/sources.js.
  const platform = sourceFor(source)

  const station = stationFor('/dictionary/analyzer')

  // ── 字幕取り arrival ──
  // The bookmarklet (lib/captionGrab.js) leaves the YouTube page for
  // /analyzer#grab=… with the transcript XML riding the hash — the
  // one channel that crosses origins with no server and no CORS in
  // the way. Arriving with a readable grab IS a complete video
  // intake: board 動画, convert to VTT, and feed the EXISTING file
  // ingest, so nothing downstream of Cue knows the difference. The
  // hash is consumed first so a reload cannot re-submit, and an
  // unreadable one is silently none of our business (a stray anchor
  // must not hijack the screen).
  useEffect(() => {
    let cancelled = false
    decodeGrabHash(window.location.hash).then(grab => {
      if (!grab || cancelled) return
      window.history.replaceState(null, '', window.location.pathname + window.location.search)
      // The lines studied are the hand-written track's where there is
      // one; the recognised track then goes up beside it only as the
      // clock its words are read out on. Alone, the recognised track is
      // both, its words already timed.
      let vtt
      let timing = null
      try {
        vtt = transcriptXmlToVtt(grab.manual ?? grab.asr)
      } catch {
        analyzer.fail(t.grabEmpty)
        return
      }
      if (grab.manual && grab.asr) {
        try { timing = transcriptXmlToVtt(grab.asr) } catch { /* the words go estimated */ }
      }
      // The video's own translation, where its makers wrote one (plan
      // 238): what is printed under the lines, never the lines.
      const translations = {}
      for (const [lang, xml] of Object.entries(grab.translations ?? {})) {
        try {
          translations[lang] = new File([transcriptXmlToVtt(xml)], `${grab.videoId}.${lang}.vtt`, { type: 'text/vtt' })
        } catch { /* the model translates its lines instead */ }
      }
      const url = `https://youtu.be/${grab.videoId}`
      rememberGrabUsed()
      setGrabFlag(true)
      boardPlatform('video')
      setVideoUrl(url)
      clearFocus()
      analyzer.startVideoFromFile(
        new File([vtt], `${grab.videoId}.ja.vtt`, { type: 'text/vtt' }),
        { url, timing: timing && new File([timing], `${grab.videoId}.ja-asr.vtt`, { type: 'text/vtt' }), translations },
      )
    })
    return () => { cancelled = true }
    // Mount-only by design: the hash is read once and consumed.
    // boardPlatform/analyzer are stable enough for a one-shot effect,
    // and re-running on their change would re-read a hash already gone.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // The dictionary's handoff, spent once: the draft is already in the
  // field (its initial state above); this analyses it, and drops the
  // route state so a reload or a Back does not analyse it again.
  const handedOver = useRef(false)
  useEffect(() => {
    const text = location.state?.draft
    if (handedOver.current || !text) return
    handedOver.current = true
    analyzer.analyzeText(text, { source: 'typed' })
    navigate({ pathname: location.pathname, search: location.search }, { replace: true, state: null })
    // Mount-only, like the grab arrival above.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- id-keyed reset: a new Sentence starts at its first Token, or you land on token 7 of a 3-token line.
    setTokenIndex(0)
    // An explanation belongs to its sentence: another sentence opens on
    // its card (plan 134). The grammar face stays, the new line's points
    // in it (plan 242).
    setSide(v => (v === 'grammar' ? v : 'card'))
  }, [focusIndex, passageKey])

  // 机: the right column follows the word in focus, and each word's
  // entry was a round trip of its own, fetched only once it was shown.
  // The focused sentence's words, and the next one's, are asked for as
  // the sentence comes into focus, so walking them draws each entry at
  // once (lib/dictionaryLookup).
  useEffect(() => {
    if (!wide) return
    for (const sentence of [sentences[focusIndex], sentences[focusIndex + 1]]) {
      for (const tok of sentence?.tokens ?? sentence?.words ?? []) {
        const target = tokenLookup(tok)
        // (a part the breakdown explains itself is in hand already)
        if (target && target.category !== 'part') prefetchLookup(session, { ...target, lang })
      }
    }
  }, [wide, sentences, focusIndex, session, lang])

  useEffect(() => {
    // A NEW Passage starts with the whole line visible. A filter or a
    // search kept from the last one would silently hide stops of a
    // Passage it was never about -- the same stale-state class as the
    // token index above, reset the same way.
    // eslint-disable-next-line react-hooks/set-state-in-effect -- id-keyed reset, keyed off the Passage's identity.
    setStopFilter('all')
    setStopQuery('')
  }, [passageKey])

  useEffect(() => {
    // A DIFFERENT video means a fresh player: the destroyed one can no
    // longer report its state, and a playhead held over from the last
    // clip would draw a full bar on a player that hasn't started.
    // eslint-disable-next-line react-hooks/set-state-in-effect -- id-keyed reset, keyed off the player's identity.
    setPlaying(false)
    setDuration(0)
    playhead.reset()
  }, [playerVideoId, songUrl, playhead])

  useEffect(() => {
    if (status !== 'ready') return
    // eslint-disable-next-line react-hooks/set-state-in-effect -- a Passage ARRIVING folds the intake away; keyed off a status transition, not off a render-time value.
    setIntakeOpen(false)
    // A NEW Passage follows the clock by default — watching along is
    // the point, and 追従 switched off by a hand-pick on the LAST
    // Passage is not a choice the learner made about this one.
    setFollowPlayback(true)
    wantsResultFocus.current = true
  }, [status, passageKey])

  // The arrival takes focus into the result, but not in the render that
  // decides it: folding the intake away is what MOUNTS the region, so
  // the node does not exist until the commit after the effect above.
  //
  // This waited a frame for it — and a frame is a promise the browser
  // does not keep. requestAnimationFrame is throttled to nothing in a
  // page that is not visible, so on a backgrounded tab the focus move
  // was simply dropped and a keyboard learner was left standing on the
  // 解析 button with the result unannounced beside them. (It is also
  // what made this screen's focus case fail about one full test run in
  // five, and it reproduces every time with rAF starved.) The arrival
  // raises a flag; this spends it on the render where the region is
  // actually in the DOM, which React gives us with no clock at all.
  useEffect(() => {
    if (!showResult || !wantsResultFocus.current) return
    wantsResultFocus.current = false
    // Never pull focus out of an open dialog. Step 2a removes the one
    // path that could leave one open across a new Passage, so this is
    // belt-and-braces -- but a focus move that fights a focus trap is
    // the kind of bug that is invisible until someone is navigating by
    // keyboard, and the guard costs one query.
    if (document.querySelector('[role="dialog"]')) return
    resultsRef.current?.focus()
  }, [showResult, passageKey])

  // ← / → step through the focused Sentence's Tokens, ↑ / ↓ walk the
  // Sentences themselves, Space drives the player — the map the kbd
  // strip under the stage prints. Ignored while typing, or the arrow
  // keys would fight the caret in the writing slip.
  const sentenceStepped = useRef(null)
  useEffect(() => {
    if (!ready) return undefined
    function onKey(e) {
      const handled = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', ' ']
      if (!handled.includes(e.key)) return
      // Not under a dialog -- the deck picker's ↑/↓ walked the Passage
      // behind it -- and not on a chord: Alt/⌘+← is the browser's Back
      // (plan 123).
      if (e.metaKey || e.ctrlKey || e.altKey || dialogOpen()) return
      const el = document.activeElement
      const tag = el?.tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA' || el?.isContentEditable) return
      // The route map owns its own arrows (roving tabindex) -- inside
      // it the arrow keys mean "move along the line", not this map; the
      // panel's segment walks its faces with them (plan 242).
      if (el?.closest?.('.anl-line, .anl-faces')) return
      // Space on a focused button is the button's own activation.
      if (e.key === ' ' && tag === 'BUTTON') return

      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        e.preventDefault()
        // On the desk the dock follows the token walked to: a door
        // pressed before stops being what it shows.
        if (wide) setLookup(null)
        const last = (analyzer.focused?.tokens?.length ?? 1) - 1
        setTokenIndex(i => e.key === 'ArrowRight'
          ? Math.min(last, i + 1)
          : Math.max(0, i - 1))
      } else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
        e.preventDefault()
        // A held arrow at lib/keyRepeat's pace (plan 211): each sentence
        // seeks the player and asks ahead for its words.
        if (heldTooSoon(e, sentenceStepped)) return
        // Through goToStop, not setFocusIndex: walking the line by
        // key is the same act as clicking a stop, so it breaks 追従
        // and seeks the player exactly the same way -- and in the
        // lyrics, as a skip does there, keeps 追従 (plan 316).
        const next = e.key === 'ArrowDown'
          ? Math.min(sentences.length - 1, focusIndex + 1)
          : Math.max(0, focusIndex - 1)
        if (next !== focusIndex) goToStop(next, { follow: lyrics })
      } else if (e.key === ' ' && playable) {
        e.preventDefault()
        // Through togglePassagePlayback, not a bare play(): Space is
        // the transport bar's key, and from before the Passage's
        // window both must seek to the window first.
        togglePassagePlayback()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
    // goToStop is a function declaration in this same scope: the
    // closure re-binds on every dep change below, which covers every
    // value it reads.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, analyzer.focused, focusIndex, sentences.length, playing, playable, wide, lyrics])

  // Esc gives the dock back: the route map for a longer Passage, the
  // stage's own token for a one-sentence one. Not from a field, not
  // under a dialog. The desk's only.
  useEffect(() => {
    if (!wide || !ready) return undefined
    function onKey(e) {
      if (e.key !== 'Escape' || dialogOpen()) return
      const tag = document.activeElement?.tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA') return
      // One step back per press (plan 134): the construction gives the
      // card back first; a door pressed gives back what it was opened
      // over -- the walked token's entry, or the grammar's list -- and
      // the grammar's list gives the card back.
      if (side === 'explain') setSide('card')
      else if (lookup) setLookup(null)
      else if (side === 'grammar') setSide('card')
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [wide, ready, side, lookup])

  function editDraft(text) {
    const link = videoLinkIn(text)
    if (link) { takeLink(link); return }
    setDraft(text)
    setFromImage(false)
  }

  // A YouTube link pasted where Japanese goes (plan 136): the video
  // intake, with the link in its field -- the desk's platform, a phone's
  // sheet.
  function takeLink(link) {
    setDraft('')
    setFromImage(false)
    if (wide) boardPlatform('video')
    else openSheet('video')
    setVideoUrl(link)
  }

  function analyzeDraft() {
    clearFocus()
    setSheet(null)
    // The phone's line is the text platform, its photo sheet the photo
    // one: what the busy line names.
    if (!wide) setSource(fromImage ? 'photo' : 'text')
    analyzer.analyzeText(draft, { source: fromImage ? 'image' : 'typed' })
  }

  // A phone's sheet stands on its platform without clearing anything: it
  // is a door opened over the passages, not a switch of the page.
  function openSheet(kind) {
    lastBoardedRef.current = kind
    setSource(kind)
    setSheet(kind)
  }
  const closeSheet = useCallback(() => setSheet(null), [])

  // The desk's page takes a dropped file (plan 136). A drop the photo
  // tiles already took is theirs.
  const grabUsed = grabFlag || analyzer.history.some(grabbedSession)
  const showTutorial = tutorial && source === 'video'
  function onPageDragOver(e) {
    if (![...(e.dataTransfer?.types ?? [])].includes('Files')) return
    e.preventDefault()
    setDragging(true)
  }
  function onPageDragLeave(e) {
    if (e.currentTarget.contains(e.relatedTarget)) return
    setDragging(false)
  }
  function onPageDrop(e) {
    setDragging(false)
    if (e.defaultPrevented) return
    const file = e.dataTransfer?.files?.[0]
    if (!file) return
    e.preventDefault()
    if (file.type.startsWith('image/')) {
      boardPlatform('photo')
      setIncomingImage(file)
    } else if (isSongFile(file)) {
      boardPlatform('song')
      setIncomingSong(file)
    } else if (SUBTITLE_FILE.test(file.name) || file.type === 'text/vtt') {
      if (source === 'video' && videoDropRef.current) videoDropRef.current(file)
      else {
        boardPlatform('video')
        startVideoFromFile(file, { url: '' })
      }
    }
  }

  // Every route into a new Passage closes the open sheet, not just
  // this one. The sheet was opened on a Token of the Passage that was
  // on screen at the time; once a NEW Passage arrives it is describing
  // content the learner has already replaced. analyzeDraft has always
  // done this; the two video ingests did not, which is the only path
  // by which a dialog could still be open when the arrival effect
  // below moves focus to the result -- stealing focus out of a live
  // dialog and silently defeating useDialog's Tab-wrap trap.
  function startVideoFromFile(file, opts) {
    if (!file) return
    clearFocus()
    setSheet(null)
    analyzer.startVideoFromFile(file, opts)
  }

  function startVideoFromLink(url, opts) {
    clearFocus()
    setSheet(null)
    analyzer.startVideoFromLink(url, opts)
  }

  // A video from the public library (plan 322): opened as a link's session
  // is, ready at once.
  function openFromLibrary(video) {
    clearFocus()
    setSheet(null)
    analyzer.openLibraryVideo(video.videoId)
  }

  // 歌 (plan 317): a song picked plays from the file in hand, the session
  // it opens named once the server has it; a song picked again for a
  // Passage this device did not keep is kept from now on.
  function startSong(file, opts) {
    if (!file) return
    clearFocus()
    setSheet(null)
    analyzer.startSongFromFile(file, opts).then(sessionId => {
      if (sessionId != null) setSongMedia({ sessionId, url: URL.createObjectURL(file) })
    })
  }
  function refileSong(file) {
    if (!file || songSessionId == null) return
    keepSong(songSessionId, file)
    setSongMedia({ sessionId: songSessionId, url: URL.createObjectURL(file) })
  }

  // Boarding a platform ALWAYS opens its intake, even when a result
  // has already folded it away: arriving somewhere with the counter
  // shut is a platform that appears to do nothing -- the exact defect
  // the old rail's plan-032 fix closed, kept closed across the move to
  // the selection-screen gate.
  //
  // Switching MODES is a new job: boarding a DIFFERENT platform clears
  // the whole workbench — Passage, draft, video link, detail sheet —
  // because a Passage typed on 文字 has no business waiting behind the
  // 写真 bench (owner-directed, 2026-09-01; this supersedes the
  // merge-era rule that the Passage survived every platform change,
  // and with it the OCR-text-survives-a-switch-to-文字 rationale for
  // the shared draft). Re-boarding the SAME platform keeps everything:
  // a trip out to the gate and back is not a switch, and history rows
  // reopened from the concourse land on their own platform unharmed.
  // Compared against a ref, not `source`: the gate only renders once
  // source is null, so by the time a card is picked the state no
  // longer remembers where the learner came from.
  function boardPlatform(key) {
    if (lastBoardedRef.current !== key) {
      analyzer.reset()
      clearFocus()
      setDraft('')
      setFromImage(false)
      setVideoUrl('')
      playhead.reset()
    }
    lastBoardedRef.current = key
    setSource(key)
    setTutorial(false)
    setIncomingImage(null)
    setIncomingSong(null)
    setIntakeOpen(true)
    // A fresh player mounts paused; the destroyed one can no longer
    // report its own state, so this is the one boolean reset by hand.
    changePlaying(false)
  }

  // ── Playback sync ─────────────────────────────────────────
  const handleTimeUpdate = useCallback(reported => {
    playhead.poll(reported)
    // Where the clock stands: the poll, unless it is a player still
    // reading where it was before a seek the screen asked for.
    const seconds = playhead.polled()
    const last = lastPollRef.current
    lastPollRef.current = seconds
    const played = seconds >= last && seconds - last < PLAYBACK_STEP
    // 反復 (plan 134): on a loop, the focused sentence's end sends the
    // clock back to its start -- the line does not move on, whatever
    // 追従 says.
    const here = sentences[focusIndex]
    if (loop && played && here?.cue_end != null && here.cue_start != null
        && last < here.cue_end && seconds >= here.cue_end) {
      seek(here.cue_start)
      return
    }
    // 一時停止 (plan 134): stop where the sentence that was playing ends,
    // BEFORE the next one starts -- the line stays on it, so the learner
    // can replay it and read its breakdown; Play goes on to the next.
    if (!played) clearHoldTimer()
    if (pauseEach) {
      const held = heldRef.current
      const inside = at => sentences.findIndex(s => s.cue_end != null && at >= (s.cue_start ?? 0) && at < s.cue_end)
      // Loop owns the focused sentence's end.
      const stops = i => i !== -1 && i !== held && !(loop && i === focusIndex)
      const hold = i => {
        const s = sentences[i]
        clearHoldTimer()
        heldRef.current = i
        const player = playerRef.current
        player?.pause()
        const at = player?.currentTime?.() ?? playhead.polled()
        if (at >= s.cue_end - HOLD_INSET) seek(Math.max(s.cue_start ?? 0, s.cue_end - HOLD_INSET))
        if (followPlayback) analyzer.setFocusIndex(i)
      }
      // The end crossed between two polls with no timer set (a clock
      // that jumped, a first poll): stop, and step back inside.
      const was = played ? inside(last) : -1
      if (stops(was) && seconds >= sentences[was].cue_end) {
        hold(was)
        return
      }
      // The end is close: a timer for it.
      const now = inside(seconds)
      if (seconds > last && stops(now) && !holdTimerRef.current) {
        const left = (sentences[now].cue_end - seconds) / rate
        if (left <= HOLD_LOOKAHEAD) {
          const s = sentences[now]
          holdTimerRef.current = setTimeout(() => {
            holdTimerRef.current = null
            // Unless the learner seeked away in the meantime.
            const at = playhead.polled()
            if (at >= (s.cue_start ?? 0) && at < s.cue_end + PLAYBACK_STEP) hold(now)
          }, Math.max(0, left * 1000 - HOLD_LEAD_MS))
        }
      }
      // Out of the sentence held: its end stops the clock again next time.
      if (held !== null && now !== held) heldRef.current = null
    }
    // While it plays, the follow runs on time (below); a poll reads a
    // clock up to a quarter second old, and would send the line back.
    if (!followPlayback || (playing && !loop && !pauseEach)) return
    analyzer.setFocusIndex(prev => {
      const idx = sentences.findIndex(s => seconds >= s.cue_start && seconds < s.cue_end)
      // -1 during the silence between cues: hold the current stop
      // rather than snapping back to the first one.
      return idx === -1 ? prev : idx
    })
  }, [sentences, analyzer, followPlayback, loop, pauseEach, focusIndex, rate, clearHoldTimer, playhead, playing, seek])

  // 追従 on time (2026-09-27): while the video plays, the line in focus
  // moves on at the moment the clock reaches the next line's cue, on a
  // timer set for it from the playhead and set again on every poll (a
  // seek moves the moment). It moved on the next poll, up to a quarter
  // second late -- and the new line's first word with it, where a
  // recognised line's cue starts on that word. The loop and the stop at
  // each sentence's end own the line's end, so they keep the poll.
  const setFocusIndex = analyzer.setFocusIndex
  useEffect(() => {
    if (!playing || !followPlayback || loop || pauseEach || !playable) return undefined
    const timer = { id: 0 }
    const step = () => {
      clearTimeout(timer.id)
      const t = playhead.at()
      const idx = sentences.findIndex(s => t >= s.cue_start && t < s.cue_end)
      // A new focus runs this effect again, from there.
      if (idx !== -1 && idx !== focusIndex) {
        setFocusIndex(idx)
        return
      }
      let next = Infinity
      for (const s of sentences) if (s.cue_start > t && s.cue_start < next) next = s.cue_start
      if (next !== Infinity) timer.id = setTimeout(step, ((next - t) / rate) * 1000)
    }
    step()
    const off = playhead.subscribe(step)
    return () => {
      off()
      clearTimeout(timer.id)
    }
  }, [playing, followPlayback, loop, pauseEach, playable, sentences, focusIndex, playhead, setFocusIndex, rate])

  // The Passage's window, the first cue to the last: where Play starts.
  const cued = sentences.filter(s => s.cue_end != null)
  const windowStart = cued.length ? Math.min(...cued.map(s => s.cue_start ?? 0)) : null
  const windowEnd = cued.length ? Math.max(...cued.map(s => s.cue_end)) : null
  const hasWindow = windowStart != null && windowEnd != null && windowEnd > windowStart
  // The transport spans the VIDEO, 0 to its length, so its clock reads
  // what YouTube's own bar does (owner-directed, 2026-09-27: the window's
  // clock read 3:32 / 2:56 beside YouTube's 3:48 / 4:07). The last cue's
  // end stands in until the player knows the length.
  const span = Math.max(duration, hasWindow ? windowEnd : 0)

  // Play means "play the PASSAGE". A window opening at 0:36 on a track
  // that starts at 0:00 left the bar clamped at 0:00 for thirty-six
  // silent seconds — a player that looks dead while doing exactly what
  // it was told. From before the window, seek to its start first; from
  // inside (or past) it, plain play/pause. Reads the playhead, not
  // state, so the Space handler's closure can never act on a stale poll.
  function togglePassagePlayback() {
    if (playing) {
      playerRef.current?.pause()
      return
    }
    if (hasWindow && playhead.polled() < windowStart) seek(windowStart)
    playerRef.current?.play()
  }

  // Rejouer (plan 134): the focused sentence again, from its first cue.
  function replaySentence() {
    const here = sentences[focusIndex]
    if (here?.cue_start == null) return
    // Heard again, stopped again at its end.
    heldRef.current = null
    seek(here.cue_start)
    playerRef.current?.play()
  }

  function nextRate() {
    setRate(r => RATES[(RATES.indexOf(r) + 1) % RATES.length])
  }

  // ── 音量 ──────────────────────────────────────────────────
  // One writer for the whole setting, so the dial, the mute and the
  // player's own read-back can never persist half of it.
  function changeSound(patch) {
    const next = { ...sound, ...patch }
    setSound(next)
    saveVideoSound(next)
  }

  // Nothing is coming out of the player: an explicit mute, or a dial
  // sitting at zero. One word for both, because they are one fact to
  // the learner -- the icon, the dial's reading and the toggle's label
  // all follow it.
  const silent = sound.muted || sound.volume === 0

  function toggleMute() {
    // Unmuting a dial already at zero has to give the learner something
    // to hear, or the button reads as dead.
    if (silent) changeSound({ muted: false, volume: sound.volume || DEFAULT_VIDEO_SOUND.volume })
    else changeSound({ muted: true })
  }

  // Mouse convenience only (aria-hidden on the track): the route line
  // IS the accessible seek control, stop by stop, with real names.
  function seekFromTrack(e) {
    if (!(span > 0)) return
    const r = e.currentTarget.getBoundingClientRect()
    const frac = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width))
    seek(frac * span)
  }

  // The line, the stage, and the player are three views of ONE
  // position, so they all move through here. A video Passage seeks; a
  // typed or photographed one has no cue times and simply changes stop.
  //
  // Two intents, deliberately separated. Selecting a stop moves the
  // marker and seeks; it does NOT start playback, because clicking a
  // Sentence to read it is not a request to watch. `play()` is left to
  // the player's own control.
  function goToStop(index, { follow = false } = {}) {
    analyzer.setFocusIndex(index)
    // A new stop on the desk: the dock follows its first token.
    if (wide) setLookup(null)
    // Choosing by hand means the learner has taken the wheel -- but in
    // the lyrics (plan 316) a line walked to is the song from there, and
    // the lyrics go on following it (`follow`).
    setFollowPlayback(follow)
    heldRef.current = null
    clearHoldTimer()
    const target = sentences[index]
    if (target?.cue_start != null && playerRef.current) seek(target.cue_start)
  }

  // A line of the lyrics pressed (plan 316): the video plays from it,
  // and the lyrics go on following the clock -- the press asked for the
  // song from there, not for its words to hold still. A skip or a key
  // walks the lyrics the same way, without asking for play.
  function playFromStop(index) {
    goToStop(index, { follow: true })
    if (sentences[index]?.cue_start != null && playerRef.current && !playing) playerRef.current.play()
  }

  // ── The filtered line ─────────────────────────────────────
  // Which stops the route map draws, as {s, i} pairs so a click on the
  // filtered line still selects by the Passage's OWN index -- the
  // focus, the player seek and keepSentence all speak original
  // indices, and a filtered view that renumbered them would keep the
  // wrong sentence.
  function stopMatches(s, i) {
    if (stopFilter === 'kept' && !analyzer.kept.has(s.text)) return false
    if (stopFilter === 'i1' && (s.foreign || s.unknown_count !== 1)) return false
    if (stopFilter === 'new' && !(s.unknown_count > 0)) return false
    // In the Japanese or in its translation (plan 242): the line read as
    // a bilingual transcript is searched as one.
    if (stopQuery && !s.text.includes(stopQuery)
      && !stopTranslation(s, i).toLowerCase().includes(stopQuery.toLowerCase())) return false
    return true
  }
  const stopTranslation = (s, i) => lineTranslations[i] ?? s.translation ?? ''
  const visibleStops = sentences
    .map((s, i) => ({ s, i }))
    .filter(({ s, i }) => stopMatches(s, i))

  // i+1 in one press. Sequential keepSentence calls, because that is
  // the exact act the pin performs and the pin is already optimistic --
  // a bespoke bulk endpoint would be a second way to keep a Sentence.
  // Sequential in time too since plan 211 (useAnalyzerSession's
  // keepSentences): one at a time, the history asked once at the end.
  const iPlusOneStops = sentences.filter(s => !s.foreign && s.unknown_count === 1)
  const unkeptIPlusOne = iPlusOneStops.filter(s => !analyzer.kept.has(s.text))
  function keepAllIPlusOne() {
    analyzer.keepSentences(sentences.flatMap((s, i) => (
      !s.foreign && s.unknown_count === 1 && !analyzer.kept.has(s.text) ? [i] : []
    )))
  }

  // ── A grammar point's lesson (pauses playback -- opening a rule to
  // read it is a deliberate break from watching, not something that
  // should keep advancing under the learner) ──────────────────────
  function openGrammar(point) {
    const target = grammarLookup(point)
    if (!target) return
    playerRef.current?.pause()
    setLookup(target)
    // The video desk's panel opens it on its grammar face (plan 242); a
    // typed Passage's, whose grammar is in its left column, on its card.
    setSide(media ? 'grammar' : 'card')
  }

  function openHistoryEntry(entry) {
    clearFocus()
    analyzer.openHistoryEntry(entry).then(text => {
      // Only a passage entry resolves with its text (a session resolves
      // with null -- see useAnalyzerSession's openHistoryEntry). The
      // draft is the typed/photo intake's own state; a reopened session
      // has no draft, it has a Passage the poll is already building.
      if (typeof text === 'string') { setDraft(text); setFromImage(false) }
    })
  }

  // The rows of history, reopened where they came from: a row says
  // which platform it belongs to, so the learner does not have to know
  // that a photo passage means "board Photo first".
  function openHistoryFromRow(entry) {
    boardPlatform(entry.kind === 'session' ? (entry.source === 'song' ? 'song' : 'video') : entry.source === 'image' ? 'photo' : 'text')
    openHistoryEntry(entry)
  }

  const focused = analyzer.focused
  // The line's translation: the Passage's own (plan 235), or, before it
  // comes and on a Passage saved nowhere, the one Explain bought (plan
  // 161). A line holds its translation's place while it comes, so the
  // line over it does not move when it lands.
  const translation = lineTranslations[focusIndex] ?? focused?.translation ?? ''
  const translationDue = translationsPath != null && Boolean(focused) && !focused.foreign
  const explainHere = () => analyzer.explain(focusIndex, aboutVideo())
  // The slot holds a space while its translation comes: a line of the
  // same type, so the one that lands is no taller and nothing moves.
  const trLine = className => (
    <p className={className} lang={lang} aria-hidden={translation ? undefined : true}>
      {translation || ' '}
    </p>
  )
  // A token picked on the stage; on the desk the dock follows it, so a
  // door pressed before stops being what the dock shows.
  function walkTo(i) {
    if (wide) {
      setLookup(null)
      // A word pressed is the word's card (plan 242): the panel turns to it.
      setSide('card')
    }
    setTokenIndex(i)
  }
  // The token on the stage — the one the desk's right column follows.
  // Clamped both ways: a Sentence can legitimately have no tokens, and
  // that must read as nothing in focus, not a white screen.
  const stageTokens = focused?.tokens ?? focused?.words ?? []
  const stageToken = stageTokens[Math.min(tokenIndex, stageTokens.length - 1)] ?? null
  // A row of the desk's words list puts its word in focus (plan 134).
  function selectRow(row) {
    const i = stageTokens.indexOf(row.head)
    if (i !== -1) walkTo(i)
  }

  // One place maps state to copy, so a fifth notice is one entry here
  // rather than a fifth <div> in the render. `tone` is load-bearing: a
  // capped Window and a truncated Passage are FACTS about what was
  // analysed, not failures, and used to be drawn in --danger alongside
  // a real error.
  const notices = []
  if (busy) notices.push({ id: 'busy', tone: 'info', text: t[platform.busy], wait: true })
  if (status === 'failed' && error) notices.push({ id: 'failed', tone: 'bad', text: error })
  if (passage?.windowCapped) notices.push({ id: 'capped', tone: 'info', text: t.windowCapped })
  if (passage?.truncated > 0) notices.push({ id: 'truncated', tone: 'info', text: t.passageTruncated(sentences.length) })

  // What a screen reader hears. Deliberately NOT the notice text: the
  // notices are on screen and can be read at leisure, while the two
  // things that need announcing are the transitions -- work started,
  // and a Passage arrived with this many Sentences.
  const announcement =
    explaining[focusIndex] ? t.explaining
    : explainError[focusIndex] ? explainError[focusIndex]
    : mining.lastOutcome ? (
        mining.lastOutcome.error ? t.mineFailed
        : mining.lastOutcome.count > 0 ? t.mineAdded
        : t.mineAlready
      )
    : busy ? t[platform.busy]
    : status === 'failed' ? t.analysisFailed
    : ready ? t.passageReady(sentences.length)
    : analyzer.lastDeleted ? t.entryDeleted
    : t[platform.lead]

  const isI1 = !!focused && !focused.foreign && focused.unknown_count === 1
  const isKept = !!focused && analyzer.kept.has(focused.text)

  // 歌 — make the song yours (plan 215): beside 保存, which keeps the line
  // in front of the learner, the door that takes the whole Passage into
  // a deck -- its words and its lines with their readings
  // (SongDeckSheet). A video's track, or lyrics pasted or photographed:
  // any Passage of more than one line, since one line is not a deck.
  const songPassage = sentences.length > 1
  function openSong() {
    playerRef.current?.pause()
    setSong({ title: playerRef.current?.title?.() ?? '' })
  }
  const songButton = songPassage && (
    <button
      type="button"
      className="anl-head__song"
      aria-label={t.songDeckOpen}
      title={t.songDeckOpen}
      aria-haspopup="dialog"
      onClick={openSong}
    >
      <SongIcon size={16} />
    </button>
  )

  // The video intake, in the desk's column or a phone's sheet. The
  // walkthrough opens where the screen keeps it: in the column on the
  // desk (plan 120), as a dialog from the sheet on a phone.
  const videoIntake = (
    <IntakeVideo
      t={t}
      url={videoUrl}
      onUrlChange={setVideoUrl}
      onStartFromFile={startVideoFromFile}
      onStartFromLink={startVideoFromLink}
      linkFetch={linkFetch}
      grab={grab}
      onTutorial={() => (wide ? setTutorial(true) : setSheet('tutorial'))}
      tutorialPopup={wide ? undefined : 'dialog'}
      grabUsed={grabUsed}
      dropRef={videoDropRef}
    />
  )
  // A finished Passage waits behind the intake while you are here; this
  // is the way back to it without analysing again.
  const resume = ready && (
    <button type="button" className="btn-secondary anl-resume" onClick={() => setIntakeOpen(false)}>
      {t.analysisResult} · {t.sentencesCount(sentences.length)}
    </button>
  )
  // The intake — the three platforms and the one standing on — beside
  // the learner's passages on the desk (plan 136, the owner's pick C:
  // the passages are the page, the intake the column beside them). A
  // phone has the line over the passages instead, and the video and
  // photo intakes as sheets (below).
  const intake = (
    <>
      {/* ── The four platforms, on one control (canvas Analyzer) ──
          Choosing another is a mode switch: the workbench clears
          (see boardPlatform), because a Passage typed on Text has
          no business waiting behind the Photo bench.

          It commits on the press, with no 扉 over it. The door is
          the bookend to the ticket gate — the last choice of a
          selection screen, the one that turns it into a session —
          and this control is neither: the three intakes sit on one
          segmented control over the page the learner is already
          standing on (plan 073), so a switch changes a panel rather
          than arriving anywhere. Nearly a second of shut doors to
          reveal the same screen with a different field in it read
          as the app stalling, and it is paid every time a learner
          corrects a mis-tap (owner-directed, 2026-09-16). The door
          still plays where boarding is real — kana, vocab, kanji,
          grammar, study, practice, exams. */}
      <Seg
        full
        className="seg--kaiseki anl-sources"
        label={t.changeSource}
        value={source}
        onChange={boardPlatform}
        options={SOURCES.map(s => {
          const Glyph = SOURCE_GLYPHS[s.key]
          return { key: s.key, label: t[s.label], icon: <Glyph size={16} className="seg__opt-icon" /> }
        })}
      />

      {resume}

      <div
        id={`anl-panel-${source}`}
        tabIndex={-1}
        className="anl-panel"
      >
        {/* The intakes are only their own bodies; the panel comes from
            the registry, so a fourth source is one entry there. Its
            opening line went with the column (plan 136): the field's
            placeholder and the one filled action say it. */}
        {source === 'text' && (
          <IntakeText
            t={t}
            value={draft}
            onChange={editDraft}
            onAnalyze={analyzeDraft}
            busy={busy}
          />
        )}
        {source === 'song' && <IntakeSong t={t} busy={busy} onStart={startSong} incoming={incomingSong} />}
        {source === 'photo' && (
          <IntakePhoto
            t={t}
            session={session}
            value={draft}
            onChange={editDraft}
            onTextRecognized={text => { setDraft(text); setFromImage(true) }}
            onAnalyze={analyzeDraft}
            busy={busy}
            fromImage={fromImage}
            incoming={incomingImage}
          />
        )}
        {source === 'video' && videoIntake}
      </div>
    </>
  )
  // The videos every learner has analysed (plan 322), beside the video's
  // intake: under the shelf on the desk, in the video's sheet on a phone.
  const videoLibrary = <VideoLibrary t={t} session={session} onOpen={openFromLibrary} />
  const shelf = (
    <PassageShelf
      t={t}
      entries={analyzer.history}
      pending={analyzer.pendingSong}
      onOpen={openHistoryFromRow}
      onDelete={entry => analyzer.deleteHistoryEntry(entry)}
      lastDeleted={analyzer.lastDeleted}
      onUndo={analyzer.undoDelete}
      onDismissUndo={analyzer.dismissUndo}
    />
  )

  // ── 机 — the result on three columns (plans 134, 238) ────────
  // The owner's pick C of the canvas "Tsuji analyser — the desk and
  // Explain" (plan 242), with the desk's rail taken away to give it the
  // window: the Passage's lines on the left, each over its translation;
  // the head, then the video edge to edge with no arrows beside it, the
  // line as its subtitle over its translation and the player's bar as
  // one sumi object, then the line's words on one strip, in the middle;
  // on the right one panel, its segment turning it between the word's
  // card (the runs' band, plan 126), the line's grammar and its
  // construction. A typed Passage keeps plan 161's columns and the
  // panel's two faces, card and construction.
  //
  // On the video desk a grammar point's lesson opens in the grammar
  // face, its ✕ giving the list back; the card face keeps the word.
  const pointEntry = media && lookup?.category === 'grammar' ? lookup : null
  const deskEntry = (pointEntry ? null : lookup) ?? lineLookup(stageToken, focused)
  const explainShown = side === 'explain'
  const hasExplanation = Boolean(focused?.explanation)
  // What a question about the sentence carries (plan 220): the sentence,
  // its translation and the explanation the learner has just read.
  const sentenceAsk = focused && askContext({
    sentence: focused.text, level: focused.level, translation,
    review: focused.explanation, analysis: focused,
  })
  const explainingHere = Boolean(explaining[focusIndex])
  const readable = Boolean(focused) && !focused.foreign && focused.available !== false
  const points = readable ? numberedPointsOf(focused) : []
  const openPoint = light.open(openGrammar)
  // A grammar point pressed is the card in focus until a word is.
  const pointAt = lookup?.category === 'grammar' ? points.findIndex(g => g.raw_id === lookup.id) : -1
  function pressExplain() {
    if (explainShown) { setSide('card'); return }
    setSide('explain')
    if (!hasExplanation && !explainingHere) explainHere()
  }
  // The panel's segment: the construction is bought the first time its
  // face is turned to, as Explain buys it.
  function pickFace(next) {
    if (next === 'explain') { pressExplain(); return }
    setSide(next)
  }
  const arrow = (dir, disabled, onClick, label) => (
    <button type="button" className="anl-slab__arrow" disabled={disabled} onClick={onClick} aria-label={label}>
      <ChevronIcon direction={dir} size={20} />
    </button>
  )
  const several = sentences.length > 1
  // The typed sentence's own arrows; a video's line is walked from the
  // player's bar, the arrows beside the picture gone (plan 242).
  const prevArrow = several && arrow('left', focusIndex === 0, () => goToStop(focusIndex - 1), t.prevSentence)
  const nextArrow = several && arrow('right', focusIndex >= sentences.length - 1, () => goToStop(focusIndex + 1), t.nextSentence)
  const railPanel = several && (
    <div className="anl-railcol anl-desk__rail">
      {/* ── The working rail head ──
          Search and filters over the stops, with the count
          always visible so a filter that hides everything
          says so ("0 / 47") instead of looking like a lost
          Passage. Client-side: the Passage is in hand. The
          search well (plan 157) steps down from the rail's
          surface, so it is the base well and never the page's. */}
      <div className="anl-railhead">
        <label className="field field--search anl-railhead__well">
          <SearchIcon />
          <input
            type="search"
            className="anl-railhead__search"
            value={stopQuery}
            onChange={e => setStopQuery(e.target.value)}
            placeholder={t.searchPassage}
            aria-label={t.searchPassage}
            lang="ja"
          />
        </label>
        <div className="chip-row anl-chips" role="group" aria-label={t.filterStops}>
          {[
            ['all', t.filterAll],
            ['kept', t.filterKept],
            ['i1', 'i+1'],
            ['new', t.filterHasNew],
          ].map(([key, label]) => (
            <button
              key={key}
              type="button"
              className={`chip anl-chip${stopFilter === key ? ' chip--on' : ''}`}
              aria-pressed={stopFilter === key}
              onClick={() => setStopFilter(key)}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="anl-railfoot">
          <span
            className="anl-railfoot__count"
            aria-label={t.stopsShown(visibleStops.length, sentences.length)}
          >
            {visibleStops.length} / {sentences.length}
          </span>
          {/* i+1 is the app's highest-value signal, and on a
              long track keeping each one by hand is N trips
              down the line. Disabled once they are all kept:
              the button's job is done and it says so. */}
          {iPlusOneStops.length > 0 && (
            <button
              type="button"
              className="anl-ghost"
              onClick={keepAllIPlusOne}
              disabled={unkeptIPlusOne.length === 0}
            >
              {t.keepAllIPlusOne}
            </button>
          )}
        </div>
      </div>
      <PassageLine
        sentences={visibleStops.map(v => v.s)}
        translations={visibleStops.map(v => stopTranslation(v.s, v.i))}
        trLang={lang}
        // Position WITHIN the filtered view; -1 when the
        // focused stop is filtered out, which simply draws no
        // current marker -- the stage still shows it.
        activeIndex={visibleStops.findIndex(v => v.i === focusIndex)}
        onSelect={vi => goToStop(visibleStops[vi].i)}
        // The current stop is kept in the rail's middle, whoever
        // moved it -- the clock, the arrows, the keys -- except a
        // stop the pointer pressed, already under the pointer
        // (PassageLine holds that one where it is).
        t={t}
        kept={analyzer.kept}
        onKeep={vi => analyzer.keepSentence(visibleStops[vi].i)}
      />
    </div>
  )
  const pointsPanel = points.length > 0 && (
    <section className="anl-desk__points anl-points" aria-label={t.grammarSpotted}>
      <GrammarPoints analysis={focused} t={t} lit={light.litKey} onLight={light.onLight} onOpen={openPoint} />
    </section>
  )
  // 字幕 (plan 161, the owner's picks B and B′ of the canvas "Tsuji
  // analyser — text & photo layout"): a typed or photographed Passage
  // has no video, and the drawing above gave the video's place to panels
  // with little to hold. Without one the sentence takes the video's
  // place -- the sumi object to the column's foot, the sentence at
  // display size, its translation under it once Explain has bought it,
  // Explain under that -- and the card in focus beside the list goes:
  // the entry on the right is that card, and its deck action rides the
  // word's row. One sentence (B′): the words over the grammar on the
  // left. Several (B): the Passage's line over the grammar on the left,
  // the words under the sentence -- folded to one line since plan 235
  // (the owner's pick C of the canvas "Tsuji analyser — text desk
  // stage"), so the sentence, its translation and Explain have the
  // stage, and opened as the list in a sheet.
  const textDesk = !media
  // 歌詞 on the desk (plan 316, the owner's pick D2): the video folded,
  // the lyrics take the route map's column as well as the picture's
  // place -- the lines, their translations and their times are the
  // Passage the route map listed. Its search, filters and pins come back
  // with the picture.
  const focusWord = pointAt === -1 && stageToken?.vocab_match ? stageToken : null
  const wordAction = textDesk && focusWord && (
    <MineButton
      mining={mining}
      kind="vocab"
      label={t.addToDeck}
      className="btn-primary anl-words__add"
      onMine={deckId => mining.mineApp({
        deckId, source: 'vocab', level: focusWord.vocab_match.level,
        rawId: focusWord.vocab_match.raw_id, kind: 'vocab',
      })}
      t={t}
    />
  )
  const foldRows = readable ? wordRowsOf(focused) : []
  const wordsPanel = readable && (
    <section className="anl-desk__words" aria-label={t.wordsInSentence}>
      <WordsList analysis={focused} current={pointAt === -1 ? stageToken : null} onSelect={selectRow} t={t} action={wordAction} />
    </section>
  )
  const explainButton = (
    <button
      type="button"
      className={`anl-explainbtn anl-desk__explain${explainShown ? ' anl-explainbtn--on' : ''}`}
      onClick={pressExplain}
      aria-pressed={explainShown}
    >
      <OpenBookIcon size={14} />
      {explainingHere && !hasExplanation
        ? <>{t.explaining}<Dots /></>
        : explainShown ? t.explanationOpen : t.explainThisSentence}
    </button>
  )
  // The sentence on the sumi: the video's subtitle, or on a text desk
  // the sentence in the video's place, stepped with its own arrows.
  // 歌 (plan 317): the song's player -- the learner's own file, drawn
  // nowhere, the transport its only control -- and, where this device
  // does not keep the file, what the transport gives way to: picking it
  // again (the owner's board 3).
  const songPlayer = isSong && songUrl && (
    <AudioPlayer
      ref={playerRef}
      src={songUrl}
      name={passage?.sourceRef ?? ''}
      volume={sound.volume}
      muted={sound.muted}
      rate={rate}
      onTimeUpdate={handleTimeUpdate}
      onPlayingChange={changePlaying}
      onVolumeChange={changeSound}
      onDurationChange={setDuration}
    />
  )
  const refile = isSong && songLooked && !songUrl && (
    <div className="anl-refile">
      <button type="button" className="btn-primary anl-refile__go" onClick={() => refileRef.current?.click()}>
        <SongIcon size={18} />
        {t.songRefile}
      </button>
      <p className="anl-refile__note">{t.songRefileNote(passage?.sourceRef ?? '')}</p>
      <input
        ref={refileRef}
        type="file"
        accept={SONG_ACCEPT}
        className="anl-drop__input"
        tabIndex={-1}
        aria-hidden="true"
        onChange={e => { refileSong(e.target.files?.[0]); e.target.value = '' }}
      />
    </div>
  )
  const subsBody = focused && (
    <div className="anl-subs__body">
      {textDesk && prevArrow}
      {focused.foreign ? (
        <p className="anl-subs__note">
          <span lang="ja">{focused.text}</span>
          <span>{t.notJapaneseLine}</span>
        </p>
      ) : focused.available === false ? (
        <p className="anl-subs__note">{t.sentenceAnalysisUnavailable}</p>
      ) : (
        <SubtitleLine
          analysis={focused}
          index={tokenIndex}
          setIndex={walkTo}
          lit={light.lit}
          t={t}
          playhead={playable ? playhead : null}
          playing={playing}
          timing={timing}
        />
      )}
      {textDesk && nextArrow}
    </div>
  )
  // The panel's faces: the card named by its word, the grammar by how
  // many points the line has (none drawn for a line with none, or on a
  // typed Passage, whose grammar has its column), the construction for
  // a line there is a construction to explain.
  const entryName = deskEntry?.term
  const faces = [
    {
      key: 'card',
      label: deskEntry?.category === 'grammar' ? t.facePoint : t.faceWord,
      figure: entryName ? <span lang="ja">{entryName}</span> : null,
    },
    ...(!textDesk && points.length ? [{ key: 'grammar', label: t.faceGrammar, figure: points.length }] : []),
    ...(readable ? [{ key: 'explain', label: t.faceExplain }] : []),
  ]
  const face = faces.some(f => f.key === side) ? side : 'card'
  const deskResult = focused && (
    <div
      ref={resultsRef}
      className={`anl-results anl-desk${several ? '' : ' anl-desk--one'}${textDesk ? ' anl-desk--text' : ' anl-desk--video'}${lyrics ? ' anl-desk--lyrics' : ''}`}
      tabIndex={-1}
      role="region"
      aria-label={t.analysisResult}
    >
      {textDesk ? (
        <div className="anl-desk__side">
          {railPanel}
          {!several && wordsPanel}
          {pointsPanel}
        </div>
      ) : !lyrics && railPanel}

      <div className="anl-desk__head">
        <Leave onClick={() => setIntakeOpen(true)}>{t.leaveAnalyzer}</Leave>
        <h1 className={`anl-desk__title${textDesk && !several ? ' sr-only' : ''}`} lang="ja">{sentences[0]?.text}</h1>
        {songButton}
        <button
          type="button"
          className={`anl-head__keep${isKept ? ' anl-head__keep--on' : ''}`}
          aria-pressed={isKept}
          aria-label={isKept ? t.unkeepSentence : t.keepSentence}
          title={isKept ? t.unkeepSentence : t.keepSentence}
          onClick={() => analyzer.keepSentence(focusIndex)}
        >
          {isKept ? <CheckIcon size={16} /> : <PlusIcon size={16} />}
        </button>
      </div>

      <div ref={textDesk ? undefined : slabRef} className={`anl-slab${videoFolded || isSong ? ' anl-slab--folded' : ''}${barTight ? ' anl-slab--tight' : ''}`}>
        {/* 歌 (plan 317b, N1): the song's name where the picture would
            be; the bar under the lyrics prints its clock. */}
        {isSong && <SongNow name={songName(passage?.sourceRef)} />}
        {media && (
          <div className="anl-slab__screen">
            <div className="anl-slab__video">
              {playerVideoId ? (
                <VideoPlayer
                  ref={playerRef}
                  videoId={playerVideoId}
                  volume={sound.volume}
                  muted={sound.muted}
                  rate={rate}
                  onTimeUpdate={handleTimeUpdate}
                  onPlayingChange={changePlaying}
                  onVolumeChange={changeSound}
                  onDurationChange={setDuration}
                />
              ) : songPlayer}
            </div>
          </div>
        )}
        <div className={`anl-subs${lyrics ? ' anl-subs--lyrics' : ''}`} data-furigana={furigana}>
          <div className="anl-subs__head">
            <span className="anl-subs__count">
              {focusIndex + 1} / {sentences.length}
              {focused.level ? ` · ${focused.level}` : ''}
              {isI1 && ' · i+1'}
            </span>
            {readable && (
              <button
                type="button"
                className="anl-subs__furi"
                onClick={() => setFurigana(f => FURIGANA[(FURIGANA.indexOf(f) + 1) % FURIGANA.length])}
                aria-label={t.furiganaNow(t[FURIGANA_LABEL[furigana]])}
              >
                <span lang="ja" aria-hidden="true">あ</span>
                <b aria-hidden="true">{t[FURIGANA_LABEL[furigana]]}</b>
              </button>
            )}
          </div>
          {textDesk ? (
            <div className="anl-subs__stage skn-lit">
              {subsBody}
              {(translation || translationDue) && trLine('anl-subs__tr')}
              {readable && explainButton}
            </div>
          ) : lyrics ? (
            <Lyrics
              className="anl-desk__lyrics"
              sentences={sentences}
              focusIndex={focusIndex}
              translationOf={stopTranslation}
              times
              onPlay={playFromStop}
              t={t}
              lang={lang}
            >
              {subsBody}
              {(translation || translationDue) && trLine('anl-subs__tr')}
            </Lyrics>
          ) : (
            <>
              {subsBody}
              {(translation || translationDue) && trLine('anl-subs__tr')}
            </>
          )}
        </div>
        {media && !playable && refile}
        {playable && (
          <PlayerBar
            t={t}
            playing={playing}
            onToggle={togglePassagePlayback}
            onPrev={() => goToStop(focusIndex - 1, { follow: lyrics })}
            onNext={() => goToStop(focusIndex + 1, { follow: lyrics })}
            canPrev={focusIndex > 0}
            canNext={focusIndex < sentences.length - 1}
            onReplay={replaySentence}
            canReplay={focused.cue_start != null}
            loop={loop}
            onLoop={() => setLoop(v => !v)}
            pauseEach={pauseEach}
            onPauseEach={() => setPauseEach(v => !v)}
            playhead={playhead}
            span={span}
            onSeek={seekFromTrack}
            rate={rate}
            onRate={nextRate}
            silent={silent}
            onMute={toggleMute}
            follow={followPlayback}
            onFollow={() => setFollowPlayback(f => !f)}
            folded={videoFolded}
            // A song has no picture to fold (plan 317).
            onFold={isSong ? undefined : () => setVideoFolded(v => !v)}
          />
        )}
      </div>

      {readable && !textDesk && (
        <div className="anl-desk__strip">
          <WordsStrip analysis={focused} current={pointAt === -1 ? stageToken : null} onSelect={selectRow} t={t} />
        </div>
      )}
      {textDesk && several && readable && (
        <WordsFold analysis={focused} current={pointAt === -1 ? stageToken : null}
          open={wordsOpen} onOpen={() => setWordsOpen(true)} t={t} />
      )}

      <div ref={panelRef} className={`desk-entry anl-desk__entry${facesTight ? ' anl-desk__entry--tight' : ''}`}>
        <Seg full className="anl-faces" label={t.panelFaces} value={face} onChange={pickFace} options={faces} />
        {face === 'explain' ? (
          <ExplainPanel
            explanation={focused.explanation}
            frame={focused.frame}
            explaining={explainingHere}
            error={explainError[focusIndex]}
            onExplain={explainHere}
            ask={asking}
            askKey={focused.text}
            askContext={sentenceAsk}
            analysis={focused}
            onWord={walkTo}
            onPoint={openPoint}
            t={t}
          />
        ) : face === 'grammar' ? (
          pointEntry ? (
            <DictionaryLookupBody
              key={lookupKey(pointEntry)}
              {...pointEntry}
              session={session}
              mining={mining}
              favorites={favorites}
              onExit={closeLookup}
              band
              cached
            />
          ) : (
            <section className="anl-face__points anl-points" aria-label={t.grammarSpotted}>
              <GrammarPoints analysis={focused} t={t} lit={light.litKey} onLight={light.onLight} onOpen={openPoint} />
            </section>
          )
        ) : deskEntry ? (
          <DictionaryLookupBody
            key={lookupKey(deskEntry)}
            {...deskEntry}
            exact={deskEntry !== lookup}
            session={session}
            mining={mining}
            favorites={favorites}
            onExit={deskEntry === lookup ? closeLookup : undefined}
            band
            cached
          />
        ) : (
          <p className="anl-desk__none">{t.dockNoEntry}</p>
        )}
      </div>
    </div>
  )

  // ── 舞台 — the result on a phone (plan 219, the owner's pick D) ──
  // Drawn like a run, under the shell's two bars taken away (stores/
  // stage.js): at the head the way back, where the Passage is, and the
  // door to what the stage prints around its line (the Affichage sheet,
  // plan 263; the song's deck went to Garder); the video edge to edge
  // with its track along its foot; the
  // line in the middle of the screen at display size, the sentence
  // before over it and the one after under it, quieter, each a tap
  // away (a tablet's only: a phone hides them, index.css), the
  // translation once Explain has bought it; and at the foot
  // the thumb's dock, what it holds about the line alone -- its grammar
  // and its words (each a sheet), Explain, keep (into a deck since plan
  // 263) -- over the transport.
  // A word tapped on the line opens its dictionary card, a point its
  // lesson, both in the dictionary's sheet.
  const nextText = sentences[focusIndex + 1]?.text
  const prevText = sentences[focusIndex - 1]?.text
  function openTokenAt(i) {
    const tok = stageTokens[i]
    if (!tok) return
    // Every part of the line opens something (plan 363): a word its
    // entry, a rule's word its rule, and what neither explains -- a name,
    // え, the の that closes the line -- the card of what it says there.
    const target = lineLookup(tok, focused)
    if (!target) return
    playerRef.current?.pause()
    setLookup(target)
  }
  function openDock(which) {
    playerRef.current?.pause()
    setDock(which)
  }
  function openKeep() {
    playerRef.current?.pause()
    setKeeping({ index: focusIndex, title: playerRef.current?.title?.() ?? '' })
  }
  function openExplain() {
    playerRef.current?.pause()
    setExplainOpen(true)
    if (!hasExplanation && !explainingHere) explainHere()
  }
  const sideLine = (text, dir, go, where) => (text
    ? (
      <button type="button" className={`anl-m__line anl-m__line--${where}`} onClick={go} aria-label={`${dir}: ${text}`} lang="ja">
        {text}
      </button>
    )
    : <span className={`anl-m__line anl-m__line--${where} anl-m__line--none`} aria-hidden="true" />)
  const wordRows = readable ? wordTileRows(focused) : []
  // The line and its translation, stepped down a rung where the stage
  // would not hold them (useLineFit).
  const subsRef = useRef(null)
  // 歌詞 on a phone (plan 316, the owner's picks V2 and C): the picture
  // folded away by the pull under it, still playing out of sight -- a
  // destroyed player could not report its clock -- and its sumi grown to
  // the dock, holding the Passage line under line, each over its
  // translation. The stage is then the screen's height, the lyrics
  // scrolling inside it.
  const mobileResult = focused && (
    <div
      ref={resultsRef}
      className={`anl-results anl-m${lyrics ? ' anl-m--lyrics' : ''}`}
      tabIndex={-1}
      role="region"
      aria-label={t.analysisResult}
    >
      <div className="anl-m__head">
        <Leave onClick={() => setIntakeOpen(true)}>{t.leaveAnalyzer}</Leave>
        <h1 className="sr-only" lang="ja">{sentences[0]?.text}</h1>
        <span className="anl-m__where" aria-hidden="true">
          <span className="anl-m__track">
            <span className="anl-m__fill" style={{ width: `${(100 * (focusIndex + 1)) / sentences.length}%` }} />
          </span>
          <span className="anl-m__count">{focusIndex + 1} / {sentences.length}</span>
        </span>
        {/* 表示 (plan 263, the owner's pick B): where 歌 stood, the door to
            the line's three helps. The song's deck went down to Garder. */}
        <button
          type="button"
          className={`anl-m__show${displayOpen ? ' anl-m__show--open' : ''}`}
          aria-haspopup="dialog"
          aria-expanded={displayOpen}
          onClick={() => setDisplayOpen(true)}
        >
          <SlidersIcon size={16} />
          <span>{t.displayOpen}</span>
        </button>
      </div>

      {media && (
        <div className={`anl-m__player${lyrics ? ' anl-m__player--folded' : ''}${isSong ? ' anl-m__player--song' : ''}`}>
          <div className="anl-m__video">
            {playerVideoId ? (
              <VideoPlayer
                ref={playerRef}
                videoId={playerVideoId}
                volume={sound.volume}
                muted={sound.muted}
                onTimeUpdate={handleTimeUpdate}
                onPlayingChange={changePlaying}
                onVolumeChange={changeSound}
                onDurationChange={setDuration}
              />
            ) : songPlayer}
          </div>
          {/* 歌 (plan 317b, the owner's pick N1): what plays, where the
              picture would be. */}
          {isSong && <SongNow name={songName(passage?.sourceRef)} playhead={playable ? playhead : null} span={span} />}
          <PlayerTrack playhead={playhead} span={span} onSeek={seekFromTrack} />
          {/* 歌詞 (plan 316, the owner's V2): the pull hanging from the
              picture's foot folds it away, and at the top of the lyrics
              brings it back -- one button, so the focus stays on it. A
              song has no picture: no pull (plan 317). */}
          {playerVideoId && (
            <button
              type="button"
              className="anl-m__pull"
              aria-expanded={!lyrics}
              aria-label={lyrics ? t.showVideo : t.hideVideo}
              title={lyrics ? t.showVideo : t.hideVideo}
              onClick={() => setVideoFolded(v => !v)}
            >
              <span className="anl-m__tab">
                <ChevronIcon direction={lyrics ? 'down' : 'up'} size={16} />
              </span>
            </button>
          )}
          {lyrics && (
            <Lyrics
              className="anl-m__lyrics"
              sentences={sentences}
              focusIndex={focusIndex}
              translationOf={stopTranslation}
              showTranslations={display.translation}
              onPlay={playFromStop}
              t={t}
              lang={lang}
              data-furigana={furigana}
              data-romaji={display.romaji ? '' : undefined}
            >
              {focused.foreign ? (
                <p className="anl-lyrics__note">
                  <span lang="ja">{focused.text}</span>
                  <span>{t.notJapaneseLine}</span>
                </p>
              ) : focused.available === false ? (
                <p className="anl-lyrics__note">{t.sentenceAnalysisUnavailable}</p>
              ) : (
                <SubtitleLine
                  analysis={focused}
                  index={-1}
                  setIndex={openTokenAt}
                  lit={light.lit}
                  t={t}
                  playhead={playhead}
                  playing={playing}
                  timing={timing}
                  romaji={display.romaji}
                />
              )}
              {display.translation && (translation || translationDue) && trLine('anl-lyrics__tr')}
            </Lyrics>
          )}
        </div>
      )}

      {!lyrics && (
        <section ref={subsRef} className="anl-m__subs" data-furigana={furigana} data-romaji={display.romaji ? '' : undefined} aria-label={t.stopNumber(focusIndex + 1, sentences.length)}>
          {sideLine(prevText, t.prevSentence, () => goToStop(focusIndex - 1), 'prev')}
          {focused.foreign ? (
            <p className="anl-m__note">
              <span lang="ja">{focused.text}</span>
              <span>{t.notJapaneseLine}</span>
            </p>
          ) : focused.available === false ? (
            <p className="anl-m__note">{t.sentenceAnalysisUnavailable}</p>
          ) : (
            <SubtitleLine
              analysis={focused}
              index={-1}
              setIndex={openTokenAt}
              lit={light.lit}
              t={t}
              playhead={playable ? playhead : null}
              playing={playing}
              timing={timing}
              romaji={display.romaji}
            />
          )}
          {display.translation && (translation || translationDue) && trLine('anl-m__tr')}
          {sideLine(nextText, t.nextSentence, () => goToStop(focusIndex + 1), 'next')}
        </section>
      )}

      <div className="anl-m__dock">
        <div className="anl-m__tools">
          {points.length > 0 && (
            <button type="button" className="anl-m__tool" aria-haspopup="dialog" onClick={() => openDock('grammar')}>
              <span className="anl-num" aria-hidden="true">{points.length}</span>
              {t.dockGrammar}
            </button>
          )}
          {wordRows.length > 0 && (
            <button type="button" className="anl-m__tool" aria-haspopup="dialog" onClick={() => openDock('words')}>
              <span className="anl-m__toolnum" aria-hidden="true">{wordRows.length}</span>
              {t.dockWords}
            </button>
          )}
          {readable && (
            <button type="button" className="anl-m__tool anl-m__tool--explain anl-m__explain" aria-haspopup="dialog" onClick={openExplain}>
              <OpenBookIcon size={18} />
              {explainingHere && !hasExplanation ? <span>{t.explaining}</span> : t.dockExplain}
            </button>
          )}
          {/* 保存 (plan 263): the line into a deck, its words with it --
              the sheet says where, and keeps the plain pin one press
              inside it. */}
          <button
            type="button"
            className={`anl-m__tool anl-head__keep${isKept ? ' anl-head__keep--on' : ''}`}
            aria-haspopup="dialog"
            onClick={openKeep}
          >
            {isKept ? <CheckIcon size={18} /> : <PlusIcon size={18} />}
            <span>{isKept ? t.dockKept : t.dockKeep}</span>
          </button>
        </div>
        {media && !playable ? refile : (
          <PlayerBar
            stage
            t={t}
            playing={playing}
            // Play takes the line back to the clock: the phone has no
            // 追従 toggle, so a stop picked by hand lets go of it until
            // the learner plays again. A typed Passage has no clock: its
            // dock is the stops alone.
            onToggle={() => { if (!playing) setFollowPlayback(true); togglePassagePlayback() }}
            onPrev={() => goToStop(focusIndex - 1, { follow: lyrics })}
            onNext={() => goToStop(focusIndex + 1, { follow: lyrics })}
            canPrev={focusIndex > 0}
            canNext={focusIndex < sentences.length - 1}
            onReplay={replaySentence}
            canReplay={playable && focused.cue_start != null}
            loop={loop}
            onLoop={() => setLoop(v => !v)}
            video={playable}
          />
        )}
      </div>

      {/* The line's two lists, each a sheet over the stage; a row pressed
          in either opens the dictionary's sheet in its place. */}
      <Sheet open={dock === 'grammar'} onClose={closeDock} title={t.grammarSpotted} icon={SlotsIcon} line={KAISEKI} className="anl-m__sheet">
        <section className="anl-m__points anl-points" style={{ '--line-color': KAISEKI }}>
          <GrammarPoints analysis={focused} t={t} lit={light.litKey} onLight={light.onLight}
            onOpen={g => { closeDock(); openPoint(g) }} />
        </section>
      </Sheet>
      {/* 札 (plan 220, the owner's W2): a card per word, two to a row. */}
      <Sheet
        open={dock === 'words'}
        onClose={closeDock}
        title={t.wordsSheetTitle}
        sub={t.wordsSheetCount(wordRows.length, wordRows.filter(isFreshWord).length)}
        icon={BooksIcon}
        line={KAISEKI}
        label={t.wordsInSentence}
        className="anl-m__sheet"
      >
        <WordTiles analysis={focused} t={t}
          onSelect={row => { closeDock(); openTokenAt(stageTokens.indexOf(row.head)) }} />
      </Sheet>
    </div>
  )

  // The phone's result takes the stage: no HUD, no tab bar (plan 219).
  useStageClaim(Boolean(showResult && focused && !wide))
  useLineFit(subsRef, [
    showResult && !wide, focusIndex, focused?.text, translation, translationDue,
    display.translation, display.romaji, furigana, lyrics,
  ].join('\u0000'))

  return (
    <main id="main-content" className="dictionary analyzer" style={{ '--line-color': KAISEKI }}>
      {!showResult && (
        <Bar
          code={station.code}
          color={KAISEKI}
          title={t.analyzerTitle}
          aside={<Leave to={'/dictionary'}>{t.dictionaryTitle}</Leave>}
        />
      )}

      {!showResult && (wide ? (
        /* 帳 (plan 136, the owner's pick C): the passages are the page and
           the intake stands in the column beside them, drawn at the
           width a phone draws it. A file dropped anywhere on the page is
           taken: subtitles by the video intake, a picture by the photo
           one. */
        <div
          className={`desk-intake${dragging ? ' desk-intake--drop' : ''}`}
          onDragOver={onPageDragOver}
          onDragLeave={onPageDragLeave}
          onDrop={onPageDrop}
        >
          <div className="desk-intake__main">{shelf}{source === 'video' && videoLibrary}</div>
          {/* The grab's walkthrough takes the column while it is open
              (plan 120), the intake back on its ✕ or Esc. The intake
              stays mounted under it, hidden: its link and its section
              are still there, and so is the door the focus goes back
              to. */}
          <DeskSide label={showTutorial ? t.tutTitle : t.newPassage} className="desk-intake__side">
            {showTutorial && (
              <GrabTutorialDock t={t} onClose={closeTutorial} onCopy={grab.copy}
                copied={grab.copied} watchUrl={watchUrlFor(videoUrl)} />
            )}
            <div className="desk-intake__dock" hidden={showTutorial}>
              {intake}
              {/* The notices stand under the intake they are about, in
                  view (plan 123). The live region stays below. */}
              <Notices notices={notices} region={false} />
            </div>
            {dragging && !showTutorial && <p className="desk-intake__drop" aria-hidden="true">{t.dropHere}</p>}
          </DeskSide>
        </div>
      ) : (
        /* Under the desk: the way back to a finished Passage, then one
           line to paste into over the passages (plan 136). */
        <>
          {resume}
          <EntryLine
            t={t}
            value={draft}
            onChange={editDraft}
            onAnalyze={analyzeDraft}
            busy={busy}
            onWays={() => setSheet('ways')}
          />
        </>
      ))}

      <Notices notices={notices} announcement={announcement} t={t} lines={!(wide && !showResult)} />

      {/* The passages, under the line: a row reopens its Passage on the
          platform it came from. */}
      {!showResult && !wide && shelf}

      {/* A phone's intakes that are not a line of text, as sheets over
          the passages: the video's (a link pasted in the line lands
          here), the photo's, and the grab's walkthrough from the
          video's, which gives the video's back when it closes. */}
      {!showResult && !wide && (
        <>
          {/* A sheet is portalled to the body, out of <main>: the
              station's pigment is set again on what it holds. */}
          {/* 足す (plan 317b, the owner's pick E3): the ＋'s sheet, a row
              per way in. A row opens its platform's sheet in this one's
              place; the subtitle file goes straight to its picker, the
              video's sheet keeping its own button for one. */}
          <Sheet open={sheet === 'ways'} onClose={closeSheet} title={t.entryWaysTitle} className="anl-sheet">
            <div className="anl-ways" style={{ '--line-color': KAISEKI }}>
              {WAYS.map(way => {
                const Glyph = way.glyph
                return (
                  <button
                    key={way.key}
                    type="button"
                    className="anl-way"
                    aria-haspopup={way.key === 'subtitles' ? undefined : 'dialog'}
                    onClick={() => (way.key === 'subtitles' ? subtitleRef.current?.click() : openSheet(way.key))}
                  >
                    <span className="anl-way__mark" aria-hidden="true"><Glyph size={18} /></span>
                    <span className="anl-way__text">
                      <b>{t[way.title]}</b>
                      <span>{t[way.hint]}</span>
                    </span>
                  </button>
                )
              })}
              <input
                ref={subtitleRef}
                type="file"
                accept={SUBTITLE_ACCEPT}
                className="anl-drop__input"
                tabIndex={-1}
                aria-hidden="true"
                onChange={e => {
                  const file = e.target.files?.[0]
                  e.target.value = ''
                  if (file) startVideoFromFile(file, { url: videoUrl })
                }}
              />
            </div>
          </Sheet>
          <Sheet open={sheet === 'video'} onClose={closeSheet} title={t.sourceVideo} icon={VideoIcon} line={KAISEKI} className="anl-sheet">
            <div id="anl-panel-video" className="anl-panel" style={{ '--line-color': KAISEKI }}>{videoIntake}{videoLibrary}</div>
          </Sheet>
          {/* 歌 (plan 317, the owner's pick S1): the ♪'s own sheet. */}
          <Sheet open={sheet === 'song'} onClose={closeSheet} title={t.sourceSong} icon={SongIcon} line={KAISEKI} className="anl-sheet">
            <div id="anl-panel-song" className="anl-panel" style={{ '--line-color': KAISEKI }}>
              <IntakeSong t={t} busy={busy} onStart={startSong} />
            </div>
          </Sheet>
          <Sheet open={sheet === 'photo'} onClose={closeSheet} title={t.sourcePhoto} icon={CameraIcon} line={KAISEKI} className="anl-sheet">
            <div id="anl-panel-photo" className="anl-panel" style={{ '--line-color': KAISEKI }}>
              <IntakePhoto
                t={t}
                session={session}
                value={draft}
                onChange={editDraft}
                onTextRecognized={text => { setDraft(text); setFromImage(true) }}
                onAnalyze={analyzeDraft}
                busy={busy}
                fromImage={fromImage}
              />
            </div>
          </Sheet>
          {sheet === 'tutorial' && (
            <GrabTutorial t={t} onClose={() => setSheet('video')} onCopy={grab.copy}
              copied={grab.copied} watchUrl={watchUrlFor(videoUrl)} />
          )}
        </>
      )}

      {/* ── The result (canvas AnalyzerResult) ──
          The stepper walks the stops, the line shows the sentence as
          tokens, the card the one on the stage, the dials the view and
          the furigana; the route map with its filters and pins stands
          beside the stage on a wide screen and below it on a phone. A
          video Passage additionally carries the player, whose clock
          moves the same position the stepper reads from. */}
      {showResult && focused && wide && deskResult}

      {/* The text desk's words, opened from their folded line (plan 235):
          the list that stood under the sumi, a row putting its word in
          focus -- the entry on the right follows -- and closing it. A
          sheet is portalled to the body, so the station's pigment is
          set again on what it holds. */}
      {showResult && focused && wide && textDesk && (
        <Sheet
          open={wordsOpen}
          onClose={closeWords}
          title={t.wordsSheetTitle}
          sub={t.wordsSheetCount(foldRows.length, foldRows.filter(isFreshWord).length)}
          icon={BooksIcon}
          line={KAISEKI}
          label={t.wordsInSentence}
          className="anl-wordsheet"
          dismiss
        >
          <div style={{ '--line-color': KAISEKI }}>
            <WordsList
              analysis={focused}
              current={pointAt === -1 ? stageToken : null}
              onSelect={row => { closeWords(); selectRow(row) }}
              t={t}
              action={wordAction}
            />
          </div>
        </Sheet>
      )}

      {showResult && focused && !wide && mobileResult}

      {lookup && !wide && (
        <DictionaryLookupSheet
          key={lookupKey(lookup)}
          {...lookup}
          session={session}
          mining={mining}
          favorites={favorites}
          onClose={closeLookup}
        />
      )}

      {explainOpen && !wide && focused && (
        <ExplainSheet
          sentence={focused.text}
          translation={translation}
          explanation={focused.explanation}
          frame={focused.frame}
          analysis={focused}
          onPoint={g => { closeExplain(); openPoint(g) }}
          explaining={explainingHere}
          error={explainError[focusIndex]}
          onExplain={explainHere}
          onClose={closeExplain}
          ask={asking}
          askKey={focused.text}
          askContext={sentenceAsk}
          t={t}
        />
      )}

      {showResult && focused && !wide && (
        <DisplaySheet
          open={displayOpen}
          onClose={closeDisplay}
          display={display}
          onChange={changeDisplay}
          translationBought={translationsPath != null || Boolean(translation)}
          t={t}
        />
      )}

      {keeping && showResult && !wide && (
        <KeepSheet
          session={session}
          mining={mining}
          sentences={sentences}
          focusIndex={keeping.index}
          kept={analyzer.kept}
          title={keeping.title}
          onPin={() => analyzer.keepSentence(keeping.index)}
          onUnpin={() => analyzer.keepSentence(keeping.index)}
          t={t}
          onClose={closeKeeping}
        />
      )}

      {song && showResult && (
        <SongDeckSheet
          session={session}
          mining={mining}
          sentences={sentences}
          title={song.title}
          t={t}
          onClose={closeSong}
        />
      )}
    </main>
  )
}
