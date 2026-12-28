import { useState } from 'react'
import { Outlet, useLocation, useNavigate } from 'react-router-dom'
import { useLang } from '../../LangContext'
import { getTabs, tabFor } from '../../config/tabs'
import { sectionFor, stationFor } from '../../config/stations'
import { shutLine } from '../../domain/doors'
import { useDoors } from '../../hooks/useDoors'
import { heardTimes } from '../../lib/reach'
import Empty from '../ui/Empty'
import { Bar, Leave } from './Bar'
import { StageHead } from './StageHead'

// ── 離線 — a page that needs a connection, reached without one (plan 371) ──
// Its door is dimmed, but an address, a letter or the way back can lead
// there all the same: the page would open on an empty list, or say there
// is no exam. It says the one sentence instead, and draws itself the
// moment the server answers.
//
// Decided on arrival. A page that has had something from the server since
// it was opened stays when the connection goes: what is on it is being
// used, and its own requests own up. One that has had nothing yet (the
// server was found missing by that very page's requests) says the sentence.

export function Reached({ stage = false }) {
  const { pathname } = useLocation()
  const door = useDoors()(pathname)
  const [here, setHere] = useState(() => ({ pathname, open: !door, heard: heardTimes() }))
  if (here.pathname !== pathname || (!door && !here.open)) {
    setHere({ pathname, open: !door, heard: heardTimes() })
  }
  if (door && !(here.open && heardTimes() > here.heard)) return <Shut door={door} pathname={pathname} stage={stage} />
  return <Outlet />
}

function Shut({ door, pathname, stage }) {
  const { t } = useLang()
  const navigate = useNavigate()
  const section = sectionFor(pathname, t)
  // A duel is behind the profile, in the hall the learner left from.
  const gate = getTabs(t).find(tab => tab.id === (tabFor(pathname) ?? 'profile'))
  const title = (door.game ? t.games.names[door.game] : section?.title) ?? t.shutNames[door.id] ?? gate.label
  const said = <Empty icon={null} message={shutLine(door, t)} />
  if (stage) {
    return (
      <main id="main-content" className="container stage">
        <StageHead onLeave={() => navigate(gate.path, { replace: true })} leaveLabel={gate.label} where={title} pass={false} />
        {said}
      </main>
    )
  }
  return (
    <main id="main-content" className="learn">
      <Bar
        code={section ? stationFor(section.path).code : undefined}
        title={title}
        color={section?.color}
        aside={<Leave to={gate.path}>{gate.label}</Leave>}
      />
      {said}
    </main>
  )
}
