// ── 机 — the words a page is turned with (plan 370) ──────────────
// Tabs written as words on the page's own ground, the open one underlined:
// the dictionary's collections and levels, the ranking's two periods.
export function Ways({ label, guide, children }) {
  return <div className="desk-ways__set" role="group" aria-label={label} data-guide={guide}>{children}</div>
}

export function Way({ on, onClick, children }) {
  return (
    <button type="button" className={`desk-way-to${on ? ' desk-way-to--on' : ''}`} aria-pressed={on} onClick={onClick}>
      {children}
    </button>
  )
}
