import { useCallback, useEffect, useRef, useState } from 'react'

/** A word over a game, gone by itself: [note, say]. */
export function useNote() {
  const [note, setNote] = useState(null)
  const timer = useRef(null)
  const say = useCallback((text, ms = 2000) => {
    clearTimeout(timer.current)
    setNote({ text, at: Date.now() })
    timer.current = setTimeout(() => setNote(null), ms)
  }, [])
  useEffect(() => () => clearTimeout(timer.current), [])
  return [note, say]
}

/** setTimeout for a game: every one still waiting is dropped when it is left. */
export function useLater() {
  const all = useRef(new Set())
  useEffect(() => {
    const waiting = all.current
    return () => waiting.forEach(clearTimeout)
  }, [])
  return useCallback((fn, ms) => {
    const id = setTimeout(() => { all.current.delete(id); fn() }, ms)
    all.current.add(id)
    return () => { clearTimeout(id); all.current.delete(id) }
  }, [])
}

/** The class of a mistake's shake, by how many there were: two names for one
    movement, so the second in a row moves too. */
export const shaken = n => (n ? (n % 2 ? ' gms-shake' : ' gms-shake gms-shake--again') : '')
