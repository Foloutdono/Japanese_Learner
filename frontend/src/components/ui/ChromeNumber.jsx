// 夢 — a number in chrome (plan 358): Dream lake's own cut of the ten
// digits, one picture (public/skin/dream/<rev>/figures.webp, each digit
// a tenth of its width), shown a digit at a time. The number itself is
// text for a reader and the picture is not; the picture's look is
// index.css's (.chrome-num), so nothing here is drawn in the station.
export function ChromeNumber({ n, className = '' }) {
  return (
    <span className={`chrome-num${className ? ` ${className}` : ''}`}>
      <span className="sr-only">{n}</span>
      {[...String(n)].map((d, i) => <i key={i} className="chrome-num__d" style={{ '--d': Number(d) }} aria-hidden="true" />)}
    </span>
  )
}
