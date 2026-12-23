import { vi } from 'vitest'

// 衣替え (plan 358): the boarding opens on the two styles, and every other
// question stands behind that one. A test of those answers it as a learner
// does -- a style, then the gate -- and is handed the flow standing on the
// kana, its pull over. A flow resumed past it (the stash) is left alone.
const live = () => document.querySelector('.brd__car:not(.brd__car--out)')

export async function pastStyle(skin = 'station') {
  if (document.querySelector('.brd')?.dataset.step !== 'style') return
  live().querySelector(`[data-skin-pick="${skin}"]`).click()
  await vi.waitFor(() => {
    if (live().querySelector('[data-action="continue"]').disabled) throw new Error('the style is not picked yet')
  })
  live().querySelector('[data-action="continue"]').click()
  await vi.waitFor(() => {
    if (document.querySelector('.brd').dataset.step !== 'kana') throw new Error('the kana has not come')
    if (document.querySelector('.brd__car--out')) throw new Error('still pulling')
  }, { timeout: 6000 })
}
