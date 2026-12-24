import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useLang } from '../../LangContext'
import { Sheet } from '../chrome/Sheet'
import { MailIcon } from '../ui/Icons'
import { apiJson } from '../../lib/api'
import { intlLocale } from '../../lib/locale'
import { playClick } from '../../lib/audio'
import { countUse } from '../../lib/screenTrail'
import { refreshSummary } from '../../stores/profileSummary'
import { closeMailbox, useMailboxOpen } from '../../stores/mailbox'
import { SEALS, DEFAULT_ART, dayOf, countdown } from '../../domain/mailbox'

// ── 郵便受け — the mailbox (plan 347) ──────────────────────────────
// The owner's pick of the canvas "Tsuji — mailbox": A+, and behind
// it the featured-card list. A phone reaches it from the pass's sheet
// (chrome/PassSheet.jsx, plan 361), the desk from its rail.
// At the head, one letter set large: the event open or next to open,
// its countdown on the art, else the newest letter (study/mailbox.py
// chooses). Under it the rest in two groups, New and Earlier, each a
// lattice of rows: a dot while unread, the kind's stamp, a caption and
// the title on one line. "Mark all read" sits on the New group's caption.
// A row, or the featured card's Read, turns the sheet to the letter,
// which marks it read; ‹ goes back to the list.
//
// The kind is told by its stamp's glyph (domain/mailbox.js's SEALS),
// never by a line's pigment. The one metal is the unread dot,
// here and on the HUD's plate.
//
// Mounted for the whole session (App.jsx), so the closed sheet reads
// nothing: /api/mailbox is asked when it opens, and the count
// outside it is /api/profile's `mailboxUnread`.

export function MailboxSheet({ session }) {
  const open = useMailboxOpen()
  if (!open) return null
  return <OpenMailbox session={session} />
}

function OpenMailbox({ session }) {
  const { t, lang } = useLang()
  const navigate = useNavigate()
  const [data, setData] = useState(null)
  const [failed, setFailed] = useState(false)
  const [reading, setReading] = useState(null)

  useEffect(() => {
    let live = true
    apiJson(`/api/mailbox?lang=${encodeURIComponent(lang)}`, session)
      .then(body => { if (live) setData(body) })
      .catch(() => { if (live) setFailed(true) })
    return () => { live = false }
  }, [session, lang])

  const day = useMemo(() => {
    const fmt = new Intl.DateTimeFormat(intlLocale(lang), { day: 'numeric', month: 'short', timeZone: 'UTC' })
    return iso => fmt.format(new Date(dayOf(iso)))
  }, [lang])

  function markRead(ids, all = false) {
    setData(d => d && {
      ...d,
      featured: d.featured && (all || ids.includes(d.featured.id)) ? { ...d.featured, unread: false } : d.featured,
      letters: d.letters.map(r => (all || ids.includes(r.id) ? { ...r, unread: false } : r)),
    })
    apiJson('/api/mailbox/read', session, { method: 'POST', body: JSON.stringify(all ? { all: true } : { ids }) })
      .then(() => refreshSummary())
      .catch(() => {})
  }

  function read(letter) {
    playClick()
    setReading(letter)
    if (letter.unread) markRead([letter.id])
  }

  function follow(letter) {
    playClick()
    countUse('mailbox', 'choose')
    closeMailbox()
    navigate(letter.action.to)
  }

  const letters = data?.letters ?? []
  const fresh = letters.filter(r => r.unread)
  const earlier = letters.filter(r => !r.unread)
  const unread = fresh.length + (data?.featured?.unread ? 1 : 0)

  return (
    <Sheet
      open
      onClose={closeMailbox}
      title={t.mbxTitle}
      sub={data ? (unread > 0 ? t.mbxUnread(unread) : t.mbxAllRead) : null}
      icon={MailIcon}
      className="mbx-sheet"
      dismiss
    >
      {reading ? (
        <Letter letter={reading} today={data?.today} day={day} onBack={() => { playClick(); setReading(null) }} onFollow={follow} />
      ) : failed ? (
        <p className="mbx-empty">{t.mbxFailed}</p>
      ) : data ? (
        <div className="mbx-body">
          {data.featured && <Featured letter={data.featured} today={data.today} day={day} onRead={read} />}
          {fresh.length > 0 && (
            <section className="mbx-group">
              <div className="mbx-group__head">
                <h3 className="sheet__cap mbx-group__cap">{t.mbxNew}</h3>
                <button type="button" className="mbx-head-act" onClick={() => { playClick(); markRead([], true) }}>
                  {t.mbxMarkAll}
                </button>
              </div>
              <Rows letters={fresh} day={day} onRead={read} />
            </section>
          )}
          {earlier.length > 0 && (
            <section className="mbx-group">
              <div className="mbx-group__head">
                <h3 className="sheet__cap mbx-group__cap">{t.mbxEarlier}</h3>
                {fresh.length === 0 && data.featured?.unread && (
                  <button type="button" className="mbx-head-act" onClick={() => { playClick(); markRead([], true) }}>
                    {t.mbxMarkAll}
                  </button>
                )}
              </div>
              <Rows letters={earlier} day={day} onRead={read} />
            </section>
          )}
        </div>
      ) : (
        <div className="mbx-body mbx-body--wait" aria-busy="true" />
      )}
    </Sheet>
  )
}

function Caption({ letter, day }) {
  const { t } = useLang()
  return <span className="mbx-r__cap">{t.mbxKinds[letter.kind]} · {day(letter.date)}</span>
}

function Featured({ letter, today, day, onRead }) {
  const { t } = useLang()
  const count = countdown(letter, today, t)
  const when = letter.kind === 'event' ? `${day(letter.opens)} – ${day(letter.closes)}` : day(letter.date)
  return (
    <article className={letter.unread ? 'mbx-feat mbx-feat--new' : 'mbx-feat'}>
      <div className="mbx-feat__art" style={{ backgroundImage: `url(${letter.image ?? DEFAULT_ART})` }}>
        {count && <span className="mbx-feat__count">{count}</span>}
        <span className="mbx-feat__seal" lang="ja" aria-hidden="true">{SEALS[letter.kind]}</span>
      </div>
      <div className="mbx-feat__body">
        <span className="sheet__cap">{t.mbxKinds[letter.kind]}</span>
        <h3 className="mbx-feat__title">{letter.title}</h3>
        <p className="mbx-feat__lead">{letter.lead}</p>
        <div className="mbx-feat__row">
          <span className="mbx-when">{when}</span>
          <button type="button" className="btn-secondary" onClick={() => onRead(letter)}>
            {t.mbxRead}
          </button>
        </div>
      </div>
    </article>
  )
}

function Rows({ letters, day, onRead }) {
  const { t } = useLang()
  return (
    <ul className="mbx-list">
      {letters.map(letter => (
        <li key={letter.id}>
          <button
            type="button"
            className={letter.unread ? 'mbx-r mbx-r--new' : 'mbx-r mbx-r--read'}
            onClick={() => onRead(letter)}
            aria-label={letter.unread ? `${letter.title} — ${t.mbxNewOne}` : letter.title}
          >
            <span className="mbx-r__dot" aria-hidden="true" />
            <span className="mbx-r__stamp" lang="ja" aria-hidden="true">{SEALS[letter.kind]}</span>
            <span className="mbx-r__body">
              <Caption letter={letter} day={day} />
              <span className="mbx-r__title">{letter.title}</span>
            </span>
          </button>
        </li>
      ))}
    </ul>
  )
}

function Letter({ letter, today, day, onBack, onFollow }) {
  const { t } = useLang()
  const count = countdown(letter, today, t)
  return (
    <div className="mbx-body mbx-letter">
      <button type="button" className="mbx-back" onClick={onBack}>‹ {t.mbxTitle}</button>
      <div className="mbx-letter__art" style={{ backgroundImage: `url(${letter.image ?? DEFAULT_ART})` }}>
        {count && <span className="mbx-feat__count">{count}</span>}
        <span className="mbx-letter__seal" lang="ja" aria-hidden="true">{SEALS[letter.kind]}</span>
      </div>
      <Caption letter={letter} day={day} />
      <h3 className="mbx-letter__title">{letter.title}</h3>
      <p className="mbx-letter__lead">{letter.lead}</p>
      {letter.kind === 'event' && (
        <dl className="mbx-facts">
          <div><dt className="sheet__cap">{t.mbxOpens}</dt><dd>{day(letter.opens)}</dd></div>
          <div><dt className="sheet__cap">{t.mbxCloses}</dt><dd>{day(letter.closes)}</dd></div>
        </dl>
      )}
      <p className="mbx-letter__body">{letter.body}</p>
      {letter.action && (
        <div className="mbx-acts">
          <button type="button" className="btn-primary" onClick={() => onFollow(letter)}>{letter.action.label}</button>
        </div>
      )}
    </div>
  )
}
