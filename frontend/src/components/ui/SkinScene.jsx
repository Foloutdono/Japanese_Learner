import { useId } from 'react'
import { useLang } from '../../LangContext'
import { dreamArt } from '../../skin/art'
import { GateIcon } from '../chrome/GateIcon'
import { SwapIcon } from './Icons'
import { MARK_INK, MARK_ROAD } from './markPaths'

// ── 衣替え — a style's picture (plan 360) ───────────────────────
// Today's gate at a glance in one style, drawn the same whatever the app
// is wearing: the boarding holds the two side by side and Réglages ›
// Affichage offers them as cards, so neither may follow the tokens on
// the page. Every colour is therefore the style's own, written here (the
// station's from its print and :root, Dream lake's from its section of
// index.css), over a still of the place itself (scripts/dream-lake).
//
// One screen of 390 by 740: the gate's own, its foot drawn up so the
// shore still shows between the dial and the bar. The count is outlined
// (Noto Serif JP's and Zen Dots' own 14), so no face has to arrive for
// the picture to be right. It is a drawing: whatever holds it names it.
const W = 390
const H = 740
const DIAL = { x: 195, y: 228, ring: 102 }

const LOOKS = {
  station: {
    light: {
      art: { name: 'station-day', y: 46, h: 746 },
      bar: ['#234777', '#152b50'], barLine: '#7d8576', barInk: '#dfe6f0', lit: '#efc76c', plate: '#2f4b7a', plateLine: '#8493ad', rest: '#8b9bb5', road: '#efc76c', fig: '#fffaf0', ok: '#a3c088',
      ring: ['#1f6396', '#644d98', '#456a26'], count: '#6b4a14',
      slip: '#f7efdc', slipInk: '#1c1712', slipView: '#b03a28', view: '花霞',
      gate: ['#f9e1a0', '#e5bd62', '#d2a03f', '#b98527'], gateLine: '#9c7120', gateInk: '#1c1712', reader: ['#2b4f86', '#14294f'], rim: ['#14294f', '#14294f'], mark: '#efc76c', keyRim: ['#f3d17c', '#b98527'],
    },
    dark: {
      art: { name: 'station-night', y: 46, h: 746 },
      bar: ['#131a2c', '#0a0d17'], barLine: '#3d3a35', barInk: '#bdb19a', lit: '#efc76c', plate: '#23252c', plateLine: '#55565a', rest: '#7d7a76', road: '#efc76c', fig: '#f6eedf', ok: '#80b96c',
      ring: ['#5c9ac4', '#a18bcd', '#80a65a'], count: '#6b4a14',
      slip: '#f7efdc', slipInk: '#1c1712', slipView: '#b03a28', view: '朧月',
      gate: ['#f9e1a0', '#e5bd62', '#d2a03f', '#b98527'], gateLine: '#9c7120', gateInk: '#1c1712', reader: ['#1f2740', '#0a0d17'], rim: ['#0a0d17', '#0a0d17'], mark: '#efc76c', keyRim: ['#f3d17c', '#b98527'],
    },
  },
  dream: {
    light: {
      art: { name: 'lake-day', y: 3, h: 844 },
      bar: ['#ffffff', '#d9f0fd'], barLine: '#a9d3ec', barInk: '#27497f', lit: '#0a2250', plate: '#e4f3fd', plateLine: '#8dbcdc', rest: '#7f97bb', road: '#4c8a00', fig: '#0a2250', ok: '#0a7a3c',
      ring: ['#0b69b0', '#6241d0', '#087a49'], count: '#0a2250', label: ['#ffffff', '#eaf5fd'],
      slip: '#fafdff', slipInk: '#0a2250', slipView: '#b92c1f', view: '夢の湖',
      gate: ['#f4ffd2', '#d0fb6c', '#a9ec22', '#93dd0c', '#c9f95c'], gateLine: '#5c9400', gateInk: '#122f00', reader: ['#4a78d2', '#0b1f5e'], rim: ['#ffffff', '#9fbfdd', '#6d95c2', '#f6fcff'], mark: '#c3fa4e', keyRim: ['#ffffff', '#9fbfdd', '#6d95c2', '#f6fcff'],
    },
    dark: {
      art: { name: 'lake-night', y: 3, h: 844 },
      bar: ['#143488', '#06144c'], barLine: '#3f66b8', barInk: '#d4e9fa', lit: '#0a2250', plate: '#2b57b4', plateLine: '#7fb0ea', rest: '#8fb4e6', road: '#c3fa4e', fig: '#f3fbff', ok: '#52d98a',
      ring: ['#52c1ff', '#b9a3ff', '#45e3a0'], count: '#0a2250', label: ['#ffffff', '#dcebf8'],
      slip: '#f3fbff', slipInk: '#0a2250', slipView: '#b92c1f', view: '夢の湖',
      gate: ['#f4ffd2', '#d0fb6c', '#a9ec22', '#93dd0c', '#c9f95c'], gateLine: '#5c9400', gateInk: '#122f00', reader: ['#4a78d2', '#0b1f5e'], rim: ['#ffffff', '#9fbfdd', '#6d95c2', '#f6fcff'], mark: '#c3fa4e', keyRim: ['#ffffff', '#9fbfdd', '#6d95c2', '#f6fcff'],
    },
  },
}

// 14, a hundred high: [outline, its middle, the height it is drawn at].
const COUNT = {
  station: ['M7.6 100V96L25 93.6H41.4L57.4 96.4V100.3ZM23.6 100Q24 84.3 24 68.8V10.2L7.2 12.5V8L40.5 0.1L42.5 1.6L42 23V68.8Q42 76.5 42.2 84.4Q42.4 92.3 42.5 100ZM106.4 102.1V72.6V70.3V10.6H104.2L109 9L91 37.1L71 67.9L72.4 62.5V64.8H137.2V76.5H66.3V67.1L110 0H122.3V102.1Z', 72.2, 56],
  dream: ['M31.1 100V18.3H1.4V0.1H52.8V100ZM68.2 81.7V63.3L120.9 0H148.5L95 63.4H149V40.5H170.7V63.4H194.3V81.7H170.7V100H149V81.7Z', 97.8, 38],
}
const DEPART = { station: "'Noto Serif JP', serif", dream: "'M PLUS Rounded 1c', 'Space Grotesk', sans-serif" }
const FACE = { station: "'Space Grotesk', sans-serif", dream: "'M PLUS Rounded 1c', 'Space Grotesk', sans-serif" }

// The ring's three lines, a share of the turn each, a gap between.
const ARCS = [[0.012, 0.42], [0.436, 0.3], [0.74, 0.248]]

function Ramp({ id, stops, round = false }) {
  const Tag = round ? 'radialGradient' : 'linearGradient'
  const at = round ? { cx: 0.4, cy: 0.22, r: 0.8 } : { x1: 0, y1: 0, x2: 0, y2: 1 }
  return (
    <Tag id={id} {...at}>
      {stops.map((c, i) => <stop key={i} offset={i / (stops.length - 1)} stopColor={c} />)}
    </Tag>
  )
}

export function SkinScene({ skin, theme }) {
  const { t } = useLang()
  const id = useId().replace(/[^\w-]/g, '')
  const look = LOOKS[skin][theme === 'light' ? 'light' : 'dark']
  const dream = skin === 'dream'
  const [count, mid, tall] = COUNT[skin]
  const url = name => `url(#${id}${name})`
  return (
    <svg className={`skn skn--${skin}`} viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
      <defs>
        <Ramp id={`${id}bar`} stops={look.bar} />
        <Ramp id={`${id}gate`} stops={look.gate} />
        <Ramp id={`${id}reader`} stops={look.reader} round />
        <Ramp id={`${id}rim`} stops={look.rim} />
        <Ramp id={`${id}key`} stops={look.keyRim} />
        {dream && <Ramp id={`${id}label`} stops={look.label} />}
      </defs>
      <image href={dreamArt(look.art.name)} x="0" y={look.art.y} width={W} height={look.art.h} preserveAspectRatio="none" />

      {/* The dial: the still's own sun or moon at the station, the disc
          over the lake. */}
      {dream && (
        <>
          <image className="skn__disc" href={dreamArt('disc')} x={DIAL.x - 91} y={DIAL.y - 91} width="182" height="182" />
          <circle cx={DIAL.x} cy={DIAL.y} r="62" fill={url('label')} />
        </>
      )}
      <g fill="none" strokeWidth={dream ? 4.6 : 3.6} strokeLinecap="round" transform={`rotate(-90 ${DIAL.x} ${DIAL.y})`}>
        {ARCS.map(([from, len], i) => (
          <circle
            key={from}
            className="skn__arc"
            style={{ '--skn-i': i, '--skn-len': len }}
            cx={DIAL.x} cy={DIAL.y} r={DIAL.ring}
            stroke={look.ring[i]}
            pathLength="1"
            strokeDasharray={`${len} 1`}
            transform={`rotate(${from * 360} ${DIAL.x} ${DIAL.y})`}
          />
        ))}
      </g>
      <g className="skn__count">
        <path d={count} fill={look.count} transform={`translate(${DIAL.x} ${DIAL.y}) scale(${tall / 100}) translate(${-mid} -50)`} />
      </g>

      {/* The place's name on its slip. */}
      <rect x="350" y="62" width="24" height="96" rx={dream ? 9 : 1} fill={look.slip} />
      <g fontSize="15" textAnchor="middle" lang="ja" fontWeight="700" style={{ fontFamily: dream ? "'Tsuji Dots', 'DotGothic16', sans-serif" : "'Noto Serif JP', serif" }}>
        {['辻', '駅'].map((c, i) => <text key={c} x="362" y={80 + i * 16} fill={look.slipInk}>{c}</text>)}
        {[...look.view].map((c, i) => <text key={c} x="362" y={(look.view.length > 2 ? 117 : 122) + i * 16} fill={look.slipView}>{c}</text>)}
      </g>

      {/* The strip at the head: the goal, the balance, the level on its
          plate, and the share done along its foot. */}
      <rect width={W} height="46" fill={url('bar')} />
      <rect y="44" width={W} height="2" fill={look.barLine} />
      <rect y="43" width="82" height="3" fill={look.ok} />
      <g fontWeight="700" style={{ fontFamily: FACE[skin] }}>
        <text x="17" y="22" fontSize="16" fill={look.barInk}>N4<tspan dx="6" fill={look.fig}>21%</tspan></text>
        <text x="282" y="29" fontSize="18" textAnchor="end" fill={look.fig}>120</text>
        <rect x="300" y="6" width="74" height="33" rx={dream ? 16.5 : 9} fill={look.plate} stroke={look.plateLine} />
        <text x="341" y="29" fontSize="17" fill={look.fig}>27</text>
      </g>
      <rect x="17" y="30" width="74" height="3.6" rx="1.8" fill={look.ok} />
      <g transform="translate(311 12) scale(0.021)">
        <path d={MARK_ROAD} fill={look.road} />
        <path d={MARK_INK} fill={look.rest} />
      </g>

      {/* The gate, and the duel's key beside it. */}
      <rect x="16" y="606" width="282" height="62" rx="31" fill={url('gate')} stroke={look.gateLine} />
      {dream && <rect x="24" y="609" width="266" height="22" rx="11" fill="#fff" fillOpacity="0.4" />}
      <circle cx="49" cy="637" r="25" fill={url('rim')} />
      <circle cx="49" cy="637" r={dream ? 20 : 25} fill={url('reader')} />
      <g transform="translate(37 625)" fill="none" stroke={look.mark} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M3 8V5.5A2.5 2.5 0 0 1 5.5 3H8M16 3h2.5A2.5 2.5 0 0 1 21 5.5V8M21 16v2.5a2.5 2.5 0 0 1-2.5 2.5H16M8 21H5.5A2.5 2.5 0 0 1 3 18.5V16M7 11h10" />
        <rect x="7" y="8.5" width="10" height="7" rx="1.2" />
      </g>
      <text x="178" y="644" textAnchor="middle" fontSize={dream ? 20 : 22} fontWeight="700" fill={look.gateInk} style={{ fontFamily: DEPART[skin] }}>{t.depart}</text>
      <circle cx="342" cy="637" r="32" fill={url('key')} />
      <circle cx="342" cy="637" r={dream ? 26 : 29} fill={url('reader')} />
      <g transform="translate(330 625)" color={look.mark}><SwapIcon size={24} /></g>

      {/* The five gates at the foot. */}
      <rect y="690" width={W} height="50" fill={url('bar')} />
      <rect y="690" width={W} height="1" fill={look.barLine} />
      {dream
        ? <rect x="168" y="696" width="54" height="38" rx="19" fill={url('rim')} />
        : <rect x="160" y="689" width="70" height="2" fill={look.lit} />}
      <g color={look.barInk}>
        {['learn', 'practice', 'today', 'dictionary', 'profile'].map((gate, i) => (
          <g key={gate} color={gate === 'today' ? look.lit : undefined} transform={`translate(${28 + i * 78} 704)`}><GateIcon id={gate} size={22} /></g>
        ))}
      </g>
    </svg>
  )
}
