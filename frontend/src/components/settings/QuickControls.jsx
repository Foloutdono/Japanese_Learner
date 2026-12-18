import { useLang } from '../../LangContext'
import { useMuted, useVolumes, setVolume } from '../../lib/audio'
import { CategoryVolume } from '../ui/NavControls'
import { LanguagePicks } from './DisplayPage'

// ── 好み — the language and the volume, at hand (plan 349) ──────────
// Two blocks Réglages › Personalize and a run's panel (HintBar's
// Personalize, over the card) both draw, so a learner changes how loud
// the voice is, or the language the app speaks, without leaving what
// they are doing. They are the Affichage page's picker and the Son
// page's sliders themselves, not copies: one change, one store, every
// page that draws them agrees. Drawn under a group head of Card
// contents' look (cc-group), its seal the kanji that names it.

export function GroupHead({ id, seal, title }) {
  return (
    <div className="cc-group__head">
      <span lang="ja" className="cc-group__seal" aria-hidden="true">{seal}</span>
      <h3 className="cc-group__title" id={id}>{title}</h3>
      <span className="cc-group__rule" aria-hidden="true" />
    </div>
  )
}

/** The whole app's volume and the voice's, up to 200%: the sliders
 *  alone, for a page that names them itself (Personalize's fold). */
export function SoundMixer() {
  const { t } = useLang()
  const volumes = useVolumes()
  const muted = useMuted()
  return (
    <div className="sound-mixer">
      <CategoryVolume master label={t.volumeMaster} value={volumes.master} onChange={v => setVolume('master', v)} disabled={muted} />
      <CategoryVolume label={t.volumeVoice} value={volumes.tts} onChange={v => setVolume('tts', v)} disabled={muted} />
    </div>
  )
}

/** The mixer under its head. `children` is anything the page adds under
 *  it. */
export function VolumeGroup({ children = null }) {
  const { t } = useLang()
  return (
    <section className="cc-group" aria-labelledby="pref-sound">
      <GroupHead id="pref-sound" seal="音" title={t.prefGroup.sound} />
      <SoundMixer />
      {children}
    </section>
  )
}

/** The interface's language (Réglages › Affichage's own picker). */
export function LanguageGroup() {
  const { t } = useLang()
  return (
    <section className="cc-group" aria-labelledby="pref-lang">
      <GroupHead id="pref-lang" seal="語" title={t.language} />
      <LanguagePicks />
    </section>
  )
}
