import { dreamArt } from '../../../skin/art'
import { lakePictures } from './dreamLake'

// 予熱 — Dream lake's parts, fetched once a visit (plan 360): Today and the
// Welcome are given them together, never one after another.
const pictures = new Map()

/** Every part of a view, fetched and decoded: they come up together. */
export function loadLake(look, device) {
  const key = `${look} ${device}`
  if (!pictures.has(key)) {
    // Held for the visit: let go, a picture is fetched back a part at a time
    // when Today is opened again.
    const parts = lakePictures(look, device).map(name => {
      const img = new Image()
      img.src = dreamArt(name)
      return img
    })
    const held = { done: false, parts }
    held.all = Promise.all(parts.map(img => (img.decode?.() ?? Promise.resolve()).catch(() => {}))).then(() => { held.done = true })
    pictures.set(key, held)
  }
  return pictures.get(key)
}
