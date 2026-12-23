// 夢の湖 — where Dream lake's pictures are (plan 358). Built by
// scripts/dream-lake/build.mjs into public/skin/dream/<REV>/, whose REV
// this copies (art.test.js holds them equal): a picture changed is a new
// address, so the old one can be kept for good. index.css names the same
// folder in --dream-* (the same test).
export const DREAM_REV = 1

export const dreamArt = name => `/skin/dream/${DREAM_REV}/${name}.webp`
