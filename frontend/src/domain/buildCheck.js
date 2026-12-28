import { typeLetter, waiting } from './kanaTyping'

// ── Construire, judged on the device (plan 369) ──────────────────────
// With no connection a Construire is judged here, from the right forms
// its card was packed with (backend grammar_ladder.build_answers): each
// gap's, as written (`w`) and as read (`r`), the sentence's own first.
// The server's rules (grammar_ladder._gap_verdict), less one: it reads a
// kanji the keyboard put in with a tokenizer this device has not, so a
// form in kanji that is none of the known ones is not called wrong. The
// verdict is then left open (null), the sentence shown and the learner
// rates themself, as when the check could not be asked.

const MARKS = /[\s。、．，,.！？!?「」『』（）()・…〜～]+/g
const KANJI = /[㐀-鿿々]/
const LATIN = /^[a-zāīūēō' -]+$/i

const hira = text => text.replace(/[ァ-ヶ]/g, c => String.fromCharCode(c.charCodeAt(0) - 0x60))
const norm = text => hira(text.normalize('NFKC').replace(MARKS, ''))
// Letters are read on the games' kana cells (domain/kanaTyping.js), where
// a small kana is a full one and a particle is as it sounds: both sides
// are folded to that before they are compared.
const LARGE = { ぁ: 'あ', ぃ: 'い', ぅ: 'う', ぇ: 'え', ぉ: 'お', っ: 'つ', ゃ: 'や', ゅ: 'ゆ', ょ: 'よ', ゎ: 'わ', は: 'わ', へ: 'え', を: 'お', ぢ: 'じ', づ: 'ず' }
const cells = kana => kana.replace(/[ぁぃぅぇぉっゃゅょゎはへをぢづ]/g, c => LARGE[c])

function lettersToKana(text) {
  let out = ''
  let held = ''
  for (const letter of text.normalize('NFKC').replace(/[āīūēō]/gi, c => ({ ā: 'aa', ī: 'ii', ū: 'uu', ē: 'ei', ō: 'ou' }[c.toLowerCase()])).replace(/[ -]/g, '')) {
    const typed = typeLetter(held, letter)
    out += typed.kana
    held = typed.held
  }
  return out + (waiting(held) === 'n' ? 'ん' : waiting(held))
}

// The runs a correction is drawn by: what the two share, and what differs
// between. Python's difflib, as the server cuts them (grammar_ladder._marks):
// the longest stretch they share, the first of them, then each side of it.
function marksOf(given, expected) {
  const a = [...given]
  const b = [...expected]
  const out = []
  const cut = (alo, ahi, blo, bhi) => {
    let [size, i, j] = [0, alo, blo]
    for (let x = alo; x < ahi; x += 1) {
      for (let y = blo; y < bhi; y += 1) {
        let n = 0
        while (x + n < ahi && y + n < bhi && a[x + n] === b[y + n]) n += 1
        if (n > size) [size, i, j] = [n, x, y]
      }
    }
    if (!size) {
      if (alo < ahi || blo < bhi) out.push({ wrong: a.slice(alo, ahi).join(''), fix: b.slice(blo, bhi).join('') })
      return
    }
    cut(alo, i, blo, j)
    out.push({ ok: a.slice(i, i + size).join('') })
    cut(i + size, ahi, j + size, bhi)
  }
  cut(0, a.length, 0, b.length)
  return out
}

const changed = marks => marks.reduce((n, m) => n + ('ok' in m ? 0 : Math.max([...m.wrong].length, [...m.fix].length)), 0)

function judge(typed, forms) {
  const latin = LATIN.test(typed.trim())
  const given = latin ? lettersToKana(typed) : norm(typed)
  const same = latin ? (a, b) => cells(a) === cells(norm(b)) : (a, b) => a === norm(b)
  const right = forms.findIndex(f => same(given, f.w) || same(given, f.r))
  if (right >= 0) return { verdict: 'right', form: right, marks: [] }
  if (KANJI.test(given)) return { verdict: null }
  const heard = latin ? cells(given) : given
  const against = forms.map(f => marksOf(heard, latin ? cells(norm(f.r)) : norm(f.r)))
  const close = against.findIndex((marks, i) => heard && changed(marks) === 1 && [...norm(forms[i].r)].length > 1)
  return close >= 0
    ? { verdict: 'close', form: close, marks: against[close] }
    : { verdict: 'wrong', form: 0, marks: against[0] ?? [] }
}

/** What POST /api/grammar/build/check answers, from a card's own packed
 *  answers; null when it has none. */
export function checkBuild(build, answers) {
  const found = build?.answers
  if (!found) return null
  const said = { jp: found.jp, tr: found.tr, furigana: found.furigana }
  const judged = found.gaps.map((forms, i) => ({ forms, ...judge(answers[i] ?? '', forms) }))
  if (judged.some(j => j.verdict === null)) return { verdict: null, gaps: [], ...said }
  const verdicts = new Set(judged.map(j => j.verdict))
  return {
    verdict: verdicts.has('wrong') ? 'wrong' : verdicts.has('close') ? 'close' : 'right',
    gaps: judged.map(({ forms, verdict, form, marks }) => ({
      verdict, answer: forms[form].w, reading: forms[0].r, marks,
      ...(form > 0 ? { said: forms[0].w, register: forms[form].how } : null),
    })),
    ...said,
  }
}
