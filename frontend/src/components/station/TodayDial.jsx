import { useId } from 'react'
import { LINE_COLOR } from '../../config/tabs'
import { DIAL, dialArcs, fareArc } from '../../domain/dial'
import { dreamArt } from '../../skin/art'

// ── 一目 — the day's dial (plan 199) ────────────────────────────
// The owner's pick A2 of the canvas "Tsuji — Today at a glance": the
// run as a ring round its count and its minutes. One arc a line, in its
// pigment (an edge, never a fill); a shorter run lights the share it
// takes of each and dims the rest. Inside it, when the balance cannot
// pay for the whole run, a thinner ring in the ambient ink: solid as
// far as what boards, dashed for what waits, a dot where the one turns
// into the other. The figures stand in the middle (`children`), and
// the ring is decoration to a screen reader: the legend under it
// (FareKey, LineKeys) says the same in words.
//
//   parts  [{ key, n, lit }]: a line's cards and the run's share of them
//   fare   { rides, total } while some of the run waits, else null
//
// On the print, the day cleared plays on the dial (plan 250): `stamp`
// ('slam' | 'press') brings the day's seal down onto the disc, `ringIn`
// turns the lines' ring in, `thread` ({ rides, total, ride, stop }) is
// the day's thread on the thin ring, and `fx` the transients over it
// (a flash, a bloom).
export function TodayDial({ parts, fare = null, className = '', print = null, seal = null, stamp = null, ringIn = false, thread = null, fx = null, style, children }) {
  if (print) {
    return (
      <PrintDial parts={parts} fare={fare} className={className} print={print} seal={seal} stamp={stamp} ringIn={ringIn} thread={thread} fx={fx} style={style}>
        {children}
      </PrintDial>
    )
  }
  const arcs = dialArcs(parts)
  const mid = DIAL.size / 2
  const c = 2 * Math.PI * DIAL.r
  const turn = `rotate(-90 ${mid} ${mid})`
  const ring = (key, cls, len, start = 0) => (
    <circle
      key={key}
      className={cls}
      cx={mid}
      cy={mid}
      r={DIAL.r}
      strokeDasharray={len >= c ? undefined : `${len} ${c}`}
      strokeDashoffset={start ? -start : undefined}
      transform={turn}
    />
  )
  const paid = fare && fare.total > 0 && fare.rides < fare.total ? fareArc(fare.rides, fare.total) : null

  return (
    <div className={`tdy-dial ${className}`.trim()}>
      <svg className="tdy-dial__ring" viewBox={`0 0 ${DIAL.size} ${DIAL.size}`} aria-hidden="true" focusable="false">
        {arcs.length === 0 && <circle className="tdy-dial__track" cx={mid} cy={mid} r={DIAL.r} />}
        {arcs.map(a => (
          <g key={a.key} style={{ '--lane-color': LINE_COLOR[a.key] ?? 'var(--text-secondary)' }}>
            {ring('all', `tdy-dial__arc${a.cut ? ' tdy-dial__arc--dim' : ''}`, a.len, a.start)}
            {a.cut && a.lit > 0 && ring('lit', 'tdy-dial__arc', a.litLen, a.start)}
          </g>
        ))}
        {paid && (
          <g className="tdy-dial__fare">
            <circle className="tdy-dial__fare-wait" cx={mid} cy={mid} r={DIAL.fareR} />
            {paid.len > 0 && (
              <circle
                className="tdy-dial__fare-ride"
                cx={mid}
                cy={mid}
                r={DIAL.fareR}
                strokeDasharray={`${paid.len} ${paid.c}`}
                transform={turn}
              />
            )}
            <circle className="tdy-dial__fare-end" cx={paid.x} cy={paid.y} r="3.5" />
          </g>
        )}
      </svg>
      <div className="tdy-dial__c">{children}</div>
    </div>
  )
}

// ── 浮世絵 — the dial as the print's sun or moon (plan 205) ──────
// On the print of the hour (TodayPrint) the dial is the hour's disc:
// the red sun at dawn, the sun by day, the moon at dusk and at night,
// glowing on its sky. Round it the same two rings, drawn as the
// canvas drew them: the lines' arcs a halo just off the disc (glowing
// at dawn, dusk and night), the fare's ring outside them, dotted for
// what waits, solid as far as what boards. Drawn in the print's own
// units (`print.frame`: the disc's, the halo's and the fare's radii)
// so it stands on the print where the canvas put it, at the frame's
// scale (--tpr-u).
const MARIA = [[-0.56, -0.42, 0.2, 0.781], [-0.2, -0.66, 0.16, 0.7377], [0.52, -0.5, 0.15, 0.8627],
  [0.66, 0.34, 0.16, 0.7181], [-0.6, 0.48, 0.13, 0.834], [0.18, 0.72, 0.12, 0.7914]]

// ── 白文 — the day's seal as the disc (plan 206) ─────────────────
// The owner's pick G3 of the canvas (round 10): on a day with nothing
// left, the disc is the day's 駅スタンプ cut the other way, a disc of
// red with its rings and characters left in the paper, hung where the
// sun or the moon was. At dawn the sun is already red: the seal is cut
// into it, in the sun's own red under its own glow. Drawn in the kit's
// 192-unit seal box (the canvas kit's §5), its type the kit's rungs;
// its grain the canvas's, sparse voids where the ink did
// not take (the kit's #clrk-ink blots and its slots' finer voids both
// wash a disc this size pale).
const SEAL_GLOW = 0.42

// The foil's label, a share of the disc: the picture's own cut-out
// (scripts/dream-lake/art.py, `disc`), a hair over so no edge shows.
const FOIL_LABEL = 0.675

function CutSeal({ id, mid, r, day, foot, fill }) {
  const s = (2 * r) / 192
  return (
    <g className="tdy-dial__seal" transform={`translate(${mid} ${mid}) rotate(-6) scale(${s}) translate(-96 -96)`} filter={`url(#${id}ink)`}>
      <filter id={`${id}ink`} x="-5%" y="-5%" width="110%" height="110%">
        <feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves="2" seed="11" result="n" />
        <feColorMatrix in="n" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -4 3.5" result="m" />
        <feComposite in="SourceGraphic" in2="m" operator="in" />
      </filter>
      <clipPath id={`${id}band`}><circle cx="96" cy="96" r="81" /></clipPath>
      <circle className="tdy-dial__seal-face" cx="96" cy="96" r="96" style={fill ? { fill } : undefined} />
      <circle className="tdy-dial__seal-cut" cx="96" cy="96" r="87" strokeWidth="3.2" />
      <circle className="tdy-dial__seal-cut" cx="96" cy="96" r="81.5" strokeWidth="1.2" />
      <path className="tdy-dial__seal-band" d="M0 127h192v1.5H0zM0 149.5h192v1.5H0z" clipPath={`url(#${id}band)`} />
      <text className="tdy-dial__seal-top" x="97.9" y="38.6" lang="ja">辻駅</text>
      <text className="tdy-dial__seal-day" x="96" y="85" lang="ja">{day}</text>
      <text className="tdy-dial__seal-foot" x="96.8" y="138.8">{foot}</text>
    </g>
  )
}

function PrintDial({ parts, fare, className, print, seal, stamp, ringIn, thread, fx, style, children }) {
  const id = useId().replace(/[^\w-]/g, '')
  const { frame, disc } = print
  // While the day's seal comes down (the finish, plan 250) the disc is
  // the hour's own and the seal a layer of its own over it: an <svg>
  // the compositor moves. Once it has landed it is the disc again.
  const falling = Boolean(seal && stamp)
  // The seal keeps the dawn sun's red and glow; at any other hour its own.
  const sun = disc.kind === 'sun_red'
  const [glowInk, glowOp] = seal && !sun ? ['var(--tpr-seal-glow)', SEAL_GLOW] : [disc.glow, disc.glowOp]
  // Dream lake's disc (plan 360): a foil that turns round a label that
  // does not, out as far as the rings, so its label holds the count.
  const foil = disc.kind === 'foil'
  const r = frame.disc
  const label = foil ? r * FOIL_LABEL : r
  const k = foil ? 1.1 : frame.disc / 80
  const glow = r + 70
  const size = 2 * glow
  const mid = glow
  const width = foil ? 0.07 * frame.halo : 3.4 * k
  const arcs = dialArcs(parts, { r: frame.halo, gap: ((foil ? 18 : 11) * frame.halo) / 101, cap: width / 2 })
  const c = 2 * Math.PI * frame.halo
  const turn = `rotate(-90 ${mid} ${mid})`
  const ring = (key, cls, len, start, w) => (
    <circle
      key={key}
      className={cls}
      cx={mid}
      cy={mid}
      r={frame.halo}
      style={{ strokeWidth: w }}
      strokeDasharray={len >= c ? undefined : `${len} ${c}`}
      strokeDashoffset={start ? -start : undefined}
      transform={turn}
    />
  )
  // Its arcs are tubes of light: the air it lights, the glass, and the
  // core, drawn a hair outside the glass's middle, where a tube shines.
  const lit = 1 + width / 8 / frame.halo
  const core = (len, start) => (
    <circle key="core" className="tdy-dial__core" cx={mid} cy={mid} r={frame.halo * lit} style={{ strokeWidth: width * 0.26 }} strokeDasharray={len >= c ? undefined : `${len * lit} ${c * lit}`} strokeDashoffset={start ? -start * lit : undefined} transform={turn} />
  )
  const paid = fare && fare.total > 0 && fare.rides < fare.total ? fareArc(fare.rides, fare.total, { r: frame.fare, size }) : null
  const fc = 2 * Math.PI * frame.fare
  const run = thread && thread.total > 0 ? fareArc(thread.rides, thread.total, { r: frame.fare, size }) : null
  const classes = ['tdy-dial', 'tdy-dial--print', falling && `tdy-dial--${stamp}`, className].filter(Boolean).join(' ')
  const vars = {
    ...style,
    '--dial-units': size,
    '--dial-ring': (2 * (frame.fare + 4)) / size,
    // The disc's and the stop's shares of the dial's box, for what is
    // drawn over it in boxes (TodayDial's fx, the thread's stop).
    '--dial-disc': (2 * r) / size,
    '--dial-stop': (8 * k) / size,
  }
  return (
    <div className={classes} style={vars}>
      {/* The glow on a sheet of its own, so its breath is the
          compositor's to draw and not a reason to draw the disc's blurs
          again every frame (plan 208). The foil's is a picture: a sheet as
          wide as the screen is what a phone dropped first. */}
      {foil ? <img className="tdy-dial__glow tdy-dial__glow--foil" src={dreamArt(`${seal ? 'glow-seal' : disc.light}${frame.light}`)} alt="" aria-hidden="true" draggable="false" /> : (
        <svg className="tdy-dial__glow" viewBox={`0 0 ${size} ${size}`} aria-hidden="true" focusable="false">
          <defs>
            <radialGradient id={`${id}g`} cx={mid} cy={mid} r={glow} gradientUnits="userSpaceOnUse">
              <stop offset={r / glow} style={{ stopColor: glowInk, stopOpacity: glowOp }} />
              <stop offset={(r + 24) / glow} style={{ stopColor: glowInk, stopOpacity: glowOp * 0.35 }} />
              <stop offset="1" style={{ stopColor: glowInk, stopOpacity: 0 }} />
            </radialGradient>
          </defs>
          <circle cx={mid} cy={mid} r={glow} fill={`url(#${id}g)`} />
        </svg>
      )}
      {foil && <span className="tdy-dial__foil" aria-hidden="true"><i /></span>}
      {/* The lines' halo on a sheet of its own too, for the same reason. */}
      {disc.haloGlow > 0 && arcs.length > 0 && (
        <svg className="tdy-dial__halo" style={{ '--ho': disc.haloGlow }} viewBox={`0 0 ${size} ${size}`} aria-hidden="true" focusable="false">
          <filter id={`${id}h`} x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation={4.5 * k} /></filter>
          <g filter={`url(#${id}h)`}>
            {arcs.map(a => (
              <g key={a.key} style={{ '--lane-color': LINE_COLOR[a.key] ?? 'var(--text-secondary)' }}>
                {ring('glow', 'tdy-dial__arc', a.len, a.start, 13 * k)}
              </g>
            ))}
          </g>
        </svg>
      )}
      <svg
        className="tdy-dial__disc"
        viewBox={`0 0 ${size} ${size}`}
        focusable="false"
        role={seal && !falling ? 'img' : undefined}
        aria-label={falling ? undefined : seal?.label}
        aria-hidden={seal && !falling ? undefined : 'true'}
      >
        <defs>
          <radialGradient id={`${id}f`} cx="0.4" cy="0.36" r="0.72">
            <stop offset="0" stopColor={disc.fill[0]} />
            <stop offset="1" stopColor={disc.fill[1]} />
          </radialGradient>
          <clipPath id={`${id}c`}><circle cx={mid} cy={mid} r={r} /></clipPath>
          <filter id={`${id}s`} x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation={2.4 * k} /></filter>
        </defs>
        {seal && !falling
          ? <CutSeal id={id} mid={mid} r={label} day={seal.day} foot={seal.foot} fill={sun ? `url(#${id}f)` : null} />
          : <circle cx={mid} cy={mid} r={label} fill={`url(#${id}f)`} />}
        {disc.maria && (!seal || falling) && (
          <g clipPath={`url(#${id}c)`} fill="#c9b68a" opacity="0.2" filter={`url(#${id}s)`}>
            {MARIA.map(([x, y, s, q]) => (
              <ellipse key={`${x}${y}`} cx={mid + x * r} cy={mid + y * r} rx={s * r} ry={s * r * q} />
            ))}
          </g>
        )}
      </svg>
      {falling && (
        <svg
          className={`tdy-dial__stamp tdy-dial__stamp--${stamp}`}
          viewBox={`0 0 ${size} ${size}`}
          focusable="false"
          role="img"
          aria-label={seal.label}
        >
          <CutSeal id={`${id}st`} mid={mid} r={label} day={seal.day} foot={seal.foot} fill={sun ? `url(#${id}f)` : null} />
        </svg>
      )}
      <svg className={`tdy-dial__ring${ringIn ? ' tdy-dial__ring--in' : ''}`} viewBox={`0 0 ${size} ${size}`} aria-hidden="true" focusable="false">
        {arcs.map(a => (
          <g key={a.key} style={{ '--lane-color': LINE_COLOR[a.key] ?? 'var(--text-secondary)' }}>
            {foil && ring('air', 'tdy-dial__air', a.len, a.start, width * 2.3)}
            {ring('all', `tdy-dial__arc${a.cut ? ' tdy-dial__arc--dim' : ''}`, a.len, a.start, width)}
            {a.cut && a.lit > 0 && ring('lit', 'tdy-dial__arc', a.litLen, a.start, width)}
            {foil && a.lit > 0 && core(a.litLen, a.start)}
          </g>
        ))}
        {paid && (
          <g className="tdy-dial__fare">
            <circle className="tdy-dial__fare-wait" cx={mid} cy={mid} r={frame.fare} style={{ strokeWidth: 1.6 * k, strokeDasharray: `0.01 ${6.2 * k}` }} />
            {paid.len > 0 && (
              <circle
                className="tdy-dial__fare-ride"
                cx={mid}
                cy={mid}
                r={frame.fare}
                strokeDasharray={`${paid.len} ${fc}`}
                style={{ strokeWidth: 1.25 * k }}
                transform={turn}
              />
            )}
            <circle className="tdy-dial__fare-end" cx={paid.x} cy={paid.y} r={2.4 * k} />
          </g>
        )}
      </svg>
      {/* 運賃 — the day's thread (plan 250, B4·a): the thin ring solid as
          far as the day has ridden, dotted for what waits, a stop where
          the learner got off. Boxes of their own, so its way in is the
          compositor's. */}
      {run && (
        <svg className="tdy-dial__thread" viewBox={`0 0 ${size} ${size}`} aria-hidden="true" focusable="false">
          <circle className="tdy-dial__thread-wait" cx={mid} cy={mid} r={frame.fare} style={{ strokeWidth: 1.6 * k, strokeDasharray: `0.01 ${6.2 * k}` }} />
        </svg>
      )}
      {run && thread.ride && run.len > 0 && (
        <svg className="tdy-dial__thread tdy-dial__thread--ride" viewBox={`0 0 ${size} ${size}`} aria-hidden="true" focusable="false">
          <circle
            className="tdy-dial__thread-ride"
            cx={mid}
            cy={mid}
            r={frame.fare}
            strokeDasharray={`${run.len} ${fc}`}
            style={{ strokeWidth: 2.2 * k }}
            transform={turn}
          />
        </svg>
      )}
      {run && thread.stop && (
        <span className="tdy-dial__stop" style={{ left: `${(run.x / size) * 100}%`, top: `${(run.y / size) * 100}%` }} aria-hidden="true" />
      )}
      {fx}
      <div className="tdy-dial__c">{children}</div>
    </div>
  )
}

/** The day's thread said under the dial (plan 250, B4·a): the thin
 *  ring's two marks beside what the day has ridden and what waits. */
export function ThreadKey({ done, left, t, className = '' }) {
  return (
    <p className={`tdy-key tdy-key--fare ${className}`.trim()}>
      <span className="tdy-key__item">
        <i className="tdy-key__ride" aria-hidden="true" />
        <b>{done}</b> {t.finThreadDone(done)}
      </span>
      <span className="tdy-key__item">
        <i className="tdy-key__wait" aria-hidden="true" />
        <b>{left}</b> {t.finThreadLeft(left)}
      </span>
    </p>
  )
}

/** What boards and what waits, said under the dial while the balance
 *  is short: the two rings' marks beside the two figures. */
export function FareKey({ rides, waits, clock, t }) {
  return (
    <p className="tdy-key tdy-key--fare" role="status">
      <span className="tdy-key__item">
        <i className="tdy-key__ride" aria-hidden="true" />
        <b>{rides}</b> {t.gateRides}
      </span>
      <span className="tdy-key__item">
        <i className="tdy-key__wait" aria-hidden="true" />
        <b>{waits}</b> {t.gateWaits(clock)}
      </span>
    </p>
  )
}

/** Each line's share of the run: its ring in the line's pigment and its
 *  figure, with its name where `named` (the desk has the room). */
export function LineKeys({ mix, titles, named = false, label }) {
  return (
    <ul className="tdy-key tdy-key--lines" aria-label={label}>
      {mix.map(part => (
        <li key={part.type} className="tdy-key__item" style={{ '--lane-color': LINE_COLOR[part.type] }}>
          <i className="tdy-key__ring" aria-hidden="true" />
          <span className={named ? undefined : 'sr-only'}>{titles[part.type]}</span>
          <b>{part.n}</b>
        </li>
      ))}
    </ul>
  )
}
