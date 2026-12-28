// ── The newest exchange, in view (plan 221) ──
/** Scrolls the talk's card body so `anchor` -- the newest exchange's
 *  start -- is in view: the box's end when everything from the anchor
 *  down fits, the anchor at the top (less the box's scroll-padding)
 *  when it does not. Measured by layout offsets, not boxes: a line
 *  still arriving is drawn 10px low (the `arrive` keyframes), and its
 *  box would land it that much under the top (the body is positioned,
 *  index.css, so the offsets add up to it). A body that is not a
 *  scroller (no bound on the stage) hands the job to the page. */
export function followTalk(box, anchor) {
  const still = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  const behavior = still ? 'auto' : 'smooth'
  const style = box && window.getComputedStyle(box)
  if (!style || !/auto|scroll/.test(style.overflowY)) {
    anchor.scrollIntoView?.({ block: 'nearest', behavior })
    return
  }
  let at = 0
  for (let node = anchor; node && node !== box; node = node.offsetParent) at += node.offsetTop
  const end = box.scrollHeight - box.clientHeight
  const top = Math.max(0, Math.min(end, at - (parseFloat(style.scrollPaddingTop) || 0)))
  if (Math.abs(top - box.scrollTop) < 1) return
  box.scrollTo({ top, behavior })
}
