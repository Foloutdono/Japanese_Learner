<p align="center">
  <img src="frontend/brand/icon.png" alt="The Tsuji icon: the character 辻 in cream on black, underlined in gold" width="120" height="120">
</p>

<h1 align="center">辻 Tsuji</h1>

<p align="center">
  <strong>Learn Japanese, from kana to reading real text.</strong><br>
  Vocabulary, kanji, grammar, reading, listening, speaking and mock JLPT exams, from N5 to N1,<br>
  in one app with one daily review queue.
</p>

<p align="center">
  <a href="https://tsuji.app"><strong>Try Tsuji →</strong></a>
  &nbsp;·&nbsp;
  <strong>English</strong> · <a href="README.fr.md">Français</a>
</p>

<p align="center">
  <img alt="React 19" src="https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black">
  <img alt="FastAPI on Python 3.12" src="https://img.shields.io/badge/FastAPI-Python%203.12-009688?logo=fastapi&logoColor=white">
  <img alt="PostgreSQL 16" src="https://img.shields.io/badge/PostgreSQL-16-4169E1?logo=postgresql&logoColor=white">
  <img alt="Supabase Auth" src="https://img.shields.io/badge/Supabase-Auth-3FCF8E?logo=supabase&logoColor=white">
  <img alt="Capacitor 8" src="https://img.shields.io/badge/Capacitor-8-119EFF?logo=capacitor&logoColor=white">
  <img alt="Installable PWA" src="https://img.shields.io/badge/PWA-installable-5A0FC8?logo=pwa&logoColor=white">
</p>

---

## Contents

- [About](#about)
- [What makes Tsuji different](#what-makes-tsuji-different)
- [Features](#features)
- [Content at a glance](#content-at-a-glance)
- [Screenshots](#screenshots)
- [Try it](#try-it)
- [Free during early access](#free-during-early-access)
- [How it was built](#how-it-was-built)
- [Engineering highlights](#engineering-highlights)
- [Tech stack](#tech-stack)
- [Architecture](#architecture)
- [Getting started (development)](#getting-started-development)
- [Deployment](#deployment)
- [Documentation map](#documentation-map)
- [Author](#author)
- [Credits and licence](#credits-and-licence)

---

## About

Tsuji is a Japanese-learning app for the web, iPhone and Android. It covers the
whole path from the first kana to the JLPT N1, in English, French, Spanish and
Indonesian.

I'm learning Japanese myself, at an intermediate level and working towards
the N3. For a long time that meant juggling several apps. Anki handled
vocabulary: it's powerful, but austere and slow to set up. Separate tools
for grammar and kanji never talked to each other. Duolingo is pleasant, but
too light to prepare for the JLPT. After months of study I still couldn't
read a real page of Japanese.

Tsuji is the app I wanted instead. Vocabulary, kanji, grammar, reading,
listening and exam practice live in one place, feed one daily review queue,
and lead back to real Japanese text at every step. It is being built as a
real product, and it also shows what one student can ship by directing an AI
coding agent.

## What makes Tsuji different

- **One path, one queue.** Kana, vocabulary, kanji, grammar and your own
  cards all feed a single spaced-repetition queue. A day's study is one list,
  not five apps.
- **Built to read real Japanese.** The Analyzer takes any text you type,
  photograph, or take from a video or a song. It splits the text into words
  with readings and grammar, marks which words you already know, and says what
  every part of the line does.
- **A station, not a menu.** 辻 (*tsuji*) means "crossroads". It is a
  *kokuji*, a character invented in Japan, and its five strokes draw the
  intersection it names. The app is designed as a Japanese railway station:
  - each subject is a line with its own colour;
  - screens are stations;
  - your profile is a commuter pass;
  - the day's reviews wait at the fare gate.

  The metaphor gives a dozen subjects one coherent map instead of a menu of
  menus.

## Features

Tsuji is organised into five tabs.

### Today
- **Daily queue:** every review due across every section, in one queue, with
  the day's share of new cards beside it. You can leave the new cards out for
  a day, cap the reviews, or spread a backlog over several days.
- **Missions:** three small goals a day and a few a week, paid in credits
  and XP.
- **Offline:** the app keeps the next seven days on the device. Answers given
  without a connection are sent when it returns.

### Learn
- **Basics:** a 14-unit course that opens the N5 with its first rules, words
  and kanji together.
- **Kana:** hiragana and katakana, sound by sound. You learn to recognise
  them first, then write them by hand.
- **Vocabulary:** 8,000 words graded from N5 to N1. Study by level, by
  frequency, by theme, or beyond the syllabus, from written form to meaning
  and back.
- **Kanji:** 2,383 characters by level, with stroke-order diagrams. Read
  them, then write them from memory. You can also study by radical, one
  family of characters at a time.
- **Grammar:** 752 points from N5 to N1, each with a guided lesson, a quiz
  that explains every answer, and exercises that go from choosing the right
  form to building it yourself.
- **Decks and library:** your own cards, typed in or imported from a
  spreadsheet, and decks published by other learners, ready to follow.

### Practice
- **Reading:** real sentences pitched at your level, chosen by JLPT level,
  by frequency or from your own cards. Read first, check after.
- **Comprehension:** short passages followed by questions, the reading half
  of the JLPT rehearsed.
- **Dictation:** hear a sentence at most twice and write down what was said,
  in romaji.
- **Translation:** put a sentence into Japanese yourself, then compare it
  with a reference answer and get your mistakes marked and explained.
- **Composition:** write a sentence with the grammar point you are given,
  and have it reviewed.
- **Conversation:** 111 written scenes. Choose a reply, translate one, or
  speak freely with an AI partner.
- **Kanji drill:** one to five kanji, written sixteen times each, on a sheet
  you can keep and share.
- **Speaking:** answer against the clock, or repeat a line and see your
  melody drawn over the app's. Recordings never leave the device.
- **Mock exams:** full-length, timed practice exams in the JLPT format,
  covering vocabulary, grammar, reading and listening. Scoring is unofficial.
- **Games and duels:** six solo games (crossword, mystery word, karuta,
  shiritori, kanji pieces and kanji cross), and two-minute duels against
  friends or ranked opponents.

### Dictionary
- **Dictionary:** look up a kanji, a kana or any of 212,000 words. Each
  entry shows readings, radicals, stroke order, examples, and whether you've
  met it before. Favourites keep the entries you want to come back to.
- **Analyzer:** paste text, take a photo, or load a video or a song. Tsuji
  splits it sentence by sentence and word by word, shows the grammar each
  sentence uses, and grades it by JLPT level. An AI explanation is available
  on request, and a shared library holds videos that are ready to study.

### Profile
- **Commuter pass:** your XP level, streak and progress, a weekly or monthly
  recap to share, and the leaderboards.
- **Statistics:** how well your cards are holding, week by week; how far
  ahead each card is scheduled; and where you're losing them.
- **Settings:** your level, goal and daily pace, what each card shows, a
  four- or six-button rating bar, a light, dark or system theme, and one of
  two styles: Station or Dream lake.

New learners start with a short onboarding, with no account needed. They pick
a style, say what they already know or take a placement test, choose a daily
pace, and take a guided first ride. Progress from Anki, WaniKani or Renshuu
can be brought over.

## Content at a glance

All content is organised by JLPT level:

| Level | Vocabulary | Kanji | Grammar points |
|---|---:|---:|---:|
| N5 | 730 | 103 | 103 |
| N4 | 663 | 144 | 145 |
| N3 | 1,787 | 391 | 167 |
| N2 | 1,756 | 420 | 167 |
| N1 | 3,064 | 1,325 | 170 |
| **Total** | **8,000** | **2,383** | **752** |

- For practice, there are 231 comprehension texts, 111 conversation scenes and
  200 mock-exam papers (ten for each of the four sections at each level).
- Every grammar lesson was drafted with AI, then reviewed continually by AI
  agents whose job is to find its errors. Each example sentence is checked
  to contain its pattern and to stay within its level's kanji.
- The dictionary covers 212,000 JMdict entries and all 13,108 KANJIDIC2
  characters, with 6,702 stroke-order diagrams from KanjiVG.
- The interface, the decks and the grammar lessons are available in English,
  French, Spanish and Indonesian. In Indonesian, some example sentences and
  dictionary entries still appear in English.

## Screenshots

These show the Dream lake style by day. The Station style and a night version
of each are a setting away.

<table>
  <tr>
    <td align="center"><img src="frontend/public/landing/app/en/aujourdhui-day.webp" alt="Today's review queue on a phone" width="240"><br><sub>Today</sub></td>
    <td align="center"><img src="frontend/public/landing/app/en/analyseur-day.webp" alt="The Analyzer breaking down a Japanese sentence" width="240"><br><sub>Analyzer</sub></td>
    <td align="center"><img src="frontend/public/landing/app/en/grammaire-day.webp" alt="A grammar lesson on a phone" width="240"><br><sub>Grammar lesson</sub></td>
  </tr>
  <tr>
    <td align="center"><img src="frontend/public/landing/app/en/conversation-day.webp" alt="A conversation scene in a ramen shop" width="240"><br><sub>Conversation</sub></td>
    <td align="center"><img src="frontend/public/landing/app/en/pratique-day.webp" alt="A reading exercise, checked" width="240"><br><sub>Reading practice</sub></td>
    <td align="center"><img src="frontend/public/landing/app/en/jeux-day.webp" alt="A crossword in kana" width="240"><br><sub>Crossword</sub></td>
  </tr>
</table>

<p align="center"><img src="frontend/public/landing/app/en/aujourdhui-desk-day.webp" alt="Today on the desktop layout" width="720"><br><sub>Today, on a computer</sub></p>
<p align="center"><img src="frontend/public/landing/app/en/kanji-desk-day.webp" alt="A kanji card on the desktop layout" width="720"><br><sub>A kanji card</sub></p>
<p align="center"><img src="frontend/public/landing/app/en/examen-desk-day.webp" alt="A mock JLPT exam on the desktop layout" width="720"><br><sub>Mock exam</sub></p>

## Try it

- **On the web:** open **[tsuji.app](https://tsuji.app)** in any modern
  browser and start without an account. To keep your progress, sign up with
  an email address and password, or with Google.
- **On iPhone and Android:** get it from the
  [App Store](https://apps.apple.com/app/tsuji-learn-japanese/id6830429417)
  or [Google Play](https://play.google.com/store/apps/details?id=app.tsuji).
- **As a web app:** Tsuji is also a Progressive Web App, which installs from
  the browser and opens full-screen.
- **Phone or computer:** Tsuji is designed for phones first. At 1100 px and
  wider it switches to a desktop layout with a side rail and two-column
  screens.

## Free during early access

Tsuji is free to use during early access, and nothing is on sale yet.

Two paid plans, **Pro** and **Max**, are built into the app for later. Every
feature is open on every plan: a plan changes how much you can do in a day,
not what you can do. The limits below may change before launch, and credit
limits are not enforced until then.

| | Free | Pro | Max |
|---|---|---|---|
| Daily credits | 90 (up to 120 held) | 180 (up to 250 held) | Unlimited |
| A new card | 1 credit | 1 credit | Free |
| A review | 1 credit; kana are free | Free | Free |
| A practice exercise | 1 or 2 credits | 1 or 2 credits | Free |
| Your own decks | 7 | 100 | 100 |
| Your own cards | 200 | 10,000 | 10,000 |

Finishing the guided first ride adds 200 credits. AI features, such as
reviews and explanations, also have a daily allowance that grows with the plan.

## How it was built

Tsuji is built by one person directing an AI coding agent. I'm a third-year
student in artificial intelligence. I set the product direction, the design
and the priorities, reviewed the work, and tested it every day. The code
itself was written by **[Claude Code](https://claude.com/claude-code)**,
Anthropic's coding agent. I did not write it by hand.

Since spring 2026 that has produced more than 370 numbered plans and 680
merged pull requests. The work is organised around four habits:

1. **Written plans, shipped in waves.** Every piece of work starts as a
   numbered plan that I read and approve before any code is written. A plan
   sets out the scope, the decisions, the files and the tests. Related plans
   ship together as a wave: the mobile release, the deck library, the
   desktop layout, and so on.
2. **Mockups before code.** New screens are explored as mockups first, and I
   choose a direction before implementation starts.
3. **Daily use and feedback.** I study with Tsuji on my phone and report
   what I find. Decisions made this way are recorded as "owner-directed" in
   [`DESIGN.md`](DESIGN.md), so they are not reopened later.
4. **Written rules, and checks that enforce them.** Four sets of documents
   set the rules the agent works by:
   - [`CLAUDE.md`](CLAUDE.md): how to work in this repository;
   - [`DESIGN.md`](DESIGN.md): the visual language;
   - [`CONTEXT.md`](CONTEXT.md): the shared vocabulary;
   - 24 [architecture decision records](docs/adr/).

   Continuous integration enforces them: more than 800 test files, linters,
   and design guards that fail the build when a font size, a spacing value
   or a colour escapes the design's token scale.

An agent also checks the content. Twice a week, a scheduled Claude Code
session takes one slice of what Tsuji teaches (grammar points, vocabulary,
example sentences or conversations) and tries to disprove it against reference sources. It
files its findings as a single GitHub issue and never edits the content
itself: a wrong correction that arrives with a citation is worse than the
original error. The method is in
[`docs/content-audit/PLAYBOOK.md`](docs/content-audit/PLAYBOOK.md).

## Engineering highlights

### Architecture
- **One codebase, three targets.** The same React app ships as a website,
  an installable PWA, and Android and iOS apps through Capacitor. The native
  apps reach the API through the web origin, so there is a single proxy and
  a single CORS surface
  ([ADR 0008](docs/adr/0008-native-shells-reach-the-api-through-the-web-origin.md)).
- **A second layout for computers.** From 1100 px wide, the app switches to
  a desktop layout. Below that width every screen renders exactly the
  phone's markup. Tests at phone, tablet, desktop and wide viewports keep
  the two layouts apart
  ([ADR 0018](docs/adr/0018-the-desk-is-a-second-chrome-that-never-reaches-the-phone.md)).
- **A small memory footprint.** The large reference sets (212,000 JMdict
  entries and 13,108 kanji) are stored in SQLite and read on demand rather
  than held in memory, so the API fits in a 512 MB server.
- **Controlled AI costs.** Every model call goes through one client, which:
  - falls back across providers (Gemini, then OpenAI, then OpenRouter);
  - records the tokens each call uses;
  - applies daily limits per learner, and gives the use back when a call
    fails without being billed.

  Exam papers and comprehension texts are written ahead of time and shared,
  so no learner's request waits for one to be generated.

### Japanese language processing
- **A custom spaced-repetition scheduler.** Cards step through learning
  intervals from 90 seconds to a day. After that, each card's own difficulty
  sets its intervals. Progress is tracked per card and per study mode.
- **Two-tier sentence analysis.**
  - The local tier is instant, free, and works without any AI provider:
    MeCab/UniDic tokenisation, readings, furigana, grammar detection, JLPT
    grading and matches against your decks.
  - The deep tier adds contextual glosses and an explanation. It is a model
    call, made only when you ask for it for a given sentence
    ([ADR 0001](docs/adr/0001-two-tier-sentence-analysis.md)).
- **Grammar detection from conjugation, not spelling.** Forms such as the
  passive, causative, potential, volitional, 〜てみる and 〜すぎる are
  detected from the tokenizer's conjugation fields rather than by matching
  characters.
- **Photos cropped first, read second.** The learner crops the part of a photo
  that matters, and only that is sent to a vision model. The photo is not
  kept. On the web, it can be read on the device with Tesseract.js instead.
  The recognised text is always shown for editing before analysis.
- **Text that respects your level.**
  - Every comprehension passage is measured before it is served. Vocabulary
    above the level is capped at one word in twenty, or the text is rejected.
    Out-of-level kanji are rewritten in kana
    ([ADR 0015](docs/adr/0015-generated-text-is-gated-on-its-level-mix.md)).
  - Mock exams follow the official JLPT section structure and have
    synthesised listening audio. Checks refuse a question whose answer can
    be guessed from the look or the length of its choices.
- **One reading per line.** The furigana on the page and the voice agree: a
  word the speech engine would misread is corrected before it is spoken, and
  pitch accent is taken from the word's kanji
  ([ADR 0024](docs/adr/0024-the-servers-voice-is-heard-first.md)).

### Quality
- **Tests.**
  - Backend: 249 test files (pytest), run against a real PostgreSQL.
  - Frontend: 574 test files (Vitest), in eight lanes: Node, plus Chromium
    at phone, tablet, touch, desktop, wide and short viewports.
- **Design guards in CI.**
  - A Stylelint ratchet: new violations fail, while existing ones are
    tracked in a baseline.
  - A token-scale check on font sizes, spacing and radii.
  - Colour-contrast checks.
- **Content checks.** Every grammar example must contain its own pattern and
  stay within its level's kanji. A script audits the vocabulary deck for
  duplicates, readings and gaps.
- **Recorded decisions.** 24 [architecture decision records](docs/adr/)
  explain why the system is shaped the way it is.

### Product and privacy
- **First-party analytics only.** There is no third-party SDK. The app
  records only a closed list of events, never anything a learner typed and
  never a raw URL
  ([ADR 0012](docs/adr/0012-behaviour-is-recorded-first-party-or-not-at-all.md)).
- **Accounts are erased properly.** Deleting an account removes the
  learner's data, and maintenance scripts clean up after accounts removed by
  any other route
  ([ADR 0010](docs/adr/0010-learner-rows-are-reconciled-with-auth-not-cascaded-from-it.md)).
- **Voices stay private.** Speaking exercises record and measure the learner
  on their own device; no recording is ever sent.
- **Four languages.** English, French, Spanish and Indonesian, held complete
  by tests ([ADR 0023](docs/adr/0023-spanish-is-a-third-language-that-reads-english-where-it-is-not-written.md)).
- **Monetisation measured before launch.** The credit system and the paid
  plans are built and instrumented before anything is sold, so real use can
  be measured first.

## Tech stack

| Layer | Technology |
|---|---|
| Frontend | React 19, React Router 7, Vite 8, plain CSS with design tokens in a single stylesheet |
| Mobile | PWA (vite-plugin-pwa), Capacitor 8 for Android and iOS |
| Backend | Python 3.12, FastAPI, Uvicorn, psycopg2 (raw SQL, no ORM) |
| Data | PostgreSQL 16 (on Supabase), SQLite for the dictionary data |
| Auth | Supabase Auth (email and password, Google, and Apple on iPhone) |
| Japanese | fugashi + UniDic (MeCab), pykakasi, JMdict, KANJIDIC2, KanjiVG |
| AI | Gemini, OpenAI and OpenRouter through OpenAI-compatible HTTP; Tesseract.js for OCR |
| Audio | a self-hosted VOICEVOX Nemo engine for words, sentences and exam listening; recorded kana; the device's speech synthesis as the fallback |
| Testing | pytest, Vitest with Playwright (Chromium), ESLint, Stylelint |
| Hosting and CI | Vercel (web), Render (API), GitHub Actions |

## Architecture

```mermaid
flowchart LR
  W["Web and PWA"] --> V["Vercel<br/>static site + /api proxy"]
  N["Android and iOS<br/>Capacitor"] --> V
  V --> A["FastAPI<br/>on Render"]
  A --> DB[("PostgreSQL<br/>learner data")]
  A --> R[("SQLite and JSON<br/>dictionary and decks")]
  A --> L["LLM providers<br/>Gemini, OpenAI, OpenRouter"]
  A --> T["VOICEVOX Nemo<br/>the app's voice"]
  W -. sign-in .-> S["Supabase Auth"]
  N -. sign-in .-> S
  A -. token check .-> S
```

Everything except sign-in goes through one origin. Vercel serves the app and
forwards `/api`, the stroke-order diagrams and the exam audio to the
FastAPI backend. The backend keeps each learner's progress in PostgreSQL. It
reads the dictionary and the decks from files shipped with the code, and
calls an AI provider only for the features that need one.

```
.
├── backend/            FastAPI application
│   ├── routes/         one thin router per feature
│   ├── srs/            spaced-repetition engine, scheduler, XP, schema
│   ├── study/          exams, sentence analysis, tokenizer, AI client, speech, games
│   ├── content/        authored content: grammar, sentences, conversations, exam papers
│   ├── datas/          vocabulary and kanji decks, dictionary databases
│   ├── scripts/        data builds, migrations, maintenance
│   └── tests/          pytest suite
├── frontend/           React + Vite application
│   ├── src/            screens, components, hooks, domain logic, locales (en, fr, es, id)
│   ├── landing/        the landing page, served at /
│   ├── reference/      public pages: grammar, kanji and JLPT lists
│   ├── carousel/       a studio for social posts and videos (never shipped)
│   ├── android/, ios/  Capacitor native projects
│   └── public/         icons, PWA assets, privacy page
├── docs/               decision records, design notes, release and audit guides
├── CLAUDE.md           the working guide to this codebase
├── DESIGN.md           the visual language
└── CONTEXT.md          glossary of domain terms
```

## Getting started (development)

These are the essentials. [`CLAUDE.md`](CLAUDE.md) and
[`frontend/README.md`](frontend/README.md) cover the rest. Run each block
from the repository root.

**Prerequisites:** Python 3.12, Node 22 or later, and Docker (or a local
PostgreSQL 16).

**1. Start a database**

```bash
docker run -d --name jp-db -e POSTGRES_PASSWORD=dev -p 5432:5432 postgres:16
docker exec -i jp-db psql -U postgres -c "CREATE DATABASE jp;"
docker exec -i jp-db psql -U postgres -d jp < backend/srs/data_structure.sql
```

**2. Run the backend** (on port 8000)

```bash
cd backend
cp .env.example .env          # the defaults match the database above
pip install -r requirements.txt
uvicorn main:app --reload --port 8000
```

- `DEV_USER_ID` in `.env` makes the backend treat every request as that one
  local user, with no token check. It is for local development only and
  must never be set on a deployed server; the backend prints a warning
  banner when it is on.
- AI keys (`GOOGLE_API_KEY`, `OPENAI_API_KEY`, `OPENROUTER_API_KEY`) are
  optional. Without one, what only a model can do is unavailable:
  translation and composition feedback, free conversation, questions to the
  tutor, the Analyzer's explanations, songs, and photo recognition by a vision
  model. Comprehension and mock exams come with their content and still work.
- The voice engine is optional too. Without it, dictation and the listening
  exams have no audio. To run it, set `VOICEVOX_URL=http://localhost:50121` in
  `.env` and start:

  ```bash
  docker run -d --name voicevox-nemo -p 127.0.0.1:50121:50121 voicevox/voicevox_nemo_engine:cpu-0.23.0
  ```

**3. Run the frontend** (on port 5173)

```bash
cd frontend
grep -E '^VITE_SUPABASE' .env.production > .env.development.local
npm install
npm run dev
```

Open <http://localhost:5173/app> and sign in (`/` is the landing page). The dev
server forwards `/api` to the backend on port 8000.

**4. Run the tests**

```bash
# Backend: the tests use their own database.
docker exec -i jp-db psql -U postgres -c "CREATE DATABASE jp_test;"
docker exec -i jp-db psql -U postgres -d jp_test < backend/srs/data_structure.sql
cd backend
DATABASE_URL=postgresql://postgres:dev@localhost:5432/jp_test DEV_USER_ID=test-user python -m pytest -q
# Faster, as CI runs it: a worker per core, each on its own copy of the schema
# (pip install pytest-xdist; tests/conftest.py makes jp_test_gw0, _gw1, ...).
DATABASE_URL=postgresql://postgres:dev@localhost:5432/jp_test DEV_USER_ID=test-user python -m pytest -q -n auto --dist loadfile
```

```bash
# Frontend
cd frontend
npx playwright install chromium   # once, for the browser test lanes
npm test
npm run lint && npm run lint:css && npm run lint:scale && npm run lint:ink
```

If `DATABASE_URL` isn't set, the backend tests look for a database at
`localhost:5433/jp_test`.

## Deployment

- **Daily release:** work lands on `main`. Once a night, a workflow moves the
  `production` branch to the newest commit whose tests passed, and Vercel and
  Render deploy that branch.
- **Web:** Vercel builds `frontend/`.
  [`frontend/vercel.json`](frontend/vercel.json) forwards `/api`, `/kanjivg`
  and `/exam-audio` to the backend, so the browser only talks to one origin.
- **API:** Render runs the FastAPI backend, as described in
  [`render.yaml`](render.yaml). A persistent disk stores the generated audio.
- **Voice:** a private VOICEVOX Nemo service on Render, reached only by the
  backend.
- **Database and sign-in:** Supabase (PostgreSQL and Auth). Each backend
  module creates its own tables when it starts, and
  [`backend/srs/data_structure.sql`](backend/srs/data_structure.sql) is the
  reference snapshot of the schema.
- **Mobile:** pushing a `vX.Y.Z` tag builds a signed Android App
  Bundle and uploads an iOS build to TestFlight. See
  [`docs/release.md`](docs/release.md).
- **GitHub Actions:** five workflows.
  - `CI`: backend and frontend tests, linters and the build.
  - `Promote to production`: the daily release.
  - `Mobile`: the native builds.
  - `Database maintenance`: weekly pruning of logs and withdrawn decks.
  - `Weekly digest`: a weekly usage summary.

## Documentation map

| Document | What it covers |
|---|---|
| [`CLAUDE.md`](CLAUDE.md) | The full working guide: commands, architecture, conventions, maintenance scripts |
| [`DESIGN.md`](DESIGN.md) | The visual language: the station metaphor, colour, type, spacing, motion, layout |
| [`CONTEXT.md`](CONTEXT.md) | The glossary: what *card*, *deck*, *mode*, *sentence*, *passage* mean here |
| [`docs/adr/`](docs/adr/) | 24 architecture decision records |
| [`docs/design/`](docs/design/) | Notes on the mobile and desktop layouts |
| [`docs/release.md`](docs/release.md) | How to ship a web, Android and iOS release |
| [`docs/oauth.md`](docs/oauth.md) | How Google and Apple sign-in work on the web and in the native apps |
| [`docs/llm-commercial-plan.md`](docs/llm-commercial-plan.md) | The choice of AI providers and cost control |
| [`docs/content-audit/PLAYBOOK.md`](docs/content-audit/PLAYBOOK.md) | How the twice-weekly content audit works |
| [`backend/content/grammar/README.md`](backend/content/grammar/README.md) | The grammar catalogue's format and style guide |
| [`docs/seo/plan.md`](docs/seo/plan.md) | The search plan and the public reference pages |
| [`backend/content/conversation/README.md`](backend/content/conversation/README.md) | The conversation scenes' format and style guide |
| [`frontend/README.md`](frontend/README.md) | Frontend commands, native shells and the design guards |
| [`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md) | Licences of the third-party data and fonts |

## Author

**Alexandre Bauwens**, third-year Bachelor's student in Artificial Intelligence at
Hénallux (Namur, Belgium), learning Japanese.

I'm looking for an **internship from February to May 2027, in Belgium**, in
**AI-assisted software development** or **full-stack development**. Tsuji
shows how I work: I take a product from idea to production by directing an
AI coding agent. That means defining the work, writing down the rules,
reviewing the result and testing it in real use.

- LinkedIn: [linkedin.com/in/alexandrebauwens](https://www.linkedin.com/in/alexandrebauwens)
- GitHub: [@Foloutdono](https://github.com/Foloutdono)

## Credits and licence

Tsuji's dictionary and reference data come from open projects, used under
their own licences:

- **JMdict / JMnedict**, **KANJIDIC2** and **RADKFILE**, by the
  [Electronic Dictionary Research and Development Group](https://www.edrdg.org/):
  CC BY-SA 4.0.
- **[KanjiVG](https://kanjivg.tagaini.net/)** by Ulrich Apel, the
  stroke-order diagrams: CC BY-SA 3.0.
- **[Tatoeba](https://tatoeba.org)**, some example sentences: CC BY 2.0 FR.
- **VOICEVOX Nemo**, the app's Japanese voice.
- **VOICEVOX:春日部つむぎ**, the station announcements.
- **波音リツ** (Namine Ritsu), the recorded kana.
- **Noto Sans JP**, **Noto Serif JP**, **Space Grotesk**, **M PLUS Rounded
  1c**, **Zen Dots** and **DotGothic16**: SIL Open Font License 1.1.

The full notices are in [`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md).

© 2026 Alexandre Bauwens. All rights reserved. The source code of this project is
not licensed for reuse. The third-party data above remains under its own
licences.
