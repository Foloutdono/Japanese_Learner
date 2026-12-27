import { useLang } from '../../LangContext'
import { Seg } from '../chrome/Console'
import { EXERCISES } from '../../domain/practiceGate'

/** Which exercise of a platform that holds several (Speaking: quick answer
 *  or shadowing, plan 367): over the grades of its station, on the desk and
 *  on a phone, and over its page in the phone's sheet. */
export default function ExerciseSeg({ platform, value, onChange, className }) {
  const { t } = useLang()
  const names = { speaking: t.speakingQuick, shadowing: t.speakingShadow }
  return (
    <Seg
      full
      className={className}
      label={t.speakingExercise}
      value={value}
      onChange={onChange}
      options={EXERCISES[platform].map(key => ({ key, label: names[key] }))}
    />
  )
}
