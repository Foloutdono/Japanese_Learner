import { Link, useLocation } from 'react-router-dom'
import { useLang } from '../../LangContext'
import { useProfileSummary } from '../../stores/profileSummary'
import { useCredits, openBalance } from '../../stores/credits'
import { openMailbox, mailCount } from '../../stores/mailbox'
import { closePass, usePassOpen } from '../../stores/passSheet'
import { showsCap } from '../../domain/credits'
import { xpClimb } from '../../domain/passCard'
import { countUse } from '../../lib/screenTrail'
import { playClick } from '../../lib/audio'
import { StruckMark } from '../offers/StruckMark'
import { Wave } from '../offers/icons'
import { ChevronIcon, GearIcon, MailIcon } from '../ui/Icons'
import { Sheet } from './Sheet'
import { SheetRow } from './SheetRow'

// ── 定期入れ — what the pass holds (plan 361) ───────────────────────
// The owner's pick B, "Two doors", of the canvas "Tsuji — the two bars":
// the HUD keeps two doors, where you are going and what you carry, and
// the second opens here. The gear, the envelope and the balance were
// three more targets in a bar 48px tall; each is a row a thumb finds,
// with its figure said in words. The level leads, a door to the profile
// as it was on the strip.
//
// A row that opens another sheet closes this one first: two sheets are
// never stacked over a gate.

function PassBody() {
  const { t } = useLang()
  const { pathname } = useLocation()
  const summary = useProfileSummary()
  const credits = useCredits()
  const { into, span, share } = xpClimb(summary)
  const balance = credits?.unlimited ? null : credits?.balance
  const unread = summary?.mailboxUnread ?? 0
  const leave = () => { playClick(); closePass() }
  const swap = open => () => { leave(); open() }
  const held = credits?.unlimited ? t.cardUnlimited
    : balance == null ? null
      : showsCap(balance, credits.cap) ? `${balance} ${t.balanceOf(credits.cap)}` : String(balance)
  return (
    <div className="psh">
      <Link to="/profile" className="psh-level" onClick={leave} data-guide="hud.level">
        <StruckMark xp={share} className="psh-level__mark" />
        <span className="psh-level__body">
          <span className="psh-level__n">{summary ? `${t.level} ${summary.level}` : t.profileTitle}</span>
          {summary && (
            <>
              <span className="psh-level__track" aria-hidden="true"><i style={{ width: `${share * 100}%` }} /></span>
              <span className="psh-level__left">{t.passXpLeft(Math.max(0, span - into), summary.level + 1)}</span>
            </>
          )}
        </span>
        <ChevronIcon direction="right" size={16} className="sheet-row__chev" />
      </Link>
      <SheetRow
        icon={<Wave />} label={t.passCredits} value={held}
        tone={balance != null && balance <= 5 ? 'low' : undefined}
        onClick={swap(openBalance)} data-action="pass-credits"
      />
      <SheetRow
        icon={<MailIcon size={20} />} label={t.mbxTitle}
        value={unread > 0 ? t.mbxUnread(unread > 9 ? mailCount(unread) : unread) : null} tone="new"
        onClick={swap(() => { countUse('mailbox', 'open'); openMailbox() })} data-action="pass-mailbox"
      />
      <SheetRow
        icon={<GearIcon size={20} />} label={t.settings} to="/profile/settings"
        aria-current={pathname.startsWith('/profile/settings') ? 'page' : undefined}
        onClick={leave} data-guide="hud.settings"
      />
    </div>
  )
}

export function PassSheet() {
  const { t } = useLang()
  const open = usePassOpen()
  return (
    <Sheet open={open} onClose={closePass} label={t.passLabel} className="psh-sheet">
      <PassBody />
    </Sheet>
  )
}
