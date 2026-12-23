import { useRef } from 'react'
import { useLang } from '../../LangContext'
import { SKINS } from '../../domain/skin'
import { useShownTheme } from '../../stores/theme'
import { useDesk } from '../../hooks/useDesk'
import { BoardQuestion, Continue } from './BoardFrame'
import { PickMark } from './BoardOption'
import { SkinPicture } from '../ui/SkinPicture'

// ── 衣替え — the style, asked first (plan 358) ──────────────────
// The owner's ask: a little animation presents the two styles, then the
// learner chooses. The picture plays once as the question arrives (the
// station, then the lake, then the two side by side: SkinPicture) and
// its two answers are there from its first frame. Picked, a style is on
// the whole screen at once, the boarding's own included, and is heard:
// the pick sounds in the style just put on (BoardingFlow's pickStyle).
//
// On a phone the picture stands over its two answers; on the desk
// between them.
export function StyleStep({ value, onPick, onContinue, still = false }) {
  const { t } = useLang()
  const theme = useShownTheme()
  const desk = useDesk()
  const picture = useRef(null)
  const pick = skin => { picture.current?.hold(); onPick(skin) }
  return (
    <>
      <div className="brd__body">
        <BoardQuestion hint={t.brdStyleHint}>{t.brdStyleQ}</BoardQuestion>
        <div className="brd__stage brd__stage--fill">
          <div className="brd-style" role="group" aria-label={t.brdStyleQ}>
            <SkinPicture ref={picture} at={value ?? 'both'} theme={theme} intro={!still && value == null} onPick={pick} />
            {SKINS.map((skin, i) => (
              <button
                key={skin}
                type="button"
                className={`brd-kopt brd-style__opt${value === skin ? ' brd-kopt--on' : ''}`}
                aria-pressed={value === skin}
                aria-keyshortcuts={desk ? String(i + 1) : undefined}
                onClick={() => pick(skin)}
                data-skin-pick={skin}
              >
                {desk && <PickMark digit={i + 1} corner />}
                <span className="brd-kopt__label">{t.skinName[skin]}</span>
                <span className="brd-style__says">{t.skinSays[skin]}</span>
              </button>
            ))}
          </div>
        </div>
      </div>
      <div className="brd__foot">
        <Continue keys label={t.onbContinue} onClick={onContinue} disabled={value == null} data-action="continue" />
      </div>
    </>
  )
}
