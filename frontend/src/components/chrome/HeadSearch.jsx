import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useLang } from '../../LangContext'
import { playUi } from '../../lib/audio'
import { SearchIcon } from '../ui/Icons'

// ── 検索 — the dictionary asked from a page's head (plan 370) ───────
// A word met anywhere is looked up from where the learner stands. Enter
// opens the dictionary on the query, handed over in the router's state and
// never in the address (what a learner types is written nowhere it can be
// kept). The rail's "/" goes to the dictionary's own field, as before.
export function HeadSearch() {
  const { t } = useLang()
  const navigate = useNavigate()
  const [query, setQuery] = useState('')
  function submit(e) {
    e.preventDefault()
    playUi('click-screen-selection')
    navigate('/dictionary', { state: { focusSearch: true, query: query.trim() || undefined } })
  }
  return (
    <form className="desk-find" role="search" onSubmit={submit}>
      <label className="field field--search desk-find__field">
        <SearchIcon size={18} />
        <input type="search" value={query} onChange={e => setQuery(e.target.value)} placeholder={t.learnSearch} aria-label={t.learnSearch} />
        <kbd className="desk-find__key" aria-hidden="true">/</kbd>
      </label>
    </form>
  )
}
