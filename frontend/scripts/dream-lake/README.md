# 夢の湖 — Dream lake's pictures (plan 358)

What the app's second style stands on: the lake behind Today and the
Welcome, the ribbons of light behind every other page, the disc of
Today's dial, 辻 and the ten digits in chrome, a duel's two trains, and
two stills of the station's own print for the picture that shows the two
styles side by side. `DESIGN.md`, "Dream lake", says how they are used.

```bash
cd frontend && node scripts/dream-lake/build.mjs                 # all but the stills
cd frontend && node scripts/dream-lake/build.mjs --only=disc,mark
cd frontend && node scripts/dream-lake/build.mjs --only=station  # needs npm run dev, and DREAM_APP if not on 5173
```

It writes `public/skin/dream/<REV>/*.webp`, and needs `g++` with OpenMP,
a `python3` with numpy, scipy and Pillow (`DREAM_PYTHON` names another)
and Playwright's Chromium, which sets the sign's type and draws the
masks. The four lakes take a few minutes; the rest, seconds.

## The modules

- `lake.cpp` traces the scene: water, Fuji, the clouds, the train on its
  viaduct, the platform with its bench and its sign, by night and by
  day, upright for a phone and wide for a desk. It is a small path
  tracer written for this one place, and its scene is in the file.
- `sign.html` is the sign's face, set in the style's own type.
- `art.py` does the rest: it finishes a trace (exposure, bloom, the
  grain), draws the ribbons and the disc, and turns a white mask into
  chrome or gel.
- `build.mjs` runs them, and holds the frame: the horizon and the disc
  stand where Today's print has them, so the dial and what hangs from it
  need no place of their own (`components/station/print/dreamLake.js`).

## Changing it

- **Bump `REV` in `build.mjs` whenever a picture changes**, with
  `DREAM_REV` in `src/skin/art.js` and the paths in `index.css`, and
  delete the old folder in the same commit: the service worker keeps
  `/skin/` for a year. `src/skin/art.test.js` fails where the three
  differ, on a picture missing and on one nothing draws.
- Never edit a picture by hand. Change the module and rebuild.
- Keep them light: a phone fetches one lake, one ground and the disc,
  under 220 KB (the same test).
- The place is ours. No console's logo, button glyph or menu is copied,
  here or in the style.
