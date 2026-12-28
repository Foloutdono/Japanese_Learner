import { useState } from 'react'
import { useLang } from '../../LangContext'
import { useDesk } from '../../hooks/useDesk'
import { playClick, playToggle, toggleSpeakOnReveal, useSpeakOnReveal } from '../../lib/audio'
import { reportable } from '../../lib/feedback'
import { openCardReport } from '../../stores/feedbackSheet'
import { askSetAside, settable } from '../../stores/setAside'
import { CardContentsSheet } from '../settings/CardContentsPage'
import { Sheet } from '../chrome/Sheet'
import { SheetRow, SheetSwitch } from '../chrome/SheetRow'
import { EyeOffIcon, FlagIcon, MoreIcon, PencilIcon, SlidersIcon, SpeakerIcon } from '../ui/Icons'

// ── ⋯ — this card and this run (plan 361) ────────────────────────────
// On a phone a run's head is its way out, its name and this. Everything
// else it carried is behind the three dots, in the two groups it always
// was: what is done to the card in hand, there only once it is answered
// (the flag, plan 222; setting it aside, plan 328), and how the run
// goes (the speak-on-reveal switch, the handwriting drill's, the
// Personalize panel, plan 327). On the desk (plan 370) what is done to the
// card has its two buttons in the head, a glance away, and this is how the
// run goes alone, behind the sliders; one with nothing but Personalize to
// hold opens it at once.
//
//   card     the answered card, or null before the answer
//   speaks   this run says its answer once revealed
//   writing  { on, toggle }: a kanji missed is followed by a drill
//   session  given, the Personalize row; `line` is the card's
//            (domain/cardContents.lineOf), null for one with no strip
//
// Nothing to hold, no dots.
export function RunMenu({ card = null, speaks = false, writing = null, session = null, line = null }) {
  const { t } = useLang()
  const desk = useDesk()
  const speaking = useSpeakOnReveal()
  const [open, setOpen] = useState(null)
  const close = () => setOpen(null)
  const report = reportable(card)
  const aside = settable(card)
  const run = speaks || writing || session
  if (!report && !aside && !run) return null
  // The row's own sheet comes up once this one is down.
  const go = act => () => { playClick(); close(); act() }
  const straight = desk && !speaks && !writing
  return (
    <>
      <button
        type="button" className={desk ? 'fb-flag' : 'stage__more'} aria-label={desk ? t.settingsPrefs : t.runMore} title={desk ? t.settingsPrefs : undefined}
        aria-haspopup="dialog" aria-expanded={open === 'menu'} data-action="run-menu"
        onClick={() => { playClick(); setOpen(straight ? 'personalize' : 'menu') }}
      >
        {desk ? <SlidersIcon size={16} /> : <MoreIcon size={20} />}
      </button>
      <Sheet open={open === 'menu'} onClose={close} label={t.runMore}>
        <div className="run-menu">
          {(report || aside) && <div className="run-menu__cap">{t.runMoreCard}</div>}
          {report && <SheetRow icon={<FlagIcon size={18} />} label={t.runMoreReport} onClick={go(() => openCardReport(card))} data-action="report-open" />}
          {aside && <SheetRow icon={<EyeOffIcon size={18} />} label={t.asideAsk} onClick={go(() => askSetAside(card))} data-action="set-aside-open" />}
          {run && <div className="run-menu__cap">{t.deskRunLabel}</div>}
          {speaks && (
            <SheetSwitch
              icon={<SpeakerIcon size={18} />} label={t.speakOnReveal} on={speaking}
              onToggle={() => { playToggle(); toggleSpeakOnReveal() }} data-action="speak-on-reveal"
            />
          )}
          {writing && (
            <SheetSwitch
              icon={<PencilIcon size={18} />} label={t.runMoreWriting} on={writing.on}
              onToggle={() => { playToggle(); writing.toggle() }} data-action="writing-drill"
            />
          )}
          {session && <SheetRow icon={<SlidersIcon size={18} />} label={t.settingsPrefs} onClick={go(() => setOpen('personalize'))} data-action="personalize" />}
        </div>
      </Sheet>
      {open === 'personalize' && <CardContentsSheet session={session} line={line} onClose={close} />}
    </>
  )
}
