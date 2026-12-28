import { createContext } from 'react'

// ── 机 — whether a run stands in the desk's frame (plans 126, 370) ──
// True inside a StudyStage on the desk: one head across the window, the
// card as a closed page in the middle of it, and once it is answered the
// page and the one beside it, with the rating keys under both
// (components/study/StudyStage.jsx). What a run draws in its own column on
// a phone reads it to stand where the frame wants it: the rating bar and
// the hints in the foot, the revealed card as the left page. False on
// every phone, and on the exam's runner, which has a frame of its own.
export const RunPanelsContext = createContext(false)

// The frame's foot: the element under the pages, where the turn, the hints
// and the rating keys stand (each portals itself there). Null until it is
// on the page, and wherever there is no frame.
export const RunFootContext = createContext(null)

// The card in hand, for the parts of the frame that say something of it:
// what each rating would do (RatingBar), how far through learning it is
// (CardTransition), and its meaning at the head of the page beside it
// (stores/deskEntry). Null for a run whose sentences are not cards.
export const RunCardContext = createContext(null)

// ── 上下 — whether a run wears the console on a phone (plan 174) ──
// True inside a StudyStage below the desk that keeps a tally: the run's
// meter under the head and the level on the floor
// (components/study/RunConsole.jsx, the owner's pick "console C
// refined"). The run's own hairline (QuizComponents' DeckProgress,
// Today's) reads it and draws nothing there: the meter is the run's
// progress, and two bars under one head said it twice.
export const RunConsoleContext = createContext(false)
