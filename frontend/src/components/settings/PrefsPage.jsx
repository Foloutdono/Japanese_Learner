import { useState } from 'react'
import { useLang } from '../../LangContext'
import { playClick, useVolumes, useMuted, setVolume, DEFAULT_VOLUMES } from '../../lib/audio'
import { track } from '../../lib/track'
import { useStudyPrefs, setStudyPref, choosePreset } from '../../stores/studyPrefs'
import { AUTO_REVEAL_SECONDS, PRESETS, PRESET_IDS, presetOf } from '../../domain/studyPrefs'
import { Seg } from '../chrome/Console'
import { CheckIcon, ChevronIcon } from '../ui/Icons'
import { LanguagePicks } from './DisplayPage'
import { SettingsPage } from './SettingsPage'
import { SoundMixer } from './QuickControls'

// ── 好み — Réglages › Personalize (plan 349, the owner's pick B) ──
// The page opens on three ways of studying (domain/studyPrefs.js's
// PRESETS), each a card that sets every choice in one tap, so a learner
// who wants the app quieter or more guided reads three lines rather
// than eight switches. The switches are folded under them, a group a
// fold, each saying whether it stands as its preset does:
//
//   [案] Guided                         Fine-tune
//   [並] Balanced ✓                     On the card       As preset  ›
//   [集] Focused                        New cards         1 change   ⌄
//                                         (its rows)
//                                       Breakdown         As preset  ›
//                                       Sound and language 110% · FR ›
//
// A learner whose choices are no preset's sees the one they stand
// nearest (presetOf), marked Custom with what they changed, and the
// other two a tap away. Picking a preset again puts its choices back.
//
//   on the card    the progress before the answer, the card that turns
//                  by itself
//   new cards      the tours of a new kanji, a new kana, a new grammar
//                  point, and the tours' tracing stop
//   breakdown      the rōmaji beside each word
//   sound and      the whole app's volume and the voice's, the
//   language       background sound, the interface's language
//
// A new choice is one key in domain/studyPrefs.js (and the backend's
// study/study_prefs.py), its value in each preset, a row in GROUPS, and
// its locale lines.
const GROUPS = [
  { id: 'card', keys: ['stage_before_reveal', 'auto_reveal'] },
  { id: 'meet', keys: ['kanji_tour', 'kana_tour', 'tour_trace', 'grammar_tour'] },
  { id: 'read', keys: ['breakdown_romaji'] },
]

const GLYPHS = {
  stage_before_reveal: '進', auto_reveal: '捲', kanji_tour: '漢', kana_tour: 'あ',
  tour_trace: '筆', grammar_tour: '文', breakdown_romaji: 'A', ambiance: '湖',
}

const PRESET_GLYPHS = { guided: '案', balanced: '並', focused: '集' }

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

// A way of studying: its seal, its name, what it does in a line, and
// the tick when it is the learner's. `custom` is the line of what they
// changed from it, in place of the preset's own.
function PresetCard({ id, on, custom, onChoose }) {
  const { t } = useLang()
  return (
    <button
      type="button" className={`prs-card${on ? ' prs-card--on' : ''}`}
      aria-pressed={on} data-preset={id} onClick={onChoose}
    >
      <span lang="ja" className="prs-card__ring" aria-hidden="true">{PRESET_GLYPHS[id]}</span>
      <span className="prs-card__words">
        <span className="prs-card__name">
          {t.prefPreset[id]}
          {custom && <span className="prs-card__badge">{t.prefCustom}</span>}
        </span>
        <span className="prs-card__line">{custom ?? t.prefPresetLine[id]}</span>
      </span>
      {on && <CheckIcon size={18} className="prs-card__check" />}
    </button>
  )
}

// A group of switches, folded: its name, how it stands, and its rows
// once opened.
function Fold({ id, title, value, open, onToggle, children }) {
  const bodyId = `prs-fold-${id}`
  return (
    <div className="prs-fold" data-fold={id}>
      <button
        type="button" className="stg-row prs-fold__head"
        aria-expanded={open} aria-controls={open ? bodyId : undefined} onClick={onToggle}
      >
        <span className="stg-row__jp prs-fold__title">{title}</span>
        <span className="prs-fold__value">{value}</span>
        <ChevronIcon direction="right" size={16} className="prs-fold__chev" />
      </button>
      {open && <div id={bodyId} className="prs-fold__body">{children}</div>}
    </div>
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
  const { t, locale } = useLang()
  const prefs = useStudyPrefs()
  const volumes = useVolumes()
  const muted = useMuted()
  const [failed, setFailed] = useState(false)
  const [open, setOpen] = useState(() => new Set())
  const [others, setOthers] = useState(false)
  const base = presetOf(prefs)
  const custom = base.changed.length > 0

  function saved(promise) {
    setFailed(false)
    promise.catch(() => setFailed(true))
  }

  function choose(key, value) {
    playClick()
    saved(setStudyPref(key, value, session))
  }

  function pick(id) {
    if (id === base.id && !custom) return
    playClick()
    setOthers(false)
    saved(choosePreset(id, session))
  }

  function toggle(id) {
    setOpen(prev => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  function said(key) {
    const value = prefs[key]
    if (typeof value === 'boolean') return value ? t.prefOn : t.prefOff
    return value ? t.prefSeconds(value) : t.prefOff
  }

  // What the learner changed from the preset they stand on, the first
  // two by name, so the line stays a line.
  const changedLine = custom
    ? `${t.prefChanges(base.changed.length)} · ${base.changed.slice(0, 2).map(k => `${t.prefName[k]} (${said(k)})`).join(', ')}${base.changed.length > 2 ? ', …' : ''}`
    : null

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

  const shown = custom && !others ? [base.id] : PRESET_IDS
  const preset = PRESETS[base.id]
  const voice = muted ? t.prefOff : `${Math.round(volumes.tts * 100)}%`
  const langCode = (locale ?? '').split('-')[0].toUpperCase()

  return (
    <SettingsPage title={t.settingsPrefs}>
      <div className="prs-presets">
        {shown.map(id => (
          <PresetCard
            key={id} id={id} on={id === base.id}
            custom={id === base.id ? changedLine : null}
            onChoose={() => pick(id)}
          />
        ))}
        {custom && (
          <button type="button" className="prs-more" aria-expanded={others} onClick={() => setOthers(o => !o)}>
            {t.prefOtherPresets}
            <ChevronIcon direction={others ? 'up' : 'down'} size={14} />
          </button>
        )}
      </div>
      {failed && <p className="hint" role="alert">{t.onbPassError}</p>}
      <section className="prs-tune" aria-labelledby="prs-tune-title">
        <h3 className="prs-tune__title" id="prs-tune-title">{t.prefFineTune}</h3>
        <div className="stg-list">
          {GROUPS.map(group => {
            const n = group.keys.filter(k => prefs[k] !== preset[k]).length
            return (
              <Fold
                key={group.id} id={group.id} title={t.prefGroup[group.id]}
                value={n ? t.prefChanges(n) : t.prefAsPreset}
                open={open.has(group.id)} onToggle={() => toggle(group.id)}
              >
                {group.keys.map(key => (
                  <Row
                    key={key} id={key} glyph={GLYPHS[key]}
                    name={t.prefName[key]} hint={t.prefHint[key]} control={control(key)}
                    under={key === 'auto_reveal'}
                  />
                ))}
              </Fold>
            )
          })}
          <Fold
            id="sound" title={t.prefGroup.soundLang}
            value={langCode ? `${voice} · ${langCode}` : voice}
            open={open.has('sound')} onToggle={() => toggle('sound')}
          >
            <div className="prs-fold__pad"><SoundMixer /></div>
            <AmbianceRow />
            <div className="prs-fold__pad"><LanguagePicks /></div>
          </Fold>
        </div>
      </section>
    </SettingsPage>
  )
}
