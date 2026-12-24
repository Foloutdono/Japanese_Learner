# 夢の湖 — Dream lake's pictures (plan 360)

What the app's second style stands on: the lake behind Today and the
Welcome, in the parts the app moves it in, the same lake seen the other way for the public page's front
and its share cards (`landing/dream.css`, `landing/og.mjs`), the ribbons of light behind every other page, the disc of
Today's dial, 辻 and the ten digits in chrome, a duel's two trains, and
two stills of the station's own print for the picture that shows the two
styles side by side. `DESIGN.md`, "Dream lake", says how they are used.

```bash
cd frontend && node scripts/dream-lake/build.mjs                 # all but the stills
cd frontend && node scripts/dream-lake/build.mjs --only=disc,mark
cd frontend && node scripts/dream-lake/build.mjs --only=living,cars  # the lake the app moves
DREAM_FRAME=lake-day-wide node scripts/dream-lake/build.mjs --only=living  # one frame of it
cd frontend && node scripts/dream-lake/build.mjs --only=station  # needs npm run dev, and DREAM_APP if not on 5173
```

It writes `public/skin/dream/<REV>/*.webp`, and needs `g++` with OpenMP,
a `python3` with numpy, scipy and Pillow (`DREAM_PYTHON` names another)
and Playwright's Chromium, which sets the type and draws the masks. The
lakes are lit by Blender's own renderer, and need its Python module
too: `pip install bpy numpy scipy pillow` in a virtual environment of
the Python it is built for (bpy 5.3 takes 3.13). On four cores they take
about an hour, half of it the parts; the rest, seconds. `DREAM_WORK`
names a folder to keep the renders in: one build at a time in it.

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
  grain), whole or a part of it, draws the ribbons (`ground-*`), the ramp
  under the app's own moving ones (`ramp-*`) and the disc, and turns a white mask into
  chrome or gel.
- `build.mjs` runs them, and holds the frames: the disc's light stands on
  the dial's centre, the horizon low, so that the train, Fuji and the
  sign fill what the dial, the missions and Depart leave open
  (`components/station/print/dreamLake.js`).

## The lake in parts

The app does not show the lake as one picture (`lake-*.webp` is the still
one: the style's miniature, the public page on a phone): it lays it back
from its parts and moves them (`components/station/DreamLake.jsx`).
`--only=living` renders them, a frame and an hour at a time, from the same
camera and in the same light, and writes where each stands in the frame
into `src/components/station/print/lake.json`:

| part | what it is | how it moves |
|---|---|---|
| `air` | the sky, no star, no cloud | still |
| `star0`-`2` | the stars, in three hands | two breathe, by turns |
| `far` | Fuji, the shore, the lake out there, the masts and the wire | still |
| `town0`-`2` | the far shore's windows, at night | shimmer by turns |
| `near` | the viaduct's face, the lake under it, the platform | still |
| `wave1`-`5` | the lake alone, a moment apart | melt one into the next |

`--only=cars` makes what crosses it: `clouds-*`, a strip that joins its own
end, seen square on so that one does for every frame; and the train, a car
photographed square on in the light of the place (`car-side`, `car-head`,
its `car-face`, the `car-arm` on two roofs, and `car-wet`, a car's light as
the water draws it out; the desk's tiles, polished, give back the train's
own pictures). `print/dreamTrain.js` stands those pictures up in
metres, along the curve and before the camera `scene.py` has: **the two say
the same line**, so a change to the curve, the eye, the rails or the car's
size in `scene.py` is made there too, and the focal length, the horizon and
the lamp of a frame in `LAKE` (`print/dreamLake.js`).
`DreamLake.browser.test.jsx` holds the train to its rails.

The parts are finished over the sky they stand before, then taken off it
again (`art.py`, `part`), so laid back they are the picture, its bloom with
them. What is behind the train and what is before it are cut along the
parapet, which hides its wheels' foot.

## Changing it

- **Bump `REV` in `build.mjs` whenever a picture changes**, with
  `DREAM_REV` in `src/skin/art.js` and the paths in `index.css`, and
  delete the old folder in the same commit: the service worker keeps
  `/skin/` for a year. `src/skin/art.test.js` fails where the three
  differ, on a picture missing and on one nothing draws.
- Never edit a picture by hand. Change the module and rebuild.
- **The place holds together.** A thing stands on something: the sign on
  the platform, the masts on the viaduct, the viaduct on its piers. The
  water mirrors what is over it because it is rendered so, never painted;
  the train alone is given back by the app, inside a wave's own outline.
- **Look at it under the screen.** Today's dial, missions and Depart, and
  the front door's 辻 and Board, stand over it: on a phone, at 1440 by
  900, and at 1280 by 600. The front door places 辻 over Fuji's peak and
  Board over the train's roof by where they are in the wide picture
  (`index.css`, `.desk-front.brd-lake`).
- Keep them light: a phone fetches one lake in its parts, one ramp and the
  disc, under 420 KB (the same test).
- The place is ours. No console's logo, button glyph or menu is copied,
  here or in the style.
