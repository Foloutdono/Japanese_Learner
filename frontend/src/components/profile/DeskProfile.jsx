import { Link } from 'react-router-dom'
import { Banzuke } from './Banzuke'
import { LineLedger } from './LineLedger'
import { StampBook } from './ProfileBlocks'
import { MissionsInsert } from '../missions/Missions'
import { ReferralDoor } from '../referral/Referral'
import { AGENDA_PATH } from '../agenda/AgendaNext'
import { durationParts, weekShare } from '../../domain/agenda'
import { intlLocale } from '../../lib/locale'

// ── 机 — the learner's own page (plan 370) ───────────────────────
// The owner's pick A of "Tsuji: the computer version, redrawn": the card
// lies large on the print, the three figures a learner looks for beside it
// at the size of a headline, and the ways out of the holder under them. A
// spread opens below: how far each line has come and the plates on its left
// page, the ranking and the month's stamps on its right. It replaces the
// holder's two columns of ten boxes (plans 113, 248).
function Figure({ value, unit = '', says, also = null, lang }) {
  return (
    <div className="desk-self__fig">
      <dd className="desk-self__n">{typeof value === 'number' ? `${value.toLocaleString(intlLocale(lang))}${unit}` : '—'}</dd>
      <dt className="desk-self__of">{says}{also && <small>{also}</small>}</dt>
    </div>
  )
}

function Doors({ profile, agenda, t }) {
  const { total } = weekShare(agenda ?? [])
  const { h, m } = durationParts(total)
  const tickets = profile.tickets?.length ?? 0
  return (
    <nav className="desk-self__doors" aria-label={t.tabProfile}>
      <Link className="btn-primary" to="/profile/recap">{t.selfRecap}</Link>
      <Link className="desk-self__door" to="/profile/tickets">{t.tkbDoor}{tickets > 0 && <span>{tickets}</span>}</Link>
      <Link className="desk-self__door" to={AGENDA_PATH}>{t.settingsAgenda}{total > 0 && <span>{t.agdDuration(h, m)}</span>}</Link>
    </nav>
  )
}

export function DeskProfile({ profile, stats, agenda, all, week, pass, session, t, lang, navigate }) {
  const n = value => value.toLocaleString(intlLocale(lang))
  const { streak = 0, streakLongest: longest, bestQualityStreak: run, totalReviews, retention } = profile
  return (
    <div className="desk-self">
      <div className="desk-self__top">
        {pass}
        <div className="desk-self__about">
          <dl className="desk-self__figs" data-guide="profile.records">
            <Figure value={streak} says={t.selfStreak(streak)} also={longest > streak && `${t.longestStreak} ${n(longest)}`} lang={lang} />
            <Figure value={totalReviews} says={t.selfReviews(totalReviews)} also={run > 0 && `${t.perfectRun} ${n(run)}`} lang={lang} />
            <Figure value={typeof retention === 'number' ? Math.round(retention * 100) : null} unit="%" says={t.selfKept} lang={lang} />
          </dl>
          <Doors profile={profile} agenda={agenda} t={t} />
        </div>
      </div>
      <div className="desk-tome desk-tome--self">
        <div className="desk-tome__a">
          {stats && (
            <section>
              <h2 className="desk-self__name">{t.selfLines}</h2>
              <LineLedger stats={stats} t={t} lang={lang} navigate={navigate} />
            </section>
          )}
          <MissionsInsert session={session} />
        </div>
        <div className="desk-tome__b">
          <Banzuke all={all} week={week} t={t} lang={lang} session={session} />
          <StampBook calendar={profile.calendar ?? profile.week} streak={streak} longest={longest} t={t} lang={lang} />
          <ReferralDoor session={session} />
        </div>
      </div>
    </div>
  )
}
