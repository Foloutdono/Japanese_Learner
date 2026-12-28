// 本日: the gate, the day's service turned over, departure, three cards
// answered, and back on the gate, so the loop closes where it opened.
export default {
  id: 'aujourdhui',
  start: '/today',
  // What must stand before anything is taken: in Dream lake, its lake.
  up: ':root:not([data-skin="dream"]), :root[data-lake]',
  // The gate as it stands (stills.mjs), what is announced over it shut.
  async still(page, h) {
    if (await page.locator('dialog[open], .sheet').count()) {
      await page.keyboard.press('Escape')
      await page.waitForTimeout(900)
    }
    const recap = page.locator('.tdy-recap .tdy-cb__hide').filter({ visible: true })
    if (await recap.count()) await h.press(recap, { after: 1200 })
  },
  async run(page, h) {
    await h.beat(1800)
    // The phone opens the service from its door; the desk has it open.
    if (!h.desk) await h.press(page.getByRole('button', { name: h.t.gateAdjust }), { after: 1000 })
    await h.look('service')
    await h.press(page.getByRole('radio', { name: h.t.gateModesAllName }), { after: 900 })
    await h.press(page.getByRole('radio', { name: h.t.gateModesMainName }), { after: 1000 })
    if (!h.desk) {
      await page.keyboard.press('Escape')
      await h.beat(900)
    }
    await h.press(page.locator('button.btn-depart'), { after: 3600 })
    for (const q of ['q4', 'q5', 'q4']) {
      await h.beat(700)
      await h.press(page.locator('.flashcard'), { pause: 200, after: 1100 })
      await h.look('revealed')
      await h.press(page.locator(`.rating-bar__btn--${q}`), { pause: 300, after: 500 })
    }
    await h.beat(600)
    await h.press(page.locator('button.stage__leave'), { after: 2400 })
  },
}
