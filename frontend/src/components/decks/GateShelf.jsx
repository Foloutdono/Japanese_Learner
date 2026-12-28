import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { apiJson } from '../../lib/api'
import { useLang } from '../../LangContext'
import { playUi } from '../../lib/audio'
import { track } from '../../lib/track'
import { deckTypeOf } from './deckTypes'
import { Loading } from '../ui/Loading'
import { ChevronIcon, PlusIcon } from '../ui/Icons'

// ── 棚 — a published deck, judged at a glance (plan 132) ────────────
// The pieces the library is made of on the desk: a deck's roundel, Follow in
// place, three of its cards as tiles, and the preview that holds them (who
// wrote it, its blurb, the way to all its cards), which the library's À la
// une draws. The Learn gate drew them too, in a shelf and a library as tall
// as its four lines, until plan 370 put both on one line under the screen
// (components/learn/LineLeaves).

/** A deck's glyph in its structure's pigment, the shelf's own roundel. */
export function DeckRoundel({ type }) {
  const { t } = useLang()
  const dt = deckTypeOf(type, t)
  return (
    <span className="wmap-roundel gate-row__roundel" lang="ja" aria-hidden="true"
      style={{ '--line-color': dt.color }}>{dt.glyph}</span>
  )
}

/** Follow, in place: the deck joins the shelf and the caller refreshes. */
export function FollowButton({ deck, session, where, onFollowed, primary = false }) {
  const { t } = useLang()
  const [busy, setBusy] = useState(false)
  function follow() {
    if (busy) return
    setBusy(true)
    playUi('click-screen-selection')
    apiJson(`/api/decks/${deck.id}/subscribe`, session, { method: 'POST' })
      .then(() => {
        track('deck_subscribe', { structure: deck.type, cards: deck.card_count, where })
        onFollowed?.(deck)
      })
      .catch(() => setBusy(false))
  }
  return (
    <button type="button" className={primary ? 'btn-primary gate-follow' : 'gate-btn gate-btn--line gate-follow'}
      onClick={follow} disabled={busy}>
      {primary && <PlusIcon size={16} />}{t.libraryFollow}
    </button>
  )
}

/** Three of a deck's cards as tiles: the front, its reading, the back. */
export function DeckSamples({ cards, size = 3 }) {
  const shown = (cards ?? []).slice(0, size)
  if (shown.length === 0) return null
  return (
    <ul className="deck-samples">
      {shown.map((card, i) => (
        <li key={card.id ?? card.raw_id ?? i} className="deck-sample">
          <span className="deck-sample__jp" lang="ja">{card.front}</span>
          {card.kana && card.kana !== card.front && <span className="deck-sample__kana" lang="ja">{card.kana}</span>}
          <span className="deck-sample__back">{card.back}</span>
        </li>
      ))}
    </ul>
  )
}

/**
 * One published deck, at a glance (the owner's "À la une" candidate):
 * drawn from its list row at once, its cards when its own answer lands.
 * `onBack` puts a way back to the list at its head (the gate's panel);
 * the library's À la une has nothing to go back to.
 */
export function DeckPreview({ deckId, listed, session, where, onBack, onFollowed }) {
  const { t, lang } = useLang()
  const navigate = useNavigate()
  const [deck, setDeck] = useState(null)

  useEffect(() => {
    let live = true
    apiJson(`/api/decks/library/${deckId}?lang=${lang}`, session)
      .then(data => { if (live) setDeck(data) })
      .catch(() => {})
    return () => { live = false }
  }, [deckId, session, lang])

  const shown = deck ?? listed
  if (!shown) return <Loading />
  const dt = deckTypeOf(shown.type, t)
  const open = `/learn/decks/library/${deckId}`

  return (
    <div className="deck-preview" style={{ '--line-color': dt.color }}>
      {(onBack || shown.followers > 0) && (
        <div className="deck-preview__top">
          {onBack && (
            <button type="button" className="gate-btn gate-btn--sm" onClick={onBack}>
              <ChevronIcon direction="left" size={16} />{t.library}
            </button>
          )}
          {shown.followers > 0 && <span className="gate-row__fig">{t.libraryFollowers(shown.followers)}</span>}
        </div>
      )}
      <div className="deck-preview__who">
        <DeckRoundel type={shown.type} />
        <span className="gate-row__names">
          <h3 className="deck-preview__name">{shown.name}</h3>
          <span className="gate-row__sub">
            {dt.label} · {t.cardsCount(shown.card_count ?? 0)}{shown.author && <> · {t.libraryBy(shown.author)}</>}
          </span>
        </span>
      </div>
      {deck ? <DeckSamples cards={deck.preview} /> : <Loading />}
      {shown.description && <p className="deck-preview__blurb">{shown.description}</p>}
      <div className="deck-preview__actions">
        {deck?.followed
          ? <Link className="btn-primary gate-follow" to={`/learn/decks/${deckId}`}>▶ {t.libraryOpen}</Link>
          : <FollowButton deck={shown} session={session} where={where} primary
              onFollowed={() => (onFollowed ? onFollowed(shown) : navigate(`/learn/decks/${deckId}`))} />}
        <Link className="gate-btn" to={open} onClick={() => playUi('click-mode-selection')}>
          {t.librarySeeCards(shown.card_count ?? 0)}<ChevronIcon direction="right" size={16} />
        </Link>
      </div>
    </div>
  )
}
