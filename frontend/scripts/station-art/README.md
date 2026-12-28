# 版画 — the station's pictures (plan 369)

What the app's first style is printed with: the views its screens stand on,
the two papers its panels are cut from and the patterns its lines are
printed in. `DESIGN.md`, "The view" and "Paper", says how they are used.

```bash
cd frontend && node scripts/station-art/build.mjs                  # all of it
cd frontend && node scripts/station-art/build.mjs --only=papers    # or views, or patterns
ART_OUT=/somewhere node scripts/station-art/build.mjs              # to try something first
```

It writes `public/skin/station/<REV>/` and `src/components/chrome/views.json`
(the revision, and each hour's sky as a gradient, which stands on the screen
until the picture has come). It needs Playwright's Chromium, `sharp`, and a
`python3` with numpy, scipy and Pillow for the papers (`ART_PYTHON` names
another). The views take about two minutes, the rest seconds.

| Part | Files | What it is |
| --- | --- | --- |
| `views` | `river`, `station`, `lake`, `torii` × four seasons × `night`, `day` × phone, `-wide` | The reading challenge's sceneries (`scripts/sceneries`, `carousel/prints/`), drawn whole with a train on them: what a gate stands on. The desk's is a band of the same print, cut by `VIEWS`. |
| `papers` | `washi.webp`, `sumi.webp` | `papers.py`: 512 px tiles with alpha that meet themselves on every side, laid at 384 px (`--paper-grain`). The colour under them is the stylesheet's (`--sheet-tone`). |
| `patterns` | `asanoha.svg` … | `patterns.mjs`: 和柄 drawn from their constructions, white lines on nothing, laid over a line's pigment (`config/tabs.js`, `PATTERN`). |

- **Never edit a file it writes.** A change is a new `REV`, here and in
  `src/skin/art.js` and `index.css`, and the old folder deleted in the same
  commit: a picture is cached for good. `src/skin/station.test.js` holds the
  four places equal, the folder free of anything nobody asks for, and the
  weights a phone fetches.
- **Rebuild after the sceneries change** (`scripts/sceneries`, its own
  `REV`): these are drawn from them.
- **A paper has no cloud in it.** The eye finds a stain again in the next
  tile over, and a panel is wider than a tile: fibres alone.
- **Nobody precaches them.** The service worker keeps what was seen
  (`pwa.workbox.js`), so a learner in Dream lake never fetches one.
