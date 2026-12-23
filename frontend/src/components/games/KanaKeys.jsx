import { useEffect, useRef, useState } from 'react'
import { useLang } from '../../LangContext'
import { dialogOpen } from '../../lib/dialogOpen'
import { typeLetter, waiting } from '../../domain/kanaTyping'

// ── The games' kana keyboard (plan 359) ────────────────────────────
// The kana table as a learner knows it, a column a row of it, vowels
// down: no small kana, since a grid writes them full size. The two keys
// in や's gaps put ゛ or ゜ on the last kana typed and take it off again,
// and are printed as what they make (が, ぱ). Pressed with no kana
// waiting, they say which to type first.
//
// `onKey` is handed a kana, '゛', '゜' or 'back'; `onEnter` the physical
// Enter. On a computer the Latin keys spell the same kana (kanaTyping).
// `marks` tints a key by what the tries said of it (the mystery's).

const COLUMNS = ['あいうえお', 'かきくけこ', 'さしすせそ', 'たちつてと', 'なにぬねの', 'はひふへほ', 'まみむめも', 'や゛ゆ゜よ', 'らりるれろ', 'わをんー⌫']
const PRINTED = { '゛': 'が', '゜': 'ぱ' }

export function KanaKeys({ onKey, onEnter, onRefuse, marks = {}, disabled = false }) {
  const { t } = useLang()
  const g = t.games
  // True while a kana typed may still take an accent.
  const open = useRef(false)
  const latin = useRef('')
  const [held, setHeld] = useState('')

  function press(k) {
    if (disabled) return
    if (k === '゛' || k === '゜') {
      if (!open.current) onRefuse?.(k === '゛' ? g.plainFirst('か', 'が') : g.plainFirst('は', 'ぱ'))
      else onKey(k)
      return
    }
    open.current = k !== '⌫'
    onKey(k === '⌫' ? 'back' : k)
  }

  const act = useRef({})
  useEffect(() => { act.current = { press, onEnter, disabled } })
  useEffect(() => {
    function onKeyDown(e) {
      if (act.current.disabled || e.metaKey || e.ctrlKey || e.altKey || dialogOpen()) return
      const wait = next => { latin.current = next; setHeld(next) }
      if (e.key === 'Backspace') {
        e.preventDefault()
        const unspent = waiting(latin.current)
        wait('')
        if (!unspent) act.current.press('⌫')
      } else if (e.key === 'Enter') {
        // A button under the focus is pressed by its own Enter.
        if (e.target instanceof HTMLButtonElement || e.repeat) return
        if (latin.current === 'n') act.current.press('ん')
        wait('')
        act.current.onEnter?.()
      } else if (/^[a-zA-Z'-]$/.test(e.key)) {
        e.preventDefault()
        const { kana, held: rest } = typeLetter(latin.current, e.key)
        wait(rest)
        for (const c of kana) act.current.press(c)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  const name = k => (k === '⌫' ? g.erase : k === '゛' ? g.dakuten : k === '゜' ? g.handakuten : undefined)
  return (
    <div className="gms-keys" role="group" aria-label={g.keys} lang="ja">
      {COLUMNS.map(col => [...col].map(k => (
        <Key key={k} face={k} mark={marks[k]} name={name(k)} disabled={disabled} onPress={press} />
      )))}
      {waiting(held) && <span className="gms-keys__held" aria-hidden="true">{held}</span>}
    </div>
  )
}

function Key({ face, mark, name, disabled, onPress }) {
  const accent = PRINTED[face]
  return (
    <button
      type="button"
      className={`gms-key${accent ? ' gms-key--accent' : ''}${mark ? ` gms-key--${mark}` : ''}`}
      aria-label={name}
      disabled={disabled}
      onClick={() => onPress(face)}
    >
      {accent ?? face}
    </button>
  )
}
