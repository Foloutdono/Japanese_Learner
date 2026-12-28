// 会話: a scene of the N5 chosen, its brief, and three replies picked,
// each said and answered; back to the scenes, so the loop closes where
// it opened.
const SCENE = 'ramen-order'

// The reply the scene gives, among the three shown (their order is drawn).
async function reply(page, h, n, { pause = 1100, after = 1700 } = {}) {
  const right = h.script().turns[n].me.jp
  await h.press(page.locator('.kaiwa-reply').filter({ hasText: right }), { pause, after })
}

export default {
  id: 'conversation',
  start: '/practice/conversation?level=N5',
  prepare(page, h) {
    let scenes = [], script = null
    page.on('response', async r => {
      try {
        if (/\/api\/conversation\/scenarios(\?|$)/.test(r.url())) scenes = (await r.json()).scenarios
        if (r.url().includes(`/api/conversation/scenario/${SCENE}`)) script = await r.json()
      } catch { /* not JSON */ }
    })
    h.script = () => script
    // The scene's own card, whatever its title's language.
    h.card = () => page.locator('button.platform-card').nth(scenes.filter(s => s.level === 'N5').findIndex(s => s.id === SCENE))
  },
  async still(page, h) {
    await h.press(h.card(), { pause: 100, after: 1800 })
    await h.press(page.locator('.stage__foot .btn-primary'), { pause: 100, after: 1800 })
    await reply(page, h, 0, { pause: 100, after: 1200 })
    await h.press(page.locator('.stage__foot .btn-primary'), { pause: 100, after: 2400 })
  },
  async run(page, h) {
    await h.beat(1400)
    await h.press(h.card(), { after: 2000 })
    await h.press(page.locator('.stage__foot .btn-primary'), { pause: 900, after: 1800 })
    for (let n = 0; n < 3; n++) {
      await reply(page, h, n)
      await h.look('replied')
      if (n < 2) await h.press(page.locator('.stage__foot .btn-primary'), { pause: 700, after: 1500 })
    }
    await h.press(page.locator('button.stage__leave'), { pause: 700, after: 2200 })
  },
}
