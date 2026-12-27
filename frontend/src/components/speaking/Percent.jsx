import { useLang } from '../../LangContext'

/** A share as an end's large figure, its unit small beside it, written as
 *  the learner's language writes one (73%, 73 %). */
export function Percent({ value }) {
  const { t } = useLang()
  const [, figure, unit] = /^(\d+)(.*)$/.exec(t.practicePct(value))
  return <span className="spk-big__fig">{figure}<span className="spk-big__unit">{unit}</span></span>
}
