import { useId } from 'react'
import { useLang } from '../../LangContext'
import { dreamArt } from '../../skin/art'
import { GateIcon } from '../chrome/GateIcon'
import { GearIcon, MailIcon, SwapIcon } from './Icons'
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
// (Space Grotesk's and Zen Dots' own 14), so no face has to arrive for
// the picture to be right. It is a drawing: whatever holds it names it.
const W = 390
const H = 740
const DIAL = { x: 195, y: 228, ring: 102 }

const LOOKS = {
  station: {
    light: {
      art: { name: 'station-day', y: 46, h: 746 },
      bar: ['#1e1912', '#1e1912'], barLine: '#4a3f2c', barInk: '#b3a488', strip: ['#f6f1e6', '#e4dcca'], stripInk: '#1c1712', road: '#c99a3e', fig: '#25638d',
      ring: ['#25638d', '#64518a', '#4a682e'], count: '#6b4a14',
      slip: '#f7efdc', slipInk: '#1c1712', slipView: '#b03a28', view: '花霞',
      gate: ['#e6bd62', '#c99a3e'], gateLine: 'rgba(0, 0, 0, 0)', gateInk: '#1c1712', reader: ['#1e1912', '#1e1912'], rim: ['#1e1912', '#1e1912'], mark: '#e6bd62', keyRim: ['#c99a3e', '#c99a3e'],
    },
    dark: {
      art: { name: 'station-night', y: 46, h: 746 },
      bar: ['#100e13', '#100e13'], barLine: '#4a3f2c', barInk: '#b3a488', strip: ['#f6f1e6', '#e4dcca'], stripInk: '#1c1712', road: '#c99a3e', fig: '#25638d',
      ring: ['#3e7ba6', '#7b68a3', '#608045'], count: '#6b4a14',
      slip: '#f7efdc', slipInk: '#1c1712', slipView: '#b03a28', view: '朧月',
      gate: ['#e6bd62', '#c99a3e'], gateLine: 'rgba(0, 0, 0, 0)', gateInk: '#1c1712', reader: ['#16131a', '#16131a'], rim: ['#16131a', '#16131a'], mark: '#e6bd62', keyRim: ['#c99a3e', '#c99a3e'],
    },
  },
  dream: {
    light: {
      art: { name: 'lake-day', y: 3, h: 844 },
      bar: ['#ffffff', '#d9f0fd'], barLine: '#a9d3ec', barInk: '#27497f', strip: ['#ffffff', '#cbe6f8'], stripInk: '#0a2250', road: '#5aa400', fig: '#0a62a8',
      ring: ['#0b69b0', '#6241d0', '#087a49'], count: '#0a2250', label: ['#ffffff', '#eaf5fd'],
      slip: '#fafdff', slipInk: '#0a2250', slipView: '#b92c1f', view: '夢の湖',
      gate: ['#f4ffd2', '#d0fb6c', '#a9ec22', '#93dd0c', '#c9f95c'], gateLine: '#5c9400', gateInk: '#122f00', reader: ['#4a78d2', '#0b1f5e'], rim: ['#ffffff', '#9fbfdd', '#6d95c2', '#f6fcff'], mark: '#c3fa4e', keyRim: ['#ffffff', '#9fbfdd', '#6d95c2', '#f6fcff'],
    },
    dark: {
      art: { name: 'lake-night', y: 3, h: 844 },
      bar: ['#143488', '#06144c'], barLine: '#3f66b8', barInk: '#d4e9fa', strip: ['#ffffff', '#cbe6f8'], stripInk: '#0a2250', road: '#5aa400', fig: '#0a62a8',
      ring: ['#52c1ff', '#b9a3ff', '#45e3a0'], count: '#0a2250', label: ['#ffffff', '#dcebf8'],
      slip: '#f3fbff', slipInk: '#0a2250', slipView: '#b92c1f', view: '夢の湖',
      gate: ['#f4ffd2', '#d0fb6c', '#a9ec22', '#93dd0c', '#c9f95c'], gateLine: '#5c9400', gateInk: '#122f00', reader: ['#4a78d2', '#0b1f5e'], rim: ['#ffffff', '#9fbfdd', '#6d95c2', '#f6fcff'], mark: '#c3fa4e', keyRim: ['#ffffff', '#9fbfdd', '#6d95c2', '#f6fcff'],
    },
  },
}

// 14, a hundred high: [outline, its middle, the height it is drawn at].
const COUNT = {
  station: ['M36.9 100V13.4H34.3L20.9 45.1H1.7L22.1 0H55.1V100ZM114.6 100V79.7H65.4V58.6L100 0H132.9V63.4H149.4V79.7H132.9V100ZM82.9 63.4H114.6V11.7H112L82.9 61.1Z', 75.6, 52],
  dream: ['M31.1 100V18.3H1.4V0.1H52.8V100ZM68.2 81.7V63.3L120.9 0H148.5L95 63.4H149V40.5H170.7V63.4H194.3V81.7H170.7V100H149V81.7Z', 97.8, 38],
}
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
        <Ramp id={`${id}strip`} stops={look.strip} />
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

      {/* The strip at the head. */}
      <rect width={W} height="46" fill={url('bar')} />
      <rect y="45" width={W} height="1" fill={look.barLine} />
      <g color={look.barInk}>
        <g transform="translate(16 12)"><GearIcon size={22} /></g>
        <g transform="translate(56 12)"><MailIcon size={22} /></g>
      </g>
      <circle cx="112" cy="23" r="14" fill="none" stroke={look.barInk} strokeOpacity="0.35" strokeWidth="3" />
      <circle cx="112" cy="23" r="14" fill="none" stroke={look.ring[2]} strokeWidth="3" strokeLinecap="round" pathLength="1" strokeDasharray="0.3 1" transform="rotate(-90 112 23)" />
      <rect x="262" y="7" width="114" height="31" rx={dream ? 15.5 : 5} fill={url('strip')} />
      <g transform="translate(271 11) scale(0.022)">
        <path d={MARK_ROAD} fill={look.road} />
        <path d={MARK_INK} fill={look.stripInk} />
      </g>
      <g fontSize="17" fontWeight="700" style={{ fontFamily: FACE[skin] }}>
        <text x="300" y="29" fill={look.stripInk}>7</text>
        <text x="334" y="29" fill={look.fig}>120</text>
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
      <text x="178" y="644" textAnchor="middle" fontSize="20" fontWeight="700" fill={look.gateInk} style={{ fontFamily: FACE[skin] }}>{t.depart}</text>
      <circle cx="342" cy="637" r="32" fill={url('key')} />
      <circle cx="342" cy="637" r={dream ? 26 : 29} fill={url('reader')} />
      <g transform="translate(330 625)" color={look.mark}><SwapIcon size={24} /></g>

      {/* The five gates at the foot. */}
      <rect y="690" width={W} height="50" fill={url('bar')} />
      <rect y="690" width={W} height="1" fill={look.barLine} />
      <g color={look.barInk}>
        {['learn', 'practice', 'today', 'dictionary', 'profile'].map((gate, i) => (
          <g key={gate} transform={`translate(${28 + i * 78} 704)`}><GateIcon id={gate} size={22} /></g>
        ))}
      </g>
    </svg>
  )
}
