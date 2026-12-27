# DESIGN

The visual language of this app. `CONTEXT.md` defines the words, `docs/adr/`
records decisions, `plans/` holds the work — this file says what the app
**looks like** and why.

Read this before writing any CSS or building any screen.

It describes the station, the style the app wears by default, as plan 368
redrew it ("The print goes on", below, holds what it is made of). The second
style, Dream lake, keeps its rules and changes its materials: its section is
near the end.

## The idea

**The app is called 辻 — Tsuji.** A 辻 is a crossroads, which is exactly what
the gate hall is: the point the five 改札口 meet. The name is also the mark —
one glyph, five strokes, a 十 inside 辶 drawing the intersection it names — so
the icon, the masthead and the plate at the origin station (辻駅, TJ, つじ) are
one thing rather than three. It is a 国字, a character invented in Japan and
absent from Chinese dictionaries, with no on'yomi at all — a fair thing for an
app about Japanese writing to be called. `Tsuji` is its name in Latin
letters, in the places the OS and the stores print a name: the PWA `short_name`, the store listing, the bundle id
`app.tsuji`, the notification header.

**The mark is drawn, not set** (plan 158). It is 辻 in Noto Serif JP Black
with one dot on 辶 — the five strokes above, a form the font cannot set (it
draws the two-dot 辻 of JIS2004), so the mark is cut from the font's own
outlines, the 十 of 辻 and the 辶 of 込 (`frontend/scripts/build-mark.py`).
辶's sweep — the road the radical stands for — is in the pass's metal
(`--accent2`); the rest is the ground's ink. One
drawing, `components/ui/Mark.jsx`, wherever the app names itself — the icon and the splash (`frontend/brand/`), the rail's
masthead, the Welcome and the sign-in, the boot screen, a notification's
icon — set at 1em where the text glyph stood. Where 辻 is a *name* rather than
the mark (the document title, 辻駅's plate, the dictionary's entry for 辻,
which teaches its six strokes) it stays type, in the font's two-dot form.
The icon is the one place the mark leaves the app's grounds (plan 204, the
owner's pick): paper on a blue lit from the top and 紺 at the foot, its road
in the lit gold (`--gate-gold-lit`), which holds on the blue where
`--accent2` would not. On a launcher the mark fills about two thirds of the
tile, as much as a round mask's safe zone allows: `build-mark.py` sizes it
once for each platform's crop, and no generator pads it again.

The app is a Japanese railway station. Learning is a journey: sections are
**lines** (路線), screens are **stations**, choices are **platforms** (のりば),
your profile is a **commuter pass** (定期券) in its **holder** (定期入れ), and
the home screen is the
**gate hall**: the day's reviews at the **fare gate** (改札), your pass under
them, and behind the Learn and Practice gates a column of **station
plates** (駅名標): on Learn one per line, each printing the stop it opens
and how much of it you know, and on Practice one per exercise, printing your
grade and what you did there.

The pass is a physical object, so it behaves like one. It has a front and a
back — the contract it was issued under, 乗車駅 · 行先 · 種別 · 発車時刻 ·
有効期限 · 発行日 — it carries the door to its own settings, because 設定 is
the card's own preferences and not a place you travel to, and the profile
screen is the **holder** it lives in: the card, and the inserts tucked behind
it. An insert is a stamp sheet, a lattice of records, a ledger of lines, a
ranking board, and it names itself without a caption.

This is not decoration. It is the reason the app can show a dozen subjects
without a menu that looks like a menu, and the reason a colour can mean
something. Every visual decision should be answerable with "what would a
station do?"

## The print goes on (版画, plan 368)

Today stood on a woodblock print, and every other screen on a flat ground
with grey panels: one gate looked like an app somebody cared for. The owner's
pick A of the canvas "Tsuji — the station, remastered" carries the print
through: **a screen is a place, and what lies on it is paper.** Everything
below in this file holds; this is what the station is made of.

### The view (名所)

- **Every screen stands on a view**, drawn once behind it and never moving
  (`components/chrome/StationView.jsx`, mounted beside the routes): the river
  behind Learn, the platform behind Practice, the shrine's gate behind the
  profile, the lake behind the Dictionary and everything that is behind no
  gate (`skin/station.js`). In the day's season, by night in the dark theme
  and by day in the light one; Today alone follows the hour, in its own print.
- **The pictures are generated** (`scripts/station-art/`, its README): the
  reading challenge's sceneries, whole, for a phone and for the desk. The
  sky's own gradient stands there from the first frame and the picture fades
  in over it; the four gates' are fetched ahead (`lib/warm.js`).
- **A stage keeps the sky alone**, held close and washed: a card is read
  there, and a mountain behind it is one thing too many. A practice run's is
  the lake's, since the platform's own sky is its roof.
- **No words straight on the view**, but for a page's own head. The head of
  the sky is a band wiped dark (天ぼかし: indigo by day, ink by night), and a
  screen's name, its way back and a run's head are written there, in
  `--sky-ink`. Anything else that has no panel gets a **slip** (札):
  `--slip`, `--slip-shade`, at `--r-card`, hugging its line.

### Paper (紙)

- **A panel is a sheet of dyed paper**: washi by day, sumi by night. For a
  panel's `background` it is `--sheet` (its tone under its fibres) with
  `--sheet-shade` (a lit upper lip, and what it throws on the print); for
  anything that must be one flat colour (a lattice's cells, a sticky head
  over a scrolled page) it is `--surface`, the same sheet's colour.
- **A sheet inside a sheet is not paper again**: it is a well (`--well`), a
  hairline, or nothing.
- **A study card is a print**: `--print-ground` with the line's pigment wiped
  down from its head, a printed margin `--card-rim` in from the edge, a
  corner of its own (`--r-print`), and the deepest shadow in the app.

### Metal, leaf and lacquer (金 · 箔 · 漆)

- **The metal is lit from the top** and stands on its foot: `--metal` on the
  one filled action.
- **A choice made on paper is gold leaf** (`--sel-leaf`, `--sel-leaf-ink`,
  `--sel-leaf-edge`): a chip, a segment, a band's option. A row or a card
  chosen is too large for leaf and keeps the wash and the line (`--sel-*`).
- **A key is lacquer by night, thick paper by day** (`--key-cap`), on a foot
  it travels down when pressed (`--key-foot`): the ratings, the options, the
  steppers.

### A line's pattern (和柄)

Each line has a pattern beside its pigment (`config/tabs.js`, `PATTERN`):
青海波 for words, 亀甲 for kanji, 矢絣 for grammar, 麻の葉 for kana. It is
printed in white over the pigment on **one block**, the band at the head of a
plate that holds the line's seal, and nowhere else in a screen of text. The
six solo games share one pigment, so there the pattern does all the telling.

### Ink on what is painted

- **A painted ground carries a solid colour of its own** as its last layer
  (`--sheet`, `--print-ground`, `--sel-leaf`, `--door-ground`, `--bar-head`,
  `--bar-foot`): it is what stands where a picture fails, and the one colour a
  reader of the page can name.
- **An ink is measured where its line stands**, on the darkest and the lightest
  the paint is there, never on the colour under it. `src/testing/grounds.js`
  reads the gradient at the element's own height, and the contrast guard
  (`src/contrast.browser.test.jsx`) goes through it, the sky's band included.
- **A state said on the bars' dark has its own ink there** (`--panel-ok`,
  `--panel-warn`, `--panel-bad`, `--panel-medal`), since the bars are dark by
  day too and a day's inks are cut for paper. On a fill of pigment the ink is
  `--on-ink` (`--on-danger` on vermilion), and a small gold fill with a word on
  it is `--leaf-fill` with `--leaf-fill-ink`.

### What it does not change

The words, the structure, the DOM, the sizes and the spaces. A screen that
reads well in the station reads well in Dream lake, which replaces these
materials with its own (*Dream lake*); a rule written for the station names a
token both styles set, or carries a fallback Dream lake reads.

## The rule above all others

**Say less.** On screens, avoid unnecessary text and titles. Things should
speak for themselves and the layout should guide the user. Do not caption a
figure that adjacent content already explains. Do not label a button whose
action is obvious from where it sits. Do not add a heading where the content
is self-evident. A label is in the learner's language; Japanese is
content, never a caption over the word that does the work.

## Colour

### Three families, and they never mix

| Family | Tokens | Means |
|---|---|---|
| **Places** | `--line-kana`, `--line-vocab`, … (one per section) | which section you are in |
| **People** | `--pass-ink` (消炭 charcoal) | this is *yours* — pass, IC card, stub |
| **States** | `--success`, `--warning`, `--danger`, `--state-*` | correct, due, learning, mastered |

An object about the user never wears a line colour. A figure about study state
never wears a line colour. This is why `--pass-ink` exists as a separate
pigment rather than borrowing one.

### The pass has two materials, and neither is a line

Charcoal (`--pass-ink`) is the card. **Gold (`--accent2`) is its metal** — the
balance bar and the 有効期限 printed on the back.

`--accent2` and `--line-jisho` are also the same hex, in both themes. That is
not a hidden alias and it does not make gold a line pigment — the traditional
palette is small, so pigments coincide (`--accent` and `--line-kana` do too,
and `--rating-wrong` was minted precisely so a third meaning would not have to
borrow either). **The test is the object, not the hex.** A roundel on the 辞書
card wears 辞書's pigment; a bar on the pass wears the pass's metal; they
render identically and mean different things, and each reads its own token.
Never reach for the token that happens to match — reach for the one that
names what the object is.

**Since plan 173 the pass is one card in three materials**, which one being
the learner's plan (`domain/passCard.js`'s `cardTier`): Free 白, white
plastic with a band along its foot; Pro 墨, soft-touch charcoal, the
`--pass-ink` family above; Max 梨地, satin platinum with its 辻 etched and
MAX in gold foil. They are still the People family — none wears a line.
The free card's band is the one place that looked like an exception: it is
the vocab line's indigo by the owner's pick, and it reads `--pass-band`,
the card's own token at that value, so a change to the line never repaints
the card. The card is one object everywhere it is drawn
(`components/pass/`): whole on the profile and in Settings, its back the
contract; face up in the gate's reader and the level-up; a card in its
holder at the rail's foot and a strip in a run's head on the desk.

### One line, one colour

Each section owns exactly one pigment, and nothing else may use it. The
pigments walk the colour wheel so no two are confusable at roundel size, and
none doubles as a state colour. Any use of a line pigment outside its section is drift.

**The pigments are one family** (一族): one lightness per theme (.68 on sumi, .48 on washi; the dark
theme's went up from .56 in plan 368, since a print behind the panels asks more of a colour on them) and about one
strength (.10), each keeping its hue, so **the hue alone says which line**.
朱 keeps a step more strength as the app's accent and 茶 a step less, as a
tea is; 山吹 is not recut, because it is the metal (below). A new line's
pigment is minted at that lightness — `src/harmony.css.test.js` measures
all thirteen in both themes — and the native widgets' copies follow.

**The verdicts are one ramp** (状態, same round): the five state inks — 抹茶,
琥珀, 緑青, 錆 and the rating's 臙脂 — run red to green at one strength
(lightness .62 to .72), so no verdict shouts over another. The two pass
verdicts step off it: Correct (新橋) and
Easy (若葉) are the rating bar's filled keys and wear their own brighter inks,
`--rating-correct` and `--rating-perfect`, wherever a verdict's ink is
drawn (the bar, the run's meter, the desk's verdict tiles). On the
four-button bar (the owner's pick) only the best key is in colour: Easy
wears 新橋 and Correct is a plain key, and every other verdict ink follows
the bar the learner uses (`--verdict-q4` / `--verdict-q5`, switched by
`:root[data-rating-scale]`). `--teal` and `--success` keep their place on
the ramp for everything else.

### One metal, one selection

- **一金 — every primary action is the metal** (`--metal`, the gate's gold
  lit from the top, `--metal-hover` its lift). See *The primary button*.
- **一選 — what is chosen is the selection's gold**: leaf on a small thing
  (`--sel-leaf`: a chip, a segment, a console band's option, a stroke key),
  a wash and a line on a large one (`--sel-wash` under it, `--sel-line` round
  it, `--sel-ink` on it: a picked answer in the boarding, a service's row). **Where you are is not a choice**:
  `.chip--here` keeps the line's pigment, because it names a place.

The gold is the pass's metal (below); the action and the selection borrow it
because both are things the learner does, and a place never is.

### Colour is an edge, a seal, a numeral, or one printed block

The pigment appears as:

- a **stripe** — under a plate, along a board's head, down a pass's right edge
- a **rail** — 4px down the left of a row, revealed on hover
- a **seal** — the roundel (plan 368): filled with the line's pigment, deep
  enough for cream letters, ringed in cream and again in the pigment, as a
  stamp is pressed. On a sheet of rows it is still a ring.
- a **numeral or glyph** — a platform number, a rank
- a **block** — the head of a plate, a quarter of its width at most, in the
  pigment under the line's own pattern (*A line's pattern*). One to a plate:
  it is what the plate opens on, and it holds nothing but the seal.
- a **wipe** — the pigment graded into the paper from a print's head, gone
  before the first word.

It is never the ground a word is read on, and it is **never on chrome**. The
top bar carries no line colour but its stripe: it is the sky's band and two
registers of text. The frame stays quiet so the content can speak.

**The mark carries its own metal.** The road in the rail's masthead is gold on
the chrome, and it is not a line's pigment there: it is the mark's material,
the pass's `--accent2`, drawn the same on every ground (plan 158). It licenses
nothing else — any other part of the chrome stays sumi and its two inks.

**The language flags carry their countries' colours** (plan 302, the owner's
choice, for clarity). Where a learner picks a language (Réglages › Affichage,
the landing page's switch and its phone menu, the privacy policy's and the
account-deletion page's switches), a small flag stands before the
language's name or code: drawn from `components/ui/flags.js`, never an emoji
(Windows has none and prints the letters), the height of the text beside it
and ringed in `--surface-line`. It licenses no other picture of a country, and
a flag never stands for a language alone: the name or the code is always
beside it. Latin-American Spanish, the app's one Spanish, stands for no
single country and takes a globe instead (the owner's choice, kept over
Mexico's flag); Spain's Spanish, an interface
over it, takes Spain's flag (plan 303).

**One standing exception, decided deliberately**: the **console's action
pill** (`ConsoleAction`, `.console__action` — "+ Créer un deck" on the
shelf) is a filled use of a line pigment. It is not precedent for filling a card, a row, a chip, a
header or a second button; it is allowed to exist *because* the rule is
otherwise absolute. The duel's run and its result are the other
deliberate exception (plan 285): a game, drawn in fills and inks of its
own, and nowhere else (*The duel*).

### The pigment is injected once

A screen shell sets `--line-color` / `--row-color`; everything below reads
`var(--line-color)`. No component should reference `--line-kana` and friends
directly.

## Type

Two Japanese faces, assigned by **job**, never by taste:

- `--font-serif` — **names and headings**. Station names, card titles, the
  holder's name on the pass.
- `--font-jp` — **readings, units, badges, glyph chips and specimens**. Kana
  readings, 番線, 種別, the sample characters on a card.

`--font-display` (Space Grotesk) carries **all Latin** and **all figures**.

### A name's rank (標, plan 174)

- **The screen's own name is serif**, at `--fs-heading`: the bar's title
  (`.bar__title`).
- **A sheet's name is a ring and words** (plan 277, the owner's pick C5 on
  the canvas "Titres — options"): a 30px ring with the sheet's icon at 16px,
  in the pigment of the line the sheet belongs to (`Sheet`'s `line`, since a
  portal is out of reach of its screen's) or the caption's neutral ink, then
  the name in words, the display face, 700, at `--fs-lead` (`.sheet__title`),
  and under it a quiet line at `--fs-caption` where a count or the thing a
  confirm is about goes (`.sheet__sub`). Never a Japanese term set large with
  its translation small beside it (読み · LES DEUX LECTURES): the name is in
  the learner's language and stands alone. The same holds for any title
  beside its translation: a 番付 division is its name alone (Jonokuchi), the
  dictionary's readings head rings its kanji and names itself in words, and a
  kanji card's registers read « Lecture chinoise / japonaise ».
- **A place's name is serif too** (plan 368, `--font-name`): a plate, a
  platform card, a deck, a paper, a stop at `--fs-title`, and the one filled
  action, whose word is where it takes you. A row in a list, a caption, a
  figure and every line of prose stay the display face, `--fs-lead` for a
  row: the serif names, it never says.
- **One caption**: `--fs-caption-xs`, 700, uppercase, `--tr-caption`, the
  secondary ink. A caption in another weight is drift.
- **A bar's sub is not an instruction.** "Choose a level", "Pick a mode" under
  a screen's name went: the screen under it is the instruction. A sub that
  says something (a count, a score) stays.

### The scale

Nine sizes: `--fs-caption-xs` `--fs-caption` `--fs-sm` `--fs-body` `--fs-lead`
`--fs-title` `--fs-heading` `--fs-display`, plus three fluid tokens for
headings that must breathe.

**Never write a font-size literal.** `rem` only — `px` is retired from type, because
`13px` and `0.8rem` are the same size written two ways and the app used both.

One rung sits above the nine, for one object only: `--fs-specimen-glyph`
(104px, a single kana or kanji) and `--fs-specimen-word` (72px, a word or
short phrase) size the study card's Japanese specimen and nothing else. The
one other place the word rung appears is the dictionary's entry plate, for a
lone character (`.dict-plate__word--glyph`, decided 2026-09-05): it is the
same specimen, read instead of quizzed, opened from a catalogue plate whose
glyph is already 44px — a reading view cannot set it smaller than the card it
came from. A word on that plate takes `--fs-display`, a long expression
`--fs-heading`. The third, and last, is the count in Today's dial
(`.tdy-dial__count`, plan 199, the owner's pick A2 of the canvas "Tsuji —
Today at a glance"): the one figure the screen exists to say, read at a
glance from the hand, in gold as a figure. A fourth use is a design
decision, not a precedent.

**Both specimen rungs are ceilings rather than sizes**, in the two places
the type has to fit a box it did not choose.

The catalogue's tile is the first. It is a query container and its
headword divides that width by its own character count (`--len`, set by the
screen), clamped between `--fs-caption` and the word rung: a lone 駅 is the
specimen it always was, エアコンディショナー lands near 15px, and nothing
wraps.

The study card is the second, on the same instrument down to the 96cqw
(`.char-display`): the card is the query container. **Fitted,
not wrapped**: the specimen box is a fixed multiple of its own rung tall so
the card cannot resize under the learner on a flip, and a second line would
leave that height the way the word left its width. Prose on a card is a
different object and takes a different component — the meaning-first
direction hands its gloss to `MeaningDisplay`, which wraps.

**A card whose back prints more than it grades says what it asks** (plan
276, the owner's picks B2 and A3 on the canvas). A Kanji → meaning front
puts « Quel est son sens ? » under its specimen (`.prompt-ask`, the small
rung over the tracked hint), because its back prints the readings too and
a learner took them for part of the answer. The back's two register names
(« Lecture chinoise », « Lecture japonaise » since plan 277) are doors, the
label with an ⓘ at its own rung and ink, onto the sheet that says what the
two readings are, 音読み and 訓読み, in a word of the card's own kanji
(`ReadingsHelp`); the door's tap, and the sheet's scrim, never turn the
card.

These are the only off-scale font sizes in the app that are not literals to
be harmonised away — the two ends of each clamp are rungs and the middle is a
measurement of the box — and they are allowlisted in `design-scale.json` as
such. Reach for the instrument only where the type must fit a box it cannot
choose; everywhere else the nine rungs decide, and anything too long even for
the floor is cut at the edge of its box rather than shrinking further.

### Tracking runs inversely to size

Small uppercase captions are set widest (`--tr-caption`), kana readings wider
still (`--tr-reading`), hero names moderately (`--tr-name`), body-scale
Japanese barely (`--tr-term`).

Any tracked line on a left-flush or centred axis must also set `text-indent` to
the same value, cancelling the space the last letter's tracking adds.

**Unless the line is not the only ink in its box.** A chip opens with a roundel
or an icon, so the ink's left edge is not the label's — an indent moves the
label and leaves that edge where it was, and the pill still reads a half
tracking off centre. There the trailing space comes off the box instead:
`padding-inline-end: calc(<the pad> - <the tracking>)`, which centres both the
chip that shrink-wraps and the chip that is stretched and centres its content.
Where a rule zeroes its padding altogether (`.platform-sign__dests .chip`) the
same half tracking is added as a *leading* pad, which moves centred content by
half its own width.

### Figures

Every numeral: `--font-display`, `700`, `line-height: 1`, and
`font-variant-numeric: tabular-nums`. Formatting (`toLocaleString`) happens in
JSX, never in CSS.

**A figure centred in a roundel is the exception to the `line-height: 1`.** A
roundel centres the LINE BOX, not the ink, so whatever leading the line box
carries decides where the glyph lands. A roundel takes
`line-height: normal`, the font's own box, the box its ink was drawn in.

A roundel holding a **Japanese** glyph takes `line-height: 1` instead: a CJK
glyph is drawn to fill the em square, so the em box IS the ink box
(`.chip__glyph`, `.stamp-rally__stamp`). Do not read this as a licence to tune
leading by eye — those are the only two values, and which one applies is
decided by the script in the roundel, not by taste.

A figure and its label form a fixed pair — large numeral, small unit inline,
caps label beneath at `--fs-caption-xs`.

**A numeral that stands alone is proportional** (`proportional-nums`, plan
198). Space Grotesk's tabular `1` is drawn with a foot, which a column wants
(every digit one width) and a lone numeral does not: at a tile's size `10 min`
read as a glitch, and nearly every wait on the ladder has a 1 in it (10 min,
1 h, 1 j, 21 j). The ladder card's panel -- the walk's waits, the outcome rows,
the rhythm -- sets its numerals proportional; every figure that stands in a
column (the key caps, a records lattice) and every other card's panel stays
tabular.

### French punctuation does not start a line

French sets a space before `:` `;` `!` `?` and inside `« »`, and that space is
**insécable** — the mark belongs to the word in front of it and the line may
not be cut between the two. Written as a plain space it is a break opportunity.

So the French string table is welded on the way out
(`locales/frenchSpacing.js`): every such space becomes U+00A0 as the table is
exported, including inside sentences a screen assembles at call time. NBSP and space set the same width, so nothing
moves; only the break disappears. `locales.test.js` holds the whole table to
the rule, so new copy cannot bring the orphan back.

Do not hand-type NBSPs into the tables — an invisible character no reviewer
can see, in a file where the next writer will forget it. Write the plain
space and let the weld do it.

Paragraphs of copy take `text-wrap: pretty` (`.brd__q`, `.brd-lead`) so the
last line is not left a scrap either. That is the other half: welding decides
what may not be split, `pretty` decides where the sentence would rather break.

## Surfaces

### One card, everywhere

```css
background: var(--sheet);        /* --surface where it must be one flat colour */
border: 1px solid var(--surface-line);
border-radius: var(--r-panel);   /* --r-card for a control inside one */
box-shadow: var(--sheet-shade);
```

That is the app's raised object — a platform card, a deck, a stats panel, an
answer row. If a new surface differs from this, there must be a reason written
next to it.

**The chrome is the sky, the panels are paper** (plan 368). The HUD, the bars
and the desk's rail are the band a printer wipes across the head of the sky
and the ground at its foot (`--bar-head`, `--bar-foot`): indigo by day, ink by
night, their words cream in both themes (`--text-on-panel`). The panels
between them are sheets, washi or sumi, and never the chrome's colour. A
panel never takes a tint of its own to say a state; its edge, a
figure or a lamp does (the status sheet's drift, the HUD's goal and its line).

### Two panel idioms, chosen by content

- **Hairline lattice** — a grid of bare figures. `display: grid; gap: 1px` on a
  `--surface-line` background, with a 1px outer border. The hairline *is* the
  gap; there are no inner padding boxes. Use for records, headline stats, and
  the profile's ledger of lines (one column of rows since plan 143, the rows
  sharing their columns through a subgrid so every rail starts where the
  others do).
- **Surface panel** — anything with a progress bar or prose. The standard card
  above.

**A lattice's column count must divide its content**, at every breakpoint.
The seams are the background showing through the gaps, so a short last row
shows that background as a bare slab with nothing in it. Write the counts per
tier (4 → 2 → 1) rather than reaching for `repeat(auto-fit, minmax(…))`, which
looks right at the widths where the arithmetic happens to work and breaks at
the one in between. Content that
is genuinely ragged, like a collection that is partly empty, does not belong
in a lattice at all. A lattice with one cell to spare fills it with something
real rather than leaving it bare.

### Radii are assigned by weight

`--r-flat` (lattice, board rows) → `--r-plate` (the hanging plate) → `--r-card`
(controls: a segment, a field, a tile) → `--r-panel` (every panel) →
`--r-identity` (the card) → `--r-pill`. A print's corner is cut square, with
only the knife's softness (`--r-print`): the study card's, and no other's.

**一面** (plan 174): a panel — anything that holds a screen's content — is
`--r-panel`, and a control inside one is `--r-card`. `src/harmony.css.test.js` reads the
panels' list.

**線** (same round; 4px since plan 368, as thick as a printed band has to be
to hold its colour beside a picture): a line's edge is 4px wherever it is
drawn (a plate's stripe, a row's rail), and a figure on a plate is printed, never boxed — the
count due on a Learn plate lost its border. **一戻**: the way back is bare,
a word and its chevron (a bar's `‹ Learn`), or in a run's head the chevron
alone (**両端**, below), never a button's box.

### Elevation is rationed

**A sheet throws what a sheet throws** (plan 368). Paper on a picture with no
shadow under it reads as a hole cut in the print, so every material carries
its own, in its token and never written by hand: `--sheet-shade` (a panel),
`--slip-shade` (a line of text or a button on the view, shorter),
`--print-shade` (the study card, the deepest), `--key-shade` (a key, whose
shadow is its foot). Two more mean **this object hangs**: `--elev-hang` for
the station plate, `--elev-board` for a panel over the page (a sheet that
rises, the dictionary's dock, the guide's note, the offer); and
`--elev-action`, a faint gold glow, is `.btn-depart`'s alone: "this is the
thing to press". Inside a sheet nothing has a shadow: separation there comes
from `--surface-line`.

### The spot and the note

The guide (plan 100) has two objects, and neither is a fourth shadow or a
third panel idiom:

- **The spot** frames a thing that is already on the screen. It is one
  element over the anchor's rect, `box-shadow: 0 0 0 100vmax` in the scrim's
  ink — the shadow *is* the scrim, so the ration above holds: the spot hangs
  nothing and lifts nothing, it dims everything else. It wears the anchor's
  own corner (`--r-pill` for a roundel, `--r-plate` for a plate, `--r-card`
  for a card, `--r-identity` for the pass) and takes no pigment: the thing
  it frames is already in its line's colour, which is the point.
- **The note** (`.guide-callout`) is the panel ink speaking — sumi, like the
  docked rating bar and the sheets — one sentence, and on the guide two 44px
  controls. The ride's notes have no controls and
  take no pointer events, so the card under one is tapped through it. It is
  centred on the column and measured only vertically: under the spot, or
  above it when the spot is in the lower half.

The note is not a tooltip and the spot is not a highlight: both exist for
a lesson that runs once per gate, and a screen that needs one at every
visit has a layout problem, not a guide problem ("Say less").

### The entry plate, and a body that names itself

The dictionary opens an entry as **the catalogue plate at reading size**:
reading over headword over its meaning in the learner's words, the stage word
and the JLPT numeral in one corner, three ghost roundels (speak, add to a
deck, close) in the other, and 辞書's gold as the 4px stripe along its bottom
edge — the one colour on it. A kanji's readings are half of what its entry is
for: they print at the lead rung in the primary ink, not as the quietest line
on the plate.

**The meaning is printed once** (plan 089, then plan 235). 土's plate said
SOIL a rung above a line reading "Soil · earth · ground · Turkey", and 緊張's
said TENSION over "Tension · contrainte · nervosité · stress": a title the
next line repeats in full is carrying nothing. So the plate's third register
is the meaning set as a line to read — the display face at the lead rung,
never an uppercase caption — wherever the plate is the one place it can
stand: a kanji's glosses, every one of them, a grammar point's gloss, a
kana's romaji (at the title rung, the one thing a kana's plate has to say).
The body prints no gloss line of its own. **A word with senses is defined by
the body**: its plate names it and prints no caption, and the senses list
opens on the first sense at the lead rung, where the caption would have
stood, the senses after it at reading size. A word of one sense is not
numbered — a list of one is not a list.

**The ＋ is on every kind of entry, and it is the server that says so.** The
roundel writes the entry into one of the learner's decks through the analyzer's
own mine write; `app_card` on the row is what decides whether it exists
(`routes/dictionary.py`). Never the entry's type, and never its raw id — a
JMdict pool word has a raw id so its stage can be looked up, and no app card
for a deck to link to. The same field is what "review this card" boards, which
is why it is not called `mine`. A kanji's plate prints **two
readings**, the first on'yomi and the first kun'yomi, each behind its 音/訓
mark, and a `+N` door: 生 has twenty readings and a plate is not the place
for them. The door opens a **sheet of its own** over the entry — the lookup
sheet's shell, stacked above whatever opened it — listing every reading with
the words that use it (grouped backend-side by `study/kanji_words.py`).

**One register at a time, behind two gates.** The sheet prints a gate per
register under its stripe — CHINESE READING, JAPANESE READING, each with the
count of readings behind it — and the open one's readings below. A reading is a **band of sumi** carrying the register's 音/訓
mark and the reading in the raw pigment, sticking to the top of the list
while its words pass under it in the ledger's own rows; the readings no word
demonstrates close the list as one row of quiet pills, under a caption that
says what they are. A kanji with a single register gets no gates: a
segmented control with one segment is a label pretending to be a choice.

**Ground and place divide them, not a rung**, which is why the sheet is
the one shell here that scrolls its body rather than itself — a band cannot
stick under a sticky plate whose height it has no way to know.

Nothing of that list is on the entry itself. The four-word "used in these
words" ledger stays, and its four words demonstrate four different readings
where the deck has them, the kanji picked out in each row in the entry's
ink so the reading it uses is what the eye lands on. **The sheet's rows are
that same row, unchanged** — the kanji picked out in the same ink there as
here. One mark means one thing wherever the row is drawn.
**A word read as a whole keeps the mark on its kanji and not on its
reading**: 今朝 is けさ, and け is no reading of 今 (熟字訓, 当て字), so the
aligner keeps one ruby over the word. The row picks 今 out inside it, leaves
the ruby in the row's own ink, since that reading belongs to the word, and
sets 熟 beside the word in the plate's 音/訓 square. It is the one row that
shows the character without showing any of its readings, and it comes last:
such a word fills a ledger slot only once every reading has run out of
words. The plate is `position: sticky`
inside whichever shell scrolls it, so the word stays in view while its
examples pass under it; on a phone the shell is the whole screen and this is
the reading view. Under the stripe, blocks divided by hairlines and **no
section headings**: a numbered list is a definition, a sentence over its
translation is an example, strokes drawn on washi in a lattice beside their
stroke count are how the character is written, and the reader's figures are
the profile's own `.record` cells. (A grammar point's body is the one with
heads: a lesson is read, not consulted — below.)

**The record is under the stripe** (plan 235), in every layout — the phone,
the dock, a lookup, the grammar page, a run's band: one slim row of the
profile's lattice flush with the panel, its figures a rung down from the
profile's (the lead, not the heading: about the reader, not the word, they
were the largest type on the entry after the headword). It measures itself,
not the screen: four across from a desk dock's width, two by two under it
(every phone, the kana charts' column) — a label is a caption word that
cannot break, and four across a phone left INTERVALLE no room in a fallback
face. A card nobody has reviewed prints none.

**A tag is a word** (plan 235). A sense says what it means, then what it is,
then how it is used: the gloss, then its grammatical tags as plain words
between middots in the caption register, each still opening its JMdict note,
then its sentences. JMdict's priority marks (the star, ichi, spec, newsNk)
all say one thing, so they fold into one « courant », printed once, on the
first sense. **A gloss stands beside its word**: the ledger's rows share
their columns, so every gloss starts where the others do, after the longest
word, rather than flush against the chevron.

Three rulings inside that body, all from plan 089:

- **A block says one thing, once.** A word's kanji were a row of bare tiles
  between the definition and the record — a glyph in a box each, under no
  heading, which is a block that needs a heading to be legible. They are the
  ledger rows the kanji panel already uses for the words a character appears
  in, the other way round: the character, the reading it takes *in this word*,
  its own gloss, a chevron. One component, two directions. JMdict's duplicate
  senses fold the same way — two rows carrying the same glosses and differing
  only by a frequency tag are one definition, and print as one.
- **A state belongs to the figure that owns it.** "Due now" was a right-flush
  caption hanging over a lattice it was not part of, beside a cell saying the
  next review was two days ago: one state, said twice, with the arithmetic
  left to the reader. The next-review cell says it, in the due ink.
- **A due card names the one thing to do about it**, boarding that one card in
  every mode it owes (`/today/run?only=…`). Since plan 235 it is the
  schedule's own cell: « Maintenant » in the due ink over what pressing it
  does (« Réviser › »), a foot of the due ink its edge — the ghost that used
  to cross the record's foot was a fifth block saying what the fourth cell
  said. It is a door only where a caller can offer the run: over a quiz there
  is nothing to board, and an action with nowhere to go is a dead control, so
  there the cell is the figure it always was.

A kana's form lattice is the kanji's, not a slab of its own: the washi sheet,
its stroke count (counted off the diagram the app ships —
`content/kana_strokes.py`, since nothing else knows a kana's), and its
opposite-script twin as a door. A kanji's radical cell carries the radical's
own glyph and 部首名 rather than its Kangxi filing number; the number is still
where the door leads. Each block carries its name as an
`aria-label` only. The pigment arrives as `--line-color` from the shell
(`.dict-dock`, `.dict-sheet`) and is spent as the stripe, a rail on a word
row, a ring on hover, and the sense numerals — mixed 60% toward the ambient
ink, because raw 山吹 reads 2.9:1 on light paper.

**A grammar lesson reads for its shape** (plan 146, the owner's pick B
of three drawn directions), **in sections a reader finds by their heads**
(plan 235: the owner found the marks over one wall of hairline-divided
prose hard to read). The lesson prints in four places (the dictionary's
plate body, the sheet behind a card, the gate before a new card, the
grammar station on the desk) and is one component in all of them:

- **Each section opens on a head**: a glyph in the lesson's ink, the name
  in the primary ink at the body rung (an `h3` under the plate's `h2`),
  and a hairline running on to the column's edge — the label and the
  divider in one line — with a section's room between one and the next.
  A lesson is read rather than consulted, so it is the one entry body
  with heads. In order: **Construction** (the formation), **Règle**,
  **Formes** (a paradigm), **Emploi**, **Attention**, then **Exemples**
  and **À ne pas confondre**. A section with nothing in it is not drawn:
  a point whose lesson is not written yet prints its formula and its
  sentences.
- **The formation is a formula**, not a grey line on the plate: what the
  learner brings, in plain words, as a dashed blank (the field's own
  dash, an empty place to fill), a plus, and the pattern at the title
  rung in the lesson's ink with its furigana — « verbe forme en て + から
  ». A pattern that closes on a gloss in brackets (« 回 (combien de fois)
  ») keeps it as a note after it. Two constructions (« A + X ／ B + Y »)
  are two formulas, a line each. The plate is the pattern over its gloss.
- **The rule is the lead**, a rung up, because it is the sentence every
  other section explains. **The trap is a box**: a hairline ring, its
  leading edge and its head in the due ink — an edge, never a fill — so
  it reads as a warning before it is read.
- **The gold is the pattern's**: the formula's pattern, the forms the
  rule sets in bold, the rivals' patterns. The rest of the Japanese in
  the prose is set as Japanese — `lang="ja"` for the face and the glyph
  forms, never cut — in the prose's own ink: a lesson where every form
  was gold had nothing gold. A run of up to twelve characters does not
  break at all; a sentence-length run breaks at its 、 first. A formula
  keeps its placeholders (A は B です is one unit), a term that opens a
  sentence keeps the word after it, and French punctuation is welded as
  the string tables are.
- **A use is its saying over its forms**, a dot of the lesson's ink at
  its start. Nine use lines in ten are "what it is for : the forms". The
  colon goes; the forms print on their own line at the sentences' rung,
  each whole, its gloss beside it in the secondary register. **A paradigm
  (Négatif : …. Passé : ….) is the point's forms**, a section of its own
  before the uses: a table, the labels down one column and the forms
  beside them on their baseline, a hairline under each row, so « le passé
  négatif » is found by running an eye down the left. A line that reads
  neither way prints as prose, and the parser
  (`components/study/lessonText.js`) is held to losing no character of
  Japanese over the whole catalogue.
- **The translations' one switch is on the sentences' head**, at its end.
- **The sentences are numbered rows**, hairline-divided, the translation
  under each. A sentence in another register than a register-bound point
  carries its register as a ring-drawn tag (この店はしずかだ, FAMILIER,
  under the polite です／だ). Under a neutral point nothing is tagged:
  every sentence is polite or casual by nature there.
- **Furigana sit over the word.** A word's kanji share one reading,
  centred, so 学生 is not printed 学 生 -- one word's, never two
  words' side by side (the parts carry the `word` they came from), so
  毎年軽井沢 reads まいとし and かるいざわ, with a space between them.
  A reading may overhang the kana on either side by half a reading
  character only where there is kana on both sides, and a lone kana
  for one reading only: never over a kanji or another reading, so two
  readings never meet, whatever width the face sets a kana. Closing
  punctuation rides on the part before it, so no line opens on 。 or
  、 — nor does a part that only opens on one: かぞくの中で | 、だれが…
  gives its 、 to the highlight before it (plan 235).
  This is `ExampleSentence`, so it holds wherever an example sentence
  is printed.

### The practice card (見本, plan 185)

The card a sentence run's answer is read against — reading, translation,
dictation, composition, and the reading ride — is the owner's pick A of
the canvas "Tsuji — the practice cards" (`components/study/PracticeCard.jsx`),
then its variant A1 (添削, the red pen) with A2.2 and A2.3 of A2.


- **The sentence leads.** The Japanese is the largest line on the card,
  centred, with its reading over the kanji (`furigana`, served with the
  sentence since this plan), at `--fs-heading` (`--fs-title` on a phone,
  where fourteen characters must hold a line), set as phrases the line
  breaks between and never inside — a kanji with the kana after it, a
  word's kanji under one reading that leans on the kana either side
  rather than spread the word apart (`phrases`, `joinWords`) — then what
  it means. A
  prompt with nothing else on its card — a short sentence to read, a
  composition point — is set at `--fs-display` on the desk. Its romaji is
  printed under it only where the answer is not the romaji: a romaji
  answer's well is the romaji, corrected (A1.2), so a translation keeps
  the line, as does a reading or dictation answered in kana.
- **The answer stands in a well**, the field it was typed in drawn again
  (`--bg-main` through the card, as `.field`'s base well), so it needs no
  caption. Its misses are marked against the sentence's romaji, word by
  word -- or by letters where the learner typed no spaces, so one wrong
  word is marked alone and not the whole line
  (`domain/answerDiff.js`'s `diffWords`), the way a teacher marks a
  page (the owner's A1.1): a wrong word struck in the miss ink and the
  right one written small over it in the success ink, so the line keeps
  its length and never wraps for a fix; a long vowel left short wavy in
  the near ink, its spelling over it; a word left out written over a
  caret, a word added struck. A sentence the learner wrote in Japanese —
  composition's, or a translation the tutor kept most of — is corrected
  in place the same way (`correctionFixes`).
- **The match is a figure and a bar** (A2.3): the server's measure a rung
  under the answer at the well's end, in the quiet ink, and a bar along
  the well's foot as long as the share matched — a screen reader is told
  what it counts; nothing prints it. On translation the tutor's verdict
  stands at the well's end instead.
- **Each miss is found in the Japanese too** (A1.3): underlined where the
  word stands, in the miss ink (the near ink's wave for a vowel short),
  placed by the sentence's `words` (`study/romaji.sentence_words`: each
  word's text, reading and romaji, the romaji the reference is spaced
  from) — a reference word is laid on the words its letters fall on, so
  書取's hand-spelled romaji places too (`refSpans`, `missMarks`). A
  tutor's fix carries its number on the words it is about: the reference's
  on translation, found by the Japanese the fix quotes in 「」
  (`fixMarks`), and the correction's own on composition.
- **The words missed are named under the well** (A2.2): each a small entry
  with the word as the sentence writes it, its reading where a kanji needs
  one, and its meaning from the breakdown, the miss ink as its edge
  (`.pcard-misses`, `missedWords`). Nothing when every word was right; a
  vowel left short is the word heard and names nothing.
- **The grammar point is a tag** at the card's top, drawn as a station's
  nameplate (the owner's pick A of the canvas "the point chip"): the
  pattern leads at `--fs-body`, a small caption over it, the line's
  pigment as the 3px stripe along its foot, a check or a cross where the
  tutor or the detector said whether it was used, and a chevron when it
  opens the lesson. On translation the tag is a hint and stays down
  until the head's switch is on (`lib/pointHint.js`); after the answer
  it is the check. The level left the card: the head prints it, and
  the card has no foot strip (PromptCard's `page`).
- **The sentence and the well stand together** in the middle of what the
  tag leaves (`.pcard-group`), so a short sentence is not a page of air
  over its answer; the tutor's notes follow in the same group — the
  summary, the fixes numbered, each leading with the correction in
  Japanese and the reason under it (A1.4), and what was right as one
  quiet line, so two fixes outweigh three things that were fine.
- **No verdict on the card.** "Did you get it right?" and its answer went:
  the rating bar under the card is the question and the grade (ADR 0013).

### The console, one everywhere

Decks, Dictionary, Today and the Library share **one console pattern**: a
single surface panel at `--r-panel`, two rows split by a `1px --surface-line`
hairline. Row 1 holds the filter chips, with the single primary action pinned
right. Row 2 holds search, with the result count pinned right. One console
everywhere, not four — a screen that needs filtering reaches for this, not a
bespoke bar.

Row 1 is **what you are looking at**; row 2 is **how you are asking**. A
control that changes the question rather than the shelf belongs in row 2, at
its trailing edge, past the count — the dictionary's 部 index is the one that
does (`.console__toggle`): it is a second way of reading the kanji collection,
not a sixth collection, and as a chip in row 1 it read as the latter. Same
object either way: a `.chip`, saying whether it is chosen — but in row 2 a
**key beside the field** (plan 157), the field's 44px and square at
`--r-card`, as the question field's send stands beside its well, **carrying
its glyph alone**. A label in row 2 is paid for out of the field, and 部 over
a kanji dictionary is a body that names itself; the word stays in the `title`
and the `aria-label`, for the pointer and the reader the glyph does not serve.
The glyph is set bare: the key is the target, and a `.chip__glyph` roundel
inside it would draw the target twice.

Row 2's field is the search well (below, "The field, one well"): the mark,
what you type, the clear and the count are inside it; the keys that act on it
stand beside it.

**A control that applies to the whole answer is a BAND, at the head.** Rows 1
and 2 both narrow: the chips cut the shelf down, the field asks it a question.
An ordering does neither — it arranges the whole of what is left — so it is
neither a chip nor a key in the field, and the Library's Newest / Most followed
is the case the rule was written for. `.console__band` is the object: the
console's full width, options divided by its own `--surface-line` hairline
rather than set in a pill of their own, the chosen one **laid in the
selection's gold leaf** (`--sel-leaf`) — the segmented toggle's construction at console width, and the
same on state `.chip--on` wears. It sits **above row 1**, over everything it
orders.

**Width is meaning here**: a control that fills the row is about everything under it, one
that shrink-wraps is one choice among the row's others.

**And chips are drawn only for what the shelf actually holds**: "All" beside a
lone "Vocabulary" is a choice between everything and everything, so under two
kinds there is no chip row at all — and no row either, because a console whose
first row holds nothing is a hairline drawn for its own sake.

Where the two meet on a narrow screen, **the figure gives before the control
does**. Under 560px the count is not printed beside a toggle: the count is
meta and the toggle is a way through, and a field squeezed between them is
cut before anything has been typed into it. And a row 2 with nothing to type
into keeps its rail and its control rather than going and taking the way back
with it.

### The field, one well

A field is **a well**: a step through whatever it sits on to the page
beneath (`.field`, `--bg-main`, no border at rest, `--r-card`, 44px). The
question field of a practice run (問) is the one the owner pointed at, and
every other field is drawn from it (plan 157, the owner's pick A of three on
the canvas "Tsuji — input fields"). On the page itself there is nothing
beneath to show, so the well steps **up** to `--surface` (`.field--page`);
on sumi it is `.field--panel`. The well is always **one step away from its
ground** — a page well on a card is `--surface` on `--surface`, a placeholder
with no field round it,, which the two guards
(`fields.browser.test.jsx`, `fields.desktop.test.jsx`) catch.

**A search is the same well holding its mark** (`.field--search`): the
magnifier, the bare input, and at its trailing edge what the search carries —
the clear, the count. **A key that acts on the field stands beside it**, not
in it: 問's send, the console's search options and 部, a run's Check (on the
desk, the entry and Check are one row). Focus is the gold ring on the well,
flush, and nothing else: never a hairline box, never a line's pigment round a
field — a line's colour is a place.

### The primary button

One screen, one filled action — `.btn-primary` (and `.btn-depart`, the
departure's plain form) — and since plan 174 (一金) it is **the metal, in
every section**. Everything beside it is a ghost: transparent, a
`--surface-line` border, `--text-primary`.

```css
background: var(--metal);            /* the gate's golds, a light along its head */
background-color: var(--gate-gold);  /* what the contrast guard reads */
color: var(--text-on-fill);          /* 6.9:1 */
/* :hover is --metal-hover, the lift — lighter, not a brightness filter */
```

It is the gate's own gold (*The gate button*), without the gate's reader, halo or wake: those
stay the boarding's and Today's. No pigment has to carry a button's ink any
more, and none is a button's fill (the console's action pill is the one kept
exception; see *Colour is an edge*). **Disabled, the metal goes unlit**
rather than faded: the panel's ground, its hairline and the secondary ink at
full opacity, because gold at 0.45 composites to a muddy bronze that reads
as a fourth colour. The ghost and the danger button keep the 0.45.

**The danger button keeps a pigment fill**, inked `--text-on-panel`. Any
pigment fill is measured before it ships: 4.5:1 is the floor, and Guard 4
(`src/contrast.browser.test.jsx`, ratcheted against `src/design-contrast.json`)
measures the pairs it has been told about, in both themes, through their real
ancestors. It does not replace measuring a new pair yourself.

Two rules the guard exists to keep, both learned by measurement:

- **The ambient inks flip; the sumi inks do not.** `--text-primary` and
  `--text-secondary` are paper inks in light theme, so putting either on a
  sumi ground works in dark and fails in light — the Today strip did exactly
  that and read at 2.80:1. Anything sitting on `--bg-panel`, or on a tint
  mixed into it, takes `--text-on-panel(-soft)`. Where one element has both
  grounds, name the pair once on the block and let the children read it (see
  `--ns-ink` / `--ns-ink-soft` on `.next-service`). Guard 5 (`npm run
  lint:ink`) enforces this one across the whole sheet, without needing a
  fixture — it is the rule that dark theme cannot show you is broken.
- **A mix toward `transparent` costs contrast in *both* themes.** It
  composites toward the ground, not toward the ink, so it is not a way to
  make a dim register — it is a way to fail dark mode too. Reach for a
  dimmer token, not a lower alpha.

### The gate button

The boarding's one action — **Board** on the Welcome, **Continue** on every
question and at the end of a first ride (`Continue` in
`components/boarding/BoardFrame.jsx`), and the sign-in's own action in
Board's place (plan 168, phone and desk alike) — and Today's **Depart** on the fare
gate (`components/station/GateCard.jsx`, owner-directed after plan 164) — and,
on the desk, a deck's **Study** (`screens/DeckDetailScreen.jsx`'s gate, plan
179) — are drawn by one component, `components/ui/GateButton.jsx` (`.btn-depart--gate`),
as a ticket gate you tap your pass on (改札, plan 164: the owner's pick D of four
directions drawn for "more vibrant, the user must notice it and want to
press it"; redrawn in plan 225 as the painted Practice gate drew its own,
the owner's word being that every gate should be that one, its mark a card
scanner — the pass's contactless arcs it carried read as a speaker's):

- **A gold pill**, ringed since plan 368 in the metal's own thin line, 66px on the 844px phone (56px under 800px of frame, 52px
  under 740px, 66px always on the desk), its fill lit from above — a ramp
  of 山吹 from the crest along its top edge (`--gate-gold-crest` →
  `--gate-gold-lit` → `--gate-gold`), a light line at the top and a shade
  at the foot inside it — that holds the same value in both themes, inked
  `--text-on-fill`, and a drop under it, its own shadow.
- **A sumi reader** at its left end (48px, 8px in, where the boarding's
  gold road comes down into it; 40px in the 52px pill), holding the card
  scanner's mark (a card in a scanner's frame, `ScanMark`) in
  `--gate-lamp`; a hairline of the deep gold stands a rung right of it,
  between it and the word. Pressing lights the reader (`--text-on-panel`),
  the gate's ピッ. The word stands on the pill's centre line; on the desk
  the printed Enter takes the right end.
- **It stands still**, as the painted Practice gate's did: plan 164's breathing halo
  and the ripples off the reader went with the redraw.
- **Not yet is its outline**, not a faded fill: `--surface`, a
  `--surface-line` ring, the word, the reader's mark and its hairline in
  `--text-secondary` and the line's grey, nothing moving.
- **A pick wakes it**: the fill fades in over the outline and the pill
  overshoots once (0.97 → 1.035 → 1). Only on that change — a gate that
  arrives ready does not pop.
- **An idle nudge**: ready and not pressed for four seconds, the reader
  steps toward the way on twice, then rests.
- **A list that scrolls under it fades** into the foot (the body's last
  `--sp-7`, driven by the body's own scroll, so nothing when it does not
  scroll).
- **One gate, in one place** (plan 168, the owner's word on the built
  boarding: the buttons are the feature that matters most). In the
  boarding the gate is the foot's last row, so from Board to the card it
  stands at the same height and width on every screen; a quiet way — the
  level's test, the test's own two, Later, the offer — stands a rung
  over it, never under (on the desk, where a laptop's short window has
  no rung to spare, on the floor's own row before the way back, plan
  247), and is drawn as a quiet way (`.brd__link`), never as a second
  button. Its word is short enough to hold one line beside
  the reader at the gate's own size: a screen whose word will not fit
  gets a shorter word ("Activer le rappel", not a smaller one). Held by
  `src/boarding.phone.test.jsx`.

It stands outside three rulings on purpose, and nowhere else: the motion
rule's "no scale" (the wake), `--elev-action`'s single shadow (the drop is
its own), and the family's one disabled treatment (opacity 0.45). None of the three is precedent: every other `.btn-depart`
is the primary button above. On Today the gate is closed (its outline) when
nothing is chosen or the balance cannot pay, and wakes when a line or a mode
is switched back on; on a day with nothing due it stays shut and says when
it opens (« Ouvre à 14:30 »). On the desk it stands at the foot of the
dial's panel, at most 440px. On a phone it never leaves the screen
(owner-directed): the foot — the row that says what the run is, and the gate
— docks on the tab bar on the page's own ground (held by
`src/todayFit.phone.test.jsx`), and in the services sheet a second gate docks
at the sheet's foot.

**The duels' key stands beside Today's gate** (対戦, plan 287, the owner's
pick D1 of the canvas "Tsuji — le duel sur Today", for duels found too
quiet). It is the one thing the gate's row holds, and only on Today's open
gate, phone and desk alike (`components/pvp/DuelKey.jsx`):

- **The gate's reader drawn whole**: a sumi disc lit from the top left, ⇄
  in the reader's lamp, a rim of the gate's gold lit from the top, the
  gate's drop under it. Pressed, it lights as the reader does.
- **A square at the gate's 66px**, a rung (`--sp-3`) from the pill, which
  gives it the room; on the desk the pair keeps the gate's 440px.
- **No word**: its name is its accessible one, as a tab bar gate's. What
  waits on the learner is the tab bar's chip on its shoulder, in the
  invitation's gold.
- **It opens the duels' hall**, where the two platforms and every duel
  waiting are.

It is no second gate and no precedent: never a gold fill, never a word,
nowhere but beside Today's gate. A day done has no key, its gate shut: the
duels are the board's row instead (`components/pvp/DuelRow.jsx`, the pick
E), the challenge received or the learner's Elo, after the reviews held
back and before tomorrow -- one way to the duels at a time. A learner who
met Today before the key stood there is told of it once, over Today
(`DuelsNewsSheet`, the profile's `duelsNews`); a learner new to Today meets
it as a stop of the gate's guide.

**The day's new cards are a hand of cards at Today's free corner** (手札,
plan 362, the owner's pick of the canvas "Tsuji — the day's new cards, a
choice", lit). A learner may ride a day on its reviews alone, and says so
on the gate (`components/station/NewCards.jsx`), at the top left of the
print, across the dial from its title slip:

- **Lit, the day has them**: three cards fanned on the slip's washi and
  sumi, the front one rimmed in the gate's gold with their number and one
  word. The day starts so, every day.
- **Out, one empty place**: the hand folds to a dashed card, the print
  seen through it, the figure a rung smaller and signed (« +10 »): what a
  tap would add. Nothing else on the gate says it; the dial's count, its
  ring and the minutes are the day as it now is.
- **It takes no row** (the owner's word on the first drawings: too much
  place): it stands on the print and moves nothing. Its box is 66×76,
  clear of the count and the slip at 320px too.
- **The services open on the same choice in words** (« Avec nouvelles 58 |
  Révisions seules 48 »), each side with what it rides, and **a day done
  without them** opens its board on the way to them (« Nouvelles · 10
  cartes · Apprendre › »), over the reviews held back. The corner is bare
  then: one way to them at a time.

No corner on a day with nothing to choose: a plan that pauses the new cards
says so in its own row, and a first day is new cards alone. It is no
precedent for a control on the print, which holds this and its title slip.
Dream lake draws it in the tag's white plastic, rimmed in the lake's lime.

**Today is read at a glance** (一目, plan 199, the owner's pick A2 of the
canvas "Tsuji — Today at a glance"). The order is the learner's: how many
cards and how long, then what they are, then the way in. The run is a
**dial** — a ring of the lines, one arc each in its pigment (an edge, never a
fill), round the count, what it is, the minutes at the learner's pace and
the hour they end; a shorter run lights its share of each arc and dims the
rest. While the balance cannot pay for all of it, a thinner ring inside says
what boards (solid, the ambient ink) and what waits (dashed), and the legend
under the dial says the same in words; otherwise the legend is each line's
share. Then one row says what the run is (« Principales · tout · 5 services
· Ajuster › ») and opens the **services sheet**: the two choices with no
title over either (each option says what it is, its figure, and for a
length the minutes it takes), the lines with their modes behind a chevron,
and the day in figures — the streak, the new cards, the basics, the next
block of the agenda — as a hairline lattice that never leaves a cell bare.
Nothing else stands on the phone's screen: the strip, the pace and the
basics line it carried before are the sheet's figures and the HUD's goal.
**A line's switch is lit while any of it rides**: a tap takes the line out
of the day; unlit, a tap puts back what the choice of cards would board
(its main flashcard under Principales, every mode under every mode). The
main flashcards are the default, and they are the day: once they are done
the gate closes on it, and the other modes left are a bonus, one row of the
board (plan 357). **A day with nothing due** closes the
dial round the day's 駅スタンプ (the seal the cleared day's ceremony
presses), its ring the day's reviews by line, with the week's stamps under
it and tomorrow as a row of a departure board over the shut gate.
**A gate whose reviews piled up says so in a notice on the gate, never
a sheet over it** (運転再開, plan 217; plan 254, the owner's word: a
notification inside the screen, gone for the day once closed). It is one
quiet row over the run's own, as the level that does not fit is (plan
224): a ring in the due ink, the cards that wait, « Étaler › », and past
a hairline the ✕ that hides it until the next day on that device. It is
made of what the run's row is made of, in either style (glass in Dream
lake, its ring a lit bead), and its hairline is straight. The
row opens the comeback sheet: Today's sheet holding a line of welcome,
how many cards wait and three paces as Settings' service cards (`.svc`),
a spread's days as the services sheet's seg. Neither stands with the
rest-day notice. A day whose share is spent with reviews held back
keeps its shut gate, and the way on to them is the board's first row
over tomorrow's (« En attente · 144 cartes · Réviser › », plan 238,
the owner's pick A of the canvas "Tsuji — Réviser plus"): the whole row
is the way on, as the door is on a gate that opens, on the board's
glass, so it reads on every print, and never a second button. A quiet
word set on the print takes the page's ink, which the light theme's
night loses.

### The widget and the reminder (発車案内, plans 156, 293)

What the app says while it is shut is drawn as the owner picked it on
the canvas "Tsuji — widgets & notifications" (plan 293): C on the home
screen, A on the lock screen, reminder 2, its Depart the gate.

- **The home-screen widget is a small board on sumi**, in both themes:
  the mark and the learner's hour at its head (the title when there is
  no hour), the count over its minutes and new cards, a word they know
  past a hairline, the lines' stripe, and **Depart drawn as the gate
  button** — the gold pill lit from above, the sumi reader at its left
  end with the scanner's mark, the hairline. **The board counts the main
  cards alone** (plan 341, the owner's ask): the lanes the gate's 主
  filter boards, for now, for each day ahead and for the stripe, so the
  figure is the run Depart makes. Depart opens the run of those lanes
  (the gate's own choice, kept in `lib/gateMain.js`: where the learner
  has left 主 for every mode, the whole day, as the board counts it); a
  tap anywhere else opens the gate, which boards the main cards by
  default too. Where the size has no room, the word goes first (the
  2×2, the small), then Depart; the count never does. **The stripe and
  the ring are a share a line**, in the lines' order, as Today's dial is
  an arc a line (`lineShares` in `domain/lanes.js`): never a bar a lane,
  which cut the stripe into a dozen pieces of the same few pigments.
- **On Android the board is settled and glass** (plan 318, the owner's
  A in the colour 5 of the canvas "Tsuji — the home-screen widget,
  again"). The head stands at the top and Depart at the foot, and the
  room a tall launcher gives goes to the middle, where the count and
  the word are centred: never an empty band over the gate. The stripe
  sits under the count it splits, and **no line's bar is shorter than
  two and a half times the stripe's height**, so a line of four cards
  among three hundred is a short bar, never a dot. The word's hairline
  is as tall as the middle, and its meaning is in the soft ink, under
  the word rather than as loud as it. The ground is **sumi seen
  through** (62%, ringed in the paper ink at 10%): a home-screen
  widget cannot blur what is behind it, so it is glass, not frost,
  and its soft ink is a step lighter than the panel's (`#cdc0a6`) to
  hold over a bright wallpaper. The board is drawn at three heights:
  as drawn from 190dp, set tighter where it only just holds Depart,
  and without Depart below that (`TrainWidget.fit`). **The iPhone's
  board is the same layout on sumi**: iOS does not let a home-screen
  widget be seen through to the wallpaper, so it keeps the opaque
  ground and the panel's soft ink, and its small, one tap, has no
  Depart (`TsujiWidget.swift`'s `Board`, `Figures`, `Stripe`).
- **The lock screen is A's**: the count in a ring cut into the lines'
  shares, the word alone in the rectangle, the hour and the count on
  the inline line — in the lock screen's one ink.
- **The reminder is the system's**, so what it can carry is chosen, not
  drawn: the mark in one ink as its icon (`ic_stat_tsuji`), tinted the
  gate's gold; a title that leads with the hour, as a board's row does
  (« 19:00 · 42 cartes »); the minutes kept when Android expands it to
  the lines; no more lines than iOS shows uncut (three); and the day's
  train carries Depart, which opens the run. The comeback carries none:
  its door is the gate's paces.
- **The native copies follow the tokens.** A widget cannot read
  `index.css`, so its inks are the dark theme's copied by value
  (`Ink` in `TsujiWidget.swift`, the `widget_*` drawables and layouts,
  `TrainWidget.lineColor`): a change to a pigment, the panel's inks or
  the gate's gold is a change there too.

### The tour (発見, plan 187)

A grammar point the learner has never met is **asked before it is
drilled**, where the run used to print its lesson: three of its own
examples with the point lit, a guess at what it does, the rule as
confirmation, then the terminus (`components/study/GrammarTour.jsx`,
chosen by `GrammarGate`). It is the boarding's frame inside a run's
stage, not a new idiom:

- **A track of stops at the head** (plan 264, the owner's pick C of the
  canvas "Tour track"): a segment a stop, in the line's pigment, under
  the stop's name (the caption register, in the line's ink) and where it
  stands of how many (« 2 / 3 »). The stops passed are full; the one in
  hand is the pigment sunk into the ground and fills with what is done
  of it (a glyph's strokes traced, a quiz's questions checked); the ones
  ahead are the hairline. **The track names the stop, so the card never
  does**: its caption says only what is left inside it (« Trait 1 sur
  3 »). The boarding's own track is the pass's gold, because the
  boarding is the learner's.
- **One card a stop** (一枚, plan 206, the owner's pick B of the canvas
  "Tsuji — the tour, fuller"). The stops used to hang from the head in
  boxes of one weight over an empty middle; each stop is now one card,
  the run's own surface, taking the room between the track and the gate
  as the study card does on a phone. Its **head** asks (the question in
  the display face bold at `--fs-lead`, its pattern in the line's ink as
  Japanese, a twist's notion or a question's kind over it); its
  **middle**, the one part that grows, holds what is asked about,
  centred: the sentence at the practice card's size (`--fs-title` on a
  phone, `--fs-heading` on the desk), its voice in the card's corner;
  its **foot** is what the tour says back, over a hairline, never a box
  of its own. **Found turns the card to the point**: what happened at
  its head, the point at `--fs-display` over its shape (or its chain)
  and the rule in its middle, its first example at its foot. The
  results are one card too: the dial over the point, every question at
  its foot. The choices stand **under** the card, never on it.
- **The gate button at the foot** (`GateButton`), docked over the run's
  floor through `--dock-bottom`, the outline until a guess is picked. At
  the results the point's sheet is a row of its own over it (plan 194),
  which opens the lesson's sheet.
- **A guess is a tile**: picked, it wears the selection's gold; a wrong
  one is answered at once by the lesson's own line for that rival, at
  the card's foot behind the state's ring (`--rating-wrong`), never a
  fill; the right one is ringed in `--success`. A hint after one miss,
  the rule given after two (its head in the selection's ink, because it
  is given, not found). Where every choice is short -- a form, a word --
  the tiles stand **in a row** (four as two by two), as the exam's do.
- **Where the tour is written** (plan 187c), its stops join before the
  results, in the owner's order (plan 194): **the scene** (the point in
  context), then **« C'est pas tout ! »**, a stop per usage (plan 189: a
  second use, a sense, a form, a trap -- the trap tagged as one), each
  the sentence with its translation, the question, two readings (the
  right one and the confusion its author set beside it), checked once,
  the why said under them; then **the quiz**, up to eight questions
  each with its trap (the gap, the false friend), one at a time,
  « Question 3 sur 8 » over each -- **every one on a sentence the tour
  has not shown** (plan 195: not a look, a twist or a line of the scene,
  and none twice), so a point with too little new to ask has a shorter
  quiz, or none; then **the results**: the point beside the score drawn
  as a dial (one arc a question, the success ink for a right one and the
  miss's for a wrong, the figure inside it), every question again as a
  row -- the mark, its sentence with the right form in it, the kind at
  the end, and under a miss what was taken, struck -- the point's sheet
  as a row that opens it, and « Commencer : Choisir 1 » on the gate. No
  « Résultats » heading: the dial says it.
  The tutorial is due **once per point**, whatever platform first meets
  it.
  The scene opens on its place as a **station plate**: the name over its
  caption on the 駅名標's white in either theme (as the HUD's arrival
  plate had it before plan 199's ring), the line's edge under it at 4px. The lines follow as rows,
  each with who says it. The learner's own lines are named in the
  selection's gold, because they are what the learner will say. Then
  the note, and « À toi de jouer » on the gate. The ask is the cue, the task
  and three Japanese lines.
- **Every sentence has its voice beside it**: a 44px ring at the row's
  end in the line's ink. It plays from the server, never the device,
  because a scene is two voices: the other person is the dialogue's A,
  the learner B (`study/grammar_audio.py`). A quiet « Écouter la scène »
  plays the lines in turn and stops when a single line is tapped.

The lesson itself is not thrown away: it is the plate a learner comes
back to, behind the card's magnifier and in the dictionary. Over its body
the plate says how the point was first met (« Découvert le 5 oct. · 2
essais ») and keeps the tour a tap away in two plain secondary buttons,
« Refaire le tutoriel » and, where there is a scene, « Rejouer la scène »:
the tour runs again in the lesson's place, its terminus « Retour à la
leçon », and records nothing (plan 187e).

### First sight (初見, plan 216)

A kana or a kanji the learner has never met is **shown before it is
drilled**, in the card's place, as a grammar point is asked: the tour's
frame (`components/study/GlyphTour.jsx`, chosen by `GlyphGate` in
Today's run and the kana and kanji runs), its track, one card a stop and
the gate at the foot. Three stops, in the order a glyph is learned, each
drawn only where there is something to show:

- **Read.** The glyph as the study card's specimen (`CharDisplay`'s glyph
  rung: the object the card will ask, not a fourth use of the rung). A
  kana's romaji under it at `--fs-display` in the line's ink, its sound
  played as it opens and in the card's corner, its twin in the other
  script at the foot (« ア en katakana »). A kanji's meaning under it,
  every gloss, and its readings at the foot as the card's reveal prints
  them (`Readings`, on'yomi and kun'yomi apart).
- **Write.** The strokes traced in turn on **the writing board's slab**
  (the sumi square, sumi in both themes, the practice sheet's 田 over it)
  with the brush's ink, at a brush's weight. The stroke asked is **a
  hollow the hand fills** (plan 263, the owner's pick A1 + A2): its
  outline in the line's pigment lit toward the ink, drawn in from its
  start as it is asked, so its way is seen before it is traced; **a full
  dot with the stroke's number where it starts, a ring where it ends**,
  filled once the ink reaches it; and three chevrons inside it, ahead of
  the ink, walking its way while the hand waits (still, under reduced
  motion). **What the cues are cut out of is the board's own ground**
  (`--gt-ground`): the inside of the hollow, the number in its dot, the
  rim that lifts the dot off a stroke. A style that lights the board says
  so there, and deepens a line handed down from a dark page
  (`--gt-now`), or the stroke to draw looks drawn already
  (`TraceBoard.phone.test.jsx`, the four looks). The strokes ahead are faint, the ones traced stand in the
  ink, over the hollow where two cross. **The ink is the stroke's own**,
  carried along it as far as the finger has come and only forward
  (`domain/trace.js`, in KanjiVG's units, a fingertip of slack): a
  wavering line leaves the stroke's shape, a finger off the stroke
  carries nothing until it comes back to where the ink stopped, and the
  ring reached makes the stroke whole without the finger lifting. A
  stroke begun away from the dot calls the dot. Lifted short, the ink
  drains back along the stroke and the finger's own line shows a moment
  in the miss's ink; **a miss is never put in words**, which would only
  say again what the board shows. After three misses on one stroke the
  board draws it and says so in the selection's ink (given, not found).
  « Montre-moi » is the quiet way over the gate and draws the rest in
  order. **The card draws no head over the board**: the track names the
  stop, the stroke asked is numbered on its dot and its way drawn, so
  the instruction (« Trace chaque trait, du point jusqu'au rond. ») and
  how far (trait 5 sur 11) are said to a screen reader alone. As a
  writing run's board is, **the board is the square the card leaves**:
  the middle takes the card's free height and the board the smaller of
  its sides, so what the tour says never lands under the gate (never
  under 200px, where the screen scrolls instead). The gate is its
  outline until the glyph is whole.
- **Use.** Up to three simple words, as the dictionary's ledger has
  them: the word at `--fs-heading` with the glyph picked out in the
  line's ink (a kana's word printed as it is read, a kanji's with its
  furigana), its first gloss at the row's end and its voice beside it.
  A kanji's words are one a reading at or under its own level before
  any reading's second (日 at N5: 日曜日, 火曜日, 五日). The gate is
  « Commencer ».

The line is the run's own: the stage sets it per card, so a kana is 朱
and a kanji 藤 even in Today's queue, and the tour takes it back from
the grammar line `.tour` names. Once per character, whatever platform
first meets it; a combination (きゃ, えい) has none, being two
characters already met. On the desk the tour stands in the run's middle
with its track, the card panel stepping aside until the card is boarded.

### The ladder (梯子, plans 187e, 194)

After the tour, a grammar card walks a fixed line (`srs/ladder.py`):
**Choisir** three times (now, 10 min, 1 h), **Construire** four times (1,
2, 4, 8 days), then **mastered** at 21 days, where the flashcard and
Construire take turns. A miss keeps the step and asks it again with
another sentence; a miss once mastered is a short relapse, one Choisir
and one Construire. Drawn as the owner picked it on the canvas "Tsuji —
grammar rework", trimmed by the owner's looks at it built (no band, no
plate, no coloured rule, no switch, the entry under the card), and
finished as option C of "Grammar Card Options", the three directions
built and shot in the run screen (https://claude.ai/artifact/UvcN4n5xuFrN1JzEDY24k5):

- **The card** (`components/study/GrammarPlate.jsx`) asks the sentence:
  its hole, **its translation right under it**. The answer **turns it
  once** (`playFlip`, the flashcard's turn) to the answer, as the owner
  picked it (plan 310, option C of the canvas "Tsuji — Construire's
  answer, readable", https://claude.ai/artifact/FgbvxQHbsQDEhDqtFhgfQA):
  what happened (« Juste. », « Presque. », « X, le piège ») and, on the
  same line where Construire missed, **what was typed** after a cross,
  each wrong kana struck in the miss's ink and the rest in the quiet ink
  (`.gl-typed`); then **the sentence as the front set it**, its size, its
  ink and its translation's, **the right form in its hole** in the
  success ink, whatever was typed, so the card reads as the sentence is
  to be learnt; then, **under a hairline**, the point a step under the
  flashcard's answer size (its structure at `--fs-sm`), and under it,
  for a rival taken, the lesson's own line on that rival. On the desk
  the sentence holds the size it was drawn at (`--fs-sentence-fluid`,
  24px), since the card's column is a phone's width. Nothing is left on
  the other side, so the card does not turn back: no tap, no key, no
  switch. The correction is never written over the struck kana: at a
  caption's size, seven kana over two ran into the line's readings and
  were the smallest text on the card.
- **The hole** is the card sunk a step with a dashed rule in the line's
  pigment at its foot, as wide as the kana it holds; answered, the well
  holds the right form in bold and the rule goes. Where the answer was
  partly right, the kana it lacked or got wrong are underlined in it
  (`.gl-fixed`: あり typed for ではありません reads ではありません, では
  and ません underlined); a hole missed whole reads plain. It is held to
  the word before it (its kana and the kanji they end), so a line breaks
  between words, never inside one.
- **The point's roundel** (`PointLine`, `.gl-ring`) stands in **the
  card's top-right corner, in the stage word's place**: a ladder card
  prints neither « En cours » / « Maîtrisé » nor the foot's band
  (`CardTransition`'s `ladder`), because the roundel says both. It is
  the line's ring cut into the steps of the group in hand (Choisir's
  three, Construire's four, one in a relapse), the passed ones in the
  line's pigment, the one asked in ink (in the miss's ink once missed),
  the step's number inside; beside it the group in plain words over
  « 2 / 3 », or « à refaire » in the miss's ink. Mastered, the ring is
  whole round a star. The labels are **never Japanese** (the owner: the
  titles' bilingual rule is dropped). It steps aside while a press
  plays, whose caption lands in the same corner. The whole walk is the
  desk's (`LadderMap`, below).
- **Choisir** offers the forms as **the mock exam's answer tiles**
  (`GrammarTiles`, the `.exam-tile` drawing): a numbered bubble and the
  form as written in a sentence (no 〜), two by two, in the sumi dock
  under the thumb on a phone; digits pick. Answered, the right tile is
  ringed in the success ink and a wrong pick in the miss's, and on a
  phone the dock gives way to the rating bar.
- **Construire** gives the translation in bold under the sentence, and
  **its entry stands under the card as the practice runs' does**
  (`BuildEntry`, a `form.stage__foot`: the page's field, two for a point
  written in two pieces, and the filled Check), docked over the thumb on
  a phone (two fields side by side, Check under them; the level HUD steps
  out while the keyboard is up) and one row on the desk. What is typed (kana or rōmaji) shows
  in the hole as it is typed: the run holds the answer (`useBuild`) and
  hands it to both. The rating bar comes up in the entry's place.
- **Write** (書く) is a platform of its own: the situation at
  `--fs-lead`, the point in the line's ink, the words to use as small
  framed chips with their readings, and the field beside its Check.

Every exercise ends on the run's own rating bar. The exercise says what
happened, never the grade (ADR 0013). On the desk the card takes the
stage's width, its sentence a step up, the tiles or the entry under it,
and the card panel at the left shows **the walk upright**
(`LadderMap`, redrawn in plan 198, the owner's pick B of the canvas
"Tsuji — the card panel"): every stop on one rail, **filled in the line's
pigment as far as it is ridden**, a check on each stop done, the one in hand
ringed in ink on a wash, each stop ahead with the wait before it. A stop
done and the stop in hand **say nothing** (« fait » and « maintenant » went:
the check and the ring say them, and a screen reader still hears them), and
mastered the star is the mastered state's gold. The stops are
named by their own step (« Choisir 2 »); **no group heading** stands over
them, since each already says its group (plan 195). The run never stands
on a scroll bar: on a wrong pick's note, and on any answer under 800px of
window height (the short desk), the answer sheet gives way once the answer
is in -- the card already says which form was right and which was taken --
as it does on a phone.

**The panel says outcomes, not verdicts** (plan 198). On the line a verdict
is one of a few things: a miss keeps the step and asks it again, a pass
climbs one, a miss once mastered is the relapse. The tiles read « 10 min »
four times at Choisir 1 (both outcomes wait ten minutes), one fact four
times, and outweighed the walk they were about; so the ladder card has **no
tiles**. The stop in hand opens into **a row per outcome**
(`domain/ladderLine`'s `outcomesOf`): the verdicts that lead there as their
keys (the digit's cap, the verdict's dot and word), a glyph for where it
sends the point (↻ asked again, ↓ down the line, ↑ back up it to the
relapse, which a word names beside its wait), and the wait as the figure the
tiles had. Two verdicts that do the same and wait the same are one row --
Raté and Presque, Correct and Facile, as the learner's own scale (four,
six or two) has them, and a mastered point's passes split where their weeks
differ -- the pass in the pass key's ink, the miss in the miss's. Where the
words do not fit beside their keys they stand bare, measured
(`hooks/useLabelsFit`, as the run panel's figures are), each row said whole
to a screen reader. The server says where each rating leaves the point
(`review_preview[q].step` and `passed`), so the client never learns the
pass rule by heart. Under the walk the rhythm stands on a hairline and says
what is left in hours past two: « ≈ 9,5 h », not « ≈ 568 min ». Every
other card keeps its strip and its tiles, and a ladder card served without
its landings draws the tiles it always did.

On the desk (plan 187f, the owner's pick F) the tour stands on the runs'
three panels. The stop is the middle, with no track of its own: its gate
centred at the boarding's width and docked at the column's foot, its
guesses two across. Its card is composed in the column's middle at a
card's height (`min(340px, 50vh)` at least), the room shared above and
below it, rather than drawn down the whole column (plan 206). At the left, under the run's figures, the point and
its stops as one line. Each stop is a dot on a rail in the line's
pigment, drawn 3px once it is behind, and says how it went: a check, the
tries ("1 miss" in the wrong ink while the guess is still in hand, the
plain ink once it is passed), "rule given", a missed twist. A twist's
stop is named by its notion, the scene's by its place. At the right, the plate: the formation over
the pattern at display size, the line's edge, then the lines found,
numbered in the line's ink and sealed (« À trouver ») until each is
found. The rule opens at the found stop, each twist once it is answered
(its notion as the caption over its line),
the neighbour once the stop that met it is behind. The other examples
open at the terminus, whose middle is then the point's first sentence and
the learner's own line rather than the plate again. Enter presses the
gate and a digit the tile it numbers, on either keyboard row, and **no key
is printed** on any of the three (the owner's word).

### The conversation (会話, plan 217)

Someone speaks to the learner in a place, and they answer
(`screens/ConversationStation.jsx`, `screens/ConversationRun.jsx`). It
adds no idiom of its own: it is the tour's scene made to answer back.

- **The station is a console over platform cards.** How the learner
  will answer applies to every scene below, so it is the console's band
  (Choose · Translate · Free talk); the grades are its chips, opening on
  the learner's own; the search well is its second row (plan 246),
  asking the grade's scenes for every word typed (their titles,
  situations, errands, roles, places and opening lines, folded for case,
  accents and the two kana scripts), the count at the well's end, and a
  grade that holds none of it names the grades that do and moves to the
  nearest, the query kept; nothing between the console and the scenes
  (the band's word says how the learner answers). A
  scene is a platform card: its title, its situation, its first line as
  the card's specimen (what the train stops at), and the learner's
  record there at the end of the title's row (ModeSelector's `meta`: a
  card too narrow to earn the aside's column keeps its long name whole).
  Both choices ride the address, replaced. On the desk the scenes go two
  across at every count.
- **The talk is a thread of bubbles** (plan 223, the owner's pick B of
  the canvas "Tsuji — la conversation en bulles"), drawn with the tour's
  own pieces (`ScenePlate` and `SceneLine`, exported from
  `GrammarTour.jsx` and shared, never copied: everything a bubble is
  lives under `.kaiwa-talk`, and the tour's scene keeps its rows). The
  place as a station plate at the thread's head, then a line a bubble on
  the stage's own ground, the card's frame off: **the other person's at
  the left on the line's rail, the learner's at the right on their
  gold** -- an edge each, never a fill, in `--bg-card` -- with its
  furigana, its translation inside it and its voice's ring beside it on
  the far side; the other person in A's voice and the learner in B's
  (the bank is in `study/grammar_audio`'s catalogue). Who says it is the
  side it stands on, so the name is clipped for a reader rather than
  printed. **The line just said is held untranslated until it is
  answered**; a quiet link inside it gives the translation early, and
  its voice's ring wears the line's ink.
- **The scene is a ticket, and its stub rides the talk** (plan 237, the
  owner's pick D of the canvas "Tsuji — la scène, new directions"). The
  brief is a ticket standing alone over Commencer, on the station
  plate's paper so it reads the same in both themes: the place at its
  head on the line's edge, what is going on, a tear (a dashed fold, a
  notch bitten from each edge), and the mission as the scene's numbered
  steps (the bank's `steps`), a gold ring a number -- the learner's own.
  Once the talk is under way the place moves into the **route**, which
  stands in the run meter's place below the desk (StudyStage's `meter`
  as a node): a stop a reply on its line, the one in hand ringed in the
  line's colour, the ones behind filled right or wrong, and "n / total".
  Under it hangs the ticket's **stub**, folded to the mission's rings,
  its steps on a tap, so the errand is a tap away on a phone; the desk
  keeps the whole ticket in its side column. The talk stands at the
  card's foot, against what answers it, and Choose's replies are tiles
  of their own, a gold ring for the number.
- **The talk stays on the screen** (plan 221). Once it is under way the
  run is bounded to the screen, as the passage is: the card takes what
  the head, the meter, the dock and the floor leave, the talk scrolls
  inside its body, and what answers it -- the tiles, the field, the bar,
  Next -- stands under the card at every length of scene, on the phone
  and in the desk's middle column alike. The page never scrolls. The
  newest exchange is followed in the card **from its start**: whole
  where it fits, the lines before it filling what is left above, and
  from its top where it does not, so a long note is read from its head.
  A line arrives as a list's row does. The talk is **heard as it is
  said**: the other person's lines play in A's voice as they come, the
  reply that was right in the learner's at the pick, whichever was
  picked, and in Translate the reply the talk takes before the next
  line, under the sentence runs' speaker switch in the head
  (`SpeakToggle`). A free reply is the device's voice, the catalogue
  having no such line.
- **Three ways, one stage.** Choose: the replies under the talk, a
  surface tile each (plan 237) -- its number in a gold ring (the desk's
  key) and its Japanese, lifting 1px to the gold on hover; the pick is the answer,
  with no Check, and **is sent**: the replies go and the pick joins the
  talk as the learner's bubble, its mark at the corner (the tour's ring
  in success, or the miss's cross). A wrong pick stays struck, on the
  ground rather than a bubble's and on the miss's rail, why under it,
  and **the reply that was right follows it**, named « La réponse » in
  the learner's gold, its own why inside it; a right one carries its why
  inside. The notes are shown while the exchange is in hand and leave
  with Next: the thread keeps the bubbles and their marks. Translate: what
  to say, in the learner's language, at the talk's foot over the docked
  field; checked, translation's practice card (the reply over the
  answer's well, rōmaji misses marked, the tutor's verdict at the well's
  end or the measure where there is none), the bar the grade. Free: the
  field docked; the other person's answer below the learner's line and
  the tutor's notes under that line, the line put right where it needed
  it, the bar the grade; eight lines at most, a refusal said in the card
  and the line kept.
- **The talk goes on as written.** The learner is credited with the
  model reply, or the alternative their answer matched, so the next line
  answers it; in free talk, with what they wrote.
- On the desk the brief stands alone, centred, until the talk starts;
  then the run stands on the three panels: this run's figures at the
  left, the thread in the middle, the scene's brief (its plate,
  situation and errand) in the side.
- **The gate: the seventh plate on both** (plan 254). On a phone 会話's
  foot prints the learner's grade and their replies there; on the desk
  its well holds the grade's first scene: the place on the scene's
  plate, its name, the line the other person opens on (a compact well
  keeps the plate and the line, set closer). (The desk's six plates,
  plan 165, had no room for a seventh and kept 会話 to the rail; plan
  244's painted board listed it as a train; plan 254's plates wrap to
  hold seven.) The pigment is 縹 (`--line-kaiwa`), the dayflower blue
  between 緑青 and 藍.

### The construction (骨組み, plan 311)

Explain says how a line is built, as the line's **frame** (the owner's pick
C of the canvas "Tsuji — Explain, made clear", built as its board "C · as
built"): the line's parts in the order they come, a row each under a
hairline -- what the part does as the one caption (the roles of
`study/frame.ROLES`, in the learner's words: Reason, Predicate), the part at
`--fs-title` in `--font-jp`, and one line on how it is put together, the
Japanese it names in the line's face and weight. The predicate's row is the
core: its caption in the primary ink, its words bold. Never a paragraph: the
frame is the explanation on the phone's sheet, on the desk's Construction
face under the blocks and in the runs' breakdown alike
(`components/analysis/Frame.jsx`).

- **The grammar is the line's, lit.** A run a numbered point covers is in
  the grammar's ink, underlined in it, and a door to the point's lesson,
  read off the local tier (`coversToken`), never off the model's words. Two
  points side by side part their underlines.
- **What the line does not say is drawn, never written in.** A part a
  neighbouring line carries (the topic the line before set) is its own row,
  its words in a dashed outline and its caption saying where from; a copula
  or particle the line drops (僕ら(だ)) is the same outline after the words
  it would follow. A dashed outline is never ink of its own.
- **The sheet heads with the line and its meaning.** The sentence, then its
  translation as the sheet's sub (`--fs-body`, the secondary ink, no
  quotes), whenever the line has one; "Explain again" a quiet word under
  the frame, never a second button beside the asking.

### The Learn gate (学習の改札, plans 094, 132, 291)

**On a phone the lines fold, and a line rises as a sheet** (plan 291,
the owner's pick B of the canvas "Tsuji — Learn on the phone", the
raised plate improved as drawn there). Five plates shared the phone's
height, about 116px each for two lines of type; their foot named the
last stop finished, and any other level, the themes or a deck was four
taps away. Learn now takes the shape Practice took (plan 290), so the
two gates read as one design:

- **The last ride waits over the lines** (前回): the line and its stop,
  the mode and when, Reprendre in the metal's ink, one tap to board it
  again (`components/station/GateResume`, Practice's row). It is the
  last run a station boarded at a line's stop in a graded mode, kept on
  the account (`user_profiles.learn_ride`, `POST /api/profile/ride`,
  `stores/learnRide.js`): a tier, a theme, a radical or the fast review
  is no ride, and no ride is no row.
- **Every line folds to one row**: the roundel on the line's printed block
  (和柄, plan 368), the name, and under it the stop the plate opens (the declared grade; on kana the first set not
  finished) in the line's ink with that stop's learned / total, what is
  due at the trailing edge, and the stripe painted to the stop's share.
  A line off the learner's route says so there instead. The basics, while
  ridden, fold above the lines with the unit at hand under the name.
- **The decks fold under the lines**, under a caption as Practice's
  groups are: one row a deck, its cards under its name and what it is
  due; the first four, and a row of two doors, a new deck and the library
  (every deck, when the shelf holds more). A deck's row departs for its
  page. The plates keep their own height: the gate scrolls past what a
  phone holds, and the rest of a short gate is bare rather than five
  plates stretched over it.
- **A row raises the line's sheet** (`components/learn/LineSheet`), on
  Practice's pager (`hooks/useSheetPager`): every line a page, the one
  tapped in view, the next a swipe away, the roundels on top the index.
  **The page is the plate, risen whole**: its head and its stripe, bled to
  the sheet's edges, so the sheet reads as the plate the finger lifted
  rather than a panel of its own. Under it **the line itself**, the
  desk's line laid across: every stop a ring on the rail filled to its
  share, its name and its figure under it; the stop chosen in the
  selection's gold, the stop the learner stands at ringed in the line's
  pigment, a finished stop's stretch of rail raw. The line's other sources
  (themes, frequency, radicals) are quiet doors to the station under it.
  Then **the run's card** at that stop in that mode (the stop's sample,
  drawn as `domain/specimen` maps it, a rung under the run's size), **the
  modes as chips**, the learner's main mode chosen (plan 273; grammar's
  ladder), and **Embarquer · the stop**, pinned to the foot. A choice
  boards nothing: a stop and a mode are picked, then Embarquer goes, so
  another level or another mode is two taps from the gate.
- **On the desk, the lines across beside the shelf** (plan 132, under
  *The desk*), unchanged.

### The practice gate (練習の改札, plans 165, 254, 290)

**Practice hangs plates, as Learn does.** The painted platforms of plans
225 (the phone) and 244 (the desk) asked for a grade rolled on a sign, a
train chosen on another and a departure watched before every run; the
owner found them a pain to use and took the plates back from the canvas
"Tsuji — Practice, new directions": B on the phone, A on the desk
(`screens/PracticeScreen.jsx`, plan 254). On the phone a plate still
opened a screen of choices before every run, and seven plates sharing
the gate left no room for an eighth: plan 290 folds them and raises
each as a sheet (the owner's pick D4 of the canvas "Tsuji — the practice
gate", improved).

- **The phone's gate has two sides** (plan 359, the owner's pick B of the
  canvas « Tsuji — où placer les jeux »). A band over the plates,
  *S'exercer · Jouer*, turns the gate to its games: the duels as the
  holder draws them, then the six solo games, folded as the platforms
  are. The band is the console's own, its lit side the selection's. The
  games' side is a path (`/practice/games`), so a letter and a game's way
  out lead to it, and the swipe between gates is left to the tab bar. The
  desk has no band: its rail's gate of games is the duels' hall
  (*The solo games*).
- **Three groups, one order** (plan 290). What a learner takes in
  (*Comprendre*: reading, comprehension, dictation), what they make
  (*S'exprimer*: translation, composition, 会話, the kanji drill) and the paper that tests
  both (*S'évaluer*: the mock exam). The registry carries the group on
  each section (`config/tabs.js`, `PRACTICE_GROUPS`) and is the order
  everywhere, the desk's rail and plates included. The phone captions
  each group in the learner's language, a caption's rung over its plates.
- **On a phone, every plate folds to one line** (plan 290). The roundel,
  the name a rung down from Learn's, and under it the record that was
  the foot: the learner's grade in the line's ink, what they did there
  and the share of it right (`/api/practice/record`), or "not yet";
  while the record cannot be read the grade stands alone. The stripe is
  painted raw end to end: a platform has no track behind it. The plates
  keep their own height, so a new platform is one more line and the gate
  scrolls past what a phone holds. The last ride a grade alone boards
  again (reading, comprehension, dictation, translation or composition,
  the newest `last`) waits over the groups as one row, its action the
  metal: Reprendre boards it in one tap. No ride, no row.
- **A plate raises the platform's sheet** (`components/practice/
  PracticeSheet.jsx`). Every platform is a page of it, the one tapped in
  view, the next a swipe away; the roundels across its top are the
  pages' index (a gap between the groups), one tab stop, the arrows
  walking them. The gate under it never moves. Every page has one
  shape, so the action keeps its place as the pages go by: the name
  over the record, what the run asks (the station's sample card at the
  grade, a rung under the run's size; the exam's and 会話's grade switch,
  and 会話's way of answering), a row of the other departures, and
  Embarquer pinned to the foot, at one height on every page. A sentence
  platform's row is the other grades with their record, then reading's
  and translation's own cards and frequency list (the tiers' page of the
  station); the exam's is the grade's four papers with their last
  sitting, Embarquer the next paper not sat; 会話's the grade's scenes,
  Embarquer the first not done. A ticket boards the run itself; the
  exam's and 会話's whole stations stay a ticket away at the row's end.
  A page asks for what it draws only when it or its neighbour is in
  view, and only that page is in the tab order (inert): the gate itself
  reads the record and nothing else.
- **On the desk, every platform's specimen** (A, plan 165). Under its name
  a plate holds a line saying what the run asks and the run's own card in
  a well, at the learner's grade (the station's sample); the whole plate is
  one door to the station, which opens on that grade with Embarquer a key
  away. The line is the head's description, drawn only where the body has
  240px for it; under 300px tall or 340px wide the well takes its compact
  face and loses its caption (comprehension its question, 会話 its scene's
  name, its plate and line set closer).
- **The plates wrap, and no row is short**: four to a row where four fit
  at a desk column's least width (`--desk-run-col-min`), three where they
  do not, two on the narrowest desk. The exam's paper is the last plate.
  Eight plates since the drill (plan 353): with three to a row the paper
  is two plates wide and takes the two cells the drill's row leaves; with
  four or two it is one plate, and eight make whole rows. The container's
  two widths are written out from the tokens (a container query reads no
  custom property): a change to the column floor or `--sp-4` moves them.
  A plate's basis leaves a gutter for flex to share out, and the paper
  grows twice as fast, so its edges stay on the columns above it.
  The rows share the window, never below two thirds of a side column, the
  room a compact card needs: the short desk and the narrowest scroll by a
  row. The gate takes the window's width.
- **Every card whole**, at every width and every grade: nothing in a well
  is cut, measured in the app's own faces
  (`PracticeScreen.desktop.test.jsx`, `gates.wide.test.jsx`,
  `gates.short.test.jsx`).

### The drill sheet (練習帳, plan 353)

**The learner's own hand is the picture.** A sheet is one to five kanji
(plan 353b), sixteen cells each: the kanji watched, two cells traced over
the glyph, fourteen written from memory, then a sheet to keep and share
(`screens/DrillRun.jsx`, `components/drill/DrillDone.jsx`,
`lib/drillSheet.js`). It wears the kanji line's pigment (`--line-kanji`):
what it makes is the kanji line's writing, on a practice platform of its
own (the owner's pick A of the canvas "Tsuji — Kanji drill sheet
options", refined on its second page).

- **The board is the tour's** (`.gt-board`, `TraceBoard`): a traced cell
  on the sumi slab as every writing board is; a memory cell on paper
  (`.drl-board--paper`: `--paper`, its 田 in `--paper-deep`, the ink
  `--text-on-fill`), the blind board drawing nothing ahead and judging at
  wider tolerances (`domain/drill.BLIND_TOL`). Over it, the kanji's card
  (its model numbered, its first meanings: whole ones, as many as two
  lines hold on a phone (`GlossList`'s `room`), and its first readings,
  the ones the sheet prints (`domain/kanjiReadings`), since all of 発's
  meanings or of 上's readings put the board under the fold) and its sixteen cells, two lines
  of eight paper squares, filling with the learner's strokes as a brush
  draws them (`lib/brush.js`: heavy where it lands, thin where it lifts).
  The clock in the head is engaged time (`lib/dwell`). **A model's numbers
  are placed, not offset** (`domain/strokeNumbers.js`, the card's and the
  sheet's alike): each beside its own stroke's start, behind the way it
  goes, off the others and off the ink, as large as the kanji leaves room
  for. One offset from every start put 日's 2 over its 1.
- **One image, the page, as a school's worksheet** (plan 353c, the
  owner's call: the desk and the effort images are gone). A4's shape,
  drawn on a canvas in the app's inks and the learner's own lines, and
  what the screen shows is the file shared, saved and printed. The head
  is 漢字練習帳 over its levels and number, the name and the date written
  on ruled lines (名前, 日付). A kanji is a numbered frame, its time,
  strokes and strokes redone set on the frame's line: the model over a
  dashed cross, each stroke in a line's pigment beside its number; the
  meaning in the serif; the on'yomi in ink and the kun'yomi in pine
  (`--line-grammar`), okurigana in brackets (く(る)), each behind its
  boxed 音 or 訓; the words the kanji's tour shows; its strokes one by
  one, the new one in ink, and their count; then the sixteen cells in a
  pale wisteria rule with a dashed cross, the two traced over a grey
  glyph. The foot is the figures, the seal and KanjiVG's credit.
- **The teacher's marks are a red pen, not a stamp** (plan 353c),
  read off the tracing check alone (`domain/drill.marks`, `sheetMark`):
  thin, pressed down and lifted (`drillSheet.pen`), a little off round
  and seeded so a sheet redraws the same. ○ over the memory cells
  written clean and quickest (a quarter of the clean ones, and the
  quickest), a small △ in the corner of a cell where a stroke was
  redone, and one mark for the whole sheet at its head: a はなまる (a
  spiral run on into its petals in one stroke) where three memory cells
  in four were clean, a large ○ where two in five were. A switch takes
  them all off before the sheet is sent.
- **White paper, for printing** (plan 353e). Washi is the sheet's own
  ground on the screen, and a tint a printer spends ink on: a second
  switch under the marks' draws the written page on white for the
  preview and every file it makes. The device keeps the choice
  (`stores/drillPaper`), as it keeps the count.
- **Chosen or dealt** (plan 353b). The station (`screens/DrillStation.jsx`)
  sets the source in its console (the latest answered, or a grade, the
  learner's own first) over that source's kanji as tiles, the met ones
  dotted in the line's pigment. A tile tapped is chosen, ringed with its
  place on the sheet, five at most, the choice kept across sources; the
  foot then writes those. With nothing chosen the foot asks how many to
  deal, one to five (kept on the device, `stores/drillCount`), as the
  practice sheet's page does over its tickets, whose row ends on the
  picker. A sheet of fewer kanji fills its page with larger cells
  (`drillSheet.bestGrid`: the largest of a line of 16, 8, 4 or 2 cells
  the frame holds, a near tie kept wide): one or two kanji are a head
  across the frame over the cells (one, four by four); three to five,
  the model beside the text and the cells, two lines of eight, the
  strokes one by one in a column beside them where the cells leave room.
- **A blank sheet** (plan 353d). Under the station's departure, a quiet
  link prints the same page blank (saves it as an image in the native
  shell, which has no print dialog) for the kanji chosen, or the count
  the foot deals: white rather than washi, since it is printed, the
  cells empty but for the grey glyph of the two traced ones, the name
  and the date left on their lines, no figures and no marks. It counts
  no study: nothing is written in the app.
- **Nothing the learner drew leaves the device**: the server is told the
  kanji and the figures (`/api/drill/finish`), never a line. A sheet pays
  XP and a studied day, and no fare on any plan.

### The duel (対戦, plans 279, 284, 285)

**The duel is the one screen that is a game, and it is drawn as one.** It
is a sprint of two minutes against another learner, scored on each
answer's speed, on a run of right answers and on the last fifteen
seconds. The owner picked C1 on the canvas "Tsuji — le duel, en jeu"
(plan 285). Inside the run and its result (`.pvp-run`, `.pvp-result`:
`screens/DuelRun.jsx`, `components/pvp/`) the arcade is allowed what the
rest of the app is refused:
- fills, glows and sparks;
- words stamped over the race;
- inks of its own (`--duel-*`: the plate, the spark, the gold, the heat,
  the rush, the rival's blue, the quick note's cyan);
- music.

It is no precedent (the solo games have fills of their own, and none of this:
*The solo games*). The duels' hall, a duel's cover, the board and every
other screen are the station's, and no `--duel-*` ink is read outside
the run and its result. Today's key to the duels (plan 287) is the gate's
reader, not the arcade (*The gate button*).

What the game keeps of the app:

- **The scales.** Its sizes, spaces, radii and tracking are the tokens';
  only its colours are its own. The learner's train is the People
  family's, the pass's charcoal with a stripe of the gate's gold; the
  other's is white with the rival's blue.
- **Say less.** The combo is a ring, the run of right answers in it and
  the multiplier beside it, with nothing under it (the owner struck the
  « ×2 à 10 » that sat there). A moment is a word or two (« Partez ! »,
  追い越し, 神速), never a sentence.
- **Nothing holds the race.** Each moment is stamped on the run's clock,
  which is the server's. The moments are:
  - the start and arrival bands on the track;
  - the overtake over the train that went ahead;
  - a new tier's burst from the ring;
  - an answer's speed note at its tile;
  - the points flying from the tile to the learner's train.

  None of them takes a pointer, and each leaves by itself. All of them
  are aria-hidden: the totals, the clock and the verdict say the same to
  a screen reader.
- **The question never moves.** The three answers (plan 288; four
  before it) are one list, centred, with no numbers and no bubbles (Q3). Each tile is the same height from
  one question to the next, and a long answer wraps inside its tile.
- **Reduced motion** keeps each moment as a fade and drops every
  transform.

The race reads the server and never scores. The combo pays ×1.5 from
five right in a row, ×2 from ten and ×3 from twenty
(`duels.COMBO_TIERS`). A broken run of three or more says so for a
moment. The last fifteen seconds pay a right answer twice: the clock
carries the rush's pill and the screen's edge warms. 神速 marks an answer
worth the full hundred, which the result counts as an éclair; 快速 marks
one inside two and a half seconds.

**The ending compares the two runs (E4).**
- VS, the two trains and the totals counting up.
- The two runs side by side, line by line, each line a bar:
  - speed;
  - the combo;
  - the rush;
  - accuracy;
  - the éclairs.

  A sprint-1 duel, dealt before plan 284, has no combo or rush line.
- The verdict and its margin.
- The grade stamped: S, A, B or C, given from ten answers on
  (`duels.grade`).
- The Elo moved and the XP's bar.
- A won duel bursts in sparks.

While the other learner has yet to run, or when the duel closed under the
run, the learner's side stands alone and the other's reads « ? ».

The ticket says where the paper stands (plan 286, the owner's B): the
two levels the Elo stands between and their share, N5 10 % · N4 90 %,
beside a bar in the ticket's own ink, the level below pale and the one
above full. The ticket is the station's, so the bar is ink, never a
level's colour; a whole level is its name alone. The levels below that
a paper brings with it (plan 288) are not drawn. The beginner's stop
under N5 (plan 289) is named in words, Débutant, wherever a level code
would print; a kana question's romaji are set in Latin letters, as a
word's meanings are.

The ranked sprint's departure is that ticket before it is bought (plan
288, the owner's A of the canvas « La page de départ »): you and your Elo
⇄ « ? » and the Elo a stranger is looked for in, the level, the
questions, the length and the Elo at stake, the price in the ticket's
corner and on the one button. The hall chose the platform: the departure
offers none again.

**The duel is the one other place the app plays music** (the first is
the level, below in *Rewards*). The music is R3's club music made light.
It has four layers that the combo turns on, and it is scored to the
sprint's eighty bars: the rush is a whole tone up, and the last chord
falls on 0:00 (`frontend/scripts/duel-music/README.md`). It plays on the
ambiance's slider. The race's sounds are a taiko's and the result's are
the club's, both on the effects' slider. A result sounds only right after
its run: a result opened again from the hall is silent.

### The solo games (遊び, plan 359)

Six games the owner played as prototypes and kept: the crossword, the
mystery word, karuta, shiritori, kanji in pieces and the kanji cross
(`components/games/`, `screens/GameRun.jsx`, `study/games.py`).

- **A game costs nothing and pays nothing.** No credit, no XP, no studied
  day: it is played for itself. The learner keeps a best per game and
  level, and it is told to nobody.
- **A game is offered only where the course fills it.** Shiritori starts
  at N4 and the cross at N3 (`OFFERED`, both sides held equal); a learner
  under it is shown the first level it has, never a thin deal. The words
  are the course's, and the learner's own come first.
- **One screen, no scroll.** The head (the way out, the game, its level,
  its figure), the board, the keys. The board is sized by what the keys
  leave (container units), so 360×640 holds a whole grid. On the desk a
  game with a keyboard sets its board beside it.
- **The board is paper, in both themes** (`--paper`, sumi on it): cells,
  karuta's cards, the sheet a kanji is put together on. It stands on the
  page inside an edge of its own (`--game-edge`), since in light the page
  is paper too. Tiles to pick from are the page's surface; the keyboard is
  the chrome's sumi.
- **Three inks say what an answer was**: the correct's green, the
  station's gold for near, the wrong's red, each also said by a mark, a
  shake or a word. Gold is the pen's place. They are fills, which the rest
  of the app refuses, and no `--game-*` ink is read outside `.gms`. The
  games are nobody's line: their plates wear the duels' `--pass-ink`.
- **The keyboard is the kana table**, a column a row of it, no small kana:
  a grid writes them full size, as Japanese crosswords do, and the sheet
  says so. The two keys in や's gaps are printed as what they make (が, ぱ)
  and change the kana just typed. A computer's keys type rōmaji.
- **Karuta is the reader's voice**, and its clock starts with it; where
  there is none the word is written instead, and the game goes on.
- **The end gives the words back**: what the game was played on, written,
  read and meant. No burst: that is the duel's.

## Space

Nine rungs, `--sp-1` … `--sp-9`. The upper rungs carry meaning:

- `--sp-6` (22px) — the gap between choice cards
- `--sp-7` (28px) — a card's own padding
- `--sp-8` (44px) — a component's bottom margin
- `--sp-9` (52px) — the rhythm between blocks on a screen

**A phone's screen ends clear of what is under it.** The last thing on a
page of the shell stands `--sp-6` over the tab bar, and the last thing in a
sheet `--sp-5` over the screen's edge (with its safe area): flush, it is
the hardest thing on the screen to press. The page's own `<main>` carries
that room; only a sheet whose foot is docked (`.tdy-sheet__foot`) gives its
own up to it, and only a sheet that has one (`src/footRoom.phone.test.jsx`).

**Never write a padding or gap literal.** That includes hiding one inside a
custom property (`--card-pad-x: 14px` on a component rule is as much a
literal as `padding: 14px`) — `npm run lint:scale` catches both. Its
`custom-property-length` count is the honest harmonisation metric for this
rule: component-level lengths that should be tokens but aren't yet, distinct
from the scale's own `--sp-*`/`--fs-*`/etc. definitions in `:root`, which the
guard reports separately as `design-token` and never treats as debt. See
`frontend/README.md`, "Design conformance guards", for the full split.

### The density contract

*This is now half correction to the current app, half the maintainer's own
ruling — the first bullet below was reversed once already, after review on the
mockups showed the original rule was wrong in practice.* The reference screens
are the best thing in the app and they share one weakness: cards are taller
than their content needs, and wide cards leave their right half empty. The
test throughout is **best use of the space available**.

So:

- Cards in a grid **share a height** — uneven cards break the flow of the page.
  But the fix for a short card is to give it **content**, never padding. If a
  card cannot fill the shared height with something real, the whole row is too
  tall: tighten it. Dead space is the failure, not unevenness. Where a card
  really is stretched by its neighbour, hand the slack to the content's own
  spacing rather than to the box: a records lattice stretched to a taller
  neighbour centres each cell's figure, so the neighbour opens the room
  around the number instead of pooling emptiness under it.
- A card wider than ~440px must **earn** its width with a right-hand column
  (meta, a figure, a status). If it has nothing to put there, it should be
  narrower or the grid should have more columns.
- A grid of ≤5 short options is a grid, never a stack of full-width rows.
- **Air gives way before content does.** A screen laid out at one phone's
  height meets shorter ones, and a fixed pad cannot yield: it pushes the last
  choice off the bottom while its own emptiness stays. Where a block rhythm
  stands between a screen's parts, spend it as a flex spacer rather than a
  padding or a margin — the rung is then a maximum, collapsing (never past the
  container's own gap) until the room runs out, and only a screen genuinely
  too short for its content scrolls. The boarding's frame is the worked
  example (the question and its drawing stand on auto margins, the rung
  between them is a shrinking spacer, `.brd__air`, and a short frame then
  draws the drawing shorter, `--ys`, before anything scrolls), and centring
  a body that might overflow takes auto margins or a pair of grow-only
  spacers, never `justify-content: center`, whose overflow spills off both
  ends with the top unreachable.

## Motion

- Lists arrive staggered: the shared `arrive` / `arrive-soft` animation,
  ~30ms between children, **capped at the eighth** — past that the last rows
  are waiting on an animation nobody is watching.
- Hover is a **1px lift**, a border-colour change to the line pigment, a
  roundel that inverts, and a `▶` that slides in from `-4px`. All at
  0.15–0.16s ease. No scale, no glow, no fill. (The exceptions are the
  boarding's gate button — see "The gate button" — and the duel's run and
  result, a game — see "The duel".)
- Every `transition` and `animation` needs a `prefers-reduced-motion` answer
  that keeps opacity and drops transform.
- **Move HTML boxes, never shapes inside an `<svg>`.** "Transform and
  opacity only" is cheap on a box: the compositor moves it. On a shape
  inside an SVG it is not the compositor's, and every frame the browser
  lays out, records and rasters that whole drawing on the main thread,
  where everything else on the screen waits (the print of the hour
  stuttered the gate this way, plan 208). A drawing that moves is lifted
  into boxes (`print/liftPrint.js`), or the moving part is an `<svg>` of
  its own and the animation goes on that element (the dial's glow), with
  `transform`, not `scale`/`rotate`/`translate`: on an `<svg>` element
  Chrome composites the one and not the others.
- **Many loops on one screen are Web Animations, not CSS.** A looping
  CSS animation fires an event each time it turns, React listens for
  every event at its root, and the browser wakes the main thread to
  dispatch it; each wake re-samples every running animation on the
  page. A few loops are free. The print's ~250 were a wake on nearly
  every frame, so they are handed to `element.animate()` once they run
  (`handOver`, plan 207).
- **Never change an inherited custom property on `<html>` during a
  scene.** Every element that sets custom properties of its own is
  restyled with everything under it. A value only `<html>` reads is
  registered `inherits: false` (`--gate-ground`); a screen the scene
  hides steps out of the page instead (`.tpr--under-gate`).
- **A scene's fade is declared when it starts; a cover is opaque.** An
  opacity animation on a whole scene, even one still waiting out a delay,
  has the browser draw the scene into a texture and that onto the screen
  every frame: the gate's fade is set at its beat (`data-leaving`), not
  with an 840ms delay from the mount. A scrim that hides the screen ends at
  `opacity: 1`, never 0.995: under anything short of opaque the browser
  draws the whole screen beneath it, every frame (plan 210).
- Every `:hover` rule needs a matching `:focus-visible`. Keyboard users get the
  same affordance, not just the global ring.

### Controls

- **The rating bar** — the most-used control in the app — is **chrome**: the
  same sumi as the top bar and the level HUD, with the panel inks. Since plan
  203 (券売機, the owner's pick G) **every verdict is a key of the one make**,
  as on a ticket machine's panel: a gap apart, each raised off the sumi on a
  foot of its own material (`--key-foot`, 3px, an edge and not a shadow: no
  blur), and a press travels down the foot (under reduced motion it does
  not, and the lamp alone answers). The misses (Missed, Almost; Difficult
  and Forgot on the six) are dark keys, each word under a **lamp** in its
  verdict's ink, dimmed into the sumi at rest and lit when pressed, and that
  is the bar's whole acknowledgement. The passes are the same keys
  **moulded in their own verdict ink** (`--rating-correct` 新橋,
  `--rating-perfect` 若葉), lit from the top, the sumi type and a check
  where the lamp would be, and no glow; on the four, Easy is the 新橋 key
  and Correct a dark one with its check in the panel's ink. Correct and Easy are the widest targets
  on the bar. Each key carries its own sumi, so the bar reads on paper as well as
  on the dock. **No key is gold**: gold is the action's metal, and a verdict
  is not an action. On a phone the bar docks on the run's floor, edge to
  edge; four keys stay on one row, and the six puts its misses on one row
  and its two passes under them. On the desk's panels the keys are unlit
  until the reveal (a pass drawn as a miss), and the card panel's Correct
  and Easy tiles wear the same inks.
- **The streak is a スタンプラリー stamp rally**, not a flame — a row of
  eki-stamp marks, one per day, today's freshly inked. It says what the
  learner *did* rather than decorating a number, and it is on-metaphor for a
  station.
- **A run counts no streak of its own** (cut by the owner, 2026-11-29:
  the answers-in-a-row stamp in a practice run's head is gone). The
  daily streak the rally counts includes a day of practice, not only a
  day of cards.
- **The rally has two sizes, and they are the same mark.** Seven days on the
  pass in the gate hall; five whole weeks, Monday to Sunday, as the profile's
  スタンプ帳. Same lacquer (`--stamp-ink`), same per-slot wobble, same press
  on today. The row answers "how many in a row"; the sheet answers "which
  days". A missing day is a dashed outline, not a
  gap — seven or thirty-five slots always exist, because the shape of the
  month is the information.
- **A segmented toggle is one pill at chip size** (the rating bar's
  construction until plan 203 made its verdicts keys) — segments divided by
  hairlines rather than gaps, and the selected
  segment *washed* in the selection's gold rather than filled (`--sel-wash`,
  plan 174), at `--r-card` like every control. The 番付's 今週/通算 switch is
  the first outside the quiz. Anything that picks one of two or three views of
  the same data reaches for this, not for two buttons that both look pressable.

### The study stage on a phone

The study screens are designed at phone width first and adapted up. Below
768px the viewport is the stage and nothing is centred in a column that
scrolls away:

- **the run's console** (上下, plan 174, the owner's pick "console C
  refined"; `components/study/RunConsole.jsx`): a run with a tally splits
  what its floor used to stack. The meter it drew under the head (a
  segment a rating) is retired since plan 326, the owner's call, to give
  the card's strip its room: the head says `n / total`, or a
  practice run's score, beside its name. On the floor, **the level** — the card's struck 辻 filled to the
  climb, the level, the track with this run's gain lit on it, the run's XP
  and the fare rising off it (`--run-floor-h`, 60px). **The balance is the
  floor's end** (plan 361): the wave and the figure after a hairline, a
  44px door to the balance sheet, on a run a card is paid on and on a fast
  review, which has no XP to count and keeps it in view all the same. A run without the console — no tally, or
  comprehension, whose answers are graded together at the end so a meter
  would sit empty — keeps the old floor: the head's own count, the level
  bar, and the deck's hairline rule (three inks and no figures, the inks the
  card's own seal wears);
- **the hints are under the thumb** (plan 361, the owner's pick B of the
  canvas "Tsuji — the two bars"; `components/study/HintKeys.jsx`): they
  stand in the rating bar's slot until the card is answered, one wide key
  each on the page's own ground, an icon and its register (`Choices`,
  `Furigana`), in the selection's gold while it is on. The ratings take the
  slot at the reveal, and the slot is the same height for both, so the card
  neither moves nor resizes. A translation's hint, its grammar point, is a
  key beside Submit. Nothing stands between the head and the card. The desk
  keeps its row of pills under the head (`HintBar`);
- **the card grows** to fill whatever the answer widget leaves, so a lone
  kana sits in the middle of a tall card and four choices under a kanji
  leave it its floor. The card's seal stays anchored to the card, not to the
  space around it;
- **a choice's meaning is short while it is asked** (`shortGlosses`): the
  whole glosses that stand on two lines, never one cut in half, and the full
  list on the answered rows. Four of them stand over the hint's key at
  360×725 (`src/runLayout.phone.test.jsx`), for which the card gives up its
  floor. What a docked foot covers it hides: its ground is opaque in both
  styles, never the card read through it;
- the rating bar is **docked**, stuck above the level HUD and clear of the
  home bar, with its space reserved from the first paint so revealing a card
  never moves it. `--hud-h` is the one number every docked thing clears by;
- **a writing run is one screen** (owner-directed): its screen is the window,
  the board is the square the head, the prompt, the bar's slot and the floor
  leave (never under 160px, where the screen scrolls instead), and Show the
  answer and Erase stand in the bar's reserved slot until the reveal swaps
  the tiles in, so the board does not move (held by
  `components/study/DrawingCanvas.phone.test.jsx`).

A card taller than the screen scrolls the page behind that docked edge —
except for **a card that is a page of prose**, which is bounded to the screen
and scrolls inside itself. Reading comprehension's passage is the case that
named it (`.prompt-card--passage`, 2026-09-11): a card that is always taller
than the phone read as a sentence cut in half by the foot's own ground, with
the card's bottom edge somewhere off the page. The scroll is the **body's**,
never the card's — the foot strip is what names the card, and it has to stay
on screen. A prompt keeps the ordinary ruling; only a passage is bounded —
and a conversation's talk (plan 221, `.stage--talk`), which grows a line at
a time past any screen and has its replies to keep under it.

Above 768px the column is the centred `--card-w` it always was, with the
progress legend back — on the desk too, where the run also prints its keys
(see *The desk*).

### Rewards

Every card is rewarded, and none of it is a ceremony — the cleared day
is the one ceremony, and it comes after the last card (below). Three
moments, three objects, none waiting to be dismissed — and a fourth on
arrival, the refill, which waits on nothing either:

- **The fare** (運賃) — the XP an answer earns — is reported on the object it
  was paid into: the **level HUD** on a tab screen, where the plate's struck
  辻 glows gold once and the amount rises off it, and the run's floor on a run
  (the console's level on a phone, `components/study/RunConsole.jsx`; the
  level bar where a run has no console, and on the desk the level row of
  the run's panel), where the span it gained lights gold and the figure
  rises off the XP count. There is no toast, no panel and nothing to dismiss; the
  figure is gold because XP is the pass's balance, never a state colour.
  `XpToast` still sounds the tick and tells a screen reader. Every play mode
  pays: a card review through the scheduler, and a practice answer —
  reading, translation, comprehension, dictation, the exam — at a review's
  base rate through `srs.award_practice`, into the ledger rather than the
  review log, so the level and the 番付 move and nothing that counts
  reviews does.
- **The press** (落款) — a card climbing a stage — is the card being
  signed. Every card carries its stage as a **word** in its top corner
  (new · in progress · mastered, caption register, the stage's ink), not a
  hanko. The dictionary's plate carries the same word, so one vocabulary says the same SRS state everywhere. **The catalogue's tile
  is the one place it is not written out**: at 168px "IN PROGRESS" ran
  nearly the full width in the caption's tracking, pushed the reading
  off centre, and changed length card by card, so no two tiles read as
  the same object. The stage is that card's own bottom edge instead —
  the state's ink, the card's plain hairline where the schedule has
  never seen it — and the word stays for a screen reader. The JLPT level is read from the badge in the corner. A mark
  that only a colour carries is the exception here, not the rule: it is
  allowed on a wall of tiles where the word is one tap away, never
  where the state is the only thing being said. On a promotion a 落款
  impression — the new stage's glyph at the specimen's size, framed as a
  seal — is pressed into the **lower** corner,
  clear of the work, where a signature seal sits on a finished piece; the
  word in the top corner turns over to the new stage; the card's edge
  answers in the same ink. The impression is **faint by ruling**, under a
  fifth of full opacity: a detail on the card, never a poster over the
  specimen. The graduation (極) is gold, a double-line seal, the edge lit in
  full; a lapse re-inks the impression in vermillion with a shake. It holds
  the next card for under a second (`CardStamp.browser.test` pins every
  hold and the faintness), because the moment is the press, not a pageant.
- **The struck 辻 is one vessel.** The climb fills it everywhere the
  card is drawn (the pass, the HUD's plate, the desk's holder, a run's
  floor) as **one line rising from the road's foot**: 辶's sweep, its
  zigzag and dot, and the crossing 十, which stands on the road and is
  reached once the line passes its foot, a fifth of the way up. 十 is
  never filled on a line of its own (`markParts.crossShare` is the line
  in 十's units; `StruckMark` sets both bars from the one share).
- **The level** (進級) is **told by the card's engraving**. The learner's card comes down face
  up in its own material, and the struck 辻 on it fills from empty to
  full over three seconds while the card trembles, harder as it fills,
  the road first and **the crossing 十 as the road nears full** (plan
  200): 十 is lit from its foot up, full a beat before the burst, so a
  level that turns over is the whole 辻 filled. Full, it
  bursts in sparks of the card's own stuff (the band's indigo, the
  charcoal's gold, the platinum's) out of the crossing, 辻's namesake,
  the engraving empties — both parts in the one breath — and refills to
  the line the new level's climb stands on, 十 included once the climb
  has passed its foot, and the level's figure rolls over to the new one. **It is the one
  sound of study that is music** (plan 200; a duel, a game, has its own:
  see *The duel*), scored to the card's own
  clock: a build (`level-charge`) from the road's first movement — a
  swell, a run of bars struck as the road passes each eleventh of its
  height and quickening with it, a roll to the tremble's steps, a riser,
  all falling away just before the burst — and the burst (`level-burst`)
  on the ring's opening: the gate's snip, a crash and a boom, C major in
  bars over a pad, a glitter for the sparks and two bars as the figure
  lands. It is the loudest sound in the app because it is the rarest.
  The punch (`pass-clip`) is the milestone ticket's clipper now. It is the People family
  throughout: no line pigment. On a phone it hangs at the top inside the
  stage's gutters (the top bar is hidden while studying, so the edge is
  free and the docked rating bar stays usable), nothing stepping down
  under it; wider, it floats at the screen's right at the side column's
  width; on the desk it docks in a run's column (see *The desk*). It is
  gone 4.05 seconds after it arrives, on a clock, never gating — it
  leaves by itself while the next card is already in hand.
  Under reduced motion the card fades in and out, the engraving stands at
  the new level's climb and the figure changes in place; nothing fills,
  trembles, bursts or rolls.
- **The refill** (補充) — what the refill landed while the app was
  closed — is **charged onto the card**, where the learner carries it
  (plan 278, the owner's pick C2 of the canvas "Tsuji — the refill,
  reloaded"; it replaced plan 141's sheet and its book of stubs). On the
  phone's HUD the card drops out from under the level's plate, in a desk
  run's head from under its strip, and hangs below it at its right edge,
  swinging once from the top, the plate an empty pocket meanwhile, so the
  card is never on the screen twice (a run on a phone hangs no card: the
  figure on its floor glints); on the desk it stands up out of the holder's mouth,
  clear of the case. While it is out the balance is printed in the
  foot's left, in the fare line's place (the face's middle is the struck
  辻's), and counts up from what was held to what it holds now, a coin a
  step (twelve steps at most); the amount rises off it as the fare
  rises off the level, the mark's three arcs light one after another,
  and the gauge along the card's foot, in the pass's metal, fills to the
  balance's share of the cap. Then it goes back, the claim is taken,
  and the figure it went back with glints once where it is printed.
  It is 2.3 seconds on one clock (`--refill-ms`,
  `components/credits/refill.js`), takes no pointer and asks nothing:
  no scrim, no button, the screen under it answers every tap, and a
  screen reader hears what landed. A credit that lands while the app is
  open is claimed quietly; the card comes out only on arrival. The
  People family throughout: each material keeps its own inks, and gold
  is the gauge's and the amount's, the pass's metal. Under reduced
  motion the card fades in hung, already at its new balance, and fades
  out; on the desk it stays in the mouth and the case's figure glints.

So nothing holds the queue. Every reward plays over the next card, because
a learner who has just rated one card is already looking for the next.

**The one ceremony: the cleared day (終着, plans 191, 250).** The owner's
ruling on the canvas "Tsuji — the day cleared" (2026-10-07): clearing the
day's queue is the app's biggest win — the learner showed up and finished —
and it is the one moment that is a ceremony, played after the last card,
when nothing is waiting. Since plan 250 (the owner's picks of "Tsuji — the
day cleared, new directions", 2026-10-18) it plays **on Today's print
itself and ends as Today**: the run comes back to the gate (`/today/clear`
is the same screen), the phone's bars step away in their places while it
plays and are drawn back in at its chrome beat, so nothing on the print
moves, and every part stands in the print's units. Every day the day's
駅スタンプ is slammed onto the sun or the moon, the dial's ring turning in
round it; under it what the day was, the fare and the streak's prime
(25 + 5 a day, up to 60 days), the week's stamp pressed; the board over
the shut gate takes the run's wrong pile (À revoir, a door to its cards).
A streak's ticket (3, 7 and 14 days) sends a crane a day of the streak
across the sky and comes to the board as a punched 硬券 with its jackpot;
a month (30 days and on) lets night fall, on the print and in the lake's
ambiance alike, sets a lantern a day on the lake (灯籠流し) and raises
the gold ticket out of their light under the moon, clipped by the 改札鋏. The fare is said once, whole, on the pass at
its beat (`stores/fare.js`). A tap, a click or Enter skips to the rest at
any moment, silently; under reduced motion it is drawn at once, fades
only. A run that ends with cards still due is a 途中下車, not a finish:
no stamp, the dial's thin ring the day's thread with a stop where the run
left it, what clearing would pay under it, Continue as the one action.
The stamps are the People family (stamp ink); gold stays the XP's and the
gate's, the gold ticket's foil is the pass's metal, and the cranes and the
lanterns are drawn things with their own colours, as the print's are.
The beats are `components/dayclear/useFinish.js`'s, the parts
`FinishSky.jsx` and `FinishBoard.jsx` beside it, placed by
`components/station/GateCard.jsx`; the CSS is the `250:finish` region of
`index.css`, over the kit's `191:primitives`, and `/dev/dayclear` plays
every finish with no backend.

**A paper's score is read off its bar, not celebrated (目盛, plan 254).**
The owner's pick A of the canvas "Tsuji — the exam result, animated"
(2026-10-18), over the gate, the seal, the board and the red pen: on the
result's arrival the bar fills from empty in the neutral ink, the score
and its percentage counting with it, after half a second's wait and over
a second and a half. The target's tick lights as the fill passes it, a
ring going out from it once, and the correct chime sounds then. Landed,
the bar and the percentage take the verdict's ink, the part still owed to
the target is hatched, and one line under the bar says it (Target
reached, or how many answers short), its room held from the first frame
so nothing under it moves. The target is a practice target, never a pass
mark, so nothing there says 合格. A tap, a click or a key ends it without
being swallowed; it plays once on arrival, not on a link to one question,
and under reduced motion it is drawn ended. It holds nothing: the review
under it is there from the first frame. One component draws it on both
widths (`exam/ScoreReveal.jsx`, the `exam-score__*` rules).

## Structure

### The chrome (the mobile canvas, plan 068)

- **Two chromes, one line** (owner's call, 2026-09-22; ADR 0018). Below
  1100px it is the phone's: the HUD across the top (two doors, the goal and
  the pass — plan 361, below), the five gates across the bottom
  (Learn · Practice · Today · Dictionary · Profile), the screen between
  them; between 769 and 1099 the same frame is a centred column of
  `--board-w`. At 1100px and up it is **the desk** (below): a rail down
  the left edge that is the HUD and the tab bar in one column. The line
  is `hooks/useDesk.js`'s, and the phone never crosses it — below it
  every screen renders what it rendered before the desk existed. The desk shares every part with the phone but the frame.
- **Both bars are the sky's own dark, with the two panel inks and no line
  colour** (plan 368: ink by night, indigo by day, one with the band over the
  view). The
  pigment belongs to the screen's own bar (`.bar`): roundel, title, sub,
  aside, and a 2px stripe in the section's colour under it. A screen that
  is not a place on a line (the halls behind the pass) takes the
  `--register` bar: no roundel, a hairline.
- **A gate prints no bar** (owner's call, 2026-09-20). Today, Learn,
  Practice and Dictionary opened on the concourse's bar — 辻 over the
  gate's name, a caption or the date at the far end — under a HUD, over a
  tab bar that already captions the gate you are on: the same place named
  twice within a thumb's reach. The screen begins with its content; the
  name stays as the screen's one `<h1>`, clipped (`.sr-only`), so a screen
  reader still lands somewhere named. A *station* behind a gate keeps its
  bar — that is where the pigment and the way out live.
- **Japanese is content, not chrome.** The interface speaks the learner's
  language; the words, sentences and cards it teaches are Japanese.
- **A gate is a pictogram, and only the gate you are on is captioned** —
  on the phone's row. (The desk's rail is a column with the room for every
  word, so there all five are captioned.)
  *Owner's ruling, from a rendered comparison of six directions.* Five
  gates are 78px on a 390px phone; `DICTIONNAIRE` is 94 and
  `AUJOURD'HUI` 87, so in French two captions printed straight over
  their neighbours. So the row of words went. The
  five glyphs are drawn to the shared icon convention
  (`components/chrome/GateIcon.jsx`) and sit on one line; the lit gate
  takes the width its word needs and the other four share what is left.
  Every gate keeps its word as its accessible name, printed or not.
  **A caption that only the selected item carries is the pattern to
  reach for wherever a fixed row must hold a word in every language** —
  the alternative is type small enough to be unreadable, or copy chosen
  to fit rather than to be right.
- **The tab bar is not the only way along the row of five** — on the
  phone. (The desk has no flick: its gates are a column in their own
  order, so there is no row to walk.) A sideways
  flick across a gate's own screen moves one gate along it — left for the
  next, right for the one before — and the arriving gate pulls in from the
  side the flick came from. The bar is untouched and is still what *says*
  where you are; this is the same row read with a thumb. Three rules, and
  each is a decision rather than a detail: it is live on **every screen the
  chrome carries**, not on the five gate screens alone — a station, a
  platform picker, a deck, a settings page — and it lands on the **gate**
  rather than on a sibling station, because the gate is where the next
  choice is made; the **bar's own order**, because that is the order on
  screen; and it **does not wrap**, because past Learn and past Profile
  there is no next gate and wrapping would turn one over-eager flick into a
  jump across the app.
  Anything modal, a field, a rail that scrolls sideways, the strip down
  each edge where the OS keeps its own back gesture, and a departure
  already in flight all outrank it (`hooks/useGateSwipe.js`).
- **The HUD is two doors and a line** (plan 361, the owner's pick B of the
  canvas "Tsuji — the two bars"; `components/chrome/Hud.jsx`). It had grown
  to seven objects and five targets in 48px, and could not be read. Now:
  **where you are going**, in words on two lines — the destination and the
  share of its items done (`N4 27 %`), then how the journey stands, said
  whole in the state's ink (`100 days ahead`, never `−100d`) — and **what
  you carry** — the balance after its wave, and the level on a plate, its
  struck 辻 filled to the climb, a dot of the metal on it while letters
  wait. Each door is half the bar and its full height. The line is the
  bar's own foot, 3px: filled to the share done in the state's ink, a tick
  where the plan stands today, and the chrome's edge when there is no
  journey to fill it. A journey judged on its pace alone says its status on
  one line; the network gone, the second line says so. **Nothing joins
  this bar**: what is new goes behind one of the two doors.
- **The pass's door opens the pass** (定期入れ, `PassSheet.jsx`): the level
  and its climb (the profile's door), then a 56px row each for the credits,
  the mailbox and the settings, their figures said in words. The gear (plan
  275) and the envelope (plan 347) were doors of their own on the bar. A
  row that opens another sheet closes this one first. The desk keeps its
  settings as a place on the rail.
- **The goal's door opens the card's back** on a phone (定期券の裏, plan 174,
  the owner's pick C″; `components/journey/JourneyCard.jsx`), in the card's
  own material: the drift in days, signed, in the state's ink — no "en
  avance", no "en retard", the colour and the sign say it — the route start
  → destination, the line with your train on it and the promise's ghost
  dashed above it, the next stop and the arrival dated under the line, and
  the two moves under the card. The desk keeps the full body
  (`JourneyBody`), in the sheet its rail's stub opens.
- **A sheet's row is one part** (`components/chrome/SheetRow.jsx`): an
  icon, the words, a value or nothing, and a chevron where it leads
  somewhere or a switch where it turns something on; 56px, the whole row
  the target, a hairline between two.
- **A run leaves the chrome.** Both bars go; the level bar takes the bottom
  edge (sumi, the level, the gold track, the XP figure — the fare's home once
  the HUD has left), the rating bar (or the field) docks on top of it and
  `‹ Gate` in the stage head is the way out. Everything docked reads
  `--dock-bottom` — the tab bar plus the safe-area inset under the shell, the
  level bar plus the inset on a stage — never a number of its own.
- **The run's head is 両端, doors at the ends** (2026-10-20, the owner's
  pick C of the canvas "Tsuji — the run's head, centred";
  `components/chrome/StageHead.jsx`). Three slots: the way out at the
  start, what the learner presses at the end (the screen's toggle, the
  card's flag, the "?", the pass), and the place between them, on the
  screen's middle — the two ends grow alike, so neither one's width moves
  the name. Under the name sits everything that counts: the sub, the
  remaining pill. The way
  out is its chevron alone, its place kept as its accessible name and its
  tooltip (the desk's Esc cap stays beside it); a way out that is not a
  way back keeps its word (the first ride's `Passer`, `leaveWord`). A
  head drawn by hand (the exam's cover) uses the same three slots.
- **On a phone the head is one row** (plan 361, the owner's pick B, "Hints
  under the thumb"): 44px, the card 8px under it. The name with what counts
  beside it as a soft figure and no pill (`Today's run 12 / 62`; a long
  name is cut before its count), and at the end **⋯**
  (`components/study/RunMenu.jsx`), which holds what the end used to: under
  *This card*, once it is answered, the report and setting it aside; under
  *This run* the read-aloud switch, the handwriting drill's and
  Personalize. The mode is the card's foot's to say, the balance the
  floor's. A `sub` stays only where nothing else on the screen says it
  (`keepSub`: a race's clock, a game's level), and an `aside` only where
  it is read and never pressed. **Nothing joins this row**: a new control
  of a run is a row of ⋯, and a new hint a key under the thumb.
- **One filled action per screen**, the metal, 52px, docked at the foot and
  rising with the keyboard; a selection is the selection's gold; disabled
  is the metal unlit (*The primary button*); loading is three gold dots, never a
  spinner (`components/ui/Loading.jsx`); an empty state names the missing
  thing and the one thing to do about it (`components/ui/Empty.jsx`).
- **Between boarding screens the train pulls**: the leaving screen slides
  left as the next arrives from the right, 260ms ease-out; never a
  cross-fade. Under reduced motion only the rest state is drawn. (The
  desk pulls a shorter way; see *The desk*, "First contact is the
  crossroads".)
- **On a phone the boarding is drawn as maps** (plan 168; the owner's pick
  A of the canvas "Onboarding on the phone"). ‹ and the track at the
  head — a stop per question, the reveal the kana's second half, the level
  a stop only for a reader of both scripts — and the gate docked at the
  foot. Between them each question is set centred over its answers, a
  rung (`--sp-8`) apart, and the pair stands on the middle of the room. Each
  question draws its answers as roads out of a hub
  numbered as its stop — the name's plate on a pole, a junction of six
  reasons, the two words at a crossing, the line climbing through the
  levels, three lines fanning out of the kana — or as the thing they are:
  a departure board of four trains, the flap board turned by hand over its
  three services, a week of bells, the arrival first with the ride under
  it, the ticket an account keeps, the pass over the gate's reader. The
  Welcome is the crossroads: 辻 in its hub, the app's seven lines out of
  it and the gold road down into Board's reader; Log in draws the sign-in
  in the promise's place, the crossroads smaller over it and the road
  round the form into its action. Building is gone: the hour (or the
  nudge) goes on to the plan under its signboard, and the three arrival
  screens stand with no head. A drawing is laid on the canvas's 358px
  stage and scaled to the phone (`.brd-map`: a point's x a share of the
  width, its y in px), and a short frame draws it shorter (`--ys`) before
  anything scrolls. A pick is the pass's gold: its road, its ring, a wash
  under it with the gold a rung deeper as ink on it.
- The chrome's tokens: `--hud-h` (48px), `--tabbar-h` (50px),
  `--dock-bottom`, and the desk's `--desk-rail-w` (256px). The class map
  from the canvas to `index.css` is `docs/design/mobile/README.md`; the
  desk's is `docs/design/desk/README.md`.

### The desk (机, plans 113–123)

The computer's design, at 1100px and up. Everything above holds unless a
line here says otherwise.

- **The rail is the chrome.** One sumi column down the left edge,
  `--desk-rail-w`, with the HUD's own lit edge turned to face the screen:
  辻 over TSUJI at its head, the five gates, the four places, and the
  learner's pass at its foot. It is chrome, so it wears no line pigment —
  the one colour in the rail's own ink is Today's due count, a state's.
- **Four places stand under the gates, past a hairline** (plan 269, the
  owner's pick A of the canvas "Tsuji — the desk's chrome and its four
  new places"): the analyser, the Bibliothèque (the learner's decks and
  the library, one screen), the statistics and the settings, each drawn
  as a gate is — its pictogram and its word — and none of them a station
  under 辞書, 学習 or 定期券 any more. Their paths are the phone's,
  behind those gates (`config/tabs.js`, `getDeskPlaces`), but on the desk
  the place is where you are: while one is lit, the gate behind it is
  not, and Help, which plays a gate's guide, keeps its slot unseen.
  Settings is a place, never a door in the card's holder (the owner's
  call). Beside a lit gate's line of stations, and everywhere on the
  short desk, the four stand as one row of pictograms, each its word as
  its label and its title: their rows beside Practice's seven stations
  needed a 960px window. A line of stations taller than the room the
  gates, the places and the pass leave scrolls inside itself, so no gate
  and no place is ever under the pass. The phone's chrome is untouched.
- **The rail's foot is the learner's card in its holder** (定期入れ,
  plan 173; it replaced plan 127's pocket pass, which the owner found too
  big, and which drew the profile's card a second time beside it). The
  card stands in a holder's mouth with only its top edge out — the card's
  real face, its material and its print, clipped at 60px — and rises a
  few pixels under the pointer. The case under it is the HUD's two doors
  and the climb: the level (the struck 辻 at pocket size with the level's
  figure and the XP to the next one, a bar under them; the fare still
  paid into it; the profile's door) over a row of the balance (its
  figure, or ∞, with when the next credit lands or what an exercise
  costs; the balance sheet's door) and the journey (its lamp, its word
  and drift; the status sheet's door). On the profile and in Settings,
  where the card is drawn whole, the holder's mouth is empty and says
  where the card went, so the card is never on the screen twice. Its
  edge is the balance's state, as the pocket pass's was.
- **Every gate is captioned, Today first.** A column has the room the
  phone's row lacked, so the pictogram carries its word; and with no thumb
  to set Today under, it opens the list the way `/` opens on it
  (`config/tabs.js`, `DESK_TAB_IDS`). The lit gate is full ink on the
  lozenge's wash with the bar's 2px rule on the rail's edge.
- **The lit gate's stations hang under it, on a drawn line.** A stop per
  station, the one you are standing in filled — the map's own drawing (a
  rail, stops, where you are) in the panel's inks. The halls behind the
  pass list its settings too.
- **A screen gets a layout only where the width earns it, and what fills
  the width has a job.** A second column holds something the phone had to
  put behind a tap — a sheet, a toggle, a second screen — never a
  decoration found to fill it. The plates go two by two with the odd fifth
  across the row (a lattice with no short last row); the profile opens the
  holder flat, whole in the window from the narrowest desk (plan 248, the
  owner's pick A 一望): the pass, its two doors and its stamps at the side
  column's width beside the record — the stamp book's three figures
  opening the records' lattice, its lines drawn with a rail per stop, both
  rankings at once on one board, the ranks down its middle, and no door to
  Statistics or Settings, which are places on the rail (plans 143, 269),
  the two columns ending together; Settings sets its column (the
  pass and the list, plan 139) beside the open page, neither printing a
  title.
- **The canvas is `--desk-board-w` (1240px)**, the width a plated screen
  was always allowed, and a second column is **`--desk-side-w` (360px)** —
  a phone's content width, so a phone-born component set in it (the pass's
  back, a dictionary entry, a sentence's breakdown, a list of platforms) is
  drawn at the width it was designed at. `components/chrome/DeskSide.jsx`
  is the column; it is sticky and scrolls on its own when it is taller than
  the window. Scrolling on its own must not cut what it holds: the column
  (and every list that scrolls beside a page) keeps a gutter inside its
  clip edge and gives it back outside, so a row's hover lift, its focus
  ring and its arrival are drawn whole and no row moves for it. No box
  prints a scrollbar only while something arrives in it: not the page, a
  screen rising into a window it fits (the frame clips a movement, never
  what is laid out), and not a boarding step's body, sized to its answers
  on the desk (it keeps the rung under them as room).
- **The gates, with their companion beside them.** Today (plan 199, the
  phone's composition above, drawn for the desk) runs the whole width the
  rail leaves, the window's height: the dial on a panel at the size the room
  gives it (384px, 280px on the short desk), its legend in words with the
  lines named, two across (a row of four left one alone at a laptop's
  width), the gate at the panel's foot; beside it, at the entry's width
  (giving down to the side's on a laptop), **one board** (plan 199b, the
  owner's pick A3·1): what the phone's sheet holds — the two choices, then
  a line a row, 44px, its modes and what rides of it behind its chevron
  (nothing opened by default) — then a rule across the board and the day:
  its figures in one strip, each over a word (a block of the agenda on
  another day says the day as its figure and the hour beside the
  subject), and the week ahead slim under them, a bar a day, today's the
  gate's own total in gold (on a day with nothing left, what the day
  reviewed: the figure the cleared dial prints beside it), and what a
  shorter run leaves for tomorrow. A five-line day fits the column from
  the wide desk down to the short one with no scroll; opened modes may
  scroll it, on its own, and nothing in it gives way. Plan 114's pass strip and journey panel beside the gate, and plan
  135's bands, are retired: the rail's pass is the journey's on the desk.
  The
  dictionary's dock is open from the first frame on the first result, and
  every door in an entry opens inside the dock; ←/→ walk the catalogue.
  Since plan 128 the catalogue (the analyser's door, the console, the
  results) is one column and the entry stands beside all of it from the
  page's top, at `--desk-entry-w` (440px), never past the window's foot: a
  character's entry reads whole with no scroll, its plate laid across (the
  glyph at the left, its readings and gloss centred beside it), the stroke
  sheet and its figures in one row and the record four across. A word and
  a grammar point keep the plate stacked — a pattern cannot stand beside
  its readings at that width — and their longer bodies scroll inside the
  column, never the page. The column is held while a page loads; the
  radical index alone takes the width. The grammar collection turns the
  split round: its points one to a row in the side column (the pattern
  over its gloss), the entry across the rest and never narrower than
  `--desk-entry-w`, its plate laid left with the marks beside the pattern
  (over it, for a pattern of seven characters or more), the record flush
  under the stripe and the lesson's sections in two columns where each
  holds `--desk-run-col-min`, each column its own (plan 146): the formula,
  the rule, the forms, the uses and the trap down the left, the sentences
  over the rivals down the right — never one flow balanced across the
  two, which opened the sentences at the left column's foot. The
  sections stand a rung closer there than on a phone, so a typical point
  (は) reads whole on a laptop with no scroll (plan 235). The kana charts show the whole syllabary at once:
  three columns of charts, unmarked (each grid keeps its name for a
  screen reader), every cell one width between `--sp-8` and `--sp-9` and
  its kana at the title rung, each cell marked with where the learner
  stands — a gold wash and foot mastered, a vermillion foot in progress,
  the kana in the secondary ink not yet met — and the short kana entry at
  `--desk-side-w`. On the narrowest desk the columns wrap rather than
  shrink the cells.
- **The plated gates take the window** (plan 130, the owner's pick of
  three rendered options). Learn and Practice stood a third of the way
  down a 950px window with the rest empty; their plates now fill the room
  the page has, the rows sharing it, and the room goes to each plate's
  body, never to air in the box (the density contract). A Learn plate's
  foot draws the whole line **upright**: the novice's stop at the top,
  then a row per level with its stretch of the rail filled as far as the
  leg is ridden, its station at the leg's end, a bar of the level's
  make-up (learned in the line's pigment, met but not learned in half of
  it) and its learned / total, the bars sharing one column so each starts
  where the others do. Every row is a door to its stop. A Practice
  plate's grades are **rows**, each with what the learner has done at
  that grade (sentences, texts or papers, and the share right, from
  `/api/practice/record`) or "not yet", the learner's own grade in the
  chip's --here look; a row departs as its chip does. Practice goes three
  across once three hold a French name whole, and its six then stand in
  two rows. The shelf keeps its own height, having no body. Both feet are
  lists, one tab stop each, walked with ↑/↓. A window too short for the
  plates scrolls rather than squeezing a row below its content. (The
  desk's plates carry their exercise since plan 165, and the record
  stands at the foot of the phone's plates since plan 254: "The practice
  gate" above.)
- **Learn is the lines beside the shelf** (plan 132, the owner's pick of
  three drawn layouts). The four lines stand in one column, each drawn
  **across** its plate: the novice's stop, then a column per level — its
  name, its ring on the rail, its learned / total — the stop being ridden
  in the lead rung, every stop a door. Beside them, a column at
  `--desk-entry-w` (giving down to `--desk-side-w` on the narrowest desk)
  holds the learner's decks over the library: every deck a row with what
  it is and what it is due, New deck and See all at its foot; then the
  library's most followed or newest three, Follow on each row, and a
  search that opens the library on its answer. A library row opens the
  deck's **preview** in the panel's place — who wrote it, three of its
  cards as tiles, its blurb, Follow and the way to all its cards — with
  the way back at its head. The phone keeps its fifth plate. The
  library is a place of the rail's own (plan 269), the Bibliothèque.
- **The Bibliothèque is your shelf beside the library** (plan 269, the
  owner's pick L1; plan 132's library before a deck was opened, before
  it). The bare shelf no longer opens its first deck for you: its list
  (the index field, the types, a row per deck, the followed ones with
  their authors, New deck at its foot) stands beside the library's
  catalogue — the library's console at the page's head, then, while
  nothing narrows the shelf, **À la une** (the deck with the most new
  followers this week, drawn as the gate's preview) and **Tes
  publications** (your public decks, their followers and a bar a week
  for eight weeks; drawn only when there are some), then the library's
  decks one to a row. **Abonnements** is not drawn there: the decks you
  follow are on your shelf beside it. The page scrolls with the window,
  the list sticky beside it. A deck of yours opens beside the same list;
  a library deck opens in the library's own split, its shelf beside the
  deck's page, three of its cards as tiles over the full list. The bare
  library's path goes to the Bibliothèque, carrying its search.
- **A station is two panes.** Levels, sets or grades stand upright on the
  left and the chosen stop's platforms on the right, each platform with its
  own figures (due now, and the composition bar the statistics draw); the
  bare list opens on the learner's own stop, and another stop swaps the
  page by *replacing* the URL, so Back is never a walk through every stop
  looked at. A mock exam's grade is in its URL. A route that boards
  directly (a sentence station's levels) is drawn across as a line, and
  so, since plan 251, is a line's own station, its stops over the open
  stop's exercises (below, "A line's station is the line over its
  cars"). The
  second screens fold the same way (plan 115): a grammar level's points
  beside the open point's lesson (←/→ walk them), a theme's bands and the
  frequency tiers beside the open one's platforms, figured from the stats
  route each run opens on, the library's shelf beside the open deck's page
  (the shelf keeping its search and its place), and a deck's platform screen
  gives way to the deck's page. Since plan 154 (the owner's pick B of four
  drawn layouts, the canvas "Tsuji — the shelf (教材) layout") the
  learner's own shelf does the same: its decks a list beside the open
  deck's page, the bare shelf opening on its first deck, another deck
  swapping the page in place, the shelf's two doors at the list's foot.
  Since plan 179 (改札, the owner's pick B of four directions drawn for
  "the buttons are the main problem") the deck's page leads with **the
  gate**: one panel holding what the run rides as a segmented switch
  across it (the deck's lanes of the day's queue while it has any, then
  each mode), a line on what that asks, today's count and the deck's
  cards by state as a bar and four figures, beside the gate button --
  the page's one action, there being no foot any more. What acts on the
  cards (add, import, export, select) is one row of ghost buttons over
  the table; More opens in the gate's place and holds the library and
  the deck's deletion. More's rows are one list on the phone's sheet and
  the desk's page alike (`.more-row`: a glyph in its well, the word, a
  line where the row has something to say), the deletion a list of its
  own in the danger's ink, never a fill -- the question it opens fills.
  On a phone the deck's gate is the same button, and its four actions
  each a glyph over its word. The shelf's and the deck's
  buttons print their words in sentence case at `--fs-sm`, not the
  chip's tracked capitals (`.dk-tool`). Narrow or short, the gate keeps
  its switch, its count and its button.
  A long list scrolls in its own column; the
  stops are one tab stop, walked with ↑/↓. Every row of the lists above is
  a link to what it opens (plan 117), the exam's marked sheet included,
  so it opens in a new tab as well as beside the list — and it wears the
  button's face it replaced, to the pixel; the phone keeps its buttons.
  A radical's page (plan 118) stands the radicals index beside the lesson
  and its platforms, on the stroke page the radical is on, and another
  radical swaps the page in place; the family's door no longer takes the
  lesson's place but swaps the index for the family, in the list, and
  back. The bare index opens on its page's biggest family.
- **A line's station is the line over its cars** (plan 251, the owner's
  pick C of the canvas "Tsuji — the learning modes on the desk"). A kana
  set or a JLPT level of vocab, kanji or grammar takes the window. The
  **line** runs across its top as a row of **doors** (plan 267, the
  owner's pick 2c of the canvas "Tsuji — the sources and the line,
  redrawn"): joined cells under the line's 4px stripe, which is the
  line, so no rail runs through them; each door its marker, code, name
  (cut short, never wrapped, where the page is narrow, whole in its
  tooltip) and figure on one line, its bar along its foot (learned in
  the pigment, met in half of it); the open door lit as a selection is
  (the switch's wash and gold edge), the learner's own the filled
  marker, said in words to a screen reader. Every door is a link that
  replaces the page, the line one tab stop walked with ←/→. Under it the stop's exercises stand as
  the **cars** of its train, two to four to a row by the page's measured
  width, the first (the line's main exercise: the ladder, a word to its
  meaning) spanning what the last row would leave empty, so the train
  has no gap; the rows share the window's height and never go under
  five `--sp-9`, so a short or narrow window scrolls rather than crush a
  car. A car's **face** is **the card it asks, drawn as its run draws
  it**, from the open stop's own card, so N1's cars show an N1 word: a
  flashcard over its fold (何 → quoi on Word → meaning), the field with
  what is typed and its caret, the readings' two fields, the writing
  slab with the character ghosted, the sentence with its rule marked,
  the gap among its rivals (with the ladder's walk on the ladder),
  Construire's holes filled under its translation, Écrire's situation
  with the point and the words it offers. The faces are what tell the
  cars apart at a glance, so they take the room: the well (the paper the
  run's card lies on, seen through the car) is sized by the car, the face
  on the largest rung it allows — the study card's own specimen rungs in
  a well that holds them — and a rung down while it overflows, its
  extras (the walk, the words) going last. It is decorative for a screen
  reader, the name and description under it saying the same. Under the
  face, the name, two lines of description (none on the short desk) and
  the **record**: what is due in the state's ink or what is under way,
  then learned / total, or before any card is met how many there are,
  over the composition bar. The **fast review**, which rates nothing, and
  the grammar level's **points**, which open rather than board, are
  doors at the page's foot, half the row each. The bar names no level:
  the open stop does. (Plan 137 had stood the stops upright beside the
  platforms, each platform a row holding its card small in a well; the
  basics' units and the practice stations keep that split, each stop a
  grid of its name, its first things, its bar and its figure.)
- **The sources open on the line's doors** (plan 267, the owner's
  picks C1 for the kanji and C3 for the vocabulary of the canvas "Tsuji
  — the sources and the line, redrawn"; plan 183's strip over three
  plates said the learner's level twice, and the kanji's plan 137
  plates held a page of six radicals under a rail cut at its eleventh
  count). JLPT is the page's head, drawn as the line over a level's
  station is: five doors, two lines high here (the name under the code,
  on two lines where the door is narrow), the learner's own captioned
  "you are here", and the **gate** that resumes their level on its
  first platform as the line's last door, with how many of its cards
  are never seen; where the page is too narrow for six (a 1,100px
  window), the gate takes a row of its own under the doors, at the
  line's far end. Every door pushes. Under it the **vocabulary**'s two
  other sources are **bands** the page's width, under the same stripe,
  their entries doors in a lattice of seams: the tiers beside their
  pool and size, a door lit and its foot filled where cards are met
  (its name and count in its label), three rows at most and scrolling
  past them; the themes under their filter, as many to a row as hold a
  name, taking the rest of the window. The **kanji**'s are two plates
  (`--elev-hang`), the radicals' the wider: the tiers as rows under
  the size in the plate's head, each its range, a bar of the kanji met
  and how many; the radicals' stroke rail in the plate's head beside
  its name, every count in view, the page's tiles packed from the top
  left at a tile's own width. A window too short scrolls the page
  rather than crush a band under its floor. The phone keeps its three
  cards.
- **A practice station takes the window** (plan 159, the owner's picks A
  and S1 of the canvas "Practice screens — layout options"). Reading and
  translation opened on three source cards across the top of an empty
  window, the one-axis platforms on their five grades in one short row.
  Each is now a line's split filled
  as plan 137 fills the Learn stations. The **list**: reading's and
  translation's source is a switch at its head (JLPT · Fréquence · Mes
  cartes), so the page that only chose a source is gone on the desk;
  under it the grades share the column's height, each with a sentence
  (or the texts, the points) of its own bank, the bar of the grade's
  words and the learner's record at
  the foot ("24 phrases · 83 % justes"), "you are here" beside the name;
  or the tiers; or the learner's own cards. The **page** is the open
  stop's, the window's height beside the list: the stop's name and what
  the run asks over Board (the one filled action, and Enter), the
  exercise as the run will ask it in a well at the run's own size (the
  bank's sentence under the clock over the rōmaji field; the English to
  say in Japanese; a text beside its question; a clip; a point), four
  figures in the profile's lattice (done, right, the grade's words, the
  last ride), then two panels sharing what is left — the newest misses
  (comprehension: the texts read, with their score) and the grade's
  grammar points, those studied at Learn ringed and dotted, or a tier's
  words — each scrolling inside itself. Under 600px (measured) the
  page stacks and scrolls. (The mock exam left the split for its own
  page in plan 200, below.) The
  phone keeps its screens.
- **The rail's fourth gate is Games** (plan 359). It opens the duels' hall,
  as it did under the duels' name, and the six solo games hang there under
  the duels, three to a row. The phone's games path leads to it.
- **Every platform's specimen hangs on the Practice gate** (plan 165, the
  last board of the same canvas). The six plates were five grade rows
  each, most of them "Not yet", the record and the grades a plate opens
  onto since plan 159. Each plate now shows what its platform asks: a
  line saying it, then the run's own card in a well at the learner's
  grade, as the stop's page draws it a rung down — the timed sentence
  over the rōmaji field, the English to put into Japanese, a text over
  its question and choices, the clip heard twice, the point to write
  with, and the mock exam's 漢字読み with the paper's own four readings
  (the reading and three of the generator's near-misses). The plate is
  one door: the well stands inside its head, so a click on the picture
  departs as the name does, and the line is the button's description.
  Measured: a short plate draws no line and comprehension's text stands
  alone, so every card is whole. The Japanese name the canvas printed
  beside each title (読書, 翻訳 …) stays off: the owner cut it from these
  plates as a second name for a thing already named, and the roundel
  still carries the station's code. Plan 244 painted the gate in the
  plates' place; plan 254 hung them again, seven, 会話 among them, and
  the phone hangs Learn's plates ("The practice gate" above).
- **The statistics are the four lines** (plan 138, the owner's pick B of
  four drawn directions, the canvas "Statistics rework — options"). A
  strip of four figures across the top — retention with its line beside
  it, the reviews behind the stop the line is asked about, the misses of
  the last thirty days, the strength ladder — over a plate per line,
  two by two. A plate is its line's answer to the screen's one question:
  its retention, a grid of retention by exercise and by deck (a row per
  exercise ridden, a column per deck, the one cell furthest under the
  learner's own average in the danger ink, every cell a door to that
  run) and its most-missed cards as tiles, beside the grid while both
  fit and under it when not. A row of plates is as tall as its taller
  plate and no taller: a plate has no body to give the window's height
  to the way a gate's upright line has, and a card stretched past its
  grid holds air, so the page ends where the record does. The line is
  drawn 1:1 at its cell's width, and in days while it would draw three
  weeks or fewer. The phone stands the same plates in one column; there
  is no sheet at either width.
- **Settings is the pass's contract, beside the page it opens** (plan
  139, the owner's pick of B and C on the canvas "Settings rework —
  options", with the titles off on the desk). The column is the pass at
  `--desk-entry-w` (giving down to `--desk-side-w`) over the list, sticky
  and bounded; the open page takes the rest of the width, its slips
  cards running to its edge. Where the page holds two at 310px each
  (measured on the page, not set at a window width) they stand in rows
  of two (plan 145): a row's cards at the taller's height with their
  actions at its foot, so a page ends level rather than in two columns
  of different lengths, and a page pairs what belongs together. A card
  of one action that takes the width lies across it, its words in the
  left half and its action in the right, under the row's actions at
  their width, so no action runs past `--card-w`; the guest's claim sets
  its two ways in side by side the same way. **No title on
  either**: the rail's lit station names the screen and the lit door --
  a field of the pass in its gold wash and rail, a stop in its gold ring,
  a row in the list's gold rail -- names the page; both headings stay,
  clipped. The bare column opens on the destination.
- **A run is a workspace.** The card is centred in what the run's side
  leaves; the side (StudyStage's `side`, fixed to the right edge, in the
  run's own pigment) is the entry's place: on a card run it holds **the
  revealed card's dictionary entry** — docked by the reveal and never
  before it, because the entry is the answer — and the cards that went
  badly so far (at the run's end too), each opening its entry; on a browse
  (the fast review), that entry alone — a browse rates nothing, so it has
  no misses, and an empty one stands no side; on a graded practice run,
  the sentence's breakdown, with no toggle. This run's records are on the
  left panel (below).
- **A run fits a laptop.** Its stage starts at the top of the window; the
  card and its choices (or the prompt and the writing board, the board in
  the wide column) stand side by side, the head spanning both; answered,
  the unused choices keep their place unseen instead of collapsing, so
  nothing under them moves. **The foot follows its content** (plan 123):
  a run's action — Next, Check — stands under what it acts on and sticks at the dock line when the
  window is short, never on the window's floor half a screen away; only a
  browse's ← → keep their place, being pressed over and over.
- **Above about 1460px the workspace is centred** (plan 123): the card and
  the run's side stand together, the window's spare width shared equally
  either side of the pair (`--desk-run-inset`) rather than poured between
  them, and the level bar spans the workspace only.
- **A level docks in the run's column** (plan 142): the level-up's pass
  comes out of the top edge of the run's left column on three panels —
  this run's panel, whose level bar it just topped off — or of the side
  where a run has the side alone, and the column steps down under it by
  the pass and its gap, as a phone's stage does. Sticky, so a scrolled
  column still shows it; no shadow, being docked rather than hung. It
  never stands over the card's details (plan 123 had docked the board it
  replaced across the side's top for the same reason).
- **A card run stands on three panels** (三面, plan 126; it replaced the
  console plan 124 had set on the floor). Three columns of surface
  panels, the owner's own layout: at the left **this run** — the three
  figures (rated, good or better, XP earned), the level bar as a row of
  the panel rather than a strip on the floor, the deck's legend, the
  remaining count, which leaves the head's pill — over **the card
  panel**: the card's state on a line with stops (new, learning,
  learned, the train at the stage it is in), every verdict of the
  learner's own scale as a tile, two by two, each a figure — when the
  card comes back as the large numeral and its unit (3 min, 1 jour, 3
  sem.), the verdict's word as its label beneath, the digit that presses
  it in the corner (off the card's own `review_preview`, so nothing waits
  on a round trip) — the keys the elements no longer print, and the
  rhythm on a sumi foot. A grammar point on the ladder is the one card
  drawn otherwise: its state is its walk, and its verdicts are the outcomes
  on it (*The ladder*, above; plan 198). **No captions on either panel**
  and no line under a tile's interval saying what the rating does — the
  owner cut them for room: the figures, the stops and the tiles name
  themselves, and the remaining count is a fourth figure. Where the
  column is too narrow for the run's labels (a laptop's 300px), the
  figures stand bare, the labels kept for a screen reader — measured, not
  set at a width, since their length is the language's. In the
  middle **the card**, the tiles framed in a surface row under it,
  **unlit and inert before the reveal** rather than unseen, with no
  digits in their corners. At the right **the card's details**: before
  the reveal one sealed panel with a ? and nothing else — the entry is
  the answer — and after it the entry in its band layout, the top panel
  the card and your numbers (the glyph at the left, readings and meaning
  beside it, level, state and the actions at the right, the accuracy and
  the reviews under the stripe — the interval and the next review are
  the tiles' to say), the bottom the dictionary alone, the stroke sheet
  growing into what the senses and the words leave and never below twice
  the specimen: short of that the panel scrolls. The columns share
  `--desk-run-w` 28 | 42 | 30 (482 | 722 | 516 at the owner's 1877px),
  stand centred past it and give down to 300 | 400 | 300 on a laptop
  without a second width query. The elements print no key caps there
  (`RunPanelsContext`) but the flashcard's "Espace pour révéler". A run with no rating bar (a browse, the
  rides) keeps its side alone, the level strip on the
  floor and the plate's own layout; a run that failed or ended with
  nothing rated shows no figures, and the misses stand at its end.
- **A practice run stands on the same three panels** (plan 129; the
  owner asked for the practice modes to be reworked as the learning ones
  were, and picked the left panel from three drawn candidates). Reading,
  translation, dictation, composition and comprehension: at the left
  **this run** — sentences (or questions) rated, good or better, XP
  earned, the level bar as a row; the head's score pill goes — over **the
  run's panel**: the asking (below) and the rhythm on its sumi. It used to
  list every sentence so far with its grade, each a door back to its
  breakdown; the owner cut that history (2026-11-29), so a sentence is
  gone once Next is pressed, on the desk as on a phone. A sentence has no
  forecast to print:
  it does not come back the way a card does, and the tiles' figure — what
  a verdict pays — was rejected because a price beside a self-grade
  invites the learner to inflate it. In the middle **the exercise**, the
  card grown to what its floor leaves and the floor one framed row, as
  the tiles' is: the field and Check, the tiles, then Next. **Since plan
  185 the four sentence runs' floor is unframed** (owner-directed:
  reading, translation, dictation and composition, StudyStage's
  `stage--sentence`): the field and Check, the tiles and Next stand on
  the page at the card's edges, the card the one panel in the column,
  and the tiles' misses carry their own sumi (`.rating-bar__misses`) —
  the frame had been their ground, and in the light theme it was
  paper, under words in the panel's inks. Comprehension's floor (Next,
  its review's pair) followed, at the owner's word
  (`stage--comprehension`). At the right
  **the breakdown**, sealed until the grade (the breakdown is the
  answer), then the column's one panel; composition's lesson and
  comprehension's text stand there the same way. Comprehension's review
  is its rows in the middle, as on a phone: every question with its
  verdict, the open one with its options marked, the sentence it quotes
  in the breakdown, the first miss open on arrival, the score in the
  figures. The elements print no key caps; Help lists them. The mock
  exam keeps its paper (below): it is sat, not practised.
- **The asking (問): one short question, a precise answer** (plan 131;
  the owner's "limited to small questions and only precise answers").
  It stands in the practice run's panel, over the rhythm, and it opens when the
  breakdown does — after the grade, comprehension on its results —
  because before that "what does this mean?" is the answer key. Sealed
  until then: the field drawn, disabled, under the line that says when
  it opens. A question is a line (200 characters), a sentence keeps five
  and a day forty; the answer is three short sentences at most, names the
  Japanese it explains in 「 」 with its reading, and is grounded in what
  is on the three panels — the sentence or the text, its translation,
  the learner's answer, the point, the tutor's review, the breakdown's
  words. A question off the exercise is declined in the learner's own
  words. The thread is the sentence's: the questions under 問 in the
  page's second ink, the answers under 答 in its first, the gold of the
  lit row on the mark; a line reopened from the list keeps its own
  thread. Enter in the field asks, and the run's Enter waits for the
  field to be left. The send is an arrow, named for a screen reader and
  on hover, because a laptop's column needs the room for the field.
  Nothing the learner typed is kept, and the mock exam never asks.
  **On a phone the asking is a page of its own** (plan 197, the owner's
  pick D of four drawn on the real translation run, entered from a button
  in the card): "Poser une question", under the breakdown's button in a
  graded card and not there before the grade, opens a full page over the
  run -- the run's head with ‹ Retour, the sentence pinned as a card, the
  thread, the field on the foot -- as a dialog and not a route, so the
  grade, the breakdown and the threads are where they were left; Back, Esc
  and the shell's back button close it. Comprehension's button is in the
  open question's detail on the results. The thread, the five a sentence
  and the forty a day are the desk's.
- **A graded sentence's breakdown is the analyser's, framed** (plan 160,
  the owner's pick A of five drawn on the canvas "Tsuji Breakdown Panel";
  every width, the phone's behind its toggle). The sentence line frames
  each rule on its words with a hairline in the grammar's green lifted
  toward the ink, and no number (plan 325, the owner's pick B of the
  canvas "Tsuji grammar highlights": the rule in hand, its card touched,
  takes the line's own green at a ring's weight and its words the
  tint), in a well of its own; under
  the translation the words, one row each, named as the dictionary names
  them (話す はなす where the sentence wrote 話し), glossed in the
  learner's language, the endings they were written with (ます, た) a
  quiet tag after the meaning; then a card per rule — the
  particles' markers and the constructions, in the sentence's order —
  with the words it is made of as chips, the word it attaches to unlit.
  A particle, the copula and a word a construction is written on with no
  card of its own are no rows: they are the rule's, and a row with no
  meaning was what 〜てはいけません's て and は drew. On the desk the
  explanation, or the Explain that buys it, stands on the panel's floor.
- **A door opens in the column, never over it.** A word, a kanji or a rule
  pressed in a docked breakdown opens its entry in that column
  (`SideLookup`), the sentence's line kept above it so the next word is one
  click, Esc or ✕ bringing the breakdown back where it was scrolled. The
  analyser's result is three columns (plan 134; since plan 242 the
  owner's pick C of the canvas "Tsuji analyser — the desk and Explain"):
  the Passage's lines on the left, each over its translation, the time
  over the marks at the row's end; the video edge to edge on the sumi's
  top with no arrows beside it (the bar walks the lines), the line as its
  subtitle over its translation and the player's bar as one sumi object
  to the column's foot, the line's words on one strip under it; and one
  panel on the right whose segment (the console's `Seg`) turns it between
  the word's card in the runs' band -- following the token walked to
  (←/→) and the word pressed -- the line's grammar, a point
  opening its lesson in that face with its ✕ giving the list back, and
  the line's construction, which Explain buys the first time the face is
  turned to: the line laid out as its blocks at `--fs-heading`, each
  named under it (a word by its gloss, a point's run framed in the
  grammar's ink under its number) and each a door to its card or its
  lesson, then the line's frame (*The construction*, plan 311),
  "Explain again" a quiet word under it and the asking right after (the
  owner's pick B of the canvas's "The Construction face").
  The segment is the way between them: there is no way back to look for,
  and Esc walks one step back. The bar and the segment are measured, not
  queried (`useLabelsFit`): too narrow for their column, the bar puts its
  track and clock on a row of their own and the segment drops the word it
  names. The desk's rail steps aside for this one screen, so the
  three columns have the window at the drawing's shares (270 | 676 | 400,
  the panel never under 20rem);
  under the desk the same result is a stage (plan 219, the owner's pick D
  of four drawn): no HUD and no tab bar while it is up, the head about
  the whole Passage (the way back, where it is, the song's deck), the
  video edge to edge, the line at display size in the middle, and a
  thumb's dock at the foot about the line alone (grammar, words, Explain,
  keep) over the transport. A screen under the shell takes the stage
  through `stores/stage.js`; the desk's rail never leaves.
  **The line and its translation fit between the video and the dock**
  (2026-10-20): the server cuts a line wider than two rows there where it
  cuts clean (`study/line_cut.TARGET_LINE_WIDTH`), and a line it could
  not cut, or a screen too short for two rows, is stepped down the rungs
  until the stage holds it -- `--fs-display-fluid`, `--fs-heading`, then
  `--fs-title`, the size of every other breakdown's words, its readings
  and its translation a rung down with it (`useLineFit`). Measured, never
  guessed from the line's length; past the floor the page scrolls behind
  the dock, as a tall card does.
  **Folded, the picture's room is the Passage as lyrics** (plan 316, the
  owner's picks V2, C and D2 of the canvas "Tsuji analyser — the video
  hidden, the lines as lyrics"). The video folds away on both widths --
  the desk's fold on its bar, lit while it holds; on a phone a pull
  hanging from the picture's foot, a tab of its sumi, the same button at
  the top of the lyrics bringing it back -- and the player stays mounted,
  playing out of sight: a destroyed one cannot report the clock. The room
  holds every line (`components/analysis/Lyrics`), each over its
  translation (the Affichage sheet's switch says whether), the one in
  focus drawn as its subtitle at the heading size, its readings, rules,
  grammar and sung sweep kept, the others in the panel's soft ink (a rung
  down on a phone), each a press that plays the video from it. A line
  walked to there -- pressed, skipped to, stepped to with ↑/↓ -- keeps
  the lyrics following the song, where with the picture up a stop picked
  holds the line; the list holds the line in focus a third of the way
  down its own box.
  On a phone the sumi grows from the head to the dock, the stage the
  screen's height; on the desk the lyrics take the route map's column
  too, each line's time before it, and its search, filters and pins come
  back with the picture. The reference's coloured ground was not taken (a
  line's pigment is never a fill), nor a third ink for the lines sung:
  the lines either side share the soft one.
  **A song is lyrics from the start** (plan 317, the owner's pick S1 of
  the canvas "Tsuji analyser — a song from an audio file", and plan
  317b's picks L2, N1 and E3 of its later rows). It comes in through a
  sheet of its own -- on a phone the ♪ row of the entry line's ＋; on the
  desk the fourth platform, and a song dropped on the page: the one
  button that picks a song and what it takes, then the song as one row
  (its mark, its name over its length and kind, Changer), the lyrics if
  the learner has them, three lines tall with what they are for as
  their placeholder, and Transcrire, with two quiet lines under it
  saying where the audio goes and where the song stays. While it is
  heard it waits at the head of the shelf, its file's name over the
  word and the three dots, a row that opens nothing. It has no
  picture, so its Passage is the lyrics on both widths, with nothing to
  fold, and plays from the learner's own file; where the picture would
  be, the song's name in the station's ring and, on a phone, its clock,
  over a track that stands in from the edges as the lyrics do (the
  desk's bar prints the clock). Reopened where that file is not, the
  transport's place holds the one action that brings the sound back,
  the file asked for again, and a line saying why; the lyrics stand
  meanwhile. The desk's four platforms share the column's one width at
  the term's tracking, as the panel's tight faces do.
  A typed or photographed Passage has no video, and its sentence takes the
  video's place (plan 161, the owner's picks B and B′): the sumi object to
  the middle column's foot, the sentence at `--fs-display-fluid`, its
  translation under it once Explain has bought it, Explain under that; no
  card beside the words, the entry being that card and its deck action on
  the word's row; one sentence's words over its grammar on the left,
  several sentences' words under the sentence; every panel as tall as it
  holds. Its panel has two faces, the word's card and the construction
  (plan 242), its grammar keeping its own column.
  Before a Passage, the analyser is the learner's passages (plan 136, the
  owner's pick C of three drawn directions): the one console over a card
  each, and the intake the column beside them at a phone's width -- the
  four sources on one control, the video's a column with one filled
  action (the fetch where the server can, else the bookmark's setup until
  it has been used, else the video on YouTube). A file dropped anywhere
  on the page is taken by the intake that reads it. Under the desk it is
  one line to paste into over a row per passage, and beside the field
  one ＋ for every other way in (plan 317b, the owner's pick E3): its
  sheet names each -- the photo, the video, the song, a subtitle file --
  over what it takes, a row opening its intake's sheet in its place or,
  for the subtitle file, the picker. The line's field keeps its own
  words on one line, which four doors beside it no longer left room for.
  A deck's Browse and More open in the deck page's slot, a
  gate lesson's rival in the run's side, the grab's walkthrough in the
  intake's place, a kanji's readings in the entry's own place, the iOS install
  steps in the settings page (plan 120). A panel that takes a column's
  place (Browse, More, the walkthrough, a deck's card form) wears
  `DeskDock`'s caption and the entry's own roundel ✕ over the phone's own
  body, and the column's tenant comes back on ✕, on Esc, or on the lit chip
  that opened it pressed again. The dock takes the focus in (the field to
  type in, else its caption) and gives it back to what opened it; a door
  opened from a breakdown or in the dictionary's dock does the same, the
  entry coming back where it was scrolled (plan 123). A dialog is kept for
  what must interrupt: a
  confirmation (the deck's deletion, taking a followed deck, unfollowing,
  a level change, the exam's finish with blanks and its way out), an
  import, a creation that leaves the page (a new deck), a report, a
  refusal (the offer, a run stopped at an empty balance), a failure the
  learner has to answer (a paper that did not submit), the question an
  action asks before it can finish (which deck to mine into), and a guide
  note. The rail's own doors — the balance, the pass's back — stay dialogs
  too: they are the chrome's, open the same over every screen, and no page
  has a column that is theirs. Sheet by sheet, with the reason for each:
  `docs/design/desk/README.md`, "Dialogs on the desk". A kept dialog is
  drawn for a desk (plan 123): it opens on its way back (Cancel, the way
  out), never on the irreversible act; its actions share a row; a ✕ stands
  where the body has no way out of its own; and the rail's own sheets stand
  beside the rail at the side column's width.
- **Comprehension is sat, not scrolled.** The text stands whole beside
  its questions.
- **The mock exam is a booklet and its answer sheet** (模試, plan 200,
  the owner's mix of the canvas "Tsuji — the mock exam on the desk").
  *The papers:* the grades are tabs across the head, each with what is
  sat of its papers; the paper to sit next is a card the page's width —
  its names and figures, its parts drawn as the line it rides (a leg
  per part as long as its questions, a stop per question, each named as
  the booklet names it, with what it asks while there are three legs or
  fewer), the gate, and beside it a question of its kind as the paper
  prints it; the grade's other papers stand in a row under it (one
  pressed swaps into the card), the grade's record at its end. *The
  paper* opens on its cover with the clock stopped — its names centred,
  its parts as a table of contents, the gate (Enter) — and the blank
  answer sheet already in the side. A question is a page of the
  booklet: the part's plate (問題3), its name and what it asks in the
  learner's words, the page's number; the question alone, its answers
  printed under it in the sheet's bubbles, round as the phone's (four
  across when each is a few signs, two when a few words, one a row past
  twenty; two at most once marked); the page turning in its foot (←/→,
  the neighbours' numbers). A listening question's ring stands under
  it with its clock, its Space and Replay to its right.
  A passage opens the booklet on two pages, the text on the left
  standing while its questions turn on the right. The side is the
  answer sheet (解答用紙): the clock and the count over each part's rows
  reading down two columns, a row its number and its ovals, filled in
  the pencil's ink (`--text-primary`); an oval answers its question and
  opens it. Finishing with blanks is asked in the sheet, not over the
  paper — the blanks to go back to, what a blank costs, the first blank
  focused — and the owed rows dash their ovals in the warning's ink.
  *The result* hands the sheet back marked — the right oval filled in
  the verdict's green, a wrong pick filled in the danger's red, the
  answer a blank owed ringed — under the score against the practice
  target, and beside it the page of the question open, ←/→ walking the
  misses ("miss 2 of 9"); both columns the window's height, the study a
  panel under the page (bought on a press, its body scrolling inside
  it) and the way on at the column's foot. None of the three prints a
  title. The paper's
  ink is `--line-exam` mixed toward the text ink, as every exam number
  is, never the raw pigment.
- **The way up is a crumb, and the rail is the way around.** A screen's ‹
  way out to a place the rail opens (a gate, the lit gate's stations) is
  not drawn on the desk; any other is a small crumb over the title, never
  the phone's pill in the bar's corner. A way out is written as `<Leave
  to>` when it is a place, which is how the bar can tell. A run keeps its
  pill: it has no rail.
- **`/` is the dictionary's search from anywhere the rail is**, and the
  Dictionary gate prints the key. The shelf's list (plan 154) is the
  index field over the types as glyph chips with their counts, a row per
  deck (its glyph, its name, its cards and whose it is, what it is due),
  the open one on the card's surface with its type's rail, and the two
  doors at its foot. The deck's page, past a hairline, is one column: its
  head (the roundel, the type and the count as a caption, the name, Edit
  — the selection — and More); its cards as four figures in a hairline
  lattice, due, new, learning and mastered, each card's `state` from the
  server, four across or two by two, never three and one; its modes as
  cards, each with what the day's queue holds for it; its first six cards
  as a table on the page's ground, each with its state, and the way to all
  of them; and at the foot Add cards beside the one filled action — the
  deck's lanes of the day's queue ("Réviser 12 cartes"), or, with nothing
  due, its first mode. The card form, Browse and More take the modes'
  place (it was the page's second column until the shelf stood beside
  it). Both columns are the window's height and nothing leaves it: the
  list's rows scroll between its console and its doors, the page's
  cards between its head and its foot, so the ride is always on the
  screen. A page too narrow or too short for the mode cards (measured,
  `useBoxSize`, since the desk's sheet answers one query) sets its modes
  as a row of chips over the foot; a narrow one also sets Edit as its
  pencil, Add as its short word and a card's reading under its word. A
  new deck is a dialog over the shelf that ends on the new deck's page,
  its first card's form open (plan 123).
- **A sheet is a dialog.** The bottom edge is where a thumb is; on a
  computer it is a long way from the pointer. The same panel is set in
  the middle of the screen — every corner, no handle, a fade. Only the
  sheets that interrupt are left to be drawn so (above).
- **A run still leaves the chrome, and prints its keys.** The rail goes
  as both bars go. The digits that rate and answer and the space bar that
  turns the card are drawn where they act — a cap in each rating tile's
  corner (reversed, as the handler reads them: 1 is the best, at the
  right), the choice's index as the digit that answers it, "Espace pour
  révéler" — because on a desk the hands are on the keys; on a card run's
  panels (plan 126) only the card's "Espace pour révéler" prints, since
  the card panel lists every key and the digit stands on each verdict's
  tile. A whole session
  needs no pointer (plan 115): Enter departs from Today's gate and takes a
  finished run's one filled action, Esc leaves a run (never over a dialog,
  never when a docked entry has taken the key), C shows the choices, A–D
  or 1–4 then Enter answer a comprehension question, Space plays a
  listening clip, Ctrl/⌘+Enter analyses; a reading, a translation or a
  dictation line goes type, Enter, digit, Enter (plan 123). Every cap is
  printed on what it presses (`.desk-kbd`) and named in
  `aria-keyshortcuts`.
- **Esc belongs to the innermost thing that holds it** (plan 123): a list
  open in an entry, a door opened inside a docked entry, a dock or a
  lookup in a column, the level-up's pass — and only then the run. A field
  with text in it spends the first Esc leaving the field. The run's head
  stops printing its Esc while a door holds the key, since the cap would
  say "leave" while Esc closed the door.
- **Lists are walked one way, and places are links** (plan 123). Every
  list beside a page — a station's stops, the grammar points, the tiers,
  the library's shelf, the exam's marked sheet, Settings, Browse's results — is
  one tab stop, walked with ↑/↓, Home and End, Space opening the row; the
  dictionary's grid is one stop walked in two dimensions, ↓ from the
  search entering it. Everything that is a place is a link wearing its
  button's face: Settings' pages (replacing, so seven pages looked at cost
  one Back; the pass's fields and the list's rows are one walk), the shelf's decks, a radical page's tiles, a bar's way up,
  the profile's halls and lines. A radio group is one stop whose arrows
  move and check — or move alone where a choice is a save or a question
  (the level, the pace, the hour, the rating scale), Space choosing — and
  every hover has its focus twin.
- **A copy and a pointer get what they expect** (plan 123): a selection on
  a card is not a turn, ruby readings stay out of a copy, the retention
  line answers a mouse passing over it, and a screenshot goes into the
  analyser by paste or drop.
- **A guide note stands beside its anchor.** An anchor in the rail has its
  note to its right, one in a side column to its left, and one in the page
  on the anchor itself, as wide as it between a column and a card; the
  notes that teach a key or point at something say so on the desk (the
  `…Desk` copy — no "tap" is printed there). → and Enter go on; Today's
  stops walk down the rail first (plan 123).
- **First contact is the crossroads** (plan 163; the owner's pick D of
  the canvas "Tsuji — onboarding, new directions", with option 3, 空の弧,
  for the hour; plans 122, 140 and 155 before it). 辻 is a crossroads, so
  first contact is drawn as one, on the paper whole: plan 140's sumi
  column down the left edge, and the rail's masthead at its head, are
  gone.
  - *The Welcome is the crossroads itself.* 辻 in its hub right of the
    paper's middle — the app's name — and out of it the app's seven
    lines, each in its pigment to its sign and its name (the kana, the
    words, the kanji, the grammar, reading, translation, dictation), and
    the eighth road, gold, running left to the way in at the paper's
    margin: the promise over Board, Board a rung under the paper's middle.
    The corner holds the other way in, a plain button: Log in stands the
    sign-in in the promise's place — Google, the two fields in the page's
    wells, its own action where Board stood, ‹ back to the promise under
    it — and the corner then offers Board. A pass that could not be issued
    opens it on Sign up, both sides named. The drawing is the paper's own:
    the lines as long as the paper leaves them. The phone draws its own
    crossroads down the screen (plan 168).
  - *Three places never move.* The question at the paper's top-left
    corner at the display rung; the journey a strip of named stops at the
    floor's left end, on the line Back and Continue stand on (the ones
    ridden filled, the one asked lit with the phone track's gold ring, a
    stop behind a door back to its question while there is a way back,
    the answer given said in its name rather than printed); the floor in
    the bottom-right corner, Back beside Continue — a ticket wide, giving
    way before it meets the strip. The strip stands outside the cars, so
    it holds still while a question pulls.
  - *Each question draws its answers as the thing they are*, out of a
    hub that prints its place on the strip. The name is the first
    station: its plate, a pole down to the hub, the line leaving it for
    the next stop. The six reasons are six roads out of the hub to their
    pictograms in rings, the pick's road in gold. The kana are the two
    words, large, over a tree to the four answers, each drawn as what it
    reads (a word read a solid chip, one not yet a dashed one); the
    reveal reads each word sign by sign and names the first stop and its
    day. The level and the goal are one line climbing a step a level from
    the hub — the novice's stop, then N5 up to N1 — the pick called out
    ("You are here", or the arrival's month). The lines are three cards
    in their pigments, each with what it carries on this ride, under the
    kana's ticket (on every ticket, so no answer), the arrival's month
    under them. The rhythms are four roads out of today on one calendar,
    each as long as its ride. The hour is the day's arc — sunrise at the
    left, noon at the top, night at the right, 朝 昼 夜 on it as stations
    — the train riding it a half hour at a time, dragged or by its keys,
    over the departure board in the bowl. The plan is the ride to scale,
    today to the terminus, every stop where its day falls, and under a
    rule what the terminus holds beside what the ride is for. A guest's
    account is its form beside the ticket it keeps, the route printed on
    it and the welcome's credits on its stub; riding on without one is
    offered under the ticket. Every drawing is measured off its own box,
    so it fits a laptop's 1100x800 and a wide window alike.
  - *Every answer keeps its key.* Its digit in the slot its check is read
    from, turned over to the gold check once picked; Enter goes on from
    any step; the digits pick (a level its own number, N5 on 5, the
    novice's stop on 0); Esc does nothing — the way out of the boarding
    signs the guest out. Building is skipped and the pass's own screen
    folds away: the plan is the last screen and enters the station,
    unless a guest is offered the account first, which then enters. The
    first ride after it stands on the runs' three panels (plan 133).
  - *The desk's pull is a short one* (plan 155): the leaving car a rung
    (`--sp-9`) the way it goes, fading, in 180ms; the arriving car the
    same rung from the other side once it has all but gone — never two
    questions read over each other — settling in 520ms, its answers a
    beat apart behind it; Back runs both the other way. A full-width pull
    across 1,200px of paper was a smear, not a train. The leaving car is
    kept until the arriving one's answers have landed.
  - *The wait is drawn on the paper.* Board pulls the way in, the hub and
    the map a rung to the left, fading, and the boot screen's dots are
    drawn alone on the paper's middle a beat after the press — first on
    the Welcome while the pass is issued, then carried on by the wait
    after it. A pass that could not be issued brings the Welcome back.
    The plan's arrival signboard stands on the paper's middle with its
    scrim over the paper.
  - *A field's focus is one edge*: the name (and the account's two
    fields) take 1.5px of the pass's gold when typed in, with no second
    ring outside it, and rest on the answers' hairline, filled or not.
  - *A hover is the name field's edge and nothing else*: an answer
    under the pointer takes the name field's 1.5px of gold on its own
    ground — no wash, no lift — while a pick keeps its wash and its
    check, so the two never read alike; the sheet's bare `button:hover`
    brightness, which lit a paper tile cream and a picked one yellow, is
    cancelled on the boarding and on the Welcome's plain buttons.
- **Every desk rule is in one place.** The last section of `index.css`,
  one media block, names written nowhere else; `src/desk.css.test.js`
  holds it. Never write a desk rule anywhere else, and never let a phone
  rule be desk-aware: the line is the only door.

- **One `<h1>` per screen**, and it is the object that names the place — the
  station plate, the pass, or the screen's bar. A plated screen never prints
  a second heading.
- Section headings are `<h2>` (`SectionHeader`), and only on a block that
  does not name itself.
- **A screen may be composed of inserts instead of sections, and then it
  prints no `SectionHeader` at all.** The profile is the worked example: the
  pass is the `<h1>`, and every block beneath it is an object that names
  itself — the doors to 統計 and Settings straight under it, a stamp sheet
  titled with its month, a lattice of records, a ledger whose rows carry
  their own roundels, a 番付. **A block that needs a heading to be legible is
  not finished** — give it the mark that names it, the way each ledger cell
  carries its own roundel and 線 name instead of sitting under a "Lines" title.
- **Settings opens on the pass, printed with its contract** (plan 139). The
  profile's card (`.pass`) with the route where the holder goes — the
  level it boards at → the destination — and the fields a 定期券 prints
  where the balance goes: service, daily ride, lines, and the validity in
  the pass's gold. Every printed field is the door to the page that
  changes it; the validity opens nothing, being what the rest add up to.
  The daily pace is one field: it was on two pages over one number. Under
  the card the rest is a list whose rows **draw what they are set to**
  beside their words (`RowSpecimens`: the theme's grounds, the mixer's
  levels, the rating bar's dots, the reading pace's clock). Plan 182 laid
  the rows out by their edges: a glyph in one column at the left, the
  name over what it is set to, the drawing in a slot of one width at the
  right (so the drawings stand in a column whatever the words say), the
  rows in three cards by what they are for -- the app, the study, the
  learner -- and the pass apart, set apart by the gap and never by a
  caption. Every page draws what it sets:
  each stop ahead with the date the service reaches it, each service as
  a line to the destination on one time axis with the learner's own pace
  of the last fortnight dashed beside them, the themes as screens at
  thumbnail size (drawn from the inks that do not flip, so the light one
  stays light under the dark theme), a language saying the gates' names
  in itself, the three rating bars as the bar itself (`RatingBar`'s
  `specimen`), and each reading pace as the reading run's clock at the
  length it gives a short sentence (`ReadingTimer`). A choice's consequence is printed beside it before it is
  made, never only once it is chosen. A selection in Settings is a gold
  ring, the pass's metal. Sign out is printed once, on the account page,
  whose second half is the learner's data.
- **The two gates hang one plate per line** (plan 094, `LinePlate`): the
  roundel, the name in the learner's language and nothing under it, the
  section's aside at the trailing edge (a due count), a foot, and the
  line's pigment as the 4px stripe along the bottom. The name is left-flush
  beside the roundel and ellipses before the aside moves, so a chip never
  pushes one plate's title off the line the others share. The foot is what
  a real 駅名標 prints under the name: on a Learn line the stop reached in
  the middle with the stop behind and the stop ahead at the edges, the
  stripe filling with the leg being ridden (on a Practice platform the
  learner's grade between what they did there and the share right, plan
  254; the five grades its trains left for, before plan 225). Chosen from
  five directions drawn side by
  side (plates, the platform card, the map upright, the ledger, the next
  train), and drawn without the reading and the caption the mockup gave
  it — a plate that prints かな over Kana over KANA names one thing three
  times. On a phone the column takes the gate and every plate gets one
  share, the shelf too. On the desk the lattice takes the window the same
  way, and the plate's body grows into the room: the whole line upright on
  Learn (plan 130, "The desk" above), and on Practice the platform's own
  exercise in a well under a line saying what it asks (plan 165). (Its
  gate was painted for a while, plans 225 and 244, until plan 254 hung
  the plates again.)
- **A line with stops is how this app draws distance**, and it is one drawing
  shared by two places: the level picker's route diagram and the pass's ghost
  track. Same parts
  every time — a rail, a filled run behind you, stops with labels, your
  train between two of them. Reach for it over a bar whenever the axis has
  named waypoints; keep the bar for a span that is only a percentage.
  The pass's track draws those parts its own way since the 区間・新幹線
  round (2026-09-25, the owner's pick of drawn options): the rail is cut
  into legs, one per level, and a stop is the cut at the end of its leg
  with its name under the line, passed in the state's ink, the next in
  full ink; your train is a Shinkansen in profile standing on the legs,
  its nose at your position, waiting on a siding before 発 until the
  first item is done, and the siding fills with the run once it has left
  (`components/journey/GhostTrack.jsx`). Since plan 174 the promise is the
  same train as a dashed ghost above the line, with no word on it, and the
  card's back on a phone and the desk's journey body draw the one line in
  their own inks.
  **A stop stands at the END of the leg it names, and the line opens at
  初, the novice's stop** — so reaching a stop is finishing the thing it is
  named for, never starting it, and a learner who has done nothing is drawn
  standing at 初 rather than on the first level's platform. The desk's
  stripe reads the same rule (`domain/lineProgress.stopsAround`). The phone's
  folded plate (plan 291) names no completion: it names the stop it opens,
  the station's own "You are here", and that stop's figure, because a plate
  whose foot said « Débutant » over a level 87% done, and opened the next
  one, said two places at once.
  Three rules the 進捗が主役 round settled on the pass's copy of it, and they
  hold wherever the drawing goes: your train **rides above the rail and reaches
  it on a stem**, so the x it claims is exact and it never covers a stop — a
  floating car cannot say which side of a stop it stands on; a second mark that
  stands against it (a promise, a target, where you *should* be) is a **dashed
  marker across the rail**, never a second car on a second lane, because a line
  has no width to collide with and so needs neither a lane nor a caption saying
  which car is which; and where the two marks disagree, **hatch the stretch
  between them** in the state's pigment — the shortfall as an area, not a
  bracket the reader has to measure.
- **A backward-looking screen stays backward-looking.** The profile is a
  record of what was done. A goal
  measured in weeks belongs on the pass's back, where the ghost train already
  measures it, and the day's work belongs at the fare gate. A door to a
  page that looks ahead may stand in the holder, as the agenda's does
  (plan 202), so long as its figure is what the page holds (the week's
  hours) and never what is next.
- Four column widths — and, on the desk, the rail's `--desk-rail-w`
  (256px) beside them, the canvas grown to `--desk-board-w` (1240px), a
  second column at `--desk-side-w` (360px) and the dictionary's entry at
  `--desk-entry-w` (440px, plan 128): `--board-w` (1040px) for the station column,
  `min(1240px, 100%)` for a plated selection screen, 720px for unplated prose,
  and `--card-w` (640px) for the study card column — the quiz prompt card,
  its progress bar, its MCQ list and its rating bar all share this one
  number, narrower than any of the other three on purpose (a single kana or
  kanji does not need a 1100px-wide slab). The drawing quiz sits in the same
  column since its stroke-order reference moved onto the board; it once
  carried 700px for two panels side by side.
- Japanese text carries `lang="ja"`. Always — it selects the right font
  fallbacks and it is how a screen reader knows.
- A chevron terminating a card or row is centred against the **full height**
  of that card, never against its first line of text.
- **The first ride** (plans 097–100) is the stage's first use and the
  gates' first opening, and it adds no screen of its own kind: `.ride-*` and `.guide-*` are its two
  namespaces, and everything a lesson draws is the production component
  fed a literal (ADR 0017). The one screen the rides own outright — the
  done screen and the pass plate — is the stage with its words centred by
  two grow-only spacers and its one filled action on the floor, the
  boarding's own room.
- **The short desk (低, plan 169).** A laptop's window is wide enough for
  the desk and often not tall enough for it: 1366×768 or 1280×720, less
  the browser's own tabs and address bar, is 600–660px, and the desk was
  drawn at 800. Under 800px tall (`DESK_SHORT_QUERY`, nested inside the
  desk's own query, so a phone never reaches it) the desk answers in the
  density contract's order: the room round a thing gives way first (the
  rail's masthead and pass, a run's columns, the boarding's drawings, a
  plate's head), then a drawing draws closer (the verdict tiles, the
  specimen, the lines' cards), and a column that still holds more than
  the window scrolls — nothing is crushed or cut. A card never gives
  down under what it holds. A run's four choices are an answer sheet,
  two by two under the card, the tiles held at the column's floor; the
  exam's booklet page takes its air a rung closer, so its foot stands
  above the level bar; a drill's card stands beside its boxes or its
  board. A station page
  stands at its own height rather than the window's. The `short` test
  lane (1280×600) holds all of it.

## Dream lake (夢の湖, plan 360)

The app has a second style. Everything above describes the **station**, which
is what the app wears unasked and stays the default; **Dream lake** is the
owner's pick A of the canvas "Tsuji — Y2K handheld skin": a handheld console's
menu from around 2000, in glass, gel and chrome, over a pre-rendered lake at
dusk (at noon by day). It is chosen at the boarding's first question, where a
short animation shows the two, and in Settings › Display. The words, the order,
the DOM and every rule on this page about what a screen says hold in both: a
style is a **look and its sounds**, nothing else.

- **One switch.** `<html data-skin="dream">`, beside `data-theme`: each style
  is drawn by night and by day, so there are four looks and two answers. The
  station carries no attribute. `stores/skin.js` keeps the choice as the
  language is kept (device first, account after, nothing but the learner's own
  pick moves it), `domain/skin.js` names the styles.
- **One place.** All of it is one section of `index.css` ("夢 — Dream lake")
  and its desk's share in the desk's section. Every rule opens on the
  attribute, and nothing outside asks for it (`src/skin/skin.css.test.js`), so
  neither style can move the other.
- **Tokens first.** The section re-names the station's tokens (inks, grounds,
  lines, the metal, the radii, the faces) and that is most of the style. A rule
  after them is for a material a colour cannot say, on the objects it names,
  and never for a layout: a new screen written on the tokens is right in Dream
  lake before anyone looks. **A new component still gets looked at in both.**
  A token given to it keeps its meaning and its contrast: the ink and ground
  pairs are held to 4.5:1 in all four looks (`contrast.browser.test.jsx`).
- **The materials**, each a `--dream-*` token: smoked **glass** (milk by day)
  for what a page is made of; the lime **gel** for what is pressed to go and
  for what is lit, where the station has gold; **chrome** for what is held up
  (辻, a level's figures, the lit tab); a **lit screen** in a bezel for the
  card being studied, always read in the day's inks; moulded **keys** for what
  is pressed to answer: the ratings, a bead of light in each, an exam's and a
  question's choices, a game's kana and tiles. A line's pigment is its bead, its ring and
  its bar, as in the station. Glass and gel are gradients: a gloss is lightest
  at the top, and what is written stands off it.
- **What is on is lit, one of two ways (plan 368).** A chip, a choice of a few
  and a run's round switches are on as a lamp is: pale lime through and
  through (`--dream-on`, its ink `--dream-on-ink`). A key that is on (a hint,
  an answer taken) keeps its plastic and lights up from inside, its rim lime
  (`--dream-lit`, `--sel-line`, `--sel-ink`). A wash (`--sel-wash`) is aqua by
  night: lime laid thin over navy is olive, so lime is never a see-through fill.
  Each ink is held to 4.5:1 on every stop of its light
  (`contrast.browser.test.jsx`).
- **A tube of light is a share.** One lit from end to end says done, so a line
  with no share to tell (Practice's) carries none: its orb is its light.
- **What is read stands on a lit screen**: the card, an exam's page, a
  subtitle, a conversation, a sheet of practice. One selector lists them (the
  one that opens on `:root[data-skin="dream"][data-theme="light"],`) and turns
  every ink inside to the day's: a new surface of that kind is added to it (or
  given `skn-lit`), never inked by hand. Its corners are the style's own two,
  `--r-frame` for the glass round a screen and `--r-screen` for the screen.
- **A screen has no flat panel, and no scene falls back to the station**: a
  sheet, a dialog, an offer, the ticket gate and the train's doors are glass
  and plastic here, and a strip under the thumb fades into the ground. The
  page's scrollbar runs on the ground's own edge.
- **A shadow is whole.** A box that scrolls cuts what is drawn past it, and
  the station, which hangs little, never shows it: here a card's shadow or a
  button's glow ends in a straight line. The box is given the room (a run's
  column on the desk, a boarding's body), never the card a smaller shadow.
- **The faces.** M PLUS Rounded 1c for everything read, Zen Dots for the ten
  digits alone (`--font-figure`), DotGothic16 for the small captions a console
  set in pixels (`--font-dot`). A station's code in its orb is letters, so it
  is set in the rounded face. A specimen, the kana or the kanji being
  learned, keeps the station's face (`--font-jp`): a shape is learned in it.
  They are fetched only by who wears the style (`skin/faces.js`).
- **The places.** The lake behind Today and the Welcome: the platform with its
  sign and its lamp, a maglev coming in along its beam, Fuji on the far
  shore. It is composed round what stands over it: on an ordinary screen
  nothing crosses the train, and only a short one loses the sign under the
  gate. A change to Today's or the front door's layout is looked at against
  it. Ribbons of light behind every other page, and the same ribbons on fire
  under a duel's race. The lake, the ribbons on fire, the disc, 辻 in chrome and the chrome
  digits are pictures built by `frontend/scripts/dream-lake/` (its README);
  the scene is ours, and so is every shape: nothing here copies a console's
  own menu, marks or button glyphs.
- **The places are alive.** The lake is laid back from the parts it was
  rendered in (`station/DreamLake.jsx`) and each moves as it would there:
  the train runs along its beam in the picture's own perspective
  (`print/dreamTrain.js` has its camera, in metres), holding it in its skirt,
  the people behind its glass looking up now and then. **One perspective**:
  the platform, its tiles, its bench and its sign are turned to run along the
  line, so all of it closes on the place the train comes from; and a car is
  drawn at about the size it is seen, never much larger, or its windows
  glitter as it comes. By night its windows light the beam, the piers and the water it
  goes by; the water gives back its light on its ripples and the desk's tiles
  the train itself. The clouds are photographed ones and go as slowly as
  clouds do, a third of a pixel a second: what is seen of them is that they
  billow and fray, one moment growing in over the last. Three mills turn far
  out on the water. The brightest stars and the far windows breathe by turns, the mist goes along the
  shore, the waves melt one into the next; a star falls now and then, and by day
  a few gulls go by. **One light falls on all of it**, from the right, on Fuji
  as on the clouds and the train, and what moves lights what it passes. The
  ribbons go by behind the pages (`chrome/DreamFlow.jsx`), and **stop on a
  stage**, where someone is reading a card. Slow, and one thing at a time to
  look at: the train is the event, about once in forty seconds, and the lake is
  left alone between two. **The compositor does all of it**: a transform or an
  opacity, never a script's frame, never a colour or a shadow, looped by the
  Web Animations API (a CSS loop wakes the page each time it turns), inside a
  phone's budget for textures, held over the whole of Today
  (`TodayScreen.textures.phone.test.jsx`): each thing that moves in it is one
  picture alone, cut to the size it is seen at, and what is not to be
  seen is put aside and never only made transparent. Under reduced
  motion it is the still picture, the train where the canvas drew it. On a
  day with nothing left the last train has gone, as in the station's prints.
- **The public page wears it.** `/` opens in Dream lake, the station one press
  away in its footer (`frontend/landing/dream.css`, its README, "The two
  styles"): the same tokens, the same lake seen the other way, photographs of
  the app itself in its frame. A visitor who boards from it boards in it, and
  is asked which style they want at the first question.
- **Where a component forks**, it is for a scene that is another picture, not
  another colour: the level-up (`DreamLevelUp`, on the station's clock, so the
  same score fits), the Welcome's front, Today's print (`print/dreamLake.js`).
  `useSkin()` is asked there and nowhere a rule would do.
- **The two styles drawn small** (`SkinScene`, in the boarding and the
  settings) carry their own colours, since each has to look like itself
  whatever the app wears: a change to the gate, the bars or the dial in either
  style is made there too.
- **The sounds** are a second table, `lib/audio/recipesDream.js`: water, glass
  and small electronics in D, one voice a moment, levelled against the
  station's (`scripts/measure-voices.mjs`), so the mixer means the same in
  both. The learner's choice in Settings › Sound is the station's palette and
  waits there. A sound scored to a scene's clock, or a place's own (the doors,
  the flaps, the exam's warning), is the station's in either.

## What not to do

- Do not create a new stylesheet. One file, namespaced selectors. The one
  exception is outside the app: the landing page (plan 167,
  `frontend/landing/landing.css` and `dream.css`) is a static page that cannot load
  `index.css`. It copies the tokens it uses, and a test holds the copy
  equal. Its type, space and radii are those tokens; the few pixel figures
  it names are the canvas's columns and the device frames it draws.
- Do not invent a size, space, radius or tracking value.
- Do not use a line pigment for anything that is not a section — and check the
  object, not the hex; several pigments coincide.
- Do not use a state colour decoratively.
- Do not put a heading on a block that already names itself.
- Do not give a flush lattice a column count its content cannot fill.
- Do not put colour on chrome.
- Do not write a desk rule outside the 机 section, and do not make a phone
  rule aware of the desk — the 1100px line is the only door between them.
- Do not hand-copy a component's markup to get its look — use the component.
  Every near-copy in this app has drifted from its original within two
  features.

## The test

A new screen belongs not by imitating these specs but by **reusing the
components that already encode them**. `Bar` is the same masthead on every
tab screen; the platform card is shared by modes, tiers, themes, decks and
exam papers; one contactless mark renders at three scales. The repetition
*is* the design.
