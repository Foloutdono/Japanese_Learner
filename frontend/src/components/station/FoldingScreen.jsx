import { viewStyle } from '../../skin/station'
import { leavesOf, outline, pct } from './leaves'

// ── 屏風 — the folding screen (plan 370) ────────────────────────
// The owner's pick A of the canvas "Tsuji: the computer version, redrawn".
// On the desk the Learn and Practice gates are one screen standing in a
// plain room: a leaf a line, or a leaf a platform, and one picture painted
// across all of them, the season's by night or by day (the lake's own in
// Dream lake). It takes the place of the plates, whose picture was behind
// them and showed in the gaps.
//
// The leaves zigzag as a standing screen's do: each is a sheet whose far
// edge stands `--byobu-z` lower, by turns (index.css, .byobu). The picture
// is one layer cut to the screen's outline; a leaf draws only what lies on
// it: the shade of its fold, a wash its words are read on, its lacquer frame
// and the gold line in it. So a leaf opened wider (Practice) slides over a
// picture that does not move.
//
// `widths` are the leaves' shares of the screen, left to right. Percentages,
// so the screen is drawn whole at any width without measuring anything.

/** `view` is the station's picture (skin/station.js); Dream lake paints its
 *  own over it in the sheet. */
export function FoldingScreen({ widths, view, now = new Date(), className = '', ref, children, ...rest }) {
  return (
    <div ref={ref} className={`byobu ${className}`.trim()} style={viewStyle(view, now)} {...rest}>
      <div className="byobu__cast" aria-hidden="true">
        <span className="byobu__picture" style={{ clipPath: outline(leavesOf(widths)) }} />
      </div>
      {children}
    </div>
  )
}

/** One leaf: its place, its fold, its frame, and what is said on it. */
export function Leaf({ at, index, as: Tag = 'section', className = '', style, children, ...rest }) {
  return (
    <Tag
      className={`byobu__leaf byobu__leaf--${index % 2 ? 'b' : 'a'} ${className}`.trim()}
      style={{ left: pct(at.x), width: pct(at.w), ...style }}
      {...rest}
    >
      <span className="byobu__wash" aria-hidden="true" />
      <span className="byobu__frame" aria-hidden="true" />
      <span className="byobu__line" aria-hidden="true" />
      {children}
    </Tag>
  )
}

/** 題箋 — a leaf's name on a paper slip, down the leaf. */
export function LeafSlip({ children }) {
  return <span className="byobu__slip" lang="ja" aria-hidden="true">{children}</span>
}
