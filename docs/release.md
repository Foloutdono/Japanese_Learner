# Releasing the mobile app — the runbook (plan 077)

The shells are Capacitor projects committed under `frontend/android/` and
`frontend/ios/`; the app inside them is the web build in `native` mode
(`npm run build:native`, the Vercel origin — ADR 0008). Nothing here needs
a Mac: iOS is archived on a GitHub macOS runner by fastlane.

## The loop

1. **Cut a tag** on `main`: `git tag v1.2.3 && git push origin v1.2.3`.
   The version is the tag. Android takes `versionName 1.2.3` and
   `versionCode 10203` (major × 10000 + minor × 100 + patch); iOS takes
   `MARKETING_VERSION 1.2.3` and the workflow run number as the build.
2. **Watch the Mobile workflow** (`.github/workflows/mobile.yml`). The
   `android` job uploads `app-release.aab`; the `ios` job pushes the archive
   to TestFlight and uploads the `.ipa`.
3. **Play**: upload the `.aab` to the closed testing track in Play Console
   (or promote the previous one); the 12 testers see it within the hour.
   Promote closed → production from the console once the 14 days are met.
4. **App Store**: the TestFlight build appears under the external group
   after processing; submit it for review from App Store Connect.
5. **Web** ships on its own, once a day (below): Vercel deploys
   `production`. The native shells call the web origin, so a backend or
   API change is live for the apps the moment the web is.

A pull request or a push to `main` builds a **debug APK** only (the
`app-debug-apk` artifact) — cheap, and it catches a broken shell before it
reaches a tag.

## Web: the daily release

Two branches. **`main` is where work lands and is tested; `production` is
what learners run.** Render (the backend) and Vercel (the frontend) deploy
`production` only, and `.github/workflows/promote.yml` fast-forwards it to
`main` once a night, as the 01:00-05:00 UTC window opens, to the newest commit of
`main` whose CI passed (the head, or the last one before a red or still
running head) when that is ahead of it. So:

- A merge to `main` ships to nobody. Merge as often as you like.
- Every deploy restarts the one-worker backend, and a learner opening the
  app meanwhile waits on the boot gate (the `boot_timeout` events in the
  trail). One restart a day, in the small hours, keeps that off the day.
  GitHub starts a scheduled run late and drops some (the old 03:17 cron
  ran between 08:00 and 11:40 UTC; seven crons from 16:17 gave about two
  runs a day, and none started inside the window from 28 November to 2
  December 2026, so nothing shipped). So a scheduled run no longer has to
  start in the window: it is tried every four hours, and the first run
  still under way waits for the window (the `wait` job, hops of 5h30
  under GitHub's six-hour job limit, up to a day in all) and picks and
  ships the newest green commit when it opens. Any later run finds it
  waiting and steps aside (the `gate` job). A scheduled run therefore
  shows as *in progress* for most of a day: that is the release waiting,
  and cancelling it skips that night (the next try waits again). The
  `promote` job checks the hour itself before it pushes, so a scheduled
  run never ships outside the window whatever happened before it.
  A manual run ships whenever it is pressed, and is never held behind a
  waiting run.
- **Learners are warned first (plan 265).** Before it pushes, the
  workflow tells the running backend the minute of the push
  (`POST /api/release/notice`), waits that long (10 minutes; a manual
  run's *notice_minutes*, 0 for none) and then pushes. Meanwhile every
  `/api` answer carries `X-Release-At`, and the app docks a note: "Update
  at 03:27: the app may stall for a few minutes", then "under way". The
  restart clears it (the notice lives in the old process's memory), a
  failed push takes it down, and an orphan expires 30 minutes after its
  minute. So the daily push lands at about 01:10 UTC (later only when a
  scheduled run happens to start inside the window).
- `production` never holds a commit `main` did not hold first, so there is
  nothing to merge back. Never push to it by hand: the workflow refuses to
  promote while it holds a commit `main` lacks.
- **A hotfix** is the same path, quicker: merge it to `main`, then Actions
  → *Promote to production* → Run workflow (tick *ignore CI* only when the
  fix cannot wait for it).
- To hold a day's release back, merge nothing to `main` that you do not
  want shipped, or disable the workflow; to see what the next release
  carries: `git log --oneline origin/production..origin/main`.
- Cut mobile tags (`v*`) from `production`, so a build carries what is live.

Set up once, in the dashboards (the repository cannot do these):

1. Run the workflow once (Actions → *Promote to production* → Run
   workflow); it creates `production` at `main`'s head.
2. **Render**: the backend service → Settings → Build & Deploy → Branch →
   `production`. Optionally Auto-Deploy → *After CI checks pass*.
3. **Vercel**: the project → Settings → Environments → Production →
   Branch Tracking → `production`, then Save. (Not Settings → Git: the
   setting is not there any more.) Vercel refuses a branch it has never
   deployed ("No deployments found for production"), and the branch the
   workflow creates at `main`'s head carries a commit Vercel already
   built for `main`, so it may deploy nothing. If it refuses, let the
   next release put a new commit on `production` (merge anything to
   `main`, then run the workflow: it ships the newest green commit), wait
   for that deployment to appear, and Save again. `main` and every pull
   request then get preview deployments, which is the place to try a
   frontend change.
4. **The release warning** (plan 265): mint a random token
   (`openssl rand -hex 32`) and set it twice, as `RELEASE_NOTICE_TOKEN`:
   on Render (the backend service → Environment) and as a repository
   secret (Settings → Secrets → Actions). Until both are set the workflow
   skips the warning and ships at once, as before; with the variable
   unset the backend's route answers 404.

A preview's `/api` is rewritten to the **production** backend and database
(`vercel.json`), running the code last promoted, so a frontend change that
needs a new endpoint fails on a preview until the backend ships, and a
preview's test learner writes real rows. Test backend changes locally (see
Commands in `CLAUDE.md`) until there is a staging backend.

## Secrets (repository → Settings → Secrets → Actions)

Android — the upload key. Mint once, keep the `.jks` outside the repo:

```
keytool -genkeypair -v -keystore upload.jks -alias upload -keyalg RSA -keysize 2048 -validity 10000
base64 -w0 upload.jks   # → ANDROID_KEYSTORE_BASE64
```

| Secret | What |
|---|---|
| `ANDROID_KEYSTORE_BASE64` | the keystore, base64 |
| `ANDROID_KEYSTORE_PASSWORD` | its store password |
| `ANDROID_KEY_ALIAS` | `upload` |
| `ANDROID_KEY_PASSWORD` | the key's password |

Enrol the upload key in Play Console → App integrity (Play App Signing keeps
the real signing key; the upload key only has to match what Play expects).

iOS — an App Store Connect API key (Users and Access → Integrations → App
Store Connect API, role App Manager) and a private git repository for
`match`:

| Secret | What |
|---|---|
| `APP_STORE_CONNECT_KEY_ID` | the key's id |
| `APP_STORE_CONNECT_ISSUER_ID` | the issuer id |
| `APP_STORE_CONNECT_KEY_P8` | the `.p8` file: its text pasted whole, or base64 (below) |
| `APPLE_TEAM_ID` | the team id |
| `MATCH_GIT_URL` | the certificates repository (private, empty at first) |
| `MATCH_GIT_BASIC_AUTHORIZATION` | `base64("<github user>:<token with repo scope>")` |
| `MATCH_PASSWORD` | a passphrase; match encrypts the repository with it |

The key secret is the `.p8` file of the **App Store Connect team key**
(App Store Connect → Users and Access → Integrations → Team Keys), not
the Sign in with Apple key of the developer portal. Open the file in a
text editor and paste all of it, `-----BEGIN PRIVATE KEY-----` to
`-----END PRIVATE KEY-----`; the lane rewraps a paste that lost its line
breaks. Base64 of the file works too:

```
base64 -w0 AuthKey_XXXX.p8      # Linux
base64 -i AuthKey_XXXX.p8       # macOS
[Convert]::ToBase64String([IO.File]::ReadAllBytes("AuthKey_XXXX.p8"))   # Windows PowerShell
```

Empty or anything else, it used to fail as OpenSSL's `invalid curve
name` (every tag up to v1.1.4); the lane now refuses it first and names
the secret. These are repository secrets, read by the macOS runner: the
backend on Render never needs them.

On the first tag, `match` creates the distribution certificate and the App
Store profile with the API key and commits them, encrypted, to that
repository; later runs reuse them. Nothing signing-related ever lives in
this repository (`frontend/.gitignore` refuses `.jks`, `.keystore`, `.p8`,
`.p12`, `.mobileprovision`).

## Before the first upload — the owner's list

- The **store name** and the **bundle id** are set: `Tsuji` and
  `app.tsuji`, in `frontend/capacitor.config.json`, the Android
  `strings.xml` and `build.gradle`, the iOS `Info.plist` and
  `project.pbxproj`, `ios/App/fastlane/Appfile`, `Matchfile` and
  `Fastfile`, and the `brdAppName` locale key (the notification's
  header). **A bundle id cannot change after the first upload** — this is
  the last point at which `app.tsuji` is still free to move.
- The deep link moved with it: `app.tsuji://auth-callback`
  (`src/lib/oauth.js`, `AndroidManifest.xml`, `Info.plist`). It has to be
  added to Supabase's **Redirect URLs** allowlist (Authentication → URL
  Configuration) before a shell build can finish a Google sign-in, and
  the old `com.japaneselearner.app://` entry can come out at the same
  time. See `docs/oauth.md`.
- The **icon** (`frontend/brand/icon.svg`, drawn with the mark by
  `python3 scripts/build-mark.py` → `npm run icons` for the web set,
  `npm run assets:native` for the shells, from the PNGs in `frontend/assets/`).
- The **privacy policy** text (`frontend/public/privacy.html`, plan 066);
  its URL, `https://<web origin>/privacy.html`, goes in both listings.
- The **microphone** (plan 371): both shells ask for it, for Speaking
  and for a conversation said out loud (plan 375), nothing else. Nothing recorded leaves the phone (a percentage worked out from
  it does, plan 372, which is app activity), so neither store counts it as
  data collected (Play's Data safety: audio *not collected*; Apple's
  labels: no audio data); the review notes say what it is for and that
  the exercises work without it.
- Play: **Data safety** (email, user content, usage data; account deletion
  at Settings › Account and the policy's steps), the content rating
  questionnaire, category Education, the fr + en listings and screenshots
  from the redesigned app, a **closed test** with 12 testers for 14 days
  (a new personal developer account's rule).
- App Store Connect: the privacy labels, an **account-deletion note** for
  the reviewer (Settings › Account), a **test account**, the support and
  privacy URLs, 6.7" and 6.1" screenshots, an external TestFlight group,
  and the **guideline 1.2 note** below in the review notes.
- **Sign in with Apple** (plan 321), which guideline 4.8 asks for beside
  Google: the App ID `app.tsuji` with *Sign In with Apple* enabled (not the
  widget's), a Sign in with Apple key whose `.p8` and Key ID go on Render as
  `APPLE_*`, the Apple provider enabled in Supabase with `app.tsuji` as its
  Client ID, and Supabase's mail sender registered for Apple's private relay.
  The steps are in `docs/oauth.md`, "Sign in with Apple". Without the App ID
  capability the tag's `ios` job fails at signing, since `App.entitlements`
  asks for it.

## Guideline 1.2 — what learners publish (plan 310)

Tsuji has user-generated content: the decks learners publish to the
library, and the usernames on the 番付, the duels and under every
published deck. Guideline 1.2 asks such an app for four things. The note
for App Review, ready to paste:

> Learners can publish study decks to a shared library and have a public
> username. We meet guideline 1.2 as follows.
>
> 1. **Filtering before posting.** A deck's name, description and card
>    text are checked against a list of slurs and vulgar terms (English,
>    French, Spanish and Japanese) when the deck is published, and again
>    on every later edit to a deck other learners can read. A username is
>    checked whenever it is set. Refused text cannot be published; the
>    learner is told which field to change.
> 2. **Reporting.** Every published deck has a Report action in its
>    ··· menu (spam, offensive, wrong, copyright, other), and every
>    learner in the duels can be reported from their profile. Each report notifies the
>    developer at once and is reviewed within 24 hours; offending decks
>    are unpublished and offending accounts removed.
> 3. **Blocking.** A learner can block a deck's author from the deck's
>    page (its ··· menu, or when unfollowing it; both ask for
>    confirmation), and any learner from the duels (Duels › Friends, or
>    a player's card). A block hides each learner's published decks from
>    the other everywhere in the library, ends any deck follows,
>    friendships and duels between them, and stops either from finding
>    or challenging the other.
> 4. **Contact.** contact.tsujijapanese@gmail.com, published in the
>    privacy policy (https://<web origin>/privacy.html#en-contact), and
>    in the app at Settings › Write to us.

Two promises in it are the owner's to keep, not the code's: the reports
are read within 24 hours (the Discord bell rings for each deck report;
`python -m scripts.read_reports` reads the duels'), and an offending deck
is unpublished and an offending account removed by hand. Change the
figure in the note if 24 hours is not what you can hold.

What the filter is and is not (`backend/core/content_filter.py`): a
closed list in two tiers, slurs refused everywhere others read and
vulgarity refused only in a name or a description, matched whole-word
after folding so that Japanese, romaji, French and Spanish learning
content passes (`tests/test_content_filter.py` runs it over every text
the app teaches). It is the door, not the moderation: what passes it can
still be reported.

## Guideline 2.1: the information App Review asks a new app for

A first submission can come back "Guideline 2.1 - Information Needed"
(1.1.6 did, on 2026-11-11). Nothing is wrong with the build: the reviewer
wants six things in **App Review Information › Notes**, then a resubmit.
The note below answers them and fits the field's 4,000 characters. Fill
in the three `<…>` and check each line still says what the app does:
it is a statement to Apple.

```text
GUIDELINE 2.1 — INFORMATION REQUESTED

1. SCREEN RECORDING (iPhone, latest iOS, from launch): <LINK>
Shows registration, sign-in, a review session, the dictionary, the deck library with Report and Block, the duels with Report and Block, and account deletion.

2. PURPOSE AND AUDIENCE
Tsuji is a Japanese-learning app for self-taught learners, from the first kana to JLPT N1, who read English, French or Spanish. Learners usually juggle a flashcard app, a dictionary, a grammar book and exam papers. Tsuji is one place for all of it: spaced-repetition review of kana, vocabulary, kanji and grammar; reading, listening, dictation, translation and conversation practice; JLPT-style mock exams; a dictionary with a sentence analyzer; decks learners make and share.

3. ACCESS
No setup or sample file is needed. On the first screen, "Board" starts at once as a guest, or "Have an account?" signs in:
  Email: <DEMO EMAIL>   Password: <DEMO PASSWORD>
Five tabs: Today (the day's reviews), Learn (courses and decks), Practice (exercises and mock exams), Dictionary, Profile.
- Registration: Board, then "Create my account" with an email and a password, Continue with Apple or Continue with Google.
- Account deletion: Profile > Settings > Account > Delete your account. It erases the account and all its data at once.
- User-generated content: Learn > Decks > Library lists decks published by learners. A deck's "..." menu has "Report the deck" and "Block <author>". Profile > Duels: a player's card has Report and Block. Text is filtered for slurs before it is published, reports are reviewed within 24 hours, and offending content and accounts are removed. Contact: contact.tsujijapanese@gmail.com (also Settings > Write to us).
- Paid content: none. The app has no in-app purchase, no subscription and no external payment. "Credits" are a free allowance that refills by itself over time; they cannot be bought.

4. EXTERNAL SERVICES
- Supabase (EU): authentication and database.
- Sign in with Apple and Google Sign-In, through Supabase: optional sign-in.
- Render (Frankfurt): our API server. Vercel: serves the web content and relays requests to our server.
- AI models (Google Gemini, with OpenAI and OpenRouter as fallbacks): sentence analysis, feedback on a learner's translation or composition, generated exercises and mock exams, reading text in a photo, transcribing a learner's own audio file. No account data is sent with a request.
- Japanese speech is synthesized on our own server (VOICEVOX Nemo engine, self-hosted).
- YouTube's official embedded player, when a learner studies the Japanese subtitles of a video. The app does not download, convert or store video or audio.
- Discord: a private webhook that alerts the developer to a new message or report (no user text is sent).
No advertising, analytics or tracking SDK. Usage statistics are first-party.

5. REGIONS
The app works the same in every region. Features and content do not vary by country. The interface is in English, French and Spanish, chosen by the device language or in Settings.

6. REGULATED INDUSTRY / THIRD-PARTY MATERIAL
Not a regulated industry. The courses, lessons, exercises and exams are our own. Reference data is used under open licences and credited in the app (Profile > Settings > Credits): JMdict, KANJIDIC2 and RADKFILE (EDRDG, CC BY-SA 4.0), KanjiVG (CC BY-SA 3.0), Tatoeba sentences (CC BY 2.0 FR), VOICEVOX Nemo and Namine Ritsu voices (used under their terms), open-licensed typefaces. The app is not affiliated with the JLPT; its mock exams are original.
```

Before pasting:

- **The demo account** is a real account with a confirmed address, past
  the boarding, with a few reviews behind it. Its password goes in the
  note and in the Sign-in fields above it, never in this file.
- **The library must hold a deck the demo account did not publish**, or
  there is nothing to report or block: Report and Block are on other
  learners' decks only.
- **The recording** is made on a physical iPhone on the latest iOS
  (Control Centre › Screen Recording), uploaded where the link opens
  without signing in (an unlisted video, a shared drive file), and
  attached to the reply in App Review's messages as well. One take, in
  this order, about three minutes:
  1. Launch from the home screen; **Board**; the boarding's questions.
  2. **Create my account** with an email and a password (no mail to
     confirm: the project confirms an address at once).
  3. Today: one short review run. Then a glance at Learn, Practice
     (start one exercise), Dictionary (search a word, open the analyzer).
  4. Learn › Decks › Library: open a deck, its **···** menu,
     **Report the deck** (pick a reason, send), then **Block** its
     author and confirm.
  5. Profile › Duels › Friends: find a second account by its exact
     username, open its card, **Report**, **Block**.
  6. Profile › Settings: sign out, sign in again with the same account;
     sign out, and show **Continue with Apple** opening Apple's sheet.
  7. Profile › Settings › Account › **Delete your account**, confirmed;
     the app returns to the first screen.
  Say nothing about paid content beyond the note: there is none to show.
- The note states there is **no purchase** of any kind. It is true while
  `HAS_STORE` and `HAS_PAYWALL` are false (`domain/credits.js`,
  `domain/paywall.js`). The build that flips either needs its In-App
  Purchase products submitted with it (guideline 3.1.1) and this note
  rewritten.

The note names **Sign in with Apple**, which guideline 4.8 asks for
beside Google. 1.1.6 was cut before plan 321 and has Google alone: the
build resubmitted is one cut after it, tried on TestFlight on a real
iPhone first (sign in with Apple, then delete that account). A button
that fails in front of the reviewer is a 2.1 refusal of its own.

## The widget and its App Group (plan 156)

The iPhone widget is an app extension, `TsujiWidget` (bundle id
`app.tsuji.widget`, `frontend/ios/App/TsujiWidget/`), embedded in the
app. The app hands it the day's figures through an **App Group**,
`group.app.tsuji`, which both targets' entitlements name. Apple signs
nothing that names a group it does not know, so **before the first tag
that carries the widget**, in the Apple Developer account
(Certificates, Identifiers & Profiles):

1. **Identifiers → App Groups**: register `group.app.tsuji`.
2. **Identifiers → App IDs → `app.tsuji`**: enable App Groups and
   assign `group.app.tsuji`. This invalidates its App Store profile,
   which `match` renews on the next run (`readonly: false`).
3. **Identifiers → App IDs → +**: register `app.tsuji.widget`, with
   App Groups enabled and the same group assigned.

`match` then makes the second profile (the Matchfile names both ids)
and the lane signs each target with its own. Without these three steps
the tag's `ios` job fails at signing; the Android job does not care.
If it still reports an entitlements mismatch, delete the old
`app.tsuji` App Store profile in the portal and run the tag again.

Android needs nothing: its widget is a receiver in the app itself
(`TrainWidget.java`).

## Verifying a build on a device

From Linux, Android: `npm run cap:android` with a phone on USB debugging
(or install the workflow's APK). iOS: the TestFlight build. Walk plan 076's
list — the boarding end to end, a run with the docked rating bar, a draw
card, the dictionary sheets, an exam with audio, a deck's CSV share, the
nudge firing at its hour with the day's count (Settings ›
Notifications prints the next one), the widget added to the home
screen (Android) or lock screen (iPhone) and its Depart opening the
gate, sign-out emptying the widget, account deletion on a throwaway
account — and watch the first `/api` call and a `kanjivg` fetch for CORS.
