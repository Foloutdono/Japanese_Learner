import { useLang } from '../../LangContext'

/** What a game says over its board for a moment. */
export function Note({ note }) {
  return <p className="gms-note" role="status">{note && <span key={note.at}>{note.text}</span>}</p>
}

/** The words a game used: written, read, and what they mean. */
export function Words({ words }) {
  return (
    <ul className="gms-words">
      {words.map(w => (
        <li key={`${w.written}·${w.kana}`} className="gms-words__row">
          <span className="gms-words__jp" lang="ja">{w.written}{w.kana && w.kana !== w.written && <small>{w.kana}</small>}</span>
          <span className="gms-words__sense">{w.meaning}</span>
        </li>
      ))}
    </ul>
  )
}

/** The mistakes a game still allows, of three. */
export function Lives({ left }) {
  const { t } = useLang()
  return (
    <span className="gms-lives" role="img" aria-label={t.games.lives(left)}>
      {[0, 1, 2].map(i => <i key={i} className={i < left ? undefined : 'is-gone'} />)}
    </span>
  )
}
