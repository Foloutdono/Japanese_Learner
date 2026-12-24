// The readings a kanji is first met by. The deck packs all of them in one
// line, 上's nineteen, the affix forms (~あ.げる) among them; a small place
// names the first three on'yomi and the first four kun'yomi, each once and
// without its mark: the drill's card (screens/DrillRun) and the sheet it
// prints (lib/drillSheet) say the same ones.

const isOn = r => /^[\u30a0-\u30ff]/.test(r)

/** {on, kun}: the packed readings (ジョウ・うえ・~うえ・あ.げる), split by
    script, the okurigana still behind its dot. */
export function firstReadings(packed) {
  const all = String(packed ?? '').split('・').map(r => r.trim().replace(/^[-~]|[-~]$/g, '')).filter(Boolean)
  const once = [...new Set(all)]
  return { on: once.filter(isOn).slice(0, 3), kun: once.filter(r => !isOn(r)).slice(0, 4) }
}
