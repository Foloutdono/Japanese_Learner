import { useCallback, useEffect, useRef, useState } from 'react'
import { Navigate, useLocation, useNavigate, useParams } from 'react-router-dom'
import { useLang } from '../LangContext'
import { useDesk } from '../hooks/useDesk'
import { apiJson } from '../lib/api'
import { stopwatch } from '../lib/dwell'
import { playArrival } from '../lib/audio'
import { DESK_DUELS_PATH } from '../config/tabs'
import { GAMES_PATH, OFFERED, dayKey } from '../domain/games'
import { StageHead } from '../components/chrome/StageHead'
import { Loading } from '../components/ui/Loading'
import Empty from '../components/ui/Empty'
import { Crossword } from '../components/games/Crossword'
import { Mystery } from '../components/games/Mystery'
import { Karuta } from '../components/games/Karuta'
import { Shiritori } from '../components/games/Shiritori'
import { Pieces } from '../components/games/Pieces'
import { Cross } from '../components/games/Cross'
import { GameEnd } from '../components/games/GameEnd'
import { Lives } from '../components/games/parts'

// ── 遊び — a solo game on the stage (plan 359) ─────────────────────
// The owner's six, each played as a prototype first. One screen deals the
// game (/api/games/{game}/{level}), draws it, and on its end sends the
// figure and shows what it was played on. A game costs and pays nothing,
// so no pass stands in the head: the game's own figure does.
//
// The mystery opens on the day's word, everyone's, unless the learner
// has played it (`state.free`) or asks for another.

const GAME = { crossword: Crossword, mystery: Mystery, karuta: Karuta, shiritori: Shiritori, pieces: Pieces, cross: Cross }
// A game of three mistakes shows them in the head.
const LIVED = new Set(['pieces', 'cross'])

export default function GameRun({ session }) {
  const { game, level } = useParams()
  if (!OFFERED[game]?.includes(level)) return <Navigate to={GAMES_PATH} replace />
  return <Stage key={`${game}-${level}`} game={game} level={level} session={session} />
}

function Stage({ game, level, session }) {
  const { t, lang } = useLang()
  const g = t.games
  const navigate = useNavigate()
  const { state } = useLocation()
  const desk = useDesk()
  const options = state?.options ?? {}
  // Which deal this is: a new one for each game played, `free` past the day's word.
  const [round, setRound] = useState({ n: 0, free: Boolean(state?.free) })
  const [deal, setDeal] = useState(null)
  const [failed, setFailed] = useState(false)
  const [fig, setFig] = useState(null)
  const [result, setResult] = useState(null)
  const [record, setRecord] = useState(false)
  const watch = useRef(null)

  useEffect(() => {
    const controller = new AbortController()
    const query = new URLSearchParams({ lang })
    if (game === 'mystery' && !round.free) query.set('day', dayKey())
    apiJson(`/api/games/${game}/${level}?${query}`, session, { signal: controller.signal })
      .then(body => {
        watch.current = stopwatch()
        setDeal({ n: round.n, body })
      })
      .catch(err => { if (err?.name !== 'AbortError') setFailed(true) })
    return () => {
      controller.abort()
      watch.current?.stop()
    }
  }, [game, level, lang, session, round])

  const read = useCallback(() => watch.current?.read() ?? 0, [])
  const end = useCallback(done => {
    watch.current?.stop()
    setResult(done)
    playArrival()
    apiJson(`/api/games/${game}/${level}/done`, session, { method: 'POST', body: JSON.stringify({ score: done.score, ...(done.day ? { day: done.day } : {}) }) })
      .then(kept => setRecord(Boolean(kept?.record)))
      // The game was played whatever became of its figure.
      .catch(() => {})
  }, [game, level, session])

  function again() {
    setResult(null)
    setRecord(false)
    setDeal(null)
    setFailed(false)
    setFig(null)
    setRound(r => ({ n: r.n + 1, free: true }))
  }
  const leave = () => navigate(desk ? DESK_DUELS_PATH : GAMES_PATH, { replace: true })

  const Game = GAME[game]
  const ready = deal?.n === round.n
  const aside = result || !ready ? null
    : LIVED.has(game) ? <Lives left={fig ?? 3} />
      : <span className="gms-fig">{fig ?? firstFig(game, deal.body, g)}</span>
  return (
    <main id="main-content" className="container stage gms" style={{ '--line-color': 'var(--pass-ink)' }}>
      <StageHead onLeave={leave} leaveLabel={g.all} where={g.names[game]} sub={level} keepSub pass={false} aside={aside} />
      {failed ? <Empty tone="error" message={t.errorTitle} action={{ label: t.retry, onClick: again }} />
        : !ready ? <Loading />
          : result ? <GameEnd game={game} result={result} record={record} onAgain={again} onLeave={leave} />
            : <Game key={round.n} deal={deal.body} level={level} session={session} options={options} read={read} onFig={setFig} onLives={setFig} onEnd={end} />}
    </main>
  )
}

/** What the head shows before the game has moved. */
function firstFig(game, deal, g) {
  if (game === 'crossword') return `0/${deal.words.length}`
  if (game === 'shiritori') return `0/${deal.goal}`
  if (game === 'karuta') return g.points(0)
  return deal.day ? g.dayWord : g.freeWord
}
