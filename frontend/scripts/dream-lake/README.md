# 夢の湖 — Dream lake's pictures (plan 360)

What the app's second style stands on: the lake behind Today and the
Welcome, the same lake seen the other way for the public page's front
and its share cards (`landing/dream.css`, `landing/og.mjs`), the ribbons of light behind every other page, the disc of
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
and Playwright's Chromium, which sets the type and draws the masks. The
lakes are lit by Blender's own renderer, and need its Python module
too: `pip install bpy numpy scipy pillow` in a virtual environment of
the Python it is built for (bpy 5.3 takes 3.13). On four cores they take
about twenty minutes; the rest, seconds.

## The modules

- `sky.cpp` marches the sky: its colour, the stars, the towers of cloud,
  by night and by day. It draws the camera's own frame, sharp, and the
  whole dome, which lights the place and stands in the water.
- `scene.py` is the place, built in metres and rendered in Blender: the
  tiled platform with its sign, its bench and its lamp, the viaduct on
  its piers, the wire, the train, the far shore and Fuji. Its keys say
  where things stand in a frame; `build.mjs` holds the three frames'.
  `turned` brings the train in from the left.
- `livery.html` is the train's paint, a car's side, the lead car's and
  its face, each in its colours, lit from within, and its glass.
- `sign.html` is the sign's face, set in the style's own type.
- `art.py` does the rest: it finishes a render (exposure, bloom, the
  grain), draws the ribbons and the disc, and turns a white mask into
  chrome or gel.
- `build.mjs` runs them, and holds the frames: the disc's light stands on
  the dial's centre, the horizon low, so that the train, Fuji and the
  sign fill what the dial, the missions and Depart leave open
  (`components/station/print/dreamLake.js`).

## Changing it

- **Bump `REV` in `build.mjs` whenever a picture changes**, with
  `DREAM_REV` in `src/skin/art.js` and the paths in `index.css`, and
  delete the old folder in the same commit: the service worker keeps
  `/skin/` for a year. `src/skin/art.test.js` fails where the three
  differ, on a picture missing and on one nothing draws.
- Never edit a picture by hand. Change the module and rebuild.
- **The place holds together.** A thing stands on something: the sign on
  the platform, the masts on the viaduct, the viaduct on its piers. The
  water mirrors what is over it because it is rendered so, never painted.
  What moves on it is the app's (`.tpr-lake__stars`, `.tpr-lake__light`),
  and the open water's shape there is the picture's: move the viaduct,
  the sign or the bench, and draw `LAKE.water` again.
- **Look at it under the screen.** Today's dial, missions and Depart, and
  the front door's 辻 and Board, stand over it: on a phone, at 1440 by
  900, and at 1280 by 600. The front door places 辻 over Fuji's peak and
  Board over the train's roof by where they are in the wide picture
  (`index.css`, `.desk-front.brd-lake`).
- Keep them light: a phone fetches one lake, one ground and the disc,
  under 220 KB (the same test).
- The place is ours. No console's logo, button glyph or menu is copied,
  here or in the style.
