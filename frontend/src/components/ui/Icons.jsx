// ── Shared icon set ────────────────────────────────────────
// Drawn glyphs, not emoji — same convention DictionaryDetail.jsx's
// SpeakIcon/CloseIcon and NavControls.jsx's volume/theme
// icons already established (24x24 viewBox, stroke=currentColor,
// round caps/joins) before this file existed. Centralized here so
// every screen that needs a trash can, a pencil, a chevron, etc.
// shares one definition instead of a fourth or fifth copy drifting
// out of sync. `size` defaults to 18 (a comfortable inline-with-text
// size); pass a different one where a caller needs bigger/smaller.
// All are `aria-hidden` — the accessible label always comes from the
// button/element wrapping the icon (aria-label, title, or adjacent text).

const base = {
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 2,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
  'aria-hidden': 'true',
}

export function TrashIcon({ size = 18, className }) {
  return (
    <svg {...base} width={size} height={size} className={className}>
      <polyline points="4 7 20 7" />
      <path d="M6 7l1 13a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-13" />
      <path d="M9 7V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v3" />
      <line x1="10" y1="11" x2="10" y2="17" />
      <line x1="14" y1="11" x2="14" y2="17" />
    </svg>
  )
}

export function PencilIcon({ size = 18, className }) {
  return (
    <svg {...base} width={size} height={size} className={className}>
      <path d="M12 20h9" />
      <path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4z" />
    </svg>
  )
}

export function ImportIcon({ size = 18, className }) {
  return (
    <svg {...base} width={size} height={size} className={className}>
      <path d="M12 3v12" />
      <polyline points="7 10 12 15 17 10" />
      <path d="M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2" />
    </svg>
  )
}

// The same tray, with the arrow leaving it instead of entering — so the
// pair reads as one idea seen twice rather than two unrelated glyphs.
// Deliberately mirrored on the horizontal only: the tray line stays put,
// which is what makes the direction, not the shape, carry the meaning.
export function ExportIcon({ size = 18, className }) {
  return (
    <svg {...base} width={size} height={size} className={className}>
      <path d="M12 15V3" />
      <polyline points="7 8 12 3 17 8" />
      <path d="M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2" />
    </svg>
  )
}

// Study.dc.html's assist toggles. A plus, not a bulb: these ADD a
// register to the card (the choices, the furigana) rather than offer a
// hint about it. Heavier stroke than `base` because at 14px a 2px plus
// reads as thin next to the label beside it.
export function MinusIcon({ size = 18, className }) {
  return (
    <svg {...base} width={size} height={size} className={className} strokeWidth="2.5">
      <path d="M5 12h14" />
    </svg>
  )
}

export function PlusIcon({ size = 18, className }) {
  return (
    <svg {...base} width={size} height={size} className={className} strokeWidth="2.5">
      <path d="M12 5v14" />
      <path d="M5 12h14" />
    </svg>
  )
}

export function LightbulbIcon({ size = 18, className }) {
  return (
    <svg {...base} width={size} height={size} className={className}>
      <path d="M9 18h6" />
      <path d="M10 21h4" />
      <path d="M12 3a6 6 0 0 0-4 10.5c.6.55 1 1.35 1 2.2V16h6v-.3c0-.85.4-1.65 1-2.2A6 6 0 0 0 12 3z" />
    </svg>
  )
}

export function XCircleIcon({ size = 18, className }) {
  return (
    <svg {...base} width={size} height={size} className={className}>
      <circle cx="12" cy="12" r="9" />
      <line x1="9.5" y1="9.5" x2="14.5" y2="14.5" />
      <line x1="14.5" y1="9.5" x2="9.5" y2="14.5" />
    </svg>
  )
}

export function CheckCircleIcon({ size = 18, className }) {
  return (
    <svg {...base} width={size} height={size} className={className}>
      <circle cx="12" cy="12" r="9" />
      <polyline points="8 12.5 11 15.5 16 9" />
    </svg>
  )
}

export function BoltIcon({ size = 18, className }) {
  return (
    <svg {...base} width={size} height={size} className={className} strokeLinejoin="round">
      <polygon points="13 2 4 14 11 14 10 22 20 9 13 9 13 2" fill="currentColor" stroke="none" />
    </svg>
  )
}

export function BooksIcon({ size = 18, className }) {
  return (
    <svg {...base} width={size} height={size} className={className}>
      <path d="M4 4.5A1.5 1.5 0 0 1 5.5 3H9a1.5 1.5 0 0 1 1.5 1.5v16A1.5 1.5 0 0 0 9 19H4z" />
      <path d="M14 4.5A1.5 1.5 0 0 1 15.5 3H19a1.5 1.5 0 0 1 1.5 1.5v16a1.5 1.5 0 0 0-1.5-1.5h-5z" />
      <line x1="10.5" y1="7" x2="13.5" y2="7" />
    </svg>
  )
}

export function HourglassIcon({ size = 18, className }) {
  return (
    <svg {...base} width={size} height={size} className={className}>
      <path d="M6 3h12" />
      <path d="M6 21h12" />
      <path d="M7 3c0 4 4 6 5 8-1 2-5 4-5 8" />
      <path d="M17 3c0 4-4 6-5 8 1 2 5 4 5 8" />
    </svg>
  )
}

// A note: the song (plan 215), the analyser's door to a song's decks.
export function SongIcon({ size = 18, className }) {
  return (
    <svg {...base} width={size} height={size} className={className}>
      <path d="M9 18V5l11-2v13" />
      <circle cx="6" cy="18" r="3" />
      <circle cx="17" cy="16" r="3" />
    </svg>
  )
}

export function CardIcon({ size = 18, className }) {
  return (
    <svg {...base} width={size} height={size} className={className}>
      <rect x="3" y="4" width="14" height="18" rx="2" transform="rotate(-8 10 13)" />
      <circle cx="10" cy="13" r="2.5" />
    </svg>
  )
}

export function PageIcon({ size = 18, className }) {
  return (
    <svg {...base} width={size} height={size} className={className}>
      <path d="M7 3h7l4 4v14a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1z" />
      <polyline points="14 3 14 7 18 7" />
      <line x1="9" y1="12" x2="15" y2="12" />
      <line x1="9" y1="16" x2="15" y2="16" />
    </svg>
  )
}

export function OpenBookIcon({ size = 18, className }) {
  return (
    <svg {...base} width={size} height={size} className={className}>
      <path d="M12 6c-1.5-1.3-3.6-2-6.5-2-.5 0-1 .04-1.5.1V17c.5-.06 1-.1 1.5-.1 2.9 0 5 .7 6.5 2 1.5-1.3 3.6-2 6.5-2 .5 0 1 .04 1.5.1V4.1c-.5-.06-1-.1-1.5-.1-2.9 0-5 .7-6.5 2z" />
      <line x1="12" y1="6" x2="12" y2="19" />
    </svg>
  )
}

export function InboxIcon({ size = 18, className }) {
  return (
    <svg {...base} width={size} height={size} className={className}>
      <path d="M4 12h4l1.5 3h5L16 12h4" />
      <path d="M5.5 5h13L20 12v6a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 18v-6z" />
    </svg>
  )
}

// ⋯ — what a run's head puts away (plan 361).
export function MoreIcon({ size = 20, className }) {
  return (
    <svg {...base} width={size} height={size} className={className} fill="currentColor" stroke="none">
      <circle cx="5" cy="12" r="2" />
      <circle cx="12" cy="12" r="2" />
      <circle cx="19" cy="12" r="2" />
    </svg>
  )
}

// The choices a hint adds: two of the answers, one over the other.
export function ChoicesIcon({ size = 18, className }) {
  return (
    <svg {...base} width={size} height={size} className={className}>
      <rect x="3.5" y="4" width="17" height="6.5" rx="1.8" />
      <rect x="3.5" y="13.5" width="17" height="6.5" rx="1.8" />
      <path d="M7 7.25h.01M7 16.75h.01" strokeWidth="2.6" />
    </svg>
  )
}

// 郵便受け — the mailbox's envelope (plan 347), on the pass's sheet and the desk rail.
export function MailIcon({ size = 18, className }) {
  return (
    <svg {...base} width={size} height={size} className={className}>
      <rect x="3" y="5" width="18" height="14" rx="2" />
      <path d="M3.5 7 12 13l8.5-6" />
    </svg>
  )
}

export function ImageIcon({ size = 18, className }) {
  return (
    <svg {...base} width={size} height={size} className={className}>
      <rect x="3" y="4" width="18" height="16" rx="2" />
      <circle cx="9" cy="10" r="1.7" />
      <path d="M3 17l5.5-5.5a2 2 0 0 1 2.8 0L18 18" />
    </svg>
  )
}

export function SpeakerOffIcon({ size = 18, className }) {
  return (
    <svg {...base} width={size} height={size} className={className}>
      <polygon points="4 9 8 9 12 5 12 19 8 15 4 15" fill="currentColor" stroke="none" />
      <line x1="16" y1="9" x2="21" y2="14" />
      <line x1="21" y1="9" x2="16" y2="14" />
    </svg>
  )
}

// The same cone as SpeakerOffIcon with the waves in place of the cross,
// so a mute toggle swapping one for the other moves nothing but the
// right-hand half.
// Quick answer's microphone (plan 366).
export function MicIcon({ size = 18, className }) {
  return (
    <svg {...base} width={size} height={size} className={className}>
      <rect x="9" y="3" width="6" height="11" rx="3" />
      <path d="M5.5 11.5a6.5 6.5 0 0 0 13 0" />
      <path d="M12 18v3" />
    </svg>
  )
}

export function SpeakerIcon({ size = 18, className }) {
  return (
    <svg {...base} width={size} height={size} className={className}>
      <polygon points="4 9 8 9 12 5 12 19 8 15 4 15" fill="currentColor" stroke="none" />
      <path d="M15.5 9.5a3.5 3.5 0 0 1 0 5" />
      <path d="M18 7a7 7 0 0 1 0 10" />
    </svg>
  )
}

// Moved here from DictionaryDetail.jsx in plan 052. It had no props at
// all and hardcoded `className="dict-index-bar__icon"` -- which only
// one of its four call sites actually wanted. The other three were
// borrowing a dictionary class: two inside `.decks-index-bar` (Decks
// and Today) where it was the only thing supplying a size and colour,
// and one inside `.reveal-action-btn`, where it was overriding the
// button's own colour. `size = 16` because 16 is what three of the
// four render; every site that has a CSS rule for the glyph still wins
// over the attribute, so all three of those stayed pixel-identical.
// ── 解析 — the three intakes ──
// Lines of text, a camera, a video frame: the analyser's own platforms
// (components/analysis/sources.js), drawn on the dictionary's door and
// again on the intake tiles behind it. They were four hand-rolled
// <svg> tags across two screens carrying no paint at all — no `fill`,
// no `stroke` — so the browser's default filled every closed path
// black and dropped every line: the door showed an empty ring, a black
// blob and half a camcorder. Drawn here, once, on the same `base` as
// the rest of the set.
export function TextLinesIcon({ size = 18, className }) {
  return (
    <svg {...base} width={size} height={size} className={className}>
      <line x1="4" y1="6" x2="20" y2="6" />
      <line x1="4" y1="12" x2="16" y2="12" />
      <line x1="4" y1="18" x2="12" y2="18" />
    </svg>
  )
}

// A subtitle file (plan 136): a page with its corner turned and two
// lines of text on it -- the analyser's file door beside the camera.
export function SubtitleFileIcon({ size = 18, className }) {
  return (
    <svg {...base} width={size} height={size} className={className}>
      <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" />
      <path d="M14 3v5h5" />
      <line x1="8.5" y1="13" x2="15.5" y2="13" />
      <line x1="8.5" y1="17" x2="13" y2="17" />
    </svg>
  )
}

export function CameraIcon({ size = 18, className }) {
  return (
    <svg {...base} width={size} height={size} className={className}>
      <path d="M4 8h3l2-3h6l2 3h3v11H4z" />
      <circle cx="12" cy="13" r="3.2" />
    </svg>
  )
}

export function VideoIcon({ size = 18, className }) {
  return (
    <svg {...base} width={size} height={size} className={className}>
      <rect x="3" y="6" width="13" height="12" rx="2" />
      <path d="M16 10.5 21 7.5v9l-5-3z" />
    </svg>
  )
}

export function SearchIcon({ size = 16, className }) {
  return (
    <svg {...base} width={size} height={size} className={className}>
      <circle cx="11" cy="11" r="7" />
      <path d="M21 21l-4.35-4.35" />
    </svg>
  )
}

export function EyeIcon({ size = 18, className }) {
  return (
    <svg {...base} width={size} height={size} className={className}>
      <path d="M2 12c1-3.5 5-7 10-7s9 3.5 10 7c-1 3.5-5 7-10 7S3 15.5 2 12z" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  )
}

// The drill sheet's three ways out (plan 353): handed to the system's
// share sheet, saved as a file, printed.
export function ShareIcon({ size = 18, className }) {
  return (
    <svg {...base} width={size} height={size} className={className}>
      <path d="M12 3v13" />
      <path d="M7 8l5-5 5 5" />
      <path d="M5 14v5a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-5" />
    </svg>
  )
}

export function DownloadIcon({ size = 18, className }) {
  return (
    <svg {...base} width={size} height={size} className={className}>
      <path d="M12 4v11" />
      <path d="M7 10l5 5 5-5" />
      <path d="M5 20h14" />
    </svg>
  )
}

export function PrintIcon({ size = 18, className }) {
  return (
    <svg {...base} width={size} height={size} className={className}>
      <path d="M7 9V3h10v6" />
      <rect x="3" y="9" width="18" height="8" rx="2" />
      <path d="M7 14h10v7H7z" />
    </svg>
  )
}

export function EyeOffIcon({ size = 18, className }) {
  return (
    <svg {...base} width={size} height={size} className={className}>
      <path d="M3 3l18 18" />
      <path d="M10.6 5.1A10.6 10.6 0 0 1 12 5c5 0 9 3.5 10 7-.4 1.4-1.2 2.7-2.2 3.8" />
      <path d="M6.2 6.2C4.2 7.5 2.7 9.5 2 12c1 3.5 5 7 10 7 1.4 0 2.7-.25 3.9-.7" />
      <path d="M9.5 10a3 3 0 0 0 4.2 4.2" />
    </svg>
  )
}

// Eight disconnected straight teeth around a separate rim circle used
// to fight itself at small sizes: each tooth's round-capped stub read
// as its own little nub rather than part of one shape, and the teeth
// met the rim at a slightly different radius than the rim itself, so
// the join looked notched instead of flush. One continuous scalloped
// outline (the rim and the teeth are the same path) reads as a single
// cog even at the 17px the header renders it.
export function GearIcon({ size = 18, className }) {
  return (
    <svg {...base} width={size} height={size} className={className}>
      <circle cx="12" cy="12" r="2.6" />
      <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82V15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
    </svg>
  )
}

// Three sliders: the dictionary's search options (how strictly, where),
// the toggle beside 部 in the field.
export function SlidersIcon({ size = 16, className }) {
  return (
    <svg {...base} width={size} height={size} className={className}>
      <path d="M4 6h10M18 6h2M4 12h2M10 12h10M4 18h12M20 18h0" />
      <circle cx="16" cy="6" r="2" />
      <circle cx="8" cy="12" r="2" />
      <circle cx="18" cy="18" r="2" />
    </svg>
  )
}

export function CheckIcon({ size = 14, className }) {
  return (
    <svg {...base} width={size} height={size} className={className} strokeWidth={2.5}>
      <polyline points="4 12.5 9.5 18 20 6" />
    </svg>
  )
}

// The entry's ✕ (moved from dictionary/DictionaryDetail.jsx in plan
// 123): the plate's roundel draws it, and so does every door a desk's
// column opens (chrome/DeskDock). Sized by .dict-icon, as it always was.
export function CloseIcon() {
  return (
    <svg
      className="dict-icon"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <line x1="6" y1="6" x2="18" y2="18" />
      <line x1="18" y1="6" x2="6" y2="18" />
    </svg>
  )
}

export function CrossIcon({ size = 14, className }) {
  return (
    <svg {...base} width={size} height={size} className={className} strokeWidth={2.5}>
      <line x1="5" y1="5" x2="19" y2="19" />
      <line x1="19" y1="5" x2="5" y2="19" />
    </svg>
  )
}

export function WarningIcon({ size = 18, className }) {
  return (
    <svg {...base} width={size} height={size} className={className}>
      <path d="M12 3.5l10 17.5H2z" />
      <line x1="12" y1="9.5" x2="12" y2="14" />
      <circle cx="12" cy="17.3" r="0.15" fill="currentColor" stroke="currentColor" strokeWidth="1.6" />
    </svg>
  )
}

// The old version drew its arrowhead as a bare right-angled corner
// ("4 4 4 10 10 10"), which reads as a stray bracket next to the arc
// rather than as an arrow — the mark looked broken at every size. This
// is one continuous arc with a real chevron head at the tail, pointing
// the way the stroke travels.
export function UndoIcon({ size = 18, className }) {
  return (
    <svg {...base} width={size} height={size} className={className}>
      <path d="M3.5 9a9 9 0 1 0 2.1-3.1L3 8" />
      <polyline points="3 2.5 3 8 8.5 8" />
    </svg>
  )
}

// Two things trading places (plan 170, 入門's sentence: the two tagged
// words swapped, the meaning kept).
export function SwapIcon({ size = 18, className }) {
  return (
    <svg {...base} width={size} height={size} className={className}>
      <polyline points="16 3 20 7 16 11" />
      <path d="M4 7h16" />
      <polyline points="8 21 4 17 8 13" />
      <path d="M20 17H4" />
    </svg>
  )
}

// One flexible chevron/arrow for every left/right/up/down mark in the
// app — TopBar's back button, the peek handle, review/exam prev-next
// nav, and expand/collapse rows all used to render a different
// font-dependent text glyph each (← ▾ ‹ › ﹀ ︿); one real vector
// path renders identically everywhere instead.
export function ChevronIcon({ direction = 'left', size = 18, className }) {
  const points = {
    left:  '15 5 8 12 15 19',
    right: '9 5 16 12 9 19',
    up:    '5 15 12 8 19 15',
    down:  '5 9 12 16 19 9',
  }[direction]
  return (
    <svg {...base} width={size} height={size} className={className} strokeWidth={2.5}>
      <polyline points={points} />
    </svg>
  )
}

// The text rolling up its card (plan 258): lines passing, the middle one
// the one being read, an arrow for the way they go.
export function RollIcon({ size = 18, className }) {
  return (
    <svg {...base} width={size} height={size} className={className}>
      <path d="M4 7h9" opacity="0.45" />
      <path d="M4 12h9" />
      <path d="M4 17h9" opacity="0.45" />
      <path d="M19 18V6" />
      <polyline points="16 9 19 6 22 9" />
    </svg>
  )
}

export function PlayIcon({ size = 14, className }) {
  return (
    <svg {...base} width={size} height={size} className={className} strokeLinejoin="round">
      <polygon points="6 3.5 20 12 6 20.5" fill="currentColor" stroke="none" />
    </svg>
  )
}

// Paired with PlayIcon for the exam's audio player — same filled,
// stroke-less treatment so play and pause read as one control that
// swaps its face rather than two different-weight glyphs.
export function PauseIcon({ size = 14, className }) {
  return (
    <svg {...base} width={size} height={size} className={className}>
      <rect x="6" y="4" width="4" height="16" rx="1" fill="currentColor" stroke="none" />
      <rect x="14" y="4" width="4" height="16" rx="1" fill="currentColor" stroke="none" />
    </svg>
  )
}

// "Come back to this one" in the exam's answer sheet. Outlined when
// the question isn't flagged, filled when it is — so the state lives
// in the glyph itself and not only in the colour around it.
export function FlagIcon({ size = 16, filled = false, className }) {
  return (
    <svg {...base} width={size} height={size} className={className}>
      <path d="M5.5 21V3.8" />
      <path
        d="M5.5 4.2h11.8l-2.4 4.1 2.4 4.1H5.5z"
        fill={filled ? 'currentColor' : 'none'}
      />
    </svg>
  )
}

// `filled` is the mark as it always was; false is the same star as an
// outline — the dictionary plate's ★ before it is pressed (plan 093),
// the way FlagIcon draws its two states.
export function StarIcon({ size = 16, filled = true, className }) {
  return (
    <svg {...base} width={size} height={size} className={className} strokeLinejoin="round">
      <polygon
        points="12 2.5 15 9 22 10 17 15 18.2 21.8 12 18.5 5.8 21.8 7 15 2 10 9 9"
        fill={filled ? 'currentColor' : 'none'}
        stroke={filled ? 'none' : 'currentColor'}
      />
    </svg>
  )
}

// ── The analyser's transport (plan 134) ──
// The desk's player bar under a video Passage: the sentence before or
// after (a filled triangle against a bar, PlayIcon's weight), the
// sentence again, the sentence on a loop, a stop at each sentence's
// end, and the line following the clock.
export function SkipIcon({ direction = 'next', size = 16, className }) {
  const back = direction === 'prev'
  return (
    <svg {...base} width={size} height={size} className={className}>
      <polygon points={back ? '18 5 9 12 18 19' : '6 5 15 12 6 19'} fill="currentColor" stroke="none" />
      <line x1={back ? 6 : 18} y1="5" x2={back ? 6 : 18} y2="19" />
    </svg>
  )
}

// Two chevrons on: the extra service, a few more new cards a day (増発,
// plan 343, the rush sheet's ring).
export function ForwardIcon({ size = 18, className }) {
  return (
    <svg {...base} width={size} height={size} className={className}>
      <polyline points="5 6 11 12 5 18" />
      <polyline points="13 6 19 12 13 18" />
    </svg>
  )
}

export function ReplayIcon({ size = 16, className }) {
  return (
    <svg {...base} width={size} height={size} className={className}>
      <path d="M3 12a9 9 0 1 0 3-6.7" />
      <polyline points="3 3.5 3 9 8.5 9" />
    </svg>
  )
}

// What a rating does to a ladder point (plan 198, CardPanel's walk): ask
// it again -- a turn, clockwise, the way a clock goes back to its start --
// or go down the line to the next stop, or back up it to the relapse.
export function RetryIcon({ size = 16, className }) {
  return (
    <svg {...base} width={size} height={size} className={className} strokeWidth={2.4}>
      <path d="M21 12a9 9 0 1 1-9-9c2.52 0 4.93 1 6.74 2.74L21 8" />
      <path d="M21 3v5h-5" />
    </svg>
  )
}

export function ArrowIcon({ direction = 'down', size = 16, className }) {
  const paths = {
    down:  ['M12 5v14', 'm19 12-7 7-7-7'],
    up:    ['m5 12 7-7 7 7', 'M12 19V5'],
    right: ['M5 12h14', 'm12 5 7 7-7 7'],
  }[direction]
  return (
    <svg {...base} width={size} height={size} className={className} strokeWidth={2.4}>
      {paths.map(d => <path key={d} d={d} />)}
    </svg>
  )
}

export function LoopIcon({ size = 16, className }) {
  return (
    <svg {...base} width={size} height={size} className={className}>
      <polyline points="17 2 21 6 17 10" />
      <path d="M3 11V9a3 3 0 0 1 3-3h15" />
      <polyline points="7 22 3 18 7 14" />
      <path d="M21 13v2a3 3 0 0 1-3 3H3" />
    </svg>
  )
}

// Two pause bars standing on a line's end: "stop when the sentence does".
export function PauseEachIcon({ size = 16, className }) {
  return (
    <svg {...base} width={size} height={size} className={className}>
      <line x1="8" y1="5" x2="8" y2="15" />
      <line x1="14" y1="5" x2="14" y2="15" />
      <line x1="3" y1="20" x2="21" y2="20" />
    </svg>
  )
}

export function FollowIcon({ size = 16, className }) {
  return (
    <svg {...base} width={size} height={size} className={className}>
      <circle cx="12" cy="12" r="3.5" />
      <line x1="12" y1="2" x2="12" y2="6" />
      <line x1="12" y1="18" x2="12" y2="22" />
      <line x1="2" y1="12" x2="6" y2="12" />
      <line x1="18" y1="12" x2="22" y2="12" />
    </svg>
  )
}

// The video folded away (plan 134): a frame with a small one in its corner.
export function FoldVideoIcon({ size = 16, className }) {
  return (
    <svg {...base} width={size} height={size} className={className}>
      <rect x="3" y="5" width="18" height="14" rx="2" />
      <rect x="12" y="11" width="7" height="6" rx="1" />
    </svg>
  )
}

// ⓘ — what a part asks, opened on the exam's page (plan 171).
export function InfoIcon({ size = 16, className }) {
  return (
    <svg {...base} width={size} height={size} className={className}>
      <circle cx="12" cy="12" r="8.5" />
      <line x1="12" y1="11" x2="12" y2="16.5" />
      <line x1="12" y1="7.6" x2="12" y2="8" />
    </svg>
  )
}

// A message: a speech balloon with two lines in it, Settings' 「Nous
// écrire」 row (plan 222).
export function MessageIcon({ size = 16, className }) {
  return (
    <svg {...base} width={size} height={size} className={className}>
      <path d="M4 5h16v11H9.5L4 20z" />
      <line x1="8" y1="9" x2="16" y2="9" />
      <line x1="8" y1="12.5" x2="13" y2="12.5" />
    </svg>
  )
}

// The answer sheet: a page of bubbles and their lines (plan 171).
export function SheetIcon({ size = 18, className }) {
  return (
    <svg {...base} width={size} height={size} className={className}>
      <rect x="5" y="3.5" width="14" height="17" rx="1.5" />
      <circle cx="9" cy="8.5" r="1.3" />
      <circle cx="9" cy="12.5" r="1.3" />
      <circle cx="9" cy="16.5" r="1.3" />
      <line x1="12.5" y1="8.5" x2="16" y2="8.5" />
      <line x1="12.5" y1="12.5" x2="16" y2="12.5" />
      <line x1="12.5" y1="16.5" x2="16" y2="16.5" />
    </svg>
  )
}

// A grammar point's construction (plan 235): a slot, joined to the
// pattern by a plus -- the lesson's formula drawn as its head's glyph.
export function SlotsIcon({ size = 18, className }) {
  return (
    <svg {...base} width={size} height={size} className={className}>
      <rect x="2" y="7.5" width="6" height="9" rx="1.5" strokeDasharray="2 1.6" />
      <rect x="16" y="7.5" width="6" height="9" rx="1.5" />
      <line x1="12" y1="9.6" x2="12" y2="14.4" />
      <line x1="9.6" y1="12" x2="14.4" y2="12" />
    </svg>
  )
}

// A point and the points it is made of (plan 364): one plate over two,
// joined; turned over, the points it goes into.
export function BranchIcon({ size = 18, className, up = false }) {
  return (
    <svg {...base} width={size} height={size} className={className}>
      <g transform={up ? 'rotate(180 12 12)' : undefined}>
        <rect x="7.5" y="3.5" width="9" height="5.5" rx="1.5" />
        <rect x="2.5" y="15" width="7.5" height="5.5" rx="1.5" />
        <rect x="14" y="15" width="7.5" height="5.5" rx="1.5" />
        <path d="M12 9v3M6.25 15v-3h11.5v3" />
      </g>
    </svg>
  )
}

// A table of forms (plan 235): a header column beside three rows.
export function TableIcon({ size = 18, className }) {
  return (
    <svg {...base} width={size} height={size} className={className}>
      <rect x="3.5" y="4.5" width="17" height="15" rx="1.5" />
      <line x1="3.5" y1="9.5" x2="20.5" y2="9.5" />
      <line x1="3.5" y1="14.5" x2="20.5" y2="14.5" />
      <line x1="9.5" y1="4.5" x2="9.5" y2="19.5" />
    </svg>
  )
}

// ── Settings' list (plan 182) ──
// One glyph a row, so the list reads by its left edge before its words.
// On the same `base` as the rest of the set.

// A screen: the display row (theme and language).
export function MonitorIcon({ size = 18, className }) {
  return (
    <svg {...base} width={size} height={size} className={className}>
      <rect x="3" y="4" width="18" height="12" rx="1.8" />
      <path d="M9 20h6M12 16v4" />
    </svg>
  )
}

// A bell: the reminders.
export function BellIcon({ size = 18, className }) {
  return (
    <svg {...base} width={size} height={size} className={className}>
      <path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 1.5h-15z" />
      <path d="M10 20.5a2.2 2.2 0 0 0 4 0" />
    </svg>
  )
}

// A head and shoulders: the account.
export function UserIcon({ size = 18, className }) {
  return (
    <svg {...base} width={size} height={size} className={className}>
      <circle cx="12" cy="8" r="3.6" />
      <path d="M4.5 20.5a7.5 7.5 0 0 1 15 0" />
    </svg>
  )
}

// A month's page with its two rings: the agenda (plan 181).
export function CalendarIcon({ size = 18, className }) {
  return (
    <svg {...base} width={size} height={size} className={className}>
      <rect x="3.5" y="5" width="17" height="15.5" rx="2" />
      <path d="M3.5 10h17M8 3v4M16 3v4" />
    </svg>
  )
}
