import { useState } from 'react'
import { useLang } from '../../LangContext'
import { playClick } from '../../lib/audio'
import { useStudyPrefs, setStudyPref } from '../../stores/studyPrefs'
import { SettingsPage } from './SettingsPage'

// ── 好み — Réglages › Personalize (plan 348) ─────────────────────
// The learner's switches of how a run behaves, each on until turned off
// (domain/studyPrefs.js), drawn as Card contents draws its fields
// (CardContentsPage): a group a heading with its seal, a switch a row,
// its glyph, its name and what it does in one line, so nobody turns off
// a name they cannot picture.
//
//   札 on the card      the stage and its band before the answer
//   初 new characters   the discovery tour of a new kanji, of a new kana
//
// A new switch is one key in domain/studyPrefs.js (and the backend's
// study/study_prefs.py), a row in GROUPS, and its locale lines.
const GROUPS = [
  { id: 'card', seal: '札', keys: ['stage_before_reveal'] },
  { id: 'meet', seal: '初', keys: ['kanji_tour', 'kana_tour'] },
]

const GLYPHS = { stage_before_reveal: '進', kanji_tour: '漢', kana_tour: 'あ' }

export function PrefsPage({ session }) {
  const { t } = useLang()
  const prefs = useStudyPrefs()
  const [failed, setFailed] = useState(false)

  function flip(key) {
    playClick()
    setFailed(false)
    setStudyPref(key, !prefs[key], session).catch(() => setFailed(true))
  }

  return (
    <SettingsPage title={t.settingsPrefs}>
      {GROUPS.map(group => (
        <section key={group.id} className="cc-group" aria-labelledby={`pref-${group.id}`}>
          <div className="cc-group__head">
            <span lang="ja" className="cc-group__seal" aria-hidden="true">{group.seal}</span>
            <h3 className="cc-group__title" id={`pref-${group.id}`}>{t.prefGroup[group.id]}</h3>
            <span className="cc-group__rule" aria-hidden="true" />
          </div>
          <div className="stg-list">
            {group.keys.map(key => {
              const labelId = `pref-${key}`
              return (
                <div key={key} className="stg-row cc-row" data-pref={key}>
                  <span lang="ja" className="stg-row__icon cc-row__glyph" aria-hidden="true">{GLYPHS[key]}</span>
                  <span className="stg-row__names">
                    <span className="stg-row__jp" id={labelId}>{t.prefName[key]}</span>
                    <span className="cc-row__sample cc-row__sample--say" id={`${labelId}-hint`}>{t.prefHint[key]}</span>
                  </span>
                  <button
                    type="button" role="switch" className="bz-switch" aria-checked={prefs[key]}
                    aria-labelledby={labelId} aria-describedby={`${labelId}-hint`} onClick={() => flip(key)}
                  >
                    <span className="bz-switch__knob" aria-hidden="true" />
                  </button>
                </div>
              )
            })}
          </div>
        </section>
      ))}
      {failed && <p className="hint" role="alert">{t.onbPassError}</p>}
    </SettingsPage>
  )
}
