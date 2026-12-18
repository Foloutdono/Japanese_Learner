import { useState } from 'react'
import { useLang } from '../../LangContext'
import { playClick, useVolumes, setVolume, DEFAULT_VOLUMES } from '../../lib/audio'
import { track } from '../../lib/track'
import { useStudyPrefs, setStudyPref } from '../../stores/studyPrefs'
import { AUTO_REVEAL_SECONDS } from '../../domain/studyPrefs'
import { Seg } from '../chrome/Console'
import { SettingsPage } from './SettingsPage'
import { GroupHead, LanguageGroup, VolumeGroup } from './QuickControls'

// ── 好み — Réglages › Personalize (plan 348) ─────────────────────
// The learner's choices of how a run behaves (domain/studyPrefs.js),
// drawn as Card contents draws its fields (CardContentsPage): a group a
// heading with its seal, a choice a row, its glyph, its name and what it
// does in a line, so nobody turns off a name they cannot picture.
//
//   札 on the card       the progress before the answer, the card that
//                        turns by itself
//   初 first meeting     the tours of a new kanji, a new kana, a new
//                        grammar point, and the tours' tracing stop
//   解 breakdown         the rōmaji beside each word
//   音 sound             the whole app's volume and the voice's, the
//                        background sound (QuickControls)
//   語 language          the interface's (QuickControls)
//
// A new choice is one key in domain/studyPrefs.js (and the backend's
// study/study_prefs.py), a row in GROUPS, and its locale lines.
const GROUPS = [
  { id: 'card', seal: '札', keys: ['stage_before_reveal', 'auto_reveal'] },
  { id: 'meet', seal: '初', keys: ['kanji_tour', 'kana_tour', 'tour_trace', 'grammar_tour'] },
  { id: 'read', seal: '解', keys: ['breakdown_romaji'] },
]

const GLYPHS = {
  stage_before_reveal: '進', auto_reveal: '捲', kanji_tour: '漢', kana_tour: 'あ',
  tour_trace: '筆', grammar_tour: '文', breakdown_romaji: 'A', ambiance: '湖',
}

// A choice's row; a choice of more than two (the delay) stands its
// segments under its words, where they have the row's width.
function Row({ id, glyph, name, hint, control, under = false }) {
  const labelId = `pref-${id}`
  return (
    <div className="stg-row cc-row" data-pref={id}>
      <span lang="ja" className="stg-row__icon cc-row__glyph" aria-hidden="true">{glyph}</span>
      <span className="stg-row__names">
        <span className="stg-row__jp" id={labelId}>{name}</span>
        <span className="cc-row__sample cc-row__sample--say" id={`${labelId}-hint`}>{hint}</span>
        {under && control(labelId)}
      </span>
      {!under && control(labelId)}
    </div>
  )
}

function Switch({ on, labelId, onFlip }) {
  return (
    <button
      type="button" role="switch" className="bz-switch" aria-checked={on}
      aria-labelledby={labelId} aria-describedby={`${labelId}-hint`} onClick={onFlip}
    >
      <span className="bz-switch__knob" aria-hidden="true" />
    </button>
  )
}

// The background sound is the ambiance's channel (lib/audio): off is
// its slider at zero, on puts it back at full, so the Son page's
// slider and this switch are one setting seen twice.
function AmbianceRow() {
  const { t } = useLang()
  const volumes = useVolumes()
  const on = volumes.ambiance > 0
  return (
    <Row
      id="ambiance" glyph={GLYPHS.ambiance} name={t.prefName.ambiance} hint={t.prefHint.ambiance}
      control={labelId => (
        <Switch
          on={on} labelId={labelId}
          onFlip={() => {
            playClick()
            track('setting_change', { setting: 'ambiance', value: on ? 'off' : 'on' })   // plan 218
            setVolume('ambiance', on ? 0 : DEFAULT_VOLUMES.ambiance)
          }}
        />
      )}
    />
  )
}

export function PrefsPage({ session }) {
  const { t } = useLang()
  const prefs = useStudyPrefs()
  const [failed, setFailed] = useState(false)

  function choose(key, value) {
    playClick()
    setFailed(false)
    setStudyPref(key, value, session).catch(() => setFailed(true))
  }

  function control(key) {
    if (key === 'auto_reveal') {
      return () => (
        <Seg
          full
          className="pref-seg"
          label={t.prefName.auto_reveal}
          value={String(prefs.auto_reveal)}
          onChange={v => choose('auto_reveal', Number(v))}
          options={AUTO_REVEAL_SECONDS.map(n => ({ key: String(n), label: n ? t.prefSeconds(n) : t.prefOff }))}
        />
      )
    }
    return labelId => <Switch on={prefs[key]} labelId={labelId} onFlip={() => choose(key, !prefs[key])} />
  }

  return (
    <SettingsPage title={t.settingsPrefs}>
      {GROUPS.map(group => (
        <section key={group.id} className="cc-group" aria-labelledby={`pref-${group.id}`}>
          <GroupHead id={`pref-${group.id}`} seal={group.seal} title={t.prefGroup[group.id]} />
          <div className="stg-list">
            {group.keys.map(key => (
              <Row
                key={key} id={key} glyph={GLYPHS[key]}
                name={t.prefName[key]} hint={t.prefHint[key]} control={control(key)}
                under={key === 'auto_reveal'}
              />
            ))}
          </div>
        </section>
      ))}
      {failed && <p className="hint" role="alert">{t.onbPassError}</p>}
      <VolumeGroup>
        <div className="stg-list">
          <AmbianceRow />
        </div>
      </VolumeGroup>
      <LanguageGroup />
    </SettingsPage>
  )
}
