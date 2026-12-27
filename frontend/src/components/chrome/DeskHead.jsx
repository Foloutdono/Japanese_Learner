// ── 頭 — a page's name on the desk (plan 370) ────────────────────
// The slim rail names the gate, not where in it one is, so every page on
// the desk opens on its own name in the serif, what there is to say about it
// beside it, and what it offers at the far end. The gates write it
// themselves; a station's page gets it from its Bar (components/chrome/Bar).
export function DeskHead({ title, note = null, children }) {
  return (
    <header className="desk-head">
      <h1 className="desk-head__name">{title}</h1>
      {note && <p className="desk-head__note">{note}</p>}
      {children && <div className="desk-head__end">{children}</div>}
    </header>
  )
}
