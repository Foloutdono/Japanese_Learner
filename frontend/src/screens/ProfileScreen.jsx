import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { apiFetch, apiJson } from '../lib/api'
import { keepCachedJson, lastCachedJson } from '../lib/cachedJson'
import { GATE_PATHS, STORE_PATHS } from '../lib/warm'
import { peekSummary } from '../stores/profileSummary'
import { peekStore } from '../stores/remote'
import { useLang } from '../LangContext'
import { Loading } from '../components/ui/Loading'
import { WarningIcon } from '../components/ui/Icons'
import { ProfileCard } from '../components/pass/LearnerCard'
import { Guide } from '../components/guide/Guide'
import { useGuide } from '../hooks/useGuide'
import { useDesk } from '../hooks/useDesk'
import { StampBook, Records, ProfileDoors, TicketsDoor, RecapDoor, AgendaDoor, HolderDoors } from '../components/profile/ProfileBlocks'
import { Banzuke } from '../components/profile/Banzuke'
import { LineLedger } from '../components/profile/LineLedger'
import { useAgenda } from '../stores/agenda'
import { DuelsInsert } from '../components/pvp/DuelsInsert'
import { MissionsInsert } from '../components/missions/Missions'
import { ReferralDoor } from '../components/referral/Referral'

// ── 定期入れ — the pass holder (canvas Profile + ProfileInserts) ──
// The profile is the pass, and everything under it is an insert tucked
// behind it in the holder: the two doors (Statistics, Settings), the
// stamp book, the tickets and the agenda, the records, the ride
// ledger, the ranking. No bar
// and no headings — the pass names the screen, and every insert names
// itself. The pass's back — the ghost train and the status — is the
// status sheet off the HUD's station panel now (plan 074); the pass
// itself prints the balance on its footer.
//
// Plan 143 (the owner's pick A of the profile canvas) tightened the
// holder rather than refilling it: the same inserts, a third of the
// phone's height gone. The footer is the door to the balance sheet,
// which carries the offer, so the "See the pass" button that stood
// alone between the pass and the stamps went with it; the records
// print three figures three across; the lines are rows; the ranking
// shows five. The doors stand straight under the pass (the owner's
// call after the first round): they are the ways out of the holder,
// and at the foot of the lines they were a scroll away.
//
// Plan 248 (the owner's pick A 一望 of the canvas "Tsuji — the profile
// on the desk") fitted the desk's holder to the window: the same two
// leaves, whole from the narrowest desk, with the stamp book's figures
// in the records' lattice and both rankings on one board.

// ── Mock fallback ─────────────────────────────────────────
// Kept in sync with profile.py's real response shape so a backend
// hiccup degrades to a believable screen instead of a blank one.
// Still a function, not a constant: the calendar below is relative to
// today and would otherwise freeze at module load. The boards ask for
// five (lib/warm.js's GATE_PATHS).

function buildMockProfile() {
  const counts = [24, 31, 18, 40, 12, 0, 22, 27, 35, 19, 0, 41, 26, 0, 0, 33, 0, 21, 29, 38, 17, 25, 30, 44, 12, 36, 28, 24, 9, 31, 18, 40, 12, 7]
  const now = new Date()
  const calendar = []
  for (let i = counts.length - 1; i >= 0; i--) {
    const d = new Date(now)
    d.setDate(now.getDate() - i)
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
    const count = counts[counts.length - 1 - i]
    if (count) calendar.push({ date: key, count })
  }
  return {
    username: 'Aiko',
    level: 12,
    xp: 3420,
    xpPrevLevel: 3000,
    xpForNext: 4000,
    streak: 14,
    streakLongest: 21,
    totalReviews: 842,
    bestQualityStreak: 12,
    retention: 0.91,
    onboardedAt: new Date(now.getFullYear(), now.getMonth() - 6, 3).toISOString(),
    week: calendar.slice(-7),
    calendar,
  }
}

// Usernames here are proper nouns, not translatable copy.
const MOCK_LEADERBOARD = {
  entries: [
    { rank: 1, username: 'Haruto', level: 24, xp: 9800 },
    { rank: 2, username: 'Mei',    level: 21, xp: 8600 },
    { rank: 3, username: 'Sora',   level: 19, xp: 3740 },
    { rank: 4, username: 'Aiko',   level: 12, xp: 3420 },
    { rank: 5, username: 'Kenji',  level: 11, xp: 3100 },
  ],
  me: { rank: 4, username: 'Aiko', level: 12, xp: 3420 },
}
const MOCK_WEEK_LEADERBOARD = {
  entries: [
    { rank: 1, username: 'Mei',    level: 21, xp: 1240 },
    { rank: 2, username: 'Haruto', level: 24, xp: 1180 },
    { rank: 3, username: 'Aiko',   level: 12, xp: 960 },
    { rank: 4, username: 'Sora',   level: 19, xp: 720 },
    { rank: 5, username: 'Kenji',  level: 11, xp: 610 },
  ],
  me: { rank: 3, username: 'Aiko', level: 12, xp: 960 },
}

export default function ProfileScreen({ session }) {
  const navigate = useNavigate()
  const { t, lang } = useLang()
  // 予熱 (plan 292): the gate is drawn at once on the last answers kept
  // -- the HUD's /api/profile, the boards lib/warm.js asked behind Today
  // or the last visit kept, the map's stats -- and asks again behind them.
  const [profile, setProfile]         = useState(peekSummary)
  const [leaderboard, setLeaderboard] = useState(() => lastCachedJson(GATE_PATHS.board, session) ?? null)
  const [weekBoard, setWeekBoard]     = useState(() => lastCachedJson(GATE_PATHS.week, session) ?? null)
  const [stats, setStats]             = useState(() => peekStore(STORE_PATHS.stats))
  const [stale, setStale]             = useState(false)
  // The week Settings › Agenda keeps (plan 181), shared with Today's
  // figure and the native reminders.
  const { blocks: agenda }            = useAgenda()

  useEffect(() => {
    apiFetch('/api/profile', session)
      .then(r => (r.ok ? r.json() : Promise.reject()))
      .then(setProfile)
      // An answer kept is a truer picture than the mock.
      .catch(() => { setProfile(p => p ?? buildMockProfile()); setStale(true) })

    apiFetch(GATE_PATHS.board, session)
      .then(r => (r.ok ? r.json() : Promise.reject()))
      .then(board => { keepCachedJson(GATE_PATHS.board, session, board); setLeaderboard(board) })
      .catch(() => {
        setLeaderboard(b => b ?? MOCK_LEADERBOARD)
        setWeekBoard(b => b ?? MOCK_WEEK_LEADERBOARD)
        setStale(true)
      })

    // The week side of the board is optional: without it the board
    // simply has no toggle, so its failure never marks the screen stale.
    apiJson(GATE_PATHS.week, session)
      .then(board => { keepCachedJson(GATE_PATHS.week, session, board); setWeekBoard(board) })
      .catch(() => {})

    // The ride ledger reads the same stats the map does; a failed
    // fetch leaves the ledger as it was (out, with none kept), never
    // the profile.
    apiJson(STORE_PATHS.stats, session)
      .then(setStats)
      .catch(() => {})
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const loading = !profile || !leaderboard

  // 案内 — once the pass has printed (plan 100).
  const guide = useGuide('profile', !loading && Boolean(profile))
  const desk = useDesk()

  // Each insert once, so the phone's column and the desk's two are the
  // same objects in the same order — only the holder differs, and on the
  // desk (plan 248) the stamp book's three figures, which open the
  // records' lattice there.
  const inserts = loading ? null : {
    stale: stale && (
      <p className="hint profile__stale" role="status">
        <WarningIcon size={14} className="profile__stale-glyph" />
        {t.profileStale}
      </p>
    ),
    // The card (plan 173): face up, its back a touch away -- the
    // balance, the journey and the contract printed there, each a door,
    // and the holder's name renamed in place on its signature strip.
    pass: (
      <ProfileCard
        profile={profile}
        session={session}
        onUsernameChange={(name, field = 'username') => setProfile(p => ({ ...p, [field]: name }))}
      />
    ),
    stamps: (
      <StampBook
        calendar={profile.calendar ?? profile.week}
        streak={profile.streak}
        longest={profile.streakLongest}
        t={t}
        lang={lang}
        figures={!desk}
      />
    ),
    // 記念切符 (plan 191): the tickets the streak earned, behind the
    // stamp book they were earned in.
    tickets: <TicketsDoor t={t} navigate={navigate} count={profile.tickets?.length ?? 0} />,
    // 週報 · 月報 (plan 345): the recap, beside the tickets the same
    // days earned.
    recap: <RecapDoor t={t} navigate={navigate} />,
    // 時間割 (plan 202): the door to the agenda, under the tickets'.
    agenda: <AgendaDoor t={t} navigate={navigate} blocks={agenda} />,
    // Three figures: the reviews, the retention, the best perfect run --
    // on the desk after the stamp book's three.
    records: <Records profile={profile} t={t} lang={lang} book={desk} />,
    ledger: stats && <LineLedger stats={stats} t={t} lang={lang} navigate={navigate} />,
    // Statistics and Settings — the phone's; the desk's rail hangs both
    // under the lit gate.
    doors: <ProfileDoors t={t} navigate={navigate} />,
    // The tickets' and the agenda's doors as one lattice under the card:
    // the desk's (plan 248).
    holderDoors: <HolderDoors t={t} navigate={navigate} count={profile.tickets?.length ?? 0} blocks={agenda} />,
    board: <Banzuke all={leaderboard} week={weekBoard} t={t} lang={lang} both={desk} session={session} />,
    // 対戦 (plan 279): the door to the duels under the holder's own
    // (E1), the Elo laid out under it once there is one (L1).
    duels: <DuelsInsert t={t} lang={lang} navigate={navigate} />,
    // 任務 (plan 331): the plates and the discoveries.
    missions: <MissionsInsert session={session} />,
    // 縁 (plan 332): the referral's door, under the duels'; everything
    // behind it in one sheet.
    referral: <ReferralDoor session={session} />,
  }

  return (
    <main id="main-content" className="profile">
      {loading && <Loading />}
      {guide.open && !loading && <Guide gate="profile" onEnd={guide.onEnd} />}

      {inserts && (desk ? (
        // 机 — the desk (plan 113): the holder opened flat, the pass and
        // its stamp book on the left, at the phone's own size since plan
        // 115 (--desk-side-w), the record taking the rest on the right. The
        // phone's inserts, split after the stamps — so a screen reader, the
        // Tab key and the guide walk the card, the stamps and the record in
        // the phone's order — less the doors the rail already holds
        // (plan 143; the duels', plan 279). Since plan 248 the tickets' and the agenda's doors
        // stand straight under the card, one lattice of two slim rows, and
        // the two columns end together, whole in the window.
        <>
          {inserts.stale}
          <div className="desk-profile">
            <div className="desk-profile__col">
              {inserts.pass}
              {inserts.holderDoors}
              {inserts.stamps}
              {inserts.missions}
              {inserts.referral}
            </div>
            <div className="desk-profile__col">
              {inserts.records}
              {inserts.ledger}
              {inserts.board}
            </div>
          </div>
        </>
      ) : (
        <>
          {inserts.stale}
          {inserts.pass}
          {inserts.doors}
          {inserts.duels}
          {inserts.referral}
          {inserts.stamps}
          {inserts.missions}
          {inserts.tickets}
          {inserts.recap}
          {inserts.agenda}
          {inserts.records}
          {inserts.ledger}
          {inserts.board}
        </>
      ))}
    </main>
  )
}
