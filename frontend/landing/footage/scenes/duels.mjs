// 対戦: the hall, a run waiting for its opponent, the ticket, and the
// race, seven questions answered fast enough for the combo to turn on;
// back to the hall. The rivals are scripts/footage_learner.py's.
import { execFileSync } from 'node:child_process'
import { USER } from '../serve.mjs'

const sql = text => execFileSync('psql', [process.env.FOOTAGE_DATABASE_URL, '-qAtc', text], { encoding: 'utf8' }).trim()
// The run that waits, by its paper's seed (footage_learner.WAITING_SEED).
const WAITS = '(SELECT id FROM pvp_duels WHERE seed = 200 ORDER BY id LIMIT 1)'
const DUEL = 'kind, mode, level, seed, paper_rev, paper, ghost, created_at, mix'
const RUN = 'user_id, role, answers, served_q, served_at, score, rights, started_at, finished_at, rating_before, created_at'

// The keys of the paper raced: the server never says one (a reply says
// right or wrong), so they are read where it keeps them.
const keysOf = id => JSON.parse(sql(`SELECT jsonb_agg(i->'answer') FROM pvp_duels, jsonb_array_elements(paper->'items') i WHERE id = ${Number(id)}`))

// « Partir » on the ticket, and the count of three.
async function depart(page, h, pause) {
  await h.press(page.locator('.exam-cover__go'), { pause })
  h.keys = keysOf(page.url().split('/').pop())
}

async function answer(page, h, n, pause) {
  const tiles = page.locator('.pvp-tile:not([disabled])')
  await tiles.first().waitFor({ state: 'visible', timeout: 15000 })
  await h.press(tiles.nth(h.keys[n]), { pause, after: 250 })
}

export default {
  id: 'duels',
  start: '/profile/duels',
  // The page's clock is on the filming's own evening and the API's on
  // today, weeks later: the hall's hours left are said from the page's.
  prepare(page) {
    return page.route('**/api/pvp', async route => {
      const response = await route.fetch()
      const ahead = Date.now() - await page.evaluate(() => Date.now())
      const body = (await response.text()).replace(/"expiresAt":\s*"([^"]+)"/g, (_, at) => `"expiresAt":"${new Date(Date.parse(at) - ahead).toISOString()}"`)
      await route.fulfill({ response, body })
    })
  },
  // Photographed twelve times, three at once, and the run that waits has
  // one seat: each picture is raced on a copy of it, gone once taken, so
  // none leaves the learner an XP or an Elo another one shows.
  async still(page, h) {
    h.copy = Number(sql(`WITH d AS (INSERT INTO pvp_duels (${DUEL}, status, expires_at)
        SELECT ${DUEL}, 'open', NOW() + INTERVAL '40 hours' FROM pvp_duels WHERE id = ${WAITS} RETURNING id),
      them AS (INSERT INTO pvp_entries (duel_id, ${RUN})
        SELECT d.id, ${RUN.replace(/(\w+)/g, 'e.$1')} FROM d, pvp_entries e WHERE e.duel_id = ${WAITS} AND e.role = 'challenger'),
      us AS (INSERT INTO pvp_entries (duel_id, user_id, role) SELECT id, '${USER}', 'opponent' FROM d)
      SELECT id FROM d`))
    await page.goto(`${new URL(page.url()).origin}/duel/${h.copy}`, { waitUntil: 'load' })
    await depart(page, h, 800)
    for (let n = 0; n < 7; n++) await answer(page, h, n, 900)
    // The eighth question up, the seventh's moment gone by.
    await page.locator('.pvp-tile:not([disabled])').first().waitFor()
    await h.beat(500)
  },
  done(_page, h) {
    if (h.copy) sql(`DELETE FROM pvp_duels WHERE id = ${h.copy}; DELETE FROM credit_ledger WHERE user_id = '${USER}' AND ref = 'duel:${h.copy}'`)
  },
  async run(page, h) {
    await h.beat(1600)
    await h.press(page.locator('.pvp-console__go'), { pause: 900, after: 1500 })
    await depart(page, h, 900)
    for (let n = 0; n < 7; n++) await answer(page, h, n, 700)
    await h.look('racing')
    await h.beat(900)
    await h.press(page.locator('button.stage__leave'), { after: 2400 })
  },
}
