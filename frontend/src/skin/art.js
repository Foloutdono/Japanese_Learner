// 夢の湖 — where Dream lake's pictures are (plan 360). Built by
// scripts/dream-lake/build.mjs into public/skin/dream/<REV>/, whose REV
// this copies (art.test.js holds them equal): a picture changed is a new
// address, so the old one can be kept for good. index.css names the same
// folder in --dream-* (the same test).
export const DREAM_REV = 5

export const dreamArt = name => `/skin/dream/${DREAM_REV}/${name}.webp`

// 版画 — the station's own (plan 368): the views its gates stand on
// (skin/station.js), the papers its panels are cut from and the patterns its
// lines are printed in. Built by scripts/station-art/build.mjs into
// public/skin/station/<REV>/, held equal to this and to index.css by
// src/skin/station.test.js.
export const STATION_REV = 1

/** A 和柄, white lines on nothing, as a background (config/tabs.js). */
export const patternArt = name => `url("/skin/station/${STATION_REV}/${name}.svg")`
