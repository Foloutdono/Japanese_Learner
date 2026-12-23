# 0024 — The server's voice is heard first, and a word's kanji gives its accent

- **Status**: accepted by the owner. Turns around the order set by
  [0006](0006-browser-speech-for-study-audio.md) and
  [0009](0009-card-readings-fall-back-to-server-audio.md) ("device first") for
  everything the app teaches. The engine and its voices
  ([0019](0019-speech-is-synthesized-by-a-self-hosted-voicevox-nemo-engine.md))
  are unchanged.
- **Date**: 2026-12-23
- **Plan**: 358

## Context

Learners wrote that the voices were not good. Two causes were found.

- **Wrong accents.** A card sent its kana alone. The pitch of a Japanese word
  belongs to its dictionary entry, and the kana does not say which one: 橋
  (bridge) was said as 箸 (chopsticks), 雨 (rain) as 飴 (candy). Over the 6,727
  deck words written in kanji that the Kanjium accent list holds, the engine's
  accent was the dictionary's for 80%.
- **As many voices as devices.** The device spoke first, with whatever Japanese
  voice it had, so a learner on the web heard their phone's or their browser's.
  The voice the owner chose was heard only where that failed, and in the
  Android app.

## Decision

### The kanji gives the accent, never the reading

- `/api/tts/word` takes the word beside its reading: `text=はし&written=橋`. It is
  a path of its own because the web client and the server deploy apart: a server
  of before would ignore a new parameter on `/api/tts` and hand back the old
  accent, for the browser to keep a year. It answers a new path with a 404.
- `voice_engine.say(written=)` asks the engine for both. It keeps the kanji's
  accent where the two read the same, mora for mora, and the kana's otherwise
  (家 is いえ to the engine, on the card of うち).
- `word_tts.written_form` accepts only a pair the app ships (the vocab decks, or
  the JMdict pool), so the clips stay a fixed set. Any other is left out, not
  refused.
- A lone kana is still named by its notation. A kanji's reading goes without its
  kanji: it is a piece of words, not a word.
- The same measure reads 95% now, and no word's reading moved.

### The server, then the device

- The clip is asked for first. The device says the word at once when there is no
  clip, and after `CLIP_WAIT_MS` (1.2 s) when it is late. The late clip is kept
  for the next time. A device with no Japanese voice waits for the clip.
- **What a learner wrote stays on the device** (`own`): a line in the analyser, a
  card of their own deck. The server declines nearly all of it, and asking would
  send it there.
- At most eight clips are made at once on request (`voice_engine.place_in_line`);
  past that the answer is a 503 and the device speaks. Each one holds one of the
  API's forty threads while it waits for the engine.

## Consequences

- One voice for every learner, and the volume sliders reach it everywhere.
- **The word clips are new files.** `VOICE_REV` did not move: the URL and the file
  name carry the word, so nothing cached is replayed and no exam or dictation
  clip is remade. Until `python -m scripts.prewarm_all_audio --yes` has run on
  the server, a word nobody has asked for is made on the spot, and the device
  usually says it that first time.
- A first play costs a round trip. Replays come from the browser's cache.
- An app shell of before sends no `written` and hears what it did.
- 5% of the accents are still wrong, mostly where the engine splits a word in two
  or its own dictionary differs.

## Alternatives considered

| Option | Why not |
|---|---|
| Set every accent from an accent dictionary | It would fix most of the last 5%. Kanjium is CC BY-SA 4.0, a licence to weigh before its data ships with the app. The measure above uses it and ships nothing. |
| Another engine (AivisSpeech, Google Chirp 3 HD) | A new voice handed the kana alone would still guess the word. It stays open, and is a separate choice, by ear. |
| Always wait for the clip | A word not made yet takes seconds, and the engine can be down. |
