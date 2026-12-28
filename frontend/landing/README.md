# The landing page (plan 167)

The public page for search and the stores: 辻 the crossroads (the owner's
pick A on the canvas "Tsuji — landing page", improved with the others' best
ideas). It is the site's `/` in French, `/en` in English and `/es` in Spanish
(plan 302); the files live under `public/landing/` and `vercel.json`
rewrites the three addresses to them (the old `/landing/` addresses redirect there for good).

It is a **static page**, not a screen of the app: plain HTML that search
engines read whole, a stylesheet inlined in it, and one small script
(`public/landing/landing.js`) that turns the demos on and lets the footage
in. The page works without that script.

## Files

| File | What it is |
| --- | --- |
| `config.mjs` | Everything that changes when the page goes live: the origin, the paths, the store links, the contact, the footage. |
| `strings.mjs` | Every word, in French, English and Spanish. Titles and descriptions come from `docs/seo/keywords.md`. |
| `content.mjs` | The figures, counted from the decks the app serves. |
| `tokens.mjs` | The app's tokens, copied. `src/landing.test.js` holds them equal to `index.css`. |
| `page.mjs` | The renderer: the sections, the SEO head, the JSON-LD. |
| `landing.css` | The stylesheet, phone first, inlined at build: where everything stands, for both styles. |
| `station.css` | The station's look (plan 369): the paper, the indigo bar, the serif, the metal, each rule under `:not([data-skin=dream])`. Inlined between the two. |
| `dream.css` | Dream lake over it, the page's own style (plan 360, "The two styles" below), inlined after it. |
| `fonts/cut.py` | Cuts Dream lake's rounded Japanese to the glyphs the three pages print (15 KB for 94 of them), and writes `fonts/glyphs.mjs`, the face's `unicode-range`. Run it when a page prints a new one: the test says which. |
| `build.mjs` | `npm run landing`: writes `public/landing/` (the demos' `voices.js` too), `public/sitemap.xml` (an index: `sitemap-pages.xml` for these pages, and the reference's maps, plan 365) and `public/robots.txt`. |
| `og.mjs` | `npm run landing:og`: renders the three share cards (`og-fr.jpg`, `og-en.jpg`, `og-es.jpg`). |
| `../public/landing/landing.js` | The client script. Not built; served as written. |
| `footage/` | `npm run landing:footage`: films the feature clips (plan 283, "Footage" below); `npm run landing:stills`: photographs the same screens in Dream lake. |
| `../public/landing/app/` | Those photographs, by language. Not built; retaken by the script. |

The built pages are committed, as `public/privacy.html` is: Vite copies
`public/` as it is, so the deployment needs no step of its own.
**After any change here, to a deck the page counts, or to the app's sound
palette (`src/lib/audio/recipes.js` and the trims in `settings.js`), run
`npm run landing`** and commit what it writes. `src/landing.test.js` fails
until you do.

The footer leads to the **reference** (`../reference/`, plan 365), the
pages that answer what a learner searches for; `docs/seo/plan.md` has the
site's search plan. Its renderer borrows this one's pieces (`page.mjs`'s
exports: the mark, the badges, the tokens, the head scripts).

## The two styles

The page wears **Dream lake**, by night or by day as the visitor's theme
has it, and the station for whoever's device keeps the app in the
station: the head script reads the app's own key (`jp-skin`) before the
first paint. The footer's switch, drawn by the script, is the app's own
choice made from here: it keeps it under the same key, marked to go up
to the account at the next sign-in. A visitor who has never chosen and presses
Board or signs in meets the app in Dream lake too (`index.html`,
`stores/skin.js`), where the boarding asks which one they want; a
learner past the boarding who never chose keeps the station.

- **`dream.css` holds what the style is made of**, on the app's tokens
  (`tokens.mjs`, `DREAM_*`, held equal by the test). Where a thing stands
  is `landing.css`'s, for both.
- **The two legal pages wear it too** (`public/privacy.html`,
  `public/delete-account.html`): written by hand, not built here, each
  carries the station's paper itself and takes Dream lake from
  `public/landing/legal.css`, by the same rule as the page. Its inks are
  the app's, held equal by `src/legalPages.test.js`.
- **The front** is a picture of the lake built with the app's own
  (`scripts/dream-lake`, `front-night`, `front-day`; a phone's is
  Today's). The words stand in its sky and nothing covers the train.
- **The seven lines** stand round a disc as the app's dial has them, in
  place of the station's map. Each name stands on the outside of the ring,
  the last at its foot, so none is drawn over the disc or the picture.
- **What the app shows** in the frame is a photograph of the app itself,
  in the page's language and theme (`public/landing/app/`), and over it
  the clip of the same screen, in the same language at the same hour, from
  the bucket ("Filming it in Dream lake", below). Reduced motion keeps the
  still and a play button; a clip that is missing leaves the photograph.
  `DREAM_CLIPS` in `config.mjs` says which clips are played: the
  computer's wait to be filmed again since the desk was redrawn (plan
  370), so its photographs stand alone.
- **The demos sound** in the voices of the style the page wears.
- The share cards (`og.mjs`) are its front by night, whatever the
  visitor's theme.

## On a phone

Most visitors come from a link in another app, whose own browser leaves
a short window, so under 560px (`landing.css`, "A phone"):

- **Board stands whole in the first window**, with room under it, from
  320×500 up: in Dream lake the picture is raised by what a short window
  lacks (`--lift`) and the crossroads takes what the words leave of the
  sky; in the station the way in comes before the stores, and a short
  window drops the rows of demos. The tagline, then the line over the
  title, leave the shortest.
- **The four lines are four tiles, two by two**, each its specimen, its
  name, its count and one line (`count` and `short` in `strings.mjs`). So
  the hero's figures, which say the same counts, are the wider windows'.
- **What is tried comes before what is told**: the trial's card stands
  right under "try it", the day's ticket after it.
- A stop is as tall as what it holds; the analysed sentence keeps to one
  line; the fare lists what it is valid on three by three.

## Motion

The page moves the way the app does (DESIGN.md, Motion):
- **Arrivals:** blocks arrive once as they are reached, rising 10px a
  child at a time. They are marked `data-reveal`, or `data-stagger` for a
  block whose children arrive in turn.
- **Hover:** a 1px lift, the edge in the line's colour, and only on
  what can be pressed: the four lines' plates are no doors, so they
  lift nothing. The mock exam's answers are an exception: they lift
  nothing.
  Under the pointer, or with keyboard focus, an answer's number turns
  over in the exam's ink and its edge takes a tint of it, so it reads
  "press this", not "picked". The first pick is the answer, as on the
  paper: after it, no answer reacts and a second click changes nothing.
  On the desk the feature tabs, a row each in one group, lift nothing
  either: under the pointer, or with keyboard focus, a tab shows a 1px
  edge in its line's colour and a tint in its roundel, and nothing
  more, so it never reads as a second pick; the picked tab is washed in
  gold with its rail, its roundel lit in its line's colour.
- **Scale and glow:** none, except the gate button and the stamps, which
  are the app's own exceptions.
- **The hero:** the gold road runs out of Embarquer into the hub, each
  line draws out to its station, and trains run along them.
- **Features:** each tab shows the app's own screen, drawn, with 駅
  written in its KanjiVG stroke order. The tabs turn over by themselves
  until one is picked, and hold while the pointer or the focus is on
  the tabs or the stage (not on the heading beside them). A drawn
  screen stays seven seconds. A tab with a clip stays until the clip
  has played through, the line under the tab following it, and plays
  it again while the pointer is on the tabs or the stage. A clip that
  fails leaves the tab to the seven seconds, and one that has not
  started after seven seconds turns it. On the desk the stage's label
  stands beside the phone -- the feature's roundel and name and its
  line at the head, what the clip shows at the foot, each held at two
  lines -- and every tab is the same height, so a turn moves nothing.
- **The tools:** the dictionary entry writes 駅 stroke by stroke, once,
  as the stop arrives; without script, or with reduced motion, it is
  drawn whole. In the analyser a word lifts nothing either: under the
  pointer, or with keyboard focus, its rule turns half gold, a step
  short of the pick's. Pressed, its rule turns the whole gold and it is
  washed in gold, its entry comes in under the sentence, and its grammar
  point is lit in the numbered list. The entry keeps its height, so a
  word pressed moves nothing.
- **The questions:** from the tablet up a question lifts nothing:
  under the pointer, or with keyboard focus, its row shows its gold
  rail, and nothing more, so it never reads as opened; the open one is
  washed in gold, its ring the lit stop's, and on the desk a ▶ points
  from it to its answer. On the desk the open answer stands in a card
  beside the list, and on a tablet at least 1080px tall in a card under
  it, headed by its question again (its number in the lit ring); there
  one answer is open at a time (the `<details>` share a name, and the
  script does it where a browser does not), the open question stays
  open, the rows never change height, so a question opened moves
  nothing, and the answer it leaves fades out before its own fades in.
  A phone, and a shorter tablet, keep the accordion, each answer
  opening on its own (the script takes the name off), so opening one
  never closes another above it. Without script, a card with no answer
  open is not drawn. Each answer ends on the stop that shows it, a link
  back up the line.
- **The stops:** the page is the gold line the hero's road starts, and
  each section is a stop on it. A sign opens every section, where a
  hairline once cut the page. It holds the stop's number in a ring, its
  name, the rail to the next stop, and a link on to that stop. The rail is
  laid as the sign arrives, with one train run along it. The stop being
  read is lit, as its link in the header is. The line ends at the way in,
  the terminus 終, where the rail ends at a buffer. Every other section
  lies on a band that fades in at its edges, so no border stands between
  two sections.
- **What to press:** each demo's first step wears the ring the app's
  guide puts round what a note asks you to press: gold, breathing, never
  a fill. The steps are the card, then its verdicts, the pace, a word and
  an answer (the ring goes round each answer's number, never round the
  group, and never round one answer alone). The ring moves on or goes
  once the step is answered, and it never comes back. The hero ends with
  a link down to the first stop.

Three rules keep it safe:
- **Content is hidden only while the `js` flag is set** (the head script
  sets it) and only until it arrives, so a page without script reads
  whole.
- **A watcher that never starts shows everything after a beat.**
- **Reduced motion** keeps the fades and drops every movement and loop
  (a ring stands still).
- **A ring is drawn only by the script**, which alone can take it away.

`src/landing.test.js` checks that every hook the script reaches for is
on the page.

## Sound

The demos sound as the app does, with the app's own voices:
`public/landing/voices.js` is `src/lib/audio/recipes.js` bundled by
`scripts/voices-bundle.mjs`, the same bundle the loudness meter and the
listening panel play, so what a visitor hears is byte for byte what ships.
The script plays each event's shipped voice through the app's chain (the
voice's trim, its channel, the master).

| Press | Sound |
| --- | --- |
| The trial's card turned | `card-flip`, and the kana card (ぬ) says its syllable with the kana deck's own clip |
| A verdict | `correct` (Difficult, Correct) or `wrong` (Wrong, Almost), the `fare-tick` 110ms after it, and `card-transition` as the card leaves: a rating in the app |
| The pace, a word in the analyser, a feature tab | `click-mode-selection` |
| The exam's answer | `correct` or `wrong` |
| Phone / Computer, and the sound switch turned on | `toggle` |

Four rules:
- **Only the visitor's own press makes a sound.** Nothing plays on arrival,
  on scroll or on the page's own motion: the feature tabs turning by
  themselves are silent, and no audio context exists before the first press.
- **The switch in the header is the app's mute.** It reads and writes the
  app's own key (`jp-app-muted`, `src/lib/audio/settings.js`), and the page
  plays at the app's volumes (`jp-app-volumes`): the page and the app are
  one origin, so a visitor who mutes here boards muted, and a learner who
  muted the app finds the page quiet. Sound is on by default, as in the app.
- **The switch is drawn by the script**, which alone plays anything; a page
  without it has no switch.
- **The voices are fetched when the page is idle**, and the kana clip when
  the trial is near, so the first card turned is heard. Muted, neither is
  fetched until the switch is turned on.

## Footage

The footage lives in a public Supabase Storage bucket named `landing`,
in the project the app already signs in with. To create it, run
`backend/scripts/sql/landing_media_bucket.sql` once in the SQL Editor.
Then upload each file from the dashboard (Storage → landing → Upload) under
its exact name. Nothing needs rebuilding for a clip to appear: each slot
looks for its still, and only a still that loads brings in a player.

| Slot | Files |
| --- | --- |
| Overview presentation | `presentation.mp4`, `presentation.jpg`, `presentation.fr.vtt`, `presentation.en.vtt` (and `presentation.es.vtt` once written: add `'es'` to `PRESENTATION.captions` in `config.mjs`; until then the Spanish page plays the English) |
| Aujourd'hui | `aujourdhui.mp4`, `aujourdhui.jpg` |
| Kana | `kana.mp4`, `kana.jpg` |
| Vocabulaire | `vocabulaire.mp4`, `vocabulaire.jpg` |
| Kanji | `kanji.mp4`, `kanji.jpg` |
| Grammaire | `grammaire.mp4`, `grammaire.jpg` |
| Lecture et dictée | `pratique.mp4`, `pratique.jpg` |
| Conversation | `conversation.mp4`, `conversation.jpg` |
| Analyseur | `analyseur.mp4`, `analyseur.jpg` |
| Vidéothèque | `bibliotheque.mp4`, `bibliotheque.jpg` |
| Examen blanc | `examen.mp4`, `examen.jpg` |
| Duels | `duels.mp4`, `duels.jpg` |
| Jeux | `jeux.mp4`, `jeux.jpg` |

- **Phone clips:** portrait 1080×2340, 30 fps, muted, with no status bar.
  Each clip starts and ends on the same screen so the loop is seamless.
  Keep each under 3 MB, with a still of the same name as a JPEG. A clip
  can run as long as its feature needs: its tab waits for it to end.
- **Computer clips (optional):** the same names with `-desk`
  (`kana-desk.mp4`, `kana-desk.jpg`), 1440×900, with the browser chrome
  cropped. The page's Phone / Computer switch shows them.
- **The presentation:** 16:9, 1920×1080, 60 to 90 seconds, 25 MB at most.
  Its chapters start at the seconds in `config.mjs`'s
  `PRESENTATION.chapters`, so keep each chapter starting where it says.
- **On screen:** a demo account, the French interface and the dark theme.
  Show nothing personal.

The shot list, with what to film in each slot, is the canvas's "Footage
slots" board.

### Photographing the app in Dream lake (plan 360)

`npm run landing:stills` takes each scene's `still()` on the seeded
learner (the same set-up as the filming, below), on a phone and at the
desk, by night and by day, in the page's three languages, and writes
`public/landing/app/<lang>/<id>[-desk]-<night|day>.webp`, committed.
Name a scene, `--phone` or `--desk`, `--lang=fr`, `--theme=dark` to take
some of them, and `--build` after a change to the app. **Retake them when
a screen they show changes.**

### Filming it in Dream lake

`npm run landing:footage -- --dream` films the same scenes as the page
shows them there: in each of its three languages, by night and by day, so a
clip is always the photograph under it set moving. That is 144 clips
(`<id>-dream-<lang>-<night|day>[-desk].mp4` and `.jpg`, named by
`dreamClip` in `config.mjs`); `--lang=es`, `--theme=light`, a scene,
`--phone` or `--desk` take some of them. Two or three can film at once,
each with its own copy of the database (`createdb -T tsuji_footage
tsuji_footage2`), `FOOTAGE_API_PORT` and `FOOTAGE_WEB_PORT`. The first
eight features' are in the bucket since 24 December 2026; conversation,
the video library, the duels and the games came after, and show their
photographs until theirs are up. `DREAM_CLIPS` in `config.mjs`
is what plays them, a form at a time: a clip of a screen since redrawn is
worse than its photograph, so a form is turned off until it is filmed and
uploaded again (the computer's now, `-- --dream --desk`). A scene added to
`CLIPS` needs its twelve there too.

### Filming the feature clips (plan 283)

The twenty-four feature clips are filmed by a script, so a change to a
screen they show is one command away from footage that matches it:

```bash
createdb -h localhost tsuji_footage                 # a local database of its own
export FOOTAGE_DATABASE_URL=postgresql://postgres@localhost:5432/tsuji_footage
cd backend && python -m scripts.footage_learner --seed --yes   # once: the learner
cd ../frontend && npm run landing:footage           # all of them, into landing/footage/out/
npm run landing:footage -- kana --desk              # one scene, one format
npm run landing:footage -- kana --look              # no film: screenshots, and what can be pressed
```

- **The learner** is `backend/scripts/footage_learner.py`'s: boarded at
  N5 with N4 as the goal, a month of days cleared through the app's own
  routes, part of today answered, so the gate shows 62 cards, a streak
  of 31 and level 27. It is kept as a dump and put back before every
  clip, moved on to the hour, so every clip starts from the same gate.
  The script refuses a database that is not local or holds anyone else:
  it rewrites every timestamp in it.
- **Who else is there**: a duel wants somebody to race and the video
  library videos others brought, so the same script writes five rivals
  (their runs, their Elo) and a shelf of sample videos. Nothing on it is
  anyone's: the ids are invented, the lines are ours, and
  `scenes/bibliotheque.mjs` answers their pictures with the owner's
  illustrations and the app's own views, never with YouTube's.
- **The app** is built for the footage (`vite build --mode footage`: no
  Supabase project, so no sign-in, and no service worker), served by the
  script, which starts its own API on the learner (`DEV_USER_ID`). The
  browser's clock starts at 22:30 in Tokyo on the learner's day, so the
  gate wears the same night in every clip.
- **The scenes** are `landing/footage/scenes/`, one per slot, named as
  `CLIPS` names them, each played as a learner would and ending where it
  started, so the loop is seamless: the phone shows a touch's ring at
  each tap and the desk its pointer. A scene answers as one who knows: it
  reads the answer from what the app served (a card's meaning, a paper's
  key) and draws a kana or a kanji in KanjiVG's stroke order.
- **A scene plays in every language**: it names a control by the app's own
  string (`h.t`, the locale table) or by its place, never by a French word.
- **The camera** takes Chrome's own frames and lays them on 30 fps with
  ffmpeg (`capture.mjs`); the still is the clip's first frame. A clip over
  3 MB says so.

Then upload `landing/footage/out/*.mp4` and `*.jpg` to the bucket by
their names, replacing the old ones. The bucket serves them with an
hour's cache, so a replaced clip can take that long to show. A screen
that moved can break a scene: it fails with a screenshot of where it
stopped (`out/<clip>-FAILED.png`), and `--look` shows what can be
pressed there now.

The presentation section stays hidden until `presentation.jpg` is in the
bucket. Once the video is up, **set `PRESENTATION.uploadDate`** in
`config.mjs` (e.g. `'2026-10-15'`) and run `npm run landing`. That shows the
section without waiting on the script, and describes the video to search
engines (a `VideoObject` with its chapters as key moments). Do this only
once the file is really there.

## Later: going live

- **The stores:** put the two listing URLs in `STORES`. A badge then links
  instead of saying "coming soon". Both are in: Google Play's
  (`https://play.google.com/store/apps/details?id=app.tsuji`) and the App
  Store's (`https://apps.apple.com/app/tsuji-learn-japanese/id6830429417`,
  without a storefront, so each visitor lands on their own country's). For store-ready artwork, Apple and Google
  publish their official badges.
- **Contact:** set `CONTACT` to an address and the footer prints it.
- **A custom domain:** change `SITE_ORIGIN`, then run `npm run landing` and
  `npm run landing:og` (the share card prints the domain).

## `/` and the app

The landing page took `/` from the app, which moved to **`/app`**, a route
that goes where `/` did (the first ride when it is due, else the day's
gate). Four things make that work, and each has a test:

- **The app's document is `app.html` on the web.** Vercel serves a file
  before any rewrite, so an `index.html` at the build's root would answer
  `/` itself. `appShell.js` renames it in the web build; `vercel.json`'s
  fallback and the service worker's offline fallback point at `app.html`.
  `npm run dev` and the native shell's bundle keep `index.html`.
- **The page sends on what `/` used to open.** A script in its `<head>`,
  before anything is drawn, sends a signed-in learner to `/app`. It sends
  every sign-in's return there too: Google and the e-mail links come back
  to `/` (the project's Site URL) with `?code`, `#access_token` or an
  error, and those go along. Visitors, and search engines, stay.
- **Embarquer boards at once.** Its links open `/app?board` (`BOARD_ENTRY`),
  and the app, reading the marker before it mounts
  (`src/lib/frontEntry.js`), mints the guest pass and opens the boarding
  on its first question, the name, instead of its own Welcome, which
  would ask the visitor to board a second time. Backing out of that
  question comes back to the page it was pressed on. Se connecter keeps
  `/app`: the sign-in stands on the Welcome.
- **Signed in and want to see the page?** Open `/?landing`. It holds for
  the rest of the tab.
- **The installed app opens at `/app`** (the manifest's `start_url`),
  keeping its `id` of `/`, so every existing install stays the same app.
- **`npm run dev` and `npm run preview` route as the deployment does.**
  `appShell.js`'s `siteRoutes` reads `vercel.json` itself, so the landing
  page is at `/`, `/en` and `/es` there too, the old addresses redirect, and the
  app is at `/app` and every app route. Open `/app` for the app.
