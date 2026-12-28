// 遊び: the solo games, then the crossword at N5, its words typed one
// after the other; back to the games.

// The cells of a word, as the grid names them.
const cellsOf = w => [...w.cells].map((_, k) => `${w.row + (w.across ? 0 : k)}-${w.col + (w.across ? k : 0)}`)

// The word in hand, typed as a finger does it: a key a kana, its accent
// after it (が is か, then ゛), what a crossing word gave already skipped.
async function solve(page, h, { pause, upTo = Infinity }) {
  const clue = await page.locator('.gms-clue__text b').textContent()
  const word = h.deal.words.find(w => w.meaning === clue)
  if (!word) throw new Error(`no word of the grid for the clue: ${clue}`)
  let typed = 0
  for (const [k, cell] of cellsOf(word).entries()) {
    if (h.locked.has(cell) || typed >= upTo) continue
    const [plain, mark] = [...word.cells[k].normalize('NFD')]
    await h.press(page.locator('.gms-key').getByText(plain, { exact: true }), { pause })
    if (mark) await h.press(page.locator('.gms-key--accent').nth(mark === '\u3099' ? 0 : 1), { pause })
    typed += 1
  }
  if (upTo === Infinity) {
    // A word its crossings have filled is found too, as the game finds it.
    for (const c of cellsOf(word)) h.locked.add(c)
    for (const w of h.deal.words) if (cellsOf(w).every(c => h.locked.has(c))) h.done.add(w)
  }
}

// The crossword's plate, its sheet, its grid.
async function open(page, h, { pause, after }) {
  h.locked = new Set()
  h.done = new Set()
  await h.press(page.locator('button.plate__head, button.gms-plate').filter({ hasText: h.t.games.names.crossword }), { pause, after })
  await h.press(page.locator('button.btn-depart'), { pause, after: 1700 })
}

export default {
  id: 'jeux',
  start: '/practice/games',
  prepare(page, h) {
    page.on('response', async r => {
      if (!/\/api\/games\/crossword\/N5(\?|$)/.test(r.url())) return
      try { h.deal = await r.json() } catch { /* not JSON */ }
    })
  },
  async still(page, h) {
    await open(page, h, { pause: 100, after: 1000 })
    for (let n = 0; n < 5; n++) {
      await solve(page, h, { pause: 20 })
      await h.beat(300)
    }
    await solve(page, h, { pause: 20, upTo: 2 })
    // The last word's note gone from over the grid.
    await h.beat(2600)
  },
  async run(page, h) {
    await h.beat(1400)
    await open(page, h, { pause: 700, after: 1500 })
    for (let n = 0; n < 3; n++) {
      await solve(page, h, { pause: 170 })
      await h.beat(1100)
    }
    await h.look('solved')
    await h.press(page.locator('button.stage__leave'), { pause: 900, after: 2200 })
  },
}
