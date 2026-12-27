# Keywords for the landing page (plan 167)

What the public page at `/` should rank for, and where each term goes on
it. Researched 2026-09-29 for plan 167, the landing page. The rest of the
site, the measures and what comes next are in `plan.md` (plan 365).

## Method, and what it cannot tell you

No keyword-volume tool (Keyword Planner, Semrush, Ahrefs) was reachable
from the research session, so demand is **tiered, not counted**: read off
what each query's first page is made of (who ranks, which page types,
how many products versus guides) and off the "best app" round-ups that
the commercial queries return. Before the page ships, confirm the tiers
in Google Keyword Planner for FR, BE, CH and CA; after it ships, Search
Console's queries report replaces this file's guesses with real ones.

The page at `/` is French, with English at `/en`, Spanish at `/es` and
`hreflang` between them. That was chosen for a French-first market, which
the learners have since disproved: of those who chose a language by hand,
127 chose English and 113 French (December 2026). The address stays, since
links and indexes hold it, and a reader of any other language is sent to
the English page (`x-default`, plan 365).

## What one page can win

A product page ranks where the first page of results is made of product
pages. For the commercial queries ("application pour apprendre le
japonais") Google shows round-ups (ling-app, lingopie, voyagejapon,
htpratique, generationvoyage) and store listings; for the informational
heads ("hiragana", "kanji", "grammaire japonaise") it shows guides and
lists. So:

- **The landing page** targets the commercial terms, the brand, and the
  mid-tail where Tsuji is one of few products (the JLPT mock exam, the
  sentence analyser, dictation).
- **The round-ups** are won off the page: getting Tsuji into the
  French "meilleures applications pour apprendre le japonais" lists is
  worth more than any on-page change for that query.
- **The informational heads** are won by pages the app already has the
  content for (the reference, `plan.md`), not by the homepage.

## The map (French, at `/`)

Tier: demand, highest first (very high, high, medium, low). Competition:
how hard page one is for a new domain.

### Primary — the title, the H1 and the description

| Query | Intent | Tier | Competition |
|---|---|---|---|
| apprendre le japonais | mixed | very high | very high |
| application pour apprendre le japonais | commercial | high | high (round-ups, stores) |
| appli japonais / application japonais | commercial | medium | high |
| apprendre le japonais gratuitement | commercial | medium | high |

### Secondary — one section each, its H2 carrying the term

| Query | Intent | Tier | Competition | Section |
|---|---|---|---|---|
| apprendre les hiragana et katakana, alphabet japonais | informational | very high | high | Kana |
| vocabulaire japonais JLPT, vocabulaire JLPT N5 | informational | medium | medium | Vocabulary |
| apprendre les kanji, kanji JLPT | informational | high | high | Kanji |
| grammaire japonaise, grammaire JLPT N5 | informational | high | medium | Grammar |
| répétition espacée, flashcards japonais, Anki japonais | commercial | medium | medium | The method |
| préparer le JLPT, examen blanc JLPT, test JLPT en ligne | commercial | medium | **medium: few French products** | Mock exam |
| analyser une phrase japonaise, traduire mot à mot | tool | low | **low** | Analyser |
| apprendre le japonais avec YouTube / les animés | informational | medium | medium | Analyser |
| dictée japonais, compréhension orale japonais | practice | low | **low** | Practice |
| dictionnaire japonais français | tool | very high | high (Lexilogos, Freelang, Jisho) | Tools, in passing |

The three in bold are the page's best chances in its first months: the
query is specific, the searcher wants a product, and page one is mostly
courses, videos and English sites.

"Gratuit" is a keyword only while it is true. Today it is: the app is
free during early access, and the kana line is free for good
(`README.md`, "Free during early access"). The page says exactly that and no more, and the
FAQ's answer changes the day the pass goes on sale.

### Long tail — the FAQ, one question each

- Quelle est la meilleure application pour apprendre le japonais ?
- Par où commencer : hiragana, katakana ou kanji ?
- Peut-on apprendre le japonais seul ?
- Combien de temps faut-il pour atteindre le JLPT N5 ?
- Tsuji est-il gratuit ?
- Qu'est-ce que la répétition espacée ?
- Tsuji remplace-t-il Anki ?

Google no longer shows FAQ rich results for sites like this one (it
limited them to government and health sites in 2023), so the FAQ is
there for the queries and for answer engines, not for a snippet. Mark it
up anyway; it costs nothing and describes the page.

### The brand

`Tsuji` alone collides with a common surname and other brands (the
Tsuji culinary school among them), so the brand is never the title's only
anchor: "Tsuji" always travels with the category ("Tsuji, l'application
pour apprendre le japonais"). `Tsuji app`, `Tsuji japonais` and `辻` must
return the page first; the `Organization` markup and the store listings
naming the same site are what make that stick.

## English, at `/en/`

The English pages of results are far more crowded (Duolingo, WaniKani,
Bunpro, Renshuu, and round-ups on Class Central and Clozemaster), so the
English page leans harder on the specific terms:

| Query | Section |
|---|---|
| learn Japanese app | title, H1 |
| JLPT mock test, JLPT practice test N5 | Mock exam |
| Japanese sentence analyzer, learn Japanese from YouTube | Analyser |
| learn hiragana and katakana | Kana |
| Japanese grammar by JLPT level | Grammar |
| spaced repetition Japanese, Anki alternative for Japanese | The method |
| Japanese dictation practice, Japanese reading practice by level | Practice |

## Spanish, at `/es/` (plan 302)

A translation of the French page, as the English one is. The Spanish
results are held by the same names (Duolingo, Busuu) and by Spanish
blogs and course sites, so it leans on the plain queries a Spanish
speaker types:

| Query | Section |
|---|---|
| aprender japonés, app para aprender japonés | title, H1 |
| examen JLPT, simulacro JLPT N5 | Mock exam |
| aprender hiragana y katakana | Kana |
| gramática japonesa por nivel JLPT | Grammar |
| repetición espaciada japonés, alternativa a Anki | The method |
| dictado en japonés, lectura en japonés por nivel | Practice |

## The title and the description

```
FR  <title>Apprendre le japonais : kana, kanji, JLPT N5 à N1 | Tsuji</title>          (57)
    <meta name="description" content="L'application pour apprendre le japonais un
    peu chaque jour : kana, vocabulaire, kanji et grammaire revus au bon moment,
    dictées et examens blancs du JLPT.">                                             (155)

EN  <title>Learn Japanese: kana, kanji and JLPT N5 to N1 | Tsuji</title>
    <meta name="description" content="The app to learn Japanese a little every day:
    kana, vocabulary, kanji and grammar reviewed at the right moment, with dictation
    and JLPT mock exams.">

ES  <title>Aprender japonés: kana, kanji y JLPT N5 a N1 | Tsuji</title>               (52)
    <meta name="description" content="La app para aprender japonés un poco cada día:
    kana, vocabulario, kanji y gramática repasados en el momento justo, dictados y
    exámenes de prueba del JLPT.">                                                   (154)
```

## The store listings (ASO)

The store search is a second search engine, and the listing pages rank
in Google too. The same map, cut to the stores' fields:

| Field | Limit | Proposal |
|---|---|---|
| App Store name | 30 | `Tsuji : apprendre le japonais` (29) |
| App Store subtitle | 30 | `Kana, kanji, JLPT N5 à N1` (25) |
| App Store keywords | 100 | `hiragana,katakana,kanji,jlpt,vocabulaire,grammaire,flashcards,srs,anki,dictionnaire,japon` |
| Play title | 30 | `Tsuji : apprendre le japonais` |
| Play short description | 80 | `Kana, vocabulaire, kanji et grammaire du JLPT, revus au bon moment.` |

## After the landing: the pages that win the heads

The informational heads above ("hiragana", "kanji JLPT N5", "grammaire
japonaise") are where the volume is. They are answered by the reference
(plan 365, `frontend/reference/`), page by page; `plan.md` says which page
answers which search, and what opens next.
