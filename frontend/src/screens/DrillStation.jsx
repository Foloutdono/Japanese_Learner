import { useEffect, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useLang } from '../LangContext'
import { apiJson } from '../lib/api'
import { playClick } from '../lib/audio'
import { board } from '../stores/boarding'
import { useProfileSummary } from '../stores/profileSummary'
import { useDrillCount } from '../stores/drillCount'
import { Leave } from '../components/chrome/Bar'
import { Console, ConsoleTop, Chips, Chip, Seg } from '../components/chrome/Console'
import SelectionScreen from '../components/selection/SelectionScreen'
import { Loading } from '../components/ui/Loading'
import Empty from '../components/ui/Empty'
import { LEVELS } from '../domain/sentenceSource'
import { SHEET, drillPath, drillQuery } from '../domain/drill'
import { printSheet, saveSheet } from '../lib/drillSheet'
import { isNative } from '../lib/platform'
import { DownloadIcon, PrintIcon } from '../components/ui/Icons'

// ── 練習帳 — the drill's station (plans 353, 353b) ──────────────────
// Where the desk's plate, the practice sheet's « Choose the kanji », the
// mailbox's letter and a typed address lead. A sheet holds one to five
// kanji, and the learner either lets the app deal them or picks them:
//
//   - the source over the tiles: the latest answered, or a grade (its
//     met kanji first, the ones longest off a sheet first, then its
//     others: routes/drill.candidates), the learner's own grade first;
//   - the tiles: tap one to choose it, again to let it go, five at most,
//     a choice kept across the sources (a sheet may mix grades);
//   - at the foot, with nothing chosen, how many to deal (kept on the
//     device: stores/drillCount) and the departure that deals them;
//     with kanji chosen, the departure that writes those.
//
// Under the departure, a blank sheet (plan 353d): the same kanji, chosen
// or dealt, as an empty page to print and write by hand (saved as an
// image in the native shell, which has no print dialog). It counts no
// study: nothing is written in the app.
//
// The run is on the stage (screens/DrillRun.jsx); the sheet's kanji are
// its address. A sheet from a kanji run or a dictionary entry boards
// the run straight, with no stop here.

const FROM = { state: { from: '/practice/drill' } }

export default function DrillStation({ session }) {
  const { t, lang } = useLang()
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const own = useProfileSummary()?.jlptLevel
  const order = LEVELS.includes(own) ? [own, ...LEVELS.filter(l => l !== own)] : LEVELS
  const asked = params.get('src')
  const src = asked === 'recent' || LEVELS.includes(asked) ? asked : (LEVELS.includes(own) ? own : 'recent')
  const [count, setCount] = useDrillCount()
  const [picked, setPicked] = useState([])
  const [tiles, setTiles] = useState({})
  const [failed, setFailed] = useState(false)
  const [blank, setBlank] = useState(null)
  const native = isNative()

  useEffect(() => {
    if (tiles[src]) return undefined
    const controller = new AbortController()
    const q = new URLSearchParams(src === 'recent' ? { source: 'recent', lang } : { source: 'level', level: src, lang })
    apiJson(`/api/drill/candidates?${q}`, session, { signal: controller.signal })
      .then(body => setTiles(all => ({ ...all, [src]: body?.kanji ?? [] })))
      .catch(err => { if (err?.name !== 'AbortError') setFailed(true) })
    return () => controller.abort()
  }, [src, lang, session, tiles])

  function choose(key) {
    playClick()
    setParams(key === (LEVELS.includes(own) ? own : 'recent') ? {} : { src: key }, { replace: true })
  }
  function toggle(char) {
    playClick()
    setPicked(list => (list.includes(char) ? list.filter(c => c !== char) : list.length < SHEET ? [...list, char] : list))
  }
  async function makeBlank() {
    if (blank === 'busy') return
    playClick()
    setBlank('busy')
    try {
      const q = drillQuery(picked.length ? { chars: picked.join(''), lang } : { level: src === 'recent' ? null : src, count, lang })
      const body = await apiJson(`/api/drill/kanji?${q}`, session)
      const list = (body?.kanji ?? []).slice(0, SHEET)
      if (!list.length) throw new Error('no kanji')
      const now = new Date()
      const d = {
        rows: list.map(kanji => ({ kanji, cells: [] })),
        ms: 0, start: now, end: now, name: null, sheet: null, streak: null,
        marks: false, blank: true, t, lang,
      }
      const done = native ? await saveSheet(d) : await printSheet(d)
      setBlank(done === 'failed' ? 'failed' : null)
    } catch {
      setBlank('failed')
    }
  }
  function go(path) {
    board(() => navigate(path, FROM))
  }

  const list = tiles[src]
  const full = picked.length >= SHEET
  return (
    <SelectionScreen aside={<Leave to="/practice">{t.tabPractice}</Leave>}>
      <Console>
        <ConsoleTop>
          <Chips label={t.drillSourceLabel} className="drl-from">
            <Chip on={src === 'recent'} onClick={() => choose('recent')}>{t.drillRecent}</Chip>
            {order.map(key => <Chip key={key} on={src === key} onClick={() => choose(key)}>{key}</Chip>)}
          </Chips>
        </ConsoleTop>
      </Console>

      <p className="drl-pick__head" aria-live="polite">
        {picked.length ? (full ? t.drillFull : t.drillPicked(picked.length, SHEET)) : t.drillPickHint}
      </p>

      {failed && !list && (
        <Empty tone="error" message={t.notAvailable} action={{ label: t.retry, onClick: () => setFailed(false) }} />
      )}
      {!failed && !list && <Loading />}
      {list && list.length === 0 && <Empty message={t.drillNone} />}
      {list && list.length > 0 && (
        <div className="drl-pick" role="group" aria-label={t.drillChoose}>
          {list.map(k => {
            const on = picked.includes(k.char)
            return (
              <button
                key={k.char}
                type="button"
                className={`drl-tile${on ? ' is-on' : ''}${k.met ? ' is-met' : ''}`}
                aria-pressed={on}
                disabled={!on && full}
                onClick={() => toggle(k.char)}
                title={k.meaning}
              >
                <span className="drl-tile__glyph" lang="ja">{k.char}</span>
                <span className="drl-tile__gloss">{k.meaning.split(/[;,]/)[0]}</span>
                {k.met && <span className="sr-only">{t.drillMetMark}</span>}
                {on && <span className="drl-tile__n" aria-hidden="true">{picked.indexOf(k.char) + 1}</span>}
              </button>
            )
          })}
        </div>
      )}

      <div className="drl-foot">
        {picked.length > 0 ? (
          <>
            <span className="drl-foot__chosen" lang="ja" aria-hidden="true">{picked.join('')}</span>
            <button type="button" className="brd__link" onClick={() => { playClick(); setPicked([]) }}>{t.drillClear}</button>
            <button type="button" className="btn-depart drl-foot__go" onClick={() => go(drillPath({ chars: picked.join('') }))}>
              <span className="btn-depart__jp">{t.drillWriteChosen(picked.length)}</span>
            </button>
          </>
        ) : (
          <>
            <Seg
              full
              label={t.drillCountLabel}
              value={count}
              onChange={setCount}
              options={Array.from({ length: SHEET }, (_, i) => ({ key: i + 1, label: String(i + 1) }))}
            />
            <button
              type="button"
              className="btn-depart drl-foot__go"
              disabled={list?.length === 0}
              onClick={() => go(drillPath(src === 'recent' ? { count } : { level: src, count }))}
            >
              <span className="btn-depart__jp">{t.drillDeal(count)}</span>
            </button>
          </>
        )}
        <button
          type="button"
          className="brd__link drl-foot__blank"
          disabled={blank === 'busy' || (!picked.length && list?.length === 0)}
          onClick={makeBlank}
        >
          {native ? <DownloadIcon size={16} /> : <PrintIcon size={16} />}
          <span>{native ? t.drillBlankSave : t.drillBlankPrint}</span>
        </button>
        {blank === 'failed' && <p className="drl-note drl-foot__note" role="status">{t.drillBlankFailed}</p>}
      </div>
    </SelectionScreen>
  )
}
