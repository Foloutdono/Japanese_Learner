# 夢の湖 — Dream lake's pictures (plan 360)

What the app's second style stands on: the lake behind Today and the
Welcome, in the parts the app moves it in, the same lake seen the other way for the public page's front
and its share cards (`landing/dream.css`, `landing/og.mjs`), the ribbons of light behind every other page, the disc of
Today's dial, 辻 and the ten digits in chrome, a duel's two trains, and
two stills of the station's own print for the picture that shows the two
styles side by side. `DESIGN.md`, "Dream lake", says how they are used.

```bash
cd frontend && python3 scripts/dream-lake/sources.py FOLDER      # once: the skies, the people, the ground
export DREAM_SOURCES=FOLDER
cd frontend && node scripts/dream-lake/build.mjs                 # all but the station's stills
cd frontend && node scripts/dream-lake/build.mjs --only=disc,mark
cd frontend && node scripts/dream-lake/build.mjs --only=living,clouds,cars  # the lake the app moves
DREAM_FRAME=lake-day-wide node scripts/dream-lake/build.mjs --only=living  # one frame of it
DREAM_HOUR=night DREAM_CAR=nose node scripts/dream-lake/build.mjs --only=cars  # one picture of the train
cd frontend && node scripts/dream-lake/build.mjs --only=station  # needs npm run dev, and DREAM_APP if not on 5173
```

It writes `public/skin/dream/<REV>/*.webp`, and needs `g++` with OpenMP,
a `python3` with numpy, scipy and Pillow (`DREAM_PYTHON` names another)
and Playwright's Chromium, which sets the type and draws the masks. The
lakes are lit by Blender's own renderer, and need its Python module
too: `pip install bpy numpy scipy pillow` in a virtual environment of
the Python it is built for (bpy 5.3 takes 3.13). On four cores they take
some four hours, most of it the parts and the nose; the rest, seconds.
`DREAM_WORK` names a folder to keep the renders in: one build at a time in
it. `DREAM_FRAME` keeps to one lake (`lake-night-wide`), `DREAM_HOUR` to one
hour, and `DREAM_SPP` lowers the samples for a rough look, whose pictures are
never committed.

## The modules

- `sources.py` fetches what the place is made of that nobody here made, all
  of it in the public domain or CC0 (`THIRD_PARTY_NOTICES.md`): photographed
  skies and concrete, MakeHuman's people, the ground's own survey. About
  900 MB, never committed.
- `sky.cpp` is the air's colour, by night and by day, and the stars: the
  camera's own frame, sharp, and the whole dome, which lights the place and
  stands in the water.
- `clouds.py` takes clouds off photographed skies and puts them on ours: what
  is cloud there is told by its colour, its light and its shade are read, and
  it is lit again by the lake's own moon or sun. A cloud drawn by noise never
  looked like one.
- `land.py` is Fuji and the hills of the other shore, from the ground's own
  survey, seen from the lake's north side, with their snow, their woods and
  the air between. The survey counts roofs and trees as ground, which stood
  the lake in a wall: the land comes down to the water over its last stretch
  instead. What mottles it is laid on the ground, in metres, never on the
  view, or it runs down a slope in streaks.
- `maglev.py` is the train and its beam as shapes: the body lofted along its
  sections, the skirt that holds the beam, the doors and the panels cut in it,
  the beam that deepens to its piers.
- `folk.py` is the people: MakeHuman's base mesh grown, dressed and seated,
  each their own age, build, clothes, hair and way of sitting, in two moments.
- `scene.py` is the place, built in metres and rendered in Blender: the tiled
  platform with its sign, its bench and its lamp, the beam over the water, the
  train and who rides in it, the mills, the far shore. Its keys say where
  things stand in a frame; `build.mjs` holds the three frames'. `turned`
  brings the train in from the left.
- `sign.html` is the sign's face, set in the style's own type.
- `art.py` does the rest: it finishes a render (exposure, bloom, the
  grain), whole or a part of it, draws the ribbons (`ground-*`), the ramp
  under the app's own moving ones (`ramp-*`) and the disc, and turns a white mask into
  chrome or gel.
- `fit.py` cuts what the app moves to the size it is seen at, last ("What a
  phone keeps", below).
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
| `sky` | the air and its stars, as far down as it is seen (`fit.py`, from the `air` and three hands of `star`) | still; its brightest stars breathe, each a `glint-night` set where `glints` says |
| `far` | Fuji, the shore, the lake out there, the mills' towers, the beam on its piers | still; the app turns the mills' rotors |
| `town0`-`2` | the far shore's windows, at night | shimmer by turns |
| `near` | the platform and what stands on it | still |
| `wave1`-`5` | the lake alone, a moment apart | melt one into the next |
| `ripple` | a mask: the faces of the ripples that look at us | the train's light in the water is seen through it |
| `cast` | a mask: how much of the train's light each place takes, at night | what its windows throw is seen through it |

`--only=cars` makes what crosses it:

- `clouds0`-`5-*`, a strip that joins its own end, of which `fit.py` keeps what
  is ever seen (`drift0`-`5-*`), in six moments of the same
  vapour (`clouds.py`'s `moment`): each grows in over the one before and thins
  out under the next, so the clouds billow and fray, and never only slide;
- `mist-*`, the breath along the far shore;
- the train, as it is seen through a window stood on its side (`scene.py`'s
  `studio`): its shell (`car-side`, the lead's `car-body`), whose panes are
  clear, with what its paint and they mirror on it, and what joins it to the
  next, which it goes out over (`art.py`'s `coach`: the next one's own front
  is carried on under it); the last car's (`car-tail`), which ends in a nose
  that looks the other way, red lamps and all, nothing seen through it; what
  is in it on two planes behind them (`car-{lead,a,b}-near0`, its people a
  moment, `-near1`, the next, and `-far`), which the app slides on the glass
  as the eye goes by; and `car-nose0` and `1`, its nose at thirty places down
  the line, melted one into the next, since no plane will do for what is
  round;
- what goes with it: `car-wet`, its light as the water draws it out,
  `car-flat`, the whole of it on one plane, for the desk's tiles to give back,
  `car-cast`, its windows' light on all it goes by (`car-throw`, half of it, is
  what is kept), and `car-glare`, its
  lamps'.

The app lays a car out a few times over, each for a stretch of the line
(`laid`, in `LAKE`), each with pictures of its own size, and melts one into the next: a compositor shrinks a
texture by picking pixels of it, so one that is seen more than about twice
smaller than it is laid out glitters as it goes. A car seen from ahead is
short for its height, and so it is laid out. What is not on its stretch is
put aside (`AWAY`), far out of the frame, and back a second before it is seen,
and each place of the nose is a box of its own over its sheet: a phone
holds what an opacity alone hides, and a sheet slid under a window comes up
half drawn.

**What a phone keeps.** A phone has room for some hundred megabytes of
textures, and drops the rest: the sky, the train and the bars flickered as the
train came (2026-12-26). A layer that is one picture and nothing else is kept at
its file's own size however near it comes, if it is laid out with no more points
than the file has and in the file's proportions; any other layer in a
perspective is drawn again as large as it is ever seen. So:

- what moves is an `img` alone on its layer (the nose, one cell of a sheet):
  no background, mask, border or radius on it, which each make it a drawing;
- it is laid out at half its size or less and drawn up by `scale`;
- its file is as big as it is seen, and no bigger. `fit.py` makes those: a car,
  its people and what is behind them at three sizes (`-s`, `-m`, `-l`; the desk
  has them whole too), the clouds and the sky as far as they are seen, and the
  light and the shade of the dial's disc, `glow-*` and `foil-shade`; and the
  phone's place, part by part (`PLACE`), the still scenery being more of what is
  held than the train is. Its `SIZES`,
  `DRIFT`, `DISCS` and `GLOWS` are `print/dreamLake.js`'s, held equal by
  `src/skin/art.test.js`.

- **what turns or glides is a box, never an `<svg>`**: Chromium does not hand its
  compositor a transform on an `<svg>` itself, and one mill turning had the main
  thread hand over the whole page at every frame, the layers of it kept twice
  meanwhile: the cars went without their sides for a second at a time. Put the
  `<svg>` in a `<span>` and move that.

Measure it with the train running, untouched: held still by its `currentTime`,
the page asked for half of what it did running. The surest gauge is to film it
under a cap (`--force-gpu-mem-available-mb`) and compare each frame with the
same place filmed without one.

`src/screens/TodayScreen.textures.phone.test.jsx` holds the whole of Today to it,
by the layers Chromium says it has made; `DreamLake.browser.test.jsx` the lake,
on a phone and at the desk.

`print/dreamTrain.js` stands those pictures up in metres, along the curve and
before the camera `scene.py` has: **the two say the same line**, so a change
to the curve, the eye, the platform's floor and how it is turned, the beam,
the car's size, its windows on the frame or the mills in `scene.py` is made
there too, and the focal length, the horizon, the lamp and the platform's edge
of a frame in `LAKE` (`print/dreamLake.js`).

**One perspective.** The platform is turned to run along the line, so its
edge, its tiles and all that stands on it close on the point the train comes
from; a sign or a bench stood square to the frame beside them reads as a cut-out.

`DreamLake.browser.test.jsx` holds the train to its beam, and
`print/dreamTrain.test.js` what is behind its glass to where the eye sees it.

The parts are finished over the sky they stand before, then taken off it
again (`art.py`, `part`), so laid back they are the picture, its bloom with
them. The train runs over the beam and the water and behind the platform: its
skirt hides the beam it holds, so what it lights is drawn under it.

**One light.** By night the moon is up on our right and a little behind us, by
day the sun: `KEY` in `scene.py`, `clouds.py`'s own, the same direction, for
Fuji, the clouds, the stone and the train alike. The lamp and the train add
their own, warm. A thing lit from another side, or by nothing, is what makes a
place look dead: after a change to either file, look at Fuji beside the clouds.

## Changing it

- **Bump `REV` in `build.mjs` whenever a picture changes**, with
  `DREAM_REV` in `src/skin/art.js` and the paths in `index.css`,
  `landing/dream.css` and `public/landing/legal.css`, and delete the old
  folder in the same commit: the service worker keeps `/skin/` for a year.
  `src/skin/art.test.js` fails where they differ, on a picture missing and
  on one nothing draws.
- Never edit a picture by hand. Change the module and rebuild.
- **The place holds together.** A thing stands on something: the sign on
  the platform, the train round its beam, the beam on its piers. The
  water mirrors what is over it because it is rendered so, never painted;
  the train alone is given back by the app, on the water's own ripples.
- **Look at it under the screen.** Today's dial, missions and Depart, and
  the front door's 辻 and Board, stand over it: on a phone, at 1440 by
  900, and at 1280 by 600. The front door places 辻 over Fuji's peak and
  Board over the train's roof by where they are in the wide picture
  (`index.css`, `.desk-front.brd-lake`).
- Keep them light: a phone fetches one lake in its parts, one ramp and the
  disc, under 880 KB (a third of it the nose, in its two halves), and the
  waves and the clouds' other moments, half as much again, once it is
  up (the same test).
- The place is ours. No console's logo, button glyph or menu is copied,
  here or in the style.
