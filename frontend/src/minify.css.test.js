import { it, expect } from 'vitest'
import { Buffer } from 'node:buffer'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'

// 縮小 — what the build's minifier leaves of the sheet. It wrote
// `border-image: none` as `border-image:`, which a browser drops, so the
// strip that rule takes from under Today's gate stood over the print on
// every phone, in the build alone: the dev server and every test read the
// sheet as it is written. The minifier is Vite's own.
const { transform } = createRequire(createRequire(import.meta.url).resolve('vite'))('lightningcss')
const emptied = code => (transform({ filename: 'a.css', code: Buffer.from(code), minify: true, errorRecovery: true })
  .code.toString().match(/[^{};]*\{[^{}]*(?<=[{;])(?!--)[a-z-]+:(?=[;}])/g) ?? [])

it('empties no declaration of the sheet', () => {
  // The fault it looks for, while the minifier has it.
  if (emptied('.a{border-image:none}').length === 0) console.warn('lightningcss writes `border-image: none` now')
  expect(emptied(readFileSync(new URL('./index.css', import.meta.url), 'utf8'))).toEqual([])
})
