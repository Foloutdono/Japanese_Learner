import { useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useLang } from '../LangContext'
import { Bar, Leave } from '../components/chrome/Bar'
import { ConsoleBand } from '../components/chrome/Console'
import { ChevronIcon } from '../components/ui/Icons'
import { Loading } from '../components/ui/Loading'
import { stationFor } from '../config/stations'
import { refreshDuels, useDuels } from '../stores/duels'
import { apiJson } from '../lib/api'
import { intlLocale } from '../lib/locale'
import { playClick } from '../lib/audio'
import { FriendSheet } from '../components/pvp/FriendSheet'
import { EloCurve, EloMove, Verdict } from '../components/pvp/parts'
import { errorKey, hoursLeft, levelName, nameOf } from '../domain/duel'
import { useDesk } from '../hooks/useDesk'
import { shutProps, useDoors } from '../hooks/useDoors'
import { SoloGames } from '../components/games/SoloGames'
import { GAMES_PATH } from '../domain/games'

// ── 対戦 — the duels' hall (plan 279, H3) ──────────────────────────
// Behind the holder's door: the two platforms as cards (a ranked sprint
// against a stranger near your Elo, two credits; a friend, free and
// unranked), the console's band over what waits on the learner, what
// runs and what was played, the friends' door at its foot; the Elo at
// the head, its curve over the last twenty ranked duels (the owner's G1),
// and the record in a lattice at the foot. Before a first ranked duel the
// head is the Elo the learner's level starts them at, and what moves it:
// no test is asked first (plan 282). Under what waits on the learner, the
// strangers' runs waiting for an opponent that a ranked sprint could deal
// them (plan 315), each a seat to take: its cover names the price before
// « Partir » pays it, and never the score to beat before the run starts.
//
// On the desk the hall is the rail's gate of games (plan 359): the solo
// games hang under the duels, in the room the hall left empty. On a phone
// they are on Practice's other side, and the way back is wherever the
// learner came in from, there or the holder.
const STATION = stationFor('/profile/duels')

export default function DuelsScreen({ session }) {
  const { t, lang } = useLang()
  const navigate = useNavigate()
  const { data, failed } = useDuels()
  const desk = useDesk()
  const fromGames = useLocation().state?.from === GAMES_PATH
  const [sheet, setSheet] = useState(false)
  const [error, setError] = useState(null)
  const busy = useRef(false)
  // The hall settles what waits on the learner: read it fresh.
  useEffect(() => { refreshDuels() }, [])

  // A run waiting for an opponent, picked: the seat is taken, then its
  // cover. Another learner may have sat first: the hall is read again.
  function take(id) {
    if (busy.current) return
    busy.current = true
    playClick()
    setError(null)
    apiJson('/api/pvp/duels', session, { method: 'POST', body: JSON.stringify({ ranked: true, duel: id }) })
      .then(d => { refreshDuels(); navigate(`/duel/${d.id}`) })
      .catch(e => { setError(errorKey(e)); refreshDuels() })
      .finally(() => { busy.current = false })
  }

  const go = {
    ranked: () => { playClick(); navigate('/duel/new') },
    friend: () => { playClick(); setSheet(true) },
    duel: id => { playClick(); navigate(`/duel/${id}`) },
    friends: () => { playClick(); navigate('/profile/duels/friends') },
    board: () => { playClick(); navigate('/profile/duels/board') },
    take,
  }

  return (
    <main id="main-content" className="pvp" style={{ '--line-color': 'var(--pass-ink)' }}>
      <Bar code={STATION.code} title={desk ? t.games.title : t.pvpTitle} color="var(--pass-ink)" aside={fromGames ? <Leave to={GAMES_PATH}>{t.games.title}</Leave> : <Leave to="/profile">{t.profileTitle}</Leave>} />
      {data ? <Hall data={data} t={t} lang={lang} go={go} error={error} /> : failed ? <p className="pvp-run__fail">{t.pvpErrFailed}</p> : <Loading />}
      {desk && <SoloGames />}
      <FriendSheet open={sheet} onClose={() => setSheet(false)} session={session} />
    </main>
  )
}

function Hall({ data, t, lang, go, error }) {
  const [view, setView] = useState('play')
  const fig = n => n.toLocaleString(intlLocale(lang))
  const { rating } = data
  const shut = useDoors()('/duel/new')
  const play = [...data.live, ...data.toPlay]
  // A hall read before plan 315 has none.
  const waiting = view === 'play' ? (data.waiting ?? []) : []
  const rows = view === 'play' ? play : view === 'running' ? data.running : data.done
  return (
    <>
      <EloHead rating={rating} t={t} lang={lang} go={go} />
      <div className="pvp-platforms">
        <button type="button" className="pvp-platform" {...shutProps(shut, go.ranked)}>
          <span className="pvp-platform__title">{t.pvpRanked}</span>
          <span className="pvp-platform__desc">{t.pvpRankedDesc}</span>
          <span className="pvp-platform__price">{data.prices.ranked ? t.pvpCredits(data.prices.ranked) : t.pvpIncluded}<ChevronIcon direction="right" size={14} /></span>
        </button>
        <button type="button" className="pvp-platform" {...shutProps(shut, go.friend)}>
          <span className="pvp-platform__title">{t.pvpFriendDuel}</span>
          <span className="pvp-platform__desc">{t.pvpFriendDesc}</span>
          <span className="pvp-platform__price">{t.pvpFree}<ChevronIcon direction="right" size={14} /></span>
        </button>
      </div>
      <section className="pvp-console">
        <ConsoleBand
          label={t.pvpTitle}
          value={view}
          onChange={setView}
          options={[
            { key: 'play', label: `${t.pvpTabToPlay} · ${play.length + (data.waiting?.length ?? 0)}` },
            { key: 'running', label: `${t.pvpTabRunning} · ${data.running.length}` },
            { key: 'done', label: t.pvpTabDone },
          ]}
        />
        {rows.length === 0 && waiting.length === 0 && <p className="pvp-console__none">{view === 'play' ? t.pvpNoneToPlay : view === 'running' ? t.pvpNoneRunning : t.pvpNoneDone}</p>}
        {rows.map(d => <Row key={d.id} d={d} view={view} fig={fig} t={t} go={go} />)}
        {waiting.length > 0 && <p className="pvp-console__cap">{t.pvpWaitingCap}</p>}
        {waiting.map(d => <Waiting key={d.id} d={d} fig={fig} t={t} go={go} />)}
        {error && <p className="pvp-console__none pvp-error" role="alert">{t[error]}</p>}
        <button type="button" className="pvp-console__door" {...shutProps(shut, go.friends)}>
          <span className="pvp-console__door-name">{t.pvpFriendsTitle}</span>
          <span className="pvp-console__door-fig">{data.friends.count}{data.friends.requests > 0 && <> · <b className="pvp-console__door-req">{t.pvpRequestsN(data.friends.requests)}</b></>}</span>
          <ChevronIcon direction="right" size={15} />
        </button>
      </section>
      {rating.games > 0 && (
        <div className="records records--three">
          <div className="record"><b className="record__value">{rating.games}</b><span className="record__label">{t.pvpSprints}</span></div>
          <div className="record"><b className="record__value">{rating.wins}–{rating.losses}</b><span className="record__label">{t.pvpBilan}</span></div>
          <div className="record"><b className="record__value">{rating.rank ? t.pvpOrdinal(rating.rank) : '—'}</b><span className="record__label">{t.pvpOutOf(rating.of)}</span></div>
        </div>
      )}
    </>
  )
}

/** One duel in the console: who, what it stands at, the way in. */
function Row({ d, view, fig, t, go }) {
  const shut = useDoors()('/duel/new')
  const waitingRun = d.against === 'open' && d.who == null
  const who = waitingRun ? t.pvpRanked : nameOf(d.who, t)
  let what
  if (view === 'play') {
    const left = t.pvpHoursLeft(hoursLeft(d.expiresAt))
    what = d.mode === 'live' ? t.pvpLiveWaits : d.theirs != null ? `${t.pvpBeat(fig(d.theirs))} · ${left}` : left
  } else if (view === 'running') {
    // A sprint left mid-minute (the app closed, the screen left) is still
    // the learner's until its minute ends: the way back in.
    what = d.running ? t.pvpRunning
      : d.status === 'live' ? t.pvpLiveNow
      : d.status === 'lobby' ? t.pvpWaitingFor(who)
        : waitingRun ? `${t.pvpYou} ${fig(d.mine ?? 0)} · ${t.pvpNobodyYet}`
          : `${t.pvpYou} ${fig(d.mine ?? 0)} · ${t.pvpWaitingFor(who)}`
  } else {
    what = d.outcome ? `${fig(d.mine ?? 0)} – ${fig(d.theirs ?? 0)}` : t.pvpClosedRow
  }
  return (
    <div className="pvp-console__row">
      <span className="pf-line__roundel" aria-hidden="true">{who.slice(0, 1).toUpperCase()}</span>
      <span className="pvp-console__names">
        <b className="pvp-console__who">{who}</b>
        <span className="pvp-console__what">{what}</span>
      </span>
      {view === 'play' && <button type="button" className="btn-secondary pvp-console__go" {...shutProps(shut, () => go.duel(d.id))}>{d.mode === 'live' ? t.pvpEnter : t.pvpPlay}</button>}
      {view === 'running' && (d.running || d.status !== 'open') && (
        <button type="button" className="btn-secondary pvp-console__go" {...shutProps(shut, () => go.duel(d.id))}>{d.running ? t.pvpResume : t.pvpOpen}</button>
      )}
      {view === 'done' && d.outcome && (
        <button type="button" className="pvp-console__end" {...shutProps(shut, () => go.duel(d.id))}>
          <Verdict outcome={d.outcome} t={t} />
          <EloMove elo={d.elo} t={t} />
        </button>
      )}
    </div>
  )
}

/** A stranger's run waiting for an opponent (plan 315): who ran it,
 *  their Elo, how long it waits, and the seat. Never its score. */
function Waiting({ d, fig, t, go }) {
  const shut = useDoors()('/duel/new')
  const who = nameOf(d.who, t)
  return (
    <div className="pvp-console__row">
      <span className="pf-line__roundel" aria-hidden="true">{who.slice(0, 1).toUpperCase()}</span>
      <span className="pvp-console__names">
        <b className="pvp-console__who">{who}</b>
        <span className="pvp-console__what">{t.pvpEloOf(fig(d.elo))} · {t.pvpHoursLeft(hoursLeft(d.expiresAt))}</span>
      </span>
      <button type="button" className="btn-secondary pvp-console__go" {...shutProps(shut, () => go.take(d.id))}>{t.pvpPlay}</button>
    </div>
  )
}

/** The Elo at the head of the hall: the figure, the place, the curve of
 *  the last twenty ranked duels over the level's start. Before the first
 *  one, no curve: the level it starts from, and what moves it. */
function EloHead({ rating, t, lang, go }) {
  const shut = useDoors()('/duel/new')
  const fig = n => n.toLocaleString(intlLocale(lang))
  return (
    <button type="button" className="pvp-curve" {...shutProps(shut, go.board)} aria-label={`${t.pvpElo} ${fig(rating.elo)}, ${t.pvpEloBoard}`}>
      <span className="pvp-curve__head">
        <span className="pvp-curve__cap">{t.pvpElo}</span>
        <span className="pvp-curve__rank">{rating.rank ? t.pvpRankOf(rating.rank, rating.of) : t.pvpNotRanked}<ChevronIcon direction="right" size={14} /></span>
      </span>
      <b className="pvp-curve__fig">{fig(rating.elo)}{rating.provisional && <span className="pvp-curve__prov" title={t.pvpProvisional}>?</span>}</b>
      {rating.trend.length > 0 ? (
        <>
          <EloCurve trend={rating.trend} start={rating.start} label={t.pvpCurveLabel(rating.trend.length)} />
          <span className="pvp-curve__foot">
            {rating.start != null && <span className="pvp-curve__key"><i className="pvp-curve__dash" aria-hidden="true" />{t.pvpStartAt(fig(rating.start))}</span>}
            <span>{t.pvpPeak(fig(rating.peak))}</span>
          </span>
        </>
      ) : <span className="pvp-curve__from">{t.pvpEloFrom(levelName(t, rating.level))}</span>}
    </button>
  )
}
