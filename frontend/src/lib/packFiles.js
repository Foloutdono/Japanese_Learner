import { cardShape, grammarSentence, normalizeCard, spokenAs, structureKeyOf } from '../domain/cardShape'
import { RENDER } from '../domain/studyModes'
import { API_ORIGIN } from './origin'
import { kanaClipPath, kanaSound } from './audio/playback'
import { sentenceClipPath, spokenForm, voicedUrl, wordClipPath, writtenForm } from './audio/speech'
import { clipName } from './audio/word'

// ── The files a packed card says and draws (plan 371) ─────────────────
// Named as the card's own parts ask for them, so what is packed is what
// is played: a word's clip, a grammar card's sentence at every step it
// may be asked on this week, a kana's sound, and the strokes a writing
// card is checked against. A card a learner wrote is said by the device
// and has none.

const KANA_OR_KANJI = /[぀-ヿ㐀-鿿々]/

export function filesOfCard(card) {
  const names = new Set()
  if (!card || card.source === 'custom') return names
  for (const c of [card, ...Object.values(card.steps ?? {})]) {
    const nc = normalizeCard(c)
    const kind = structureKeyOf(nc)
    if (kind === 'grammar') {
      const jp = grammarSentence(nc, c.build?.answers)
      if (jp) names.add(voicedUrl(sentenceClipPath(jp)))
      continue
    }
    if (kind === 'kana') {
      // The shells carry the kana's clips in the app itself.
      if (!API_ORIGIN) names.add(kanaClipPath(kanaSound(nc)))
    } else if (nc.kana) {
      const said = spokenForm(nc.kana)
      if (said) names.add(voicedUrl(wordClipPath(said, writtenForm(spokenAs(nc).written, said))))
    }
    if (cardShape(nc).renderer === RENDER.DRAW) {
      for (const char of kind === 'kana' ? nc.kana ?? '' : nc.kanji ?? '') {
        if (KANA_OR_KANJI.test(char)) names.add(`/kanjivg/${char.codePointAt(0).toString(16).padStart(5, '0')}.svg`)
      }
    }
  }
  return names
}

/** The clips a karuta's deals say (components/games/Karuta.jsx, asked for
 *  as lib/audio/word.js asks). */
export function filesOfKaruta(deals) {
  const names = new Set()
  for (const { cards, said } of deals) {
    for (const i of said) names.add(clipName(cards[i]))
  }
  return names
}
