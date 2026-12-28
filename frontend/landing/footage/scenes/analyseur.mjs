// 解析: a sentence typed into the analyser and read part by part: a
// word's entry, the grammar it found, a particle's point; back to the
// dictionary, so the loop closes where it opened.
// The way in: the dictionary's door on the phone, its place on the desk's rail.
const door = (page, h) => h.desk ? page.locator('a.desk-gate[href$="/dictionary/analyzer"]') : page.locator('button.anl-door__open')

export default {
  id: 'analyseur',
  start: '/dictionary',
  async still(page, h) {
    await h.press(door(page, h), { after: 1300 })
    await h.press(page.locator('textarea.anl-entry__field, textarea.anl-slip__field'), { after: 300 })
    await page.keyboard.insertText('駅で友達を待っています。')
    await h.press(page.locator('button.anl-action'), { after: 3000 })
  },
  async run(page, h) {
    await h.beat(1400)
    await h.press(door(page, h), { after: 1300 })
    await h.press(page.locator('textarea.anl-entry__field, textarea.anl-slip__field'), { pause: 300, after: 400 })
    // A word at a time, as an IME commits them.
    for (const chunk of ['駅で', '友達を', '待っています。']) {
      await page.keyboard.insertText(chunk)
      await h.beat(520)
    }
    await h.press(page.locator('button.anl-action'), { pause: 500, after: 2400 })
    await h.press(page.getByRole('button', { name: h.t.jumpToTokenNamed('駅') }), { after: 2600 })
    await h.look('word')
    if (h.desk) {
      // The desk keeps the words, the grammar and the entry in columns.
      // A particle has no entry of its own: its point, from the grammar column.
      await h.press(page.locator('.bkd-point').filter({ hasText: /direct object|complément|complemento/ }), { after: 2600 })
      await h.press(page.locator('.bkd-point').filter({ hasText: 'ています' }), { after: 2600 })
    } else {
      await h.press(page.getByRole('button', { name: h.t.close }), { pause: 300, after: 1000 })
      await h.press(page.locator('button.anl-m__tool', { hasText: h.t.dockGrammar }), { after: 2600 })
      await h.look('grammar')
      await page.mouse.click(180, 120)                                     // the sheet's scrim
      await h.beat(1000)
      await h.press(page.getByRole('button', { name: h.t.jumpToTokenNamed('を') }), { after: 2600 })
      await h.press(page.getByRole('button', { name: h.t.close }), { pause: 300, after: 1000 })
    }
    await h.press(page.locator('button.stage__leave'), { after: 1200 })
    await h.press(h.desk ? page.locator('a.desk-gate', { hasText: h.t.tabDictionary }) : page.locator('button.stage__leave'), { after: 2000 })
  },
}
