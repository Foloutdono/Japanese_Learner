# Wave 22 — the vocab deck review (plans 102–110)

Planned 2026-09-21, from the breakdown under one N5 sentence:
「母は日よう日に買いものをします。」 showed 母 with no card and 日曜日 as
two words. Both were symptoms of the deck, not of the screen, and plan 102
(done, this branch) fixed the two. This document is the review those two
symptoms ask for: every existing card, and every word the app puts in
front of a learner without a card behind it.

It lives in `docs/` rather than `plans/` because `plans/*.md` is
gitignored and the session that wrote it had no lasting checkout; the
wave index in `plans/README.md` points here.

## The idea in one paragraph

A vocab card is the unit the whole app turns on — the breakdown row, the
badge, the SRS row, the daily ration, the 番付 — and the deck is a
spreadsheet export that has never been reviewed as a whole. Plan 091
cleaned what Excel had done to it; plan 102 found that a word the N5
syllabus cannot do without (母) was absent while its honorific was
present. This wave measures the deck once, with a script anybody can
re-run, repairs the lookups that make a present card look absent (so the
"missing" list is true before anyone adds a word), adds the words the
app's own sentences demand, corrects readings and duplicates through the
migration path the ids require, and only then asks a frequency source
what else is missing — in audited slices, never as a bulk import.

## What the numbers say (2026-09-21, after plan 102)

Measured with the deck as loaded by `content/vocab_data.py` and the
tokenizer as installed (`fugashi` + `unidic-lite`); 103's script makes
these reproducible.

| | |
|---|---|
| entries | 8,407 — N5 669, N4 634, N3 1,832, N2 1,796, N1 3,476 |
| kana-only entries | 1,129, of which 541 katakana |
| same (written form, reading) at two levels | 25 pairs (どう, でも, はい, この, その, ここ… N5 and N3) |
| same written form, several cards | 266 forms, 552 cards |
| entries with no French gloss | 38 (飛ぶ, 起きる, 毎晩, 八, 自動車…) |
| kana field carrying two readings joined by `/` | 18 — `card_lookup._reading_variants` splits on `;`, so none is ever matched by reading |
| glosses with an unspaced comma (`to fly,to hop`) | 2,600 |
| glosses carrying a parenthesised note | 899 |
| entries whose kanji sit above the entry's own level | 2,241 (379 at N5: 太い, 写真, 曇り, 飲み物…) |

The taught corpus — the 226 curated reading sentences and the grammar
catalogue's example sentences, 2,395 sentences in all — through
`analyze_local`:

| | |
|---|---|
| content words resolving to no card | 244 distinct lemmas, 912 occurrences |
| of which katakana words that ARE in the deck | 51 lemmas, 164 occurrences (パン, コーヒー, テレビ, バス, ドア): the tokenizer's reading is folded to hiragana, the deck stores katakana |
| of which adverbs | 20 lemmas, 144 occurrences (もう, どう, もっと, ゆっくり, そろそろ): もう and どう are in the deck; `resolve_kana` admits no adverb |
| 無い | 210 occurrences; no card, arguably grammar |
| 出来る | 51 occurrences; in the deck as できる, but UniDic tags it 非自立可能, so the auxiliary gate refuses it even as the main verb |
| left after those: N5/N4 sentences, real gaps | ~21: 中国, 駅前, 頑張る, 本屋, 足元, 林檎, 子犬, 書き直す, 三十, 三千, いらっしゃる, ございます… |
| curated focus words with no card | 11: 顔, 百円, 洋食, 大雨, 失礼, 説明書, 館内, 支援, 専門家, お客様, 言い方 (`card_lookup._vocab_index`'s docstring) |

Two more things the numbers do not show but the work will meet:

- **The JMdict `freq_rank` is a newspaper ranking.** Its top five are
  委員会, 移植, 円高, 加盟, 会長; of its top 1,000, 864 are not in the
  deck and should not be. `vocab_frequency.json` is a placeholder in JLPT
  order (`frequency_data.py` says so). Neither can say what an N5 learner
  is missing; 109 chooses a source that can.
- **`vocab_fr.json` is keyed by the written form alone.** 後 has four
  cards (あと, うしろ, ご, のち) and one French gloss, "après, depuis
  lors, à l'avenir", which is wrong for うしろ. 550 cards share a gloss
  this way.

## Decisions this wave embodies

1. **Demand before frequency.** A word the app itself puts in front of a
   learner — a curated sentence, a grammar example, a dictation clip, a
   theme list — has a card, or the sentence is changed. Frequency lists
   come after, and only propose.
2. **A card id is its fields.** `vocab_{level}_{kanji}_{kana}`: every
   correction of a written form or a reading is a migration through
   `content/vocab_renames.MOVES` and `scripts/migrate_vocab_ids.py`,
   which merges on collision. A gloss is not in the id and moves
   freely. Plan 091 is the precedent and `tests/test_vocab_deck.py`
   holds the table honest.
3. **The card's level is the word's, not its kanji's.** 写真 is N5
   although 写 is N4; that is why curated sentences write 日よう日. The
   2,241 figure is not a defect list. What IS a defect is a word at a
   level no learner meets it at, and only a frequency source can say so.
4. **Present-but-unmatched is a lookup bug, never a deck gap.** 103's
   report separates the two, and 104 repairs the lookups before 105
   adds a single word — otherwise the deck grows duplicates of パン.
5. **Additions are audited, not imported.** The content audit's evidence
   bar (`docs/content-audit/PLAYBOOK.md`) applies to a new card as it
   does to an old gloss: a wrong card with a citation is worse than no
   card. Slices of forty, like the vocab audit.
6. **The pool is pruned in place, never rebuilt from another edition.**
   `vocab_jmdict.sqlite3` is 76 MB and tracked; it is built as
   "everything not in the deck", so each added card overlaps it. A pool
   card's id is its row's position in the export, so a rebuild from
   another JMdict edition renumbers every pool card a learner holds;
   `scripts/prune_pool_overlap.py` takes the deck's words out row by
   row instead, senses moved with them (110). The overlap set in
   `tests/test_dictionary_vocab.py` is held empty.

## The plans

### 102 — 母, and one word for 日曜日 (DONE, 2026-09-21)

- 母 (はは) and 父 (ちち) at N5 with English and French glosses, in
  `vocab_frequency.json` beside their honorifics; N5 is 669.
- `card_lookup.resolve_compound` / `compound_reading`: a run of up to
  three noun/prefix/suffix morphemes that the deck teaches as one word
  folds into one token in `study/analysis._tokens`, by surfaces joined
  and by lemmas joined (日よう日 only spells 日曜日 through its
  lemmas), with the entry's own reading (にちようび, not にちよう + ひ;
  ふつか, not ふた + か). Never across a particle. Tests in
  `tests/test_analysis.py`.
- Known and left for 106: 一日中 now folds to the deck's 一日, whose only
  reading is ついたち, so the row reads wrong; the deck lacks いちにち.
- The reading-badge scanner (`_find_segments_morphological`) keeps its
  own two-morpheme surface merge: it feeds `difficulty.report`, which
  gates every curated sentence, and widening it moves that gate.

### 103 — `scripts/audit_vocab_deck.py`, the report (DONE, 2026-09-21)

Read-only, no database, no `.env`; prints the two tables above and
writes them as JSON with `--dump`, so the review is measured the same
way every time (`--skip-corpus` leaves out the tokenizer half). Sections:
shape (counts per level, kana-only, katakana), duplicates (exact pairs
across levels; forms with several cards), readings (`/` fields; `;`
fields), glosses (unspaced commas, parenthesised notes, empty, French
coverage, shared French glosses), the frequency order (keys missing from
it, keys stale in it), kanji above the card's level (a flag, decision 3),
the focus words, and the corpus: every content word in the taught
sentences with no card, partitioned into katakana / adverb /
auxiliary-gated / proper noun / absent. The corpus half needs the
tokenizer and says so when it is missing, like `audit_slice`'s pykakasi
note. It resolves words through `card_lookup` exactly as the breakdown
does, compound fold included, so what it reports unmatched is what the
screen shows without a badge.

Its first run corrected the table above: the corpus is 2,487 sentences
once the dictation lines are counted, 246 lemmas and 925 occurrences
unmatched — 36 katakana (101), 15 adverbs (136), 2 auxiliary-gated
(出来る 53, いらっしゃる 6), 9 proper nouns (54: タナカ, トウキョウ…),
and 184 absent (575), 無い alone 210 of them.

`tests/test_audit_vocab_deck.py` holds the figures: the zeros as zeros
(no `;` field, no empty gloss, no deck key missing from or stale in
`vocab_frequency.json`), the rest as ratchets to lower as each plan
lands (25 exact pairs, 18 `/` fields, 2,600 unspaced commas, 38 without
French, 550 sharing a French gloss, 184 absent lemmas), the eleven
unresolved focus words as an exact set, and the partition itself (パン
is katakana, もう an adverb, 出来る gated, タナカ a name, 無い absent,
母 and 父 no longer anything). The `KNOWN_POOL_OVERLAP` set stays in
`tests/test_dictionary_vocab.py`, where it already was.

### 104 — the lookups: present cards that look absent (DONE, 2026-09-21)

In `study/card_lookup.py`, each with a test in
`tests/test_card_lookup_variants.py`:

- **Katakana.** `_index_vocab_by_kana` keys each reading also by its
  hiragana fold (`morphology.kata_to_hira`), so パン's folded reading
  ぱん finds the deck's パン. The written form stays a key too.
- **Adverbs.** `resolve_kana` admits `adverb`, but only to a kana-only
  entry: the deck's adverbs are kana-only words with nothing to collide
  with, and the kanji homophones a reading also reaches (こう is 請う
  and 溝 too) are nouns and verbs. こと/もの/よう still do not resolve
  (the bare-kana test stays).
- **出来る.** An `auxiliary_use` token is admitted when it does not
  follow a conjunctive て/で (the ている/てくる/てしまう position the
  gate exists for) AND its reading has exactly one candidate at its
  best level. できる has one N5 entry: admitted as the main verb of
  買い物ができます. いる has 居る and 要る both at N5: refused either
  way. `resolve_kana` keeps its old gate for a caller without the
  context; `resolve_morpheme(morphemes, i)` computes it from the
  neighbour and is now the one way every screen resolves a word
  (`analysis`, `level_mix`, the reading-badge scanner, the audit
  script), so "off-deck" means the same thing everywhere.
- **`_reading_variants` splits on `/`** as the deck writes it (and
  still on `;`, which was never in the data).

After it, the corpus section reads: katakana 0, adverb 0, gated 1 lemma
(4 occurrences, its own case), 184 absent lemmas unchanged — 194
unmatched lemmas and 633 occurrences, from 246 and 925. That list is
105's input.

Two things the repair exposed, recorded for 105 and 106 rather than
fixed here, because each is a judgement about the deck:

- **The lemma path is ungated.** `resolve_lemma` runs first and asks
  no question about use, so 食べてしまった badges the N1 仕舞う card
  and お金がいる badges 居る (UniDic's lemma for both readings of
  いる is 居る in that sentence). The reading gate never sees them.
  Either the gate moves in front of both resolvers for a token in
  auxiliary use, or the deck's 仕舞う is accepted as what てしまう
  opens. 106 decides with the duplicates. The same path hands the
  nominaliser こと to the N3 事 card in every 〜ことができる, since
  UniDic's lemma for it is 事 and the deck has both 事 (N3) and a
  kana-only こと (N4); `_index_vocab_by_lemma`'s bare-kana guard only
  protects the reading path.
- **UniDic's lemma is an orthographic base, not the deck's spelling.**
  帰る lemmatises to 返る, so the N5 verb badges as the N1 返る card in
  every sentence that uses it. The fix is a lemma-to-deck spelling
  table beside `vocab_renames`, fed from the pairs the audit script can
  list (a lemma resolving to a level above the sentence's, with a
  homophone at a lower one); 106 owns it.

### 105 — the demand list: words the app teaches without a card (first slice DONE, 2026-09-21)

Sources, in the order the learner meets them: the 11 focus words; the
corpus gaps 104 leaves (N5/N4 first); `content/listening_clips.py`'s
lines; `theme_words.json`'s `basic` words not in the deck; the
comprehension pool's prompts are generated and are out of scope. For
each word: the level of the lowest sentence that uses it, an English
gloss in the deck's style ("(humble) mother", not a JMdict sense dump),
a French gloss, its key in `vocab_frequency.json` beside a neighbour of
the same level, and a `KNOWN_POOL_OVERLAP` line if the pool holds it.

**The first slice** (24 words; the deck is 8,431): the eleven focus
words, every gap first met in an N5 or N4 sentence, and 無い, which got
the N5 card — kana-only ない, "the negative of ある" — because every
learner meets it in week one and the deck already teaches ある the same
way. The auxiliary ない of 食べない is a different part of speech and
never matches it. After the slice: no focus word unresolved, 154 absent
lemmas from 184, 275 occurrences from 575.

| level | added |
|---|---|
| N5 | 百円, 中国, フランス, りんご, コンビニ, ない, 顔 |
| N4 | 洋食, 駅前, やり直す, 頑張る, スマホ, 本屋, 足元, メール, 子犬 |
| N3 | 大雨, 失礼, 説明書, 言い方 |
| N1 | 館内, 支援, 専門家, お客様 |

Decided as grammar, not vocabulary, and named as such in
`audit_vocab_deck.IGNORED_LEMMAS` with the reason beside each: ございます
(the polite copula), かもしれない's 知れる, おいで's 出でる, the
causative 遊ばす, and 書き直す / 考え直す as instances of 〜直す (やり直す
is a word of its own). A compound numeral (三十, 三千) is its own kind
in the report: it composes from the digit cards through the compound
fold. いらっしゃる was already an N4 card; the gate refuses it only
behind て, which is right.

Two placements the rule did not settle, flagged for 109: 顔 went to N5
on `theme_words`' `basic` demand rather than to N2, the lowest sentence
that uses it; 支援 and 専門家 sit at N1 because only N1 sentences use
them, and any frequency source will say N2.

**Left for the next slices:** the 154 absent lemmas first met at N3 and
above (限り, 挙げ句, 多く, 抜き, 通ずる… — the 〜限り and 〜抜き points'
own words among them, to decide like 知れる); the 31 `theme_words`
`basic` words with no card (鹿, 亀, 顔 was one, 朝食, 麺, 桃, 洗濯機,
弁護士, 海老, 野球, 画面…), which need 109's placement since no
sentence gives them a level; and two N5 grammar examples the tokenizer
cannot cut because they are written entirely in kana (せが高い reads as
がせ, しゅくだい as しゅ + くだい) — a finding for the content audit,
not a card.

The N5 count in `tests/test_onboarding_profile.py` moves with the deck,
by design; `CLAUDE.md`'s "8,431 entries at 40 a run" and
`tests/test_modes.py`'s "1,097 of 8,405" are prose and follow.

### 106 — readings and forms, through the migration (DONE, 2026-09-21; the cross-level duplicates deferred)

Three ids moved, each a `MOVES` line in `content/vocab_renames.py`, so
`python -m scripts.migrate_vocab_ids` (report first, `--yes` to apply)
runs once after the deploy that carries them. (The three lines reached
the table with 108's commit, not 106's: the edit that wrote them sat
behind a data write that aborted, and nothing in the tests noticed an
id leaving the deck without a line — a served id has no memory of its
old self. The migration was never run in between, so nothing is lost;
but a future rename should be checked against `git diff` of the deck
before its commit, and 106b should add the guard: every id the last
tagged deck served is either still served or a `MOVES` key.)

- 掃除 N5 `そうじする` → `そうじ`, the する out of the reading field. The
  N3 掃除/そうじ stays: the two are now one of the exact pairs below.
- 見る 観る → 見る. Two spellings in one written-form field, with a
  space, meant its lemma key was neither and every 見る badged as the
  N3 card.
- 十 `じゅう とお` → `じゅう/とお`, the two readings joined the way the
  deck joins them (and the splitter, since 104, splits).

Settled without an id moving:

- 一日 already had both cards (ついたち and いちにち — the second glossed
  "first of the month", now "one day; all day"); what was missing was
  the fold choosing between them. `resolve_compound` now hands the
  joined tokenizer reading to `resolve_lemma`, so 一日中 folds to
  いちにち and reads so.
- たいへん's second N5 entry ("difficult situation") was the N3 大変
  card's sense and went; あの's second ("um...") is the filler, its own
  word, あのう. Neither touched the shared id, so nothing was orphaned,
  and `test_vocab_deck.py`'s allowance for the two pairs is released.
- **UniDic's lemma is not the deck's spelling** (104's finding): 213
  deck words lemmatise to another form, 55 of them to a form that is a
  higher-level card (帰る → 返る N1, 降りる → 下りる N4, 登る → 上る N2,
  感じる → 感ずる N2). `_index_vocab_by_lemma` now files each entry
  under UniDic's lemma for its written form as well (0.08 s at import),
  and `resolve_lemma` takes the token's surface: where a lemma names two
  deck words with one reading, the one sharing the surface's first
  kanji wins, so 帰り is 帰る and 返っ is 返る.
- **The auxiliary position is closed on both paths** (104's other
  finding): a verb in auxiliary use behind a conjunctive て/で resolves
  to nothing, because ている, てくる, てみる, ておく and てしまう are
  catalogue points and the row opens the point. 食べてしまった no longer
  badges the N1 仕舞う card. The audit script does not measure that
  position at all.

**106b — the 26 exact duplicates across levels (DONE, 2026-09-21).**
どう, でも, はい, この, その, ここ, いつも, できる… at N5 and N3, 掃除
after 106 and 対立 after 108: the same word twice, so a learner at the
higher level met it again as "new". One card each now, at the lower
level, its gloss the union of both (できる is "to be able to, to be
ready, to occur"); the higher card's id is a `MOVES` line onto it, and
the migration merges the rows. These are the first moves that change a
level, so `migrate_vocab_ids.rename_deck_cards` now rewrites
`deck_cards.level` from the target id — `routes/decks` resolves a linked
card by (source, level, raw_id), and a row left at N3 would resolve to
nothing. `test_no_rename_changes_the_level` became "never up": a move
that sent a card up a level would take it out of an N5 learner's deck.
Nineteen of plan 091's lines (the "word in both fields" family, この
and その among them) used to land on ids merged here and now point
straight at the lower card, since a move is one hop. The deck is 8,404.

The guard 106 lacked is in: `datas/vocab/vocab_served.json` is every id
served at the last `python -m scripts.audit_vocab_deck
--write-snapshot`, and `test_vocab_deck` holds that an id in it is
still served or a `MOVES` key, and that every served id is in it — so
a deck change carries its snapshot, and the snapshot's diff is where
a departed id is seen. The 266 shared written forms were 107's.

After 106: 166 unmatched lemmas and 330 occurrences in the corpus (from
194 and 633), 153 of them absent.

### 107 — French glosses per card, not per written form (DONE, 2026-09-21)

`vocab_fr.json` keeps its written-form keys and gains per-card keys,
`"{kanji}::{kana}"` (the deck key `vocab_frequency.json` and
`frequency_overrides.item_key` already use). `translations.fr_gloss`
reads the card's own line first and the form second, so nothing goes
blank; `get_meaning` — every reader but two search-index lines in
`routes/dictionary.py`, now routed through it too — takes it from
there. Not part of the id: no migration.

Measured properly, the 552 "shared" cards were two things: 220 cards
that share a form AND a meaning (the しいんと pair), for which one gloss
is right, and 334 cards across 160 forms that share a form with a card
of a different meaning and read whichever card's gloss the form
carried — the N5 私 as "je (fem.)", the N5 戸 as "unité de mesure pour
les maisons", the N5 辛い as "douloureux", the N5 僕 as "serviteur". Each
of the 334 now has a line of its own, translated from its own English
gloss, and the 38 cards with no French at all have theirs. The audit
script measures the two figures per card now, and both are zero.

Found on the way and left for 108: the N2 entry for たいりつ is
written "Ͼ立" — a mojibake where 対 should be — which is a written-form
correction and therefore a `MOVES` line.

### 108 — English gloss hygiene (the mechanical half DONE, 2026-09-21)

Not truth (the content audit's job) but form. Done by script, since a
gloss is not in the id: the 2,629 unspaced commas ("to fly,to hop") are
", "; 234 glosses began with a capital — the export's own, on N5 nouns
and adjectives ("Trousers", "Ten", "Below", "Body") — and 114 of them
are lowercase now, the ones that begin a proper noun (Japan, Shinto,
the weekdays, North Pole) or a phrase ("Take care of yourself", "How do
you do?") kept by an explicit list. The N2 たいりつ written "Ͼ立" is
対立, a `MOVES` line, and now the 26th exact cross-level pair (106b).
The audit pins the commas at zero.

Left to the content audit's vocab slices, forty a run with the evidence
bar, because each is a judgement: the parenthesised notes' convention
(a register note before the gloss, "(humble) mother"; a sense note
after) and the glosses that are a JMdict sense dump ("to change, to be
of use, to reach to" for する) to be shortened to what the card
teaches; and the two numbering styles, "(1) … (2)" (96 glosses) and
"1. … 2." (35).

### 109 — placement and the missing-by-frequency list (the source and the report DONE, 2026-09-21; the slices remain)

The two sources the review named first — NINJAL's BCCWJ short-unit
list and the Leeds internet corpus — are outside the build
environment's network allowlist. Two that are not, both licensed to
ship, are under `datas/vocab/sources/` with their provenance and
attribution in the README there:

- **A ranking**: the OpenSubtitles 2016 Japanese list from
  hermitdave/FrequencyWords (CC BY-SA 4.0), 50,000 subtitle surfaces
  with counts. A spoken register, closer to N5–N3 than a newspaper. Its
  tokens are surfaces (言, 知, 出 are verb stems; ジョン is a cast
  list), so `scripts/placement_report.py` runs each through the
  tokenizer and sums the counts per (lemma, reading): ~34,800 words.
- **A level check**: the community JLPT lists from elzup/jlpt-word-list
  (MIT), which are Jonathan Waller's tanos.co.uk lists (CC BY). The
  deck is in all likelihood a descendant of the same lists — the sizes
  per level match to within a few dozen — so this measures drift from
  the source, not an independent judgement.

`python -m scripts.placement_report` prints three candidate lists, forty
at a time with `--slice N`, for the content audit to work through (the
playbook's "missing words" slice kind is this): deck cards placed above
the level the JLPT lists give the word (546, most of them the lists'
N3 the deck holds at N2 — the old level-2 split); JLPT-list words with
no card (378 once affix patterns and variant rows are left out); and
words in the ranking's first 6,000 with no card (916), gated through JMdict
so fillers, names and stems never reach the list. The rule for a match
is the same everywhere: a kanji card by its form (and UniDic's lemma
for it) paired with its reading, never by reading alone — 琴 is not
事's rank 1 and 来る read きたる is not the N5 来る — and a kana-only
card by its reading. The script never changes a card.

The one thing it rewrites, with `--rebuild-order`, is
`vocab_frequency.json`: the deck's own keys in the ranking's order,
the 20% the subtitles never say after them in their old order. Rebuilt
here, so the 頻度 tiers mean something for the first time; the file is
a derivative of a CC BY-SA list and carries that attribution.
`tests/test_placement_report.py` holds the file equal to what the
script would write, the ranking to words rather than surfaces, and a
homophone to never inheriting a rank.

Coverage: N5 485 of 675 cards ranked, N4 463 of 643, N3 1,501 of 1,816,
N2 1,255 of 1,794, N1 2,341 of 3,476; medians 1,545 / 2,354 / 2,672 /
8,872 / 8,334. If BCCWJ is ever fetched, the ranking half is re-based
on it with the same script.

**The content audit's #256** found that the ranking had been a ranking
of morphemes reaching the learner through the 頻度 tiers: the list cuts
教えて into 教え + て, and UniDic filed each piece under whatever it
reads as alone, so the first card of the first tier was a kana で
glossed "outflow" (the て-form's で), 仕様 ranked 27th on the surface
しょ, 診る 22nd on 見る's 見, and する, こと and 教える stood past 3,000th.
`card_rank` now counts only the surfaces that write the card — its own
kanji, a kana spelling only where no kana card teaches the word, the
stem the list cut a verb to — and the order was rebuilt (する 3rd, 言う
12th, 教える 125th; で, 嗚呼, 持ち, 教え and 考え past the ranked). What it
cannot separate is in the script's docstring: a lone kanji stem that is
also a noun (作, 死), and a suffix (〜的). The same run folded 出合い and
出合う onto 出会い and 出会う (one JMdict entry each, 1.4% of the
subtitles' writing), corrected ぜんぜん's "not entirely" and 携帯's
"carrying something", and moved fourteen everyday N1 words in the
ranking's first 1,500 down to the lists' N3 (携帯, 治療, 保護, メッセージ,
脳, データ, ルール, 癌, 後悔, 指揮, 興奮, 自己, 予想, 上司); 捜査 stays
(police dramas), and so do 振り, 片付け and 怒り (their verbs' counts).

The three lists are in the audit's rotation: `placement` is the fourth
area of `scripts/audit_slice.py` (from 2026-09-21), reading
`datas/vocab/placement_lists.json`, which `placement_report --write-lists`
writes and a test holds equal to the script's output, so the rotation
stays tokenizer-free; the playbook's step 1 says what a placement slice
is and what a finding on it may propose. Nothing moves or is added
without the evidence bar. The 105-slice placements flagged earlier (顔
at N5, 支援 and 専門家 at N1) are on the first list.

### 110 — the pool, in place rather than rebuilt (DONE, 2026-09-21)

The plan was one rebuild of `vocab_jmdict.sqlite3` against the grown
deck. It cannot be done here and should not be done lightly anywhere:
a pool row's SRS card id is its `id`, the row's position in the export
it was built from (`vocab_jmdict_data.py`, CARD-ID SCHEME), so a rebuild
from any other JMdict edition renumbers every pool card a learner
holds, and the export this pool came from (JMdict 2026-07-15) is
gitignored and not on this machine. A rebuild is only ever safe from
the same export, or with a `migrate_jmdict_card_ids`-shaped migration
beside it.

`scripts/prune_pool_overlap.py` does the same job in place: it finds
every pool row whose (kanji, kana) the deck serves — 28 today, the four
kana-only words that sat on both sides since the first build (しまう,
ね, とん, ふと) plus 102's and 105's cards — moves each row's senses
blob to `curated_senses` under the deck's key first (a word added after
the build had no curated row and read its glossary and examples from
the pool row through `vocab_extras._find_senses`'s fallback; delete the
row alone and 母 loses its example sentences), then deletes the
entries and senses rows. Every other id stays where it is; `freq_rank`
keeps its gaps, which every reader tolerates (BETWEEN, COUNT). Reports
first, `--yes` applies, idempotent. `KNOWN_POOL_OVERLAP` in
`tests/test_dictionary_vocab.py` is the empty set now and stays so: a
deck addition that skips the script fails there, and a test holds that
母 still has its examples. The theme lists follow in the same run: four
rows (子犬, 顔, コンビニ, スマホ) named their word through the pool's
domain and are the deck's now, which is what a rebuild of the theme
index would do too.

**110b — the learner's pool card onto the deck card (DONE, 2026-09-21).**
A learner who studied a word from the pool before the deck taught it
holds a `vocab_jmdict_{id}` card that now resolves to nothing. The prune
records every id it deletes in `datas/vocab/pool_moves.json`
(`{id: {card, key}}`, append-only, the 28 backfilled), and
`scripts/migrate_pool_cards.py` renames the learner's rows onto the
deck card after the deploy, merging where the deck card was already
studied (the vocab migration's own merge rule, imported), and moves a
frequency pin from the pool's domain and key to the deck's. An id still
in the pool, or in neither the pool nor the record, is left as it is
and reported. Reports first, `--yes` applies, `--user` scopes;
`tests/test_migrate_pool_cards.py` pins the merge and the leave-alones,
and holds the shipped record to real deck cards and gone pool rows.

### After the review of the branch (2026-09-21)

A code review of the twelve commits found two defects, both fixed:

- **A level move must not list its deck key.** `key_moves()` derived a
  pin rename for every `MOVES` line; a 106b merge changes the id and
  not the key, so its entry was a rename onto itself, which the
  migration applied as an UPDATE matching nothing followed by a DELETE
  of the learner's pin on どう, この, できる, 見る, 対立… Identity
  entries are skipped now, and `test_vocab_deck` holds that they are.
- **The entry plate read the French map by written form**, so plan
  107's per-card line never reached the screen and the N5 私 still
  read "je (fem.)". `DictionaryDetail.jsx` reads the card's own key
  first, then the form, then the server's gloss. Its browser test did
  not run in this environment (the pinned Playwright's browser cannot
  be downloaded there); CI runs it.

### 112 — one word, one card, whatever its spelling (DONE, 2026-09-22)

106b merged the pairs that shared both fields. The owner's report was
that the decks still held duplicates, and they did: pairs that shared
the WORD and not the fields, which no test could see. Found with
JMdict (the `jamdict-data` edition on PyPI, entry by entry, so a pair
counts only when both cards are one dictionary entry) and then with a
mechanical check that needs no dictionary, which is what guards them
now (`audit_vocab_deck.spelling_pairs`, held empty by
`test_audit_vocab_deck`).

**The kanji deck** listed 23 characters twice, identical entries at N5
and N4 (耳 at N5 and N3): the N5 list had been widened to the community
lists' N5 without the old N4 list losing them. `kanji_to_id` keys on
the level, so a learner's 会 forked into two cards. The N4/N3 copies
are gone; `content/kanji_renames.py` maps each onto the N5 card and
`scripts/migrate_kanji_ids.py` carries the rows (the vocab migration's
merge helpers, so the two cannot disagree). The deck is 2,212 entries
over 2,212 characters; `test_migrate_kanji_ids` holds it so.

**The vocab deck**, 8,404 → 8,091, 361 `MOVES` lines onto 304 cards,
all at the lower level:

| kind | cards kept | example |
|---|---|---|
| a reading the lower card packs | 3 | 十 (じゅう, とお at N3) → 十 じゅう/とお (N5) |
| the same kana word twice | 11 | いい, よい (N3) → いい/よい (N5); インキ → インク |
| one word, two kanji spellings | 70 | 終る (N5) + 終わる (N1) → 終わる (N5); 見付かる (N2) → 見つかる (N4) |
| a written form that misspells its reading | 2 | 誰 read だれか (N5) → 誰か; お・金持ち → 金持ち |
| two spellings packed in one field | 8 | 川/河 (N5) → 川; 伯父/叔父 read おじいさん → おじいさん |
| a kana card above its own kanji card | 11 | あした (N3) → 明日 (N5) |
| a "usually kana" kanji spelling above the kana card | 198 | 此れ (N1) → これ (N5); 美味しい (N1) → おいしい (N5) |
| same level | 1 | 唯 → ただ (N3) |

The survivor keeps the lower card's spelling, unless that spelling is
the nonstandard okurigana of the two (終る, 落る, 楽む…), when it takes
the one JMdict lists first -- so 50 lower ids move too, and `KEY_MOVES`
carries their pins. 御馳走 and 御無沙汰 keep 御 over ご: UniDic
lemmatises ご + ちそう to 御馳走, which is what the compound fold looks
up. The packed fields were plan 106's 見る 観る eight more times: the
lemma index keyed the N5 川/河 on the whole string, so every 川 in a
sentence badged the N3 川 card. `test_vocab_deck` now refuses a `/`, a
space or a ・ in the written form.

**Nothing a learner can type or read is lost.** `vocab_renames.
FOLDED_FORMS` is the spellings each card took in, derived from `MOVES`,
and four readers add it and never let it repoint an answer: the
dictionary's search and exact lookup (美味しい finds おいしい; a
favourite kept on 終る::おわる still opens), the breakdown's lemma and
kana indexes (a page's 此れ badges the N5 これ, where it used to badge
the N1 card), and the placement report (the lists' 知合い still says
where 知り合い sits, and is not a word "with no card").
`migrate_vocab_ids` now moves `dictionary_favorites` with the pins, so
the star on a renamed card stays lit.

Deploy, then, once each: `migrate_vocab_ids`, `migrate_kanji_ids`,
`migrate_pool_cards` (the N5 初め took one pool row in, recorded in
`pool_moves.json`). The first ride's N1 card was 乗り換え, now N2; it is
始発.

**Left, each a decision rather than a duplicate the rule settles:**

- **A kana card below a kanji card JMdict does NOT mark usually-kana**
  -- about a hundred: いす (N5) / 椅子 (N3), かぎ / 鍵, おもしろい /
  面白い, ほんとう / 本当, いちばん / 一番. The rule would keep the kana
  card and take 椅子 off every card in the deck (the dictionary still
  finds it); the other way puts 椅子 on the N5 card. The first is the
  JLPT lists' choice, the second decision 3's. The owner's call.
- **こと (N4) and 事 (N3).** `resolve_kana` never resolves a bare こと
  (it is the nominaliser), so folding 事 into こと would strip the badge
  from every 事 in a sentence.
- **Different kanji for one reading** (会う/遭う, 計る/量る/測る,
  換える/替える/代える, 川/河) are different written words and stay,
  though several share an English gloss word for word -- the gloss is
  the content audit's to sharpen.
- **The N2 御手洗 read おてあらい** is glossed as a shrine's purifying
  font, which JMdict reads みたらし: a content-audit finding, listed in
  `audit_vocab_deck.DISTINCT_PAIRS` so the guard does not call it a
  duplicate of お手洗い.

### The first vocab audit (#154, 2026-09-22)

Run 1 of the content audit took the forty riskiest cards and filed ten
findings the morning before 112 landed; 112 had already settled two of
them (明い → 明るい at N5 with the eight other inverted cross-reference
spellings, and 下る::さがる into 下がる). The rest, all through
`curated_senses`:

- **A card carrying another word's meaning.** 変化::へんか was *goblin*
  (へんげ), 臭い::くさい was 匂い's *odour*, 気味::きみ the suffix ぎみ
  (the N3 grammar point 〜気味 teaches that; the card is きみ, *feeling*),
  無::ぶ む's *nothing*. 一部 leads with *a part* now, not the counter.
- **Another reading's gloss written across a form's rows**, the pattern
  behind 後::うしろ: a card whose gloss shares no word with its own
  JMdict senses, among forms that repeat one gloss. 空::から was *sky*,
  額::がく *forehead*, 軒::けん *eaves*, 金::かね *gold*, 生::せい and
  上::かみ carried なま's and じょう's, 為る::する なる's -- seventeen cards.
  Plan 107 had given most of them a correct French line; the English
  was never touched.
- **The export's length cap.** No gloss reached 110 characters; 37 of
  the longest stopped mid-word, on a dangling "to" or an open bracket
  (保つ "to keep we", 渋い "…, 3"), and several French lines with them
  (合わす ended "à", 下地's *spadework* was *bêche*). Each is JMdict's
  senses, complete and shorter.
- **十分 ten minutes read only じっぷん.** It is じゅっぷん/じっぷん now,
  a `MOVES` line, since the app's own dictation says じゅっぷん.
- **頃 read けい is no word** (the reading lives in 頃日 and 頃刻; JMdict's
  only 頃【けい】 is a Chinese unit of land, and neither JLPT list has
  it). The N1 card taught ころ's meaning, KANJIDIC's for the character,
  so it leaves the deck and its rows go to the N3 ころ card -- the first
  `MOVES` line that is not a spelling of its target, which
  `vocab_renames.NOT_FOLDED` keeps out of `FOLDED_FORMS`: the move
  carries the progress, and the dictionary does not learn to answer
  けい with ころ. 8,091 → 8,090.

`scripts/audit_slice.py` read the French by written form (#155), so
the dump showed 23 of the forty with another reading's French; it goes
through `translations.fr_gloss` now. Left: the other forms that share
one gloss agree with JMdict closely enough that the audit's slices,
not a sweep, should judge them.

### Readings that were not the word's (2026-09-24)

Found while looking into example words in the kanji entry panel that
did not light their kanji. Every card below was checked three ways: the
JMdict match its senses were built from (`vocab_meanings.json` as of
`f691b87a`, before the optimisation dropped the field, recorded
`exact_reading` when the reading is JMdict's and `term_only` when only
the written form matched), the two JLPT lists in `datas/vocab/sources/`,
and UniDic's reading of the word, which is what the breakdown looks up.
Every line is in `vocab_renames.MOVES`; the ones marked *no word* are in
`NOT_FOLDED` too.

| Card | Evidence | Decision |
|---|---|---|
| N3 賛成 `Uӣ[い` | mojibake of さんせい; the lists put 賛成 at N3 | **corrected** to さんせい at N3, and the N1 賛成::さんせい **folded** into it: 106b missed the pair because the kana differed. *No word* |
| N1 途中 つちゅう | `term_only`; N4 とちゅう | **folded** into N4, gloss the union ("on the way, en route"). *No word* |
| N1 三日月 みかずき | `term_only`, a ず for づ; N2 みかづき | **folded** into N2. *No word* |
| N1 平均 ならし | `term_only` (ならし is 均し); N3 へいきん | **folded** into N3. *No word* |
| N1 徐々 そろそろ | `term_only`; glossed with JMdict's そろそろ senses | **folded** into the N4 kana そろそろ, gloss and French the union. *No word*, so 徐々 in a text no longer badges as そろそろ (徐々に reaches its N3 card) |
| N1 一筋 ひとすき | `term_only`; the N1 list and UniDic say ひとすじ | **corrected** to ひとすじ in place. *No word* |
| N1 真実 さな | `term_only`; the N1 list and UniDic say しんじつ | **corrected** to しんじつ in place. *No word* |
| N1 天皇 すめらぎ | `exact_reading`, tagged archaic; N2 てんのう | **folded** into N2: same gloss, no list has すめらぎ, and word_reading answered 天皇 with it |
| N1 他人 あだびと | `exact_reading`, JMdict's "outdated form"; N3 たにん | **folded** into N3, for the same reasons |
| N1 少女 おとめ | `exact_reading` (a gikun); N3 しょうじょ | **folded** into N3: same gloss, and no list has it |
| N1 予言 かねごと | `exact_reading`, archaic; the N1 list and UniDic say よげん | **corrected** to よげん; "promise" (かねごと's sense) gives way to "prophecy" |
| N1 旧事 くじ | `exact_reading`; no list has the word; UniDic says きゅうじ | **corrected** to きゅうじ, the reading every text gets |
| N1 融通 ゆうずう | `exact_reading`, JMdict's common (⭐ ichi) reading; the N1 list and UniDic agree | **kept**. The pool shows only ゆうづう because the deck's own pair was left out of the pool export, not because JMdict prefers it |

The five real readings stay in `FOLDED_FORMS`, so searching すめらぎ or
かねごと finds the card for that word. The four corrected cards now overlap the pool's
一筋, 真実, 予言 and 旧事 rows, so `prune_pool_overlap --yes` took them
out (`pool_moves.json`, for `migrate_pool_cards`). 8,090 → 8,082 cards.
`test_vocab_deck`'s new `test_the_reading_field_is_written_in_kana`
holds the mojibake class: whatever script the next one lands in, it is
not kana.

Left, and why:

- **N5 `::より、ほう` "used for comparison."** is residue, not a word:
  it is the N5 grammar point 〜より〜のほうが, and the N5 list has
  neither より nor ほう. It stays for now, because it has nowhere to go.
  No N5 card can take its rows, a move up to the N3 より would break
  `test_a_rename_that_changes_the_level_moves_down_never_up`, and
  there is no mechanism for retiring an id with no target. The N3 より
  is glossed "twist, ply" (撚り), which is what the N3 list itself says
  (elzup's `n3.csv`). That is a content-audit question of its own.
  *Retired the same day, and the mechanism built for it; see below.*
- **The reading field's other residue**: 四 `し / よん`, 九 and 七 join
  two readings with " / " (plan 106 fixed 十's space), and 31 N4 cards
  still carry `・する` in the reading (plan 106 took the する out of
  掃除 only). Fixing either changes ids, so each needs `MOVES` lines of
  its own. *Done the same day; see below.*

### " / " and "・する" out of the reading field (2026-09-24)

35 cards, one more than the scan above counted (the N5 ラジカセ /
ラジオカセット joined its two with " / " too). Each is a `MOVES` line,
and none of the old pairs reaches `FOLDED_FORMS`: " ", "/" and "・" are
in `_NOT_A_SPELLING`.

- **" / " → "/"**: 四 `し/よん`, 九 `きゅう/く`, 七 `しち/なな`, ラジカセ.
  `card_lookup._reading_variants` already stripped the spaces, so the
  lookups were never hurt. But `spelling_pairs` split on "/" without
  stripping, so "し " matched no reading, and the N3 四 read し and read
  よん stayed hidden beside the N5 card. They fold into it now, as
  the N3 十 cards did in 112, and so do the N3 九 and 七 pairs.
- **`・する` dropped**: the 31 N4 cards now read the noun, as 掃除 did
  in 106, and take the noun's gloss and French. 26 of them were the
  noun card again at N3 (N2 for 拝見 and 退院), which folds down into the
  N4 card by 106b's rule. The N3 びっくり takes plan 112's 吃驚 line
  with it, since a move is one hop. The five with no noun card get the
  noun's JMdict gloss: けが "injury, wound", けんか "quarrel, fight",
  あいさつ "greeting, salutation", チェック "check, inspection", 生活
  "life, living". チェック and 生活 overlapped the pool, so
  `prune_pool_overlap --yes` took those two rows out.
- 8,082 → 8,050 cards. `test_the_reading_field_is_written_in_kana`
  no longer allows " " or "・"; "、" stays until the N5 より、ほう
  goes.

Left for the owner: けが, けんか and あいさつ are kana cards at N4 beside
the N3 kanji cards 怪我, 喧嘩 and 挨拶. They join 112's deferred "kana
card below a kanji card" family (いす/椅子).

Found after, and done the same day: four N5 cards packed the する with
no ・, 106's 掃除 shape exactly: 練習 れんしゅうする, 散歩 さんぽする, 勉強
べんきょうする, and the kana-only コピーする. Each had an N3 noun card,
which folds down into it; コピー's gloss loses its "(1)/(2)" export
numbering on the way. 8,050 → 8,046. する is kana, so the reading test
could not see them. `test_the_reading_carries_no_suru_the_word_does_not_write`
can: it asks `furigana.written_reading` (#175) whether a card's written
form spells its whole reading, and for a kana-only card whether the
stem is a card of its own.

### より、ほう retired, and a way to retire (2026-09-24)

A `MOVES` line needs a card to carry the rows to, and the N5 `::より、ほう`
had none. It is the grammar point 〜より〜のほうが, which the N5 grammar
deck teaches, exported as a vocab card. So `vocab_renames.RETIRED` is
new: an id that leaves the deck with no target, mapped to the reason
the migration prints. It is for residue that was never a word. A real
word always has a card to move to.

What `migrate_vocab_ids` does with a retired id, and why:

- **Drops the schedule** (`card_modes`, then `cards`), the deck rows,
  and the pins and favourites on its deck key (`RETIRED_KEYS`). Leaving
  them was not harmless. The due counts and queues already skip content
  that is gone (`daily_queue.lanes`), but a deck's `card_count`, its
  modes, its publish check and the free-tier limit all COUNT
  `deck_cards` raw. A deck therefore said "N cards" and listed N−1. A
  schedule left behind also drove one phantom "next review" countdown,
  and it put a "—" row in the report's weakest list.
- **Keeps `review_log` and `card_first_review`.** XP, the level, the
  streak, the 番付 standing, the daily-new budget and the journey's
  item counts are all sums over them. A learner who reviewed the card
  keeps what they earned, which is `prune_withdrawn`'s rule for a
  withdrawn deck's followers.
- A second run finds the id again in the history it keeps, reports
  "history only, nothing to drop", and drops nothing.

Grammar's `RETIRED` (plan 087) leaves every row in place and only
reports. Its four retired points have the same deck-count leak, and
this is the shape a fix for them would take.

Held by `test_vocab_deck`: no retired id is served, none is also in
`MOVES`, every retirement says why, and no retired key is a key a
served card still carries (a deck key is level-free, so deleting such a
pin would take a live card's). The served-id guard now accepts an id
that left through `RETIRED`. `test_migrate_vocab_ids` holds the fate
itself with a probe card, and a probe learner seeded on the real id went
through a dry run, `--yes` and a second run as described above.

The card, its French line, its snapshot id and its frequency key are
gone, and the placement lists come out unchanged. "、" leaves
`test_the_reading_field_is_written_in_kana`'s alphabet with it.
8,050 → 8,049 cards.

### 153 — the cards plan 151's word reviewers found (2026-09-27)

Plan 151's reviewers read the breakdown's cards against the sentences
they stand in, and after its lookup fixes a list remained where the
card itself was wrong. Each was checked the three ways above, against
JMdict 2026-07-15 (the `f691b87a` match, and the pool for the pair's
neighbours).

A reading put right is a new card id, and here the old ids are deleted
rather than moved: `RETIRED`, the owner's call, so the corrected card
starts new for every learner. `migrate_vocab_ids --yes` drops the old
schedules, deck rows, pins and favourites and keeps `review_log`, as it
does for より、ほう. 下す stays 下ろす's spelling through `FOLDED_ONLY`, a
fold with no rows behind it, so the N3 list's 下す finds its card.

| Card | Evidence | Decision |
|---|---|---|
| N5 半分 はんぶん "half minute" | `exact_reading`: *half*. The gloss is 半分【はんぷん】's | gloss **corrected** |
| N3 盛り さかり "helping, serving" | `exact_reading`: *height, peak, full bloom, prime*; "serving" is もり's | gloss **corrected** |
| N2 目下 めした "at present, now" | `exact_reading`: *subordinate, junior*; "at present" is もっか's, which the N1 list has | gloss **corrected**; もっか a card of its own |
| N3 札 さつ "token, label, ticket, charm" | `exact_reading`: *banknote*; the rest is ふだ's (N1 list) | gloss **corrected**; ふだ a card of its own |
| N3 人気 にんき "sign of life" | `exact_reading`: *popularity*; "sign of life" is ひとけ's | gloss **corrected** |
| N3 羽 はね "counter for birds, rabbits" | `exact_reading`: *feather, wing*; the counter is わ | gloss **corrected** |
| N3 否 いや "no, the noes" | `exact_reading`: *no*; "the noes" is 否【ひ】's | gloss **corrected** |
| N1 寒気 かんき "cold, frost, chill" | `exact_reading`: *cold, cold air*; "chill" is さむけ's | gloss **corrected**; さむけ a card of its own |
| N1 杯 さかずき "wine cups" | `exact_reading`: *sake cup* | gloss **corrected** |
| N3 相手 あいて "companion, partner, company" | sense 1 of 3; the sentences use *the other party* and *opponent* | gloss takes all three |
| N1 件 くだん "example, precedent, …" | JMdict no longer gives *example, precedent* | gloss **corrected** |
| N1 疎か おろそか "neglect, negligence, …" | adj-na *negligent, careless*; its French said *négligence* twice | gloss **corrected** |
| N1 割 かつ, 割る's senses | `term_only`; かつ is the on-reading; the N1 list's word is 〜割 わり | **corrected** to わり, "rate, ten percent" |
| N1 共 きょう | `term_only`, on 共【とも】's senses word for word | **corrected** to とも |
| N1 愛憎 あいにく "likes and dislikes" | `term_only`; あいにく is 生憎; JMdict あいぞう *love and hate* | **corrected** to あいぞう |
| N1 音色 おんいろ | `term_only`; JMdict and the N1 list: ねいろ | **corrected**; "synthesizer patch" dropped with it |
| N1 復旧 ふくきゅう | `term_only`; JMdict and the N1 list: ふっきゅう | **corrected** |
| N1 地形 じぎょう, 統治 とうじ, 施行 しぎょう | `exact_reading` but unmarked; ⭐ and the N1 list give ちけい, とうち, しこう | **corrected** |
| N3 下す おろす | JMdict tags 下す read おろす as irregular okurigana of 下ろす; 下す is くだす | **corrected** to 下ろす, 112's 終る rule, 下す kept as its spelling (`FOLDED_ONLY`); 降ろす stays its own card |
| N1 否 いいえ "no, nay, yes, well" | `term_only` (否 is いや, いな, ひ); 112's 此れ at N1 beside これ at N5 | **gone**; the N5 いいえ is the word |
| N3 時 とき, N1 故 こ, N1 件 くだん, N1 社 やしろ, N1 疎か おろそか | each is the word its reading says | **kept**; the sentences read another word |

The rest were words the deck lacked, not wrong ones, and decision 1
settles them: a word the app's sentences name has a card, or is grammar,
or the sentence changes. Each card goes in at the lowest level a taught
sentence or a JLPT list gives it:

- **N5**: 時 read じ "o'clock", 年 read ねん, 月 read がつ and 杯 read はい.
  These are the N5 list's 〜時, 〜年, 〜月 and 〜杯; 時, 年 and 月 have 41,
  16 and 6 uses.
- **N4**: 寒気 read さむけ, "chill", for the N4 〜がする example (さむけが
  する). The N1 list has it too.
- **N3**: 件 read けん, "matter", from the N3 list.
- **N2**: 下 read もと, from the five 〜のもとで sentences, and 社 read しゃ,
  from the N2 list's 〜社.
- **N1**: 故 read ゆえ, 目下 read もっか and 札 read ふだ, from the N1 list.

**Grammar, not cards**: 〜はおろか's おろか and 〜や否や's いな, which
are in neither list (`IGNORED_LEMMAS`, like いかん).

**Not a deck word**: 下す read くだす is in no JLPT list and no taught
sentence. Its rank 92 in the "frequent, no card" list was every ください:
the subtitles cut it 下さ + い, and UniDic reads a lone 下さ as 下す.
`placement_report.FRAGMENTS` now credits くださ, 下さ and もら to 下さる and
もらう. くださる goes from 5,824th to 68th, もらう from 237th to 97th, and
盛る, which もら had inflated, from 166th to 5,968th. 下す itself ranks
16,408th, and the pool glosses it wherever a sentence has it.

**In context**: UniDic reads a lone 盛り as もり, a serving, even in
JMdict's own example on the さかり card, 桜の花は４月が盛りだ.
`reading_context` now reads it さかり where the sentence says peak:
〜が盛りだ, 今を盛りと, 盛りを過ぎる, 盛りがつく, and 花／夏／人生の盛り.
ご飯の盛り and 盛りがいい stay もり.

**Kana sentences the tokenizer cut into other words** (105 named two,
as a finding for the audit). They were worse than unmatched:
りゅうがく took the N1 流, "current"; しゅくだい took 対, "versus", or
砕く, "to smash"; ほうがせが held がせ, "fake". 宿 and 留 are N3 kanji, so
each sentence keeps its point and says it in words the tokenizer reads:
来年、日本の大学で勉強することにしました, 今日は勉強しなくちゃいけない,
しごとはまだおわっていません, and わたしよりあにのほうが、せが高いです.
`check_grammar` is clean.

19 pool rows came out (`pool_moves.json`). 割 read わり had none, because
the pool files the word under 割り. Its `curated_senses` row is therefore
the old 割::かつ row, which the `term_only` match had filled with
割【わり】's senses all along. 8,045 → 8,055 cards. The absent lemmas
went 178 → 161 and the occurrences 419 → 315.

### 260 — the levels two signals agree on (DONE, 2026-10-20)

A review of every card's level against what the repo can measure, with
one rule for a move, applied to the whole deck rather than to the cards
that looked wrong:

- **A card moves down only when two signals outside it agree.** The
  community lists (`jlpt_tanos.json`, the deck's own ancestor) put the
  word lower, *and* the app puts it in front of a learner lower: a
  grammar point of that level teaches it, or a sentence of that level
  has it. The sentences are every one the app shows -- the reading bank,
  the catalogue's examples, its tours, the conversation bank, dictation,
  12,599 in all -- read through the breakdown's own lookups and then by
  hand, because those lookups badge a kana word as a kanji card it is
  not (ホット as ほっと, ゆうびんきょく as 曲, はかった as 諮る, よる
  "night" as 因る): none of those counted.
- **It goes to the level both support**, the lists' or the app's when
  the app's is higher: 階 is N5 in the lists, but no N5 sentence counts
  floors, so it stops at N4.
- **A word the lists do not have** (自信, 曲, 指示, スピード) moves to
  the lowest level whose sentences use it, and only when its subtitle
  rank sits inside that level's own range (at or above the level's 75th
  percentile: N5 3,127, N4 4,753, N3 4,861, N2 14,661).
- **A transitive and its intransitive move together** where the lists
  hold both at the target (揃える/揃う, 溜める/溜まる, 代わる/代える).
- **A spelling changes only on the evidence #360's 然して had**: JMdict
  marks the word usually kana, its kanji form carries no priority tag,
  and the course's sentences never write the kanji. 又 is the one card
  that passes; 頃, 御 (お) and 毎 (ごと) carry priority tags and keep
  their kanji.

95 cards moved, all down (`vocab_renames.MOVES`, "Plan 260"). The
largest group is the counters and affixes. The lists write them with a
tilde (～枚, ～さん), which `placement_report` could not match, so the
N1 shelf held さん, 歳, 枚, 冊, 匹 and ぐらい although the N5 lesson of
助数詞 teaches 枚 and names 冊 and 匹, the N5 lesson 〜くらい／〜ぐらい
is ぐらい, and N5 sentences say すずきさん, 二十さい and 五さつ. The
report matches those rows now (`_jlpt_index` keys a ～ row as the bare
word too, still paired with its reading, so ～人 じん is never 人 ひと),
so the counters still above the lists (区, 員,
製, 軒, 式, 年生, 番目 and the N2 rows) are on the audit's list
rather than invisible. The rest are words of the first lessons held at
N2 and N3 (どんな, ひらがな, カタカナ, よろしく, また), N1 words the
lists and the app's N2 and N3 sentences agree on, and 24 of the lists'
N3 the deck held at N2 since the old level-2 split, each in a sentence
at N3 or below.

**What moved with them.** Ten rows of the reading bank had counted a
moved word as one of their two words of the level (失礼 at N3, 中身
and 揃える at N2, 曲 at N1): each takes a word of its level the deck
already files there, in the smallest change that keeps its sense and
its translation (人前 is no card, so 相手に失礼; 便利で手頃; 一通り
確認; 各地の知事; 看病しながら; 蓄えた; 心身の疲れ; 世話を引き受けて;
懐かしいメロディー), each through `reading_bank_report --check`, and
the 挑戦 row keeps its words and takes 司法 for its focus.
`LEVEL_WORDS_FLOOR` moves down with the cards, as it did for plan 227:
the words left the level they were counted at, not the bank. Seven of
the moved words had written sentences (plan 227) above their new level:
the five now at N5 have new ones in the N5 bank's own style (whole
words in kana, N5 grammar), 御 and おとなしい a word in kana each.

And the placement test, rebuilt from its seed over the moved deck,
showed a bug it had always had: `exam_kanji_gen`'s reading item took a
word the deck writes in kana and printed an empty prompt over four
spellings, on 80 of the first 300 papers. The exams never pass it such
a word; the placement test passes its whole level. It skips them now,
and `test_placement` holds thirty seeds to a prompt each.

**Left, each for a reason:**

- **The kana card below its kanji card** (いす / 椅子, おもしろい /
  面白い, ほんとう / 本当: about eighty of the lists' "placed above"
  cards) is plan 112's open decision, the owner's, and nothing here
  touches it.
- **One signal is not two.** A word the lists put lower with no
  sentence or lesson below its card stays where it is and is the
  audit's: 死, 産む, 怒り, ストレス, 区, 員, 製 among them. So is a
  word only a sentence puts lower, the lists silent and the rank out of
  range (グラフ, 割り込む).
- **The lists are not always right.** 160 N1 cards the lists put at N3
  with nothing in the app saying so (諮る, 享受, 刊行, 年鑑, 女史) are
  the lists' estimate against the deck's, and stay.
- **A card stopped short of the lists stays on their list.** 階, 日,
  度 and 台 (N4, the lists N5), 驚き and 挑戦 (N2, the lists N3) went
  as far as the app's sentences go, and `placed_above` still shows them:
  the next placement slice should read this section before it proposes
  the rest of the way.
- **No card moves up.** 寒気 and 引き出す (N4, the lists N1 and N2)
  may be low, but `test_a_rename_that_changes_the_level_moves_down_never_up`
  forbids it for a reason: a move up takes the card out of a lower
  learner's deck. It would be a retirement and a new card.
- **A card whose first gloss is another word**: 通 (つう) leads with
  *connoisseur*, an N1 sense, though the lists' ～通 is the N2 counter.
  The gloss is the audit's first.
- **近付く keeps its spelling**: the subtitles write 近づく nine times
  in ten and the course always, but its pair 近付ける would be left in
  the other spelling. A spelling question for both, not a level one.

Deploy, then `python -m scripts.migrate_vocab_ids --yes`: it renames
each learner's rows and rewrites `deck_cards.level` from the target id.

### The placement audits' proposals (#360's B, #439's 体重; 2026-10-28)

#360 applied its A findings; its proposals waited. Decision 1 settles
most of them: a word the course's sentences say has a card, at the
lowest level a sentence or the lists give it (plan 153's rule).

| level | added | the lowest sentence that says it |
|---|---|---|
| N5 | もしもし, ただいま | N5 grammar and conversation (ただいま is a wrong reply's greeting at N5, the adverb from N4: the card carries both) |
| N4 | 専門 | N2 comprehension (専門の業者), the lists' N4; JMdict gives it no sentence, so two are written |
| N3 | 体重, 主人, 自宅, 生涯, 地面, イメージ | N3 comprehension (体重, 店の主人), conversation (ご自宅) and exam paper (地面); 生涯 and イメージ are the lists' N3 |
| N2 | 勝手, 全力, 行方, 職場, 自ら | N2 grammar, or the lists' N2 |
| N1 | 内緒, バッテリー | an N1 exam reading (内緒) and N1 grammar (スマホのバッテリー); the lists' N1 |

Each took its pool row's senses (`pool_moves.json`), so a learner who
held it as a pool card keeps it after `migrate_pool_cards`.

#360's B5, the class behind 然して: ten cards whose only spelling
is one JMdict flags rare for a word it marks usually kana, while the
course writes the kana, became kana cards at their level (`MOVES`):
纏める, 漸く, 狡い, 飽くまで, 若しかして, 纏め, 外方, 填まる, 嘗て, 態々.
Two did not:

- **傲る (N1, "to be haughty") stays.** The course's おごる is 奢る, "to
  treat", in nine sentences of ten (おごるよ, コーヒーをおごってね),
  which the pool glosses right today; a kana おごる card would gloss
  them all "haughty". 奢る has no card, though N3 sentences say it:
  the next placement slice's to propose.
- **朝御飯 is the owner's call.** Not usually kana, and one of four N5
  cards (御飯, 朝御飯, 昼御飯, 晩御飯) that spell 御 where the course
  writes ご or kana. The four move together or not at all.

#360 counted only the `jp` and `sentence` fields, so it read 地面, 内緒,
イメージ and バッテリー as unused: the exam seeds and N1 grammar say
them, and they are above. Not added, the lists and a rank alone (#360's
B4 rest, #439's 菌): 正体, 台詞, 所有, 親父, お袋, 折, 狩り, パパ, リード,
ノー, 菌 (the course's 菌 is 黴菌, its own card).

Deploy, then `migrate_vocab_ids --yes` and `migrate_pool_cards --yes`.

### 314 — お願いします at N5, the owner's call (2026-11-09)

Plan 314's breakdown reads a closing お願いします as the deck's "please"
(`card_lookup.resolve_please`), where it had read 願う "to desire". The
deck held the word twice, in kanji at N1 and in kana at N2: plan 112's
open pair, a kana card below its kanji card. So the N5 pages, which say
it from the first conversation, showed an N1 or an N2 card.

The owner moved it to N5, over plan 260's rule: the lists put it at N2,
where two signals would have stopped. Both cards became one N5 card,
`vocab_N5_お願いします_おねがいします` (two `MOVES` lines, "Plan 314"),
since the same word twice at one level is the duplicate 106b and 112
merged.

- **The spelling is the lists'.** Decision 3: a card's level is the
  word's, not its kanji's (願 is N3, as 写 is N4 under 写真). The N5 and
  N4 pages that keep to their kanji write it in kana, which finds the
  card: the fold, and `FOLDED_FORMS` for the dictionary and the kana
  index.
- **The gloss tells it from its neighbours.** ください and どうぞ are
  "please" at N5 too, so the card reads "please (asking for something,
  or a favour)", in French and Spanish as well.
- **The written sentences went.** `example_added.json` holds only words
  JMdict gives none; the kana card had two, and the kanji card has its
  own.
- **It counts as itself.** The fold no longer keeps お, 願う and する as
  its parts, so an N5 page that says お願いします counts the card, and
  no 願う (`LOCAL_REV` 47).

The deck is 7,979. Deploy, then `migrate_vocab_ids --yes`: it moves both
cards' rows onto the N5 card, merging where a learner held both, and a
pin or a favourite kept under the kana card's key (`KEY_MOVES`).

### 346 — the content audit's six issues (2026-12-01)

The audit's open issues (vocab-3, N5 grammar, N5 conversation, N5 tours,
N4 dictation, the subtitle ranking's missing words) were taken in one
pass, each finding on its own evidence, none by count.

- **Eleven cards respelled** (`MOVES`, "Plan 346"): 落着く → 落ち着く,
  傷付く → 傷つく, 近付く/近付ける → 近づく/近づける, 追い付く → 追いつく,
  思い付く/思い付き → 思いつく/思いつき, 気を付ける → 気をつける,
  言い付ける → 言いつける, 目付き → 目つき, 果ない → 儚い (an arrow to
  儚い in the dictionary, its two sentences in kana), 仕付ける → しつける
  (tagged usually-kana, a kana card). 近付く's older line was pointed at
  近づく so no move chains. Where JMdict heads a word under another
  spelling than the deck's (落ちつく, 傷付ける) the pool row went with the
  card (`pool_moves.json`), and the respelled card's `curated_senses` key
  moved with it.
- **箸 is one N5 card.** The N2 kanji card and the N5 kana はし were one
  word twice; both are `vocab_N5_箸_はし` now, as お願いします was.
- **Six cards added**: 人々, 最悪, 温める (N3, the food and body half of
  暖める, which is glossed as the room and air half), あいつ (N3, the
  register in the gloss), ほら (N4, kana), 傷つける (N1). 暖める keeps no
  JMdict sentence (they were 温める's) and has two written for it.
  The 温め sentence's old correction, which rewrote it for 暖める, is
  gone: the original is 温める's own.
- **Three glosses said less or more than the word**: 地下鉄 the railway,
  not a train; ドア a hinged door of any kind, not "Western style";
  フィルム a thin sheet as well as camera film.
- **Left, each for a reason**: 気付く, 体付き, 据え付ける (thin or
  split evidence, the issue says so), 袋, おつり, 味噌 and the other
  deck-level notes of the N5 shop scenes (tanos agrees with the deck, or
  the owner's call), 辿り着く, こいつ and そいつ (no use in the app).

The deck is 7,984. Deploy, then `migrate_vocab_ids --yes` and
`migrate_pool_cards --yes`.

### 352 — the seeds plan 260 did not read, お邪魔します, ください (2026-12-19)

Issue 669 found that plan 260's corpus (above: the reading bank, the
catalogue, its tours, the conversation bank and dictation) left out the
comprehension seeds (`content/comprehension/`) and the exam seeds
(`content/exam_seed/`), which a learner reads at their level as surely.
**The corpus of a placement review is every text the app shows a
learner: those two banks as well.** Read by hand there, 21 cards have
both signals, and each goes where plan 260's rule sends it (the lists'
level, or the app's when that is higher; the issue names the sentence):

- **To N3**: 外れる (beside its pair 外す), 押さえる, 挑戦 (the rest of
  the way 260 left open), チャイム, ラベル, 見掛ける, 炒める, 写る,
  分かれる, 教わる, 冷やす, 通勤, アンケート, 寄せる, 増やす, 乾かす.
- **To N2**: 同士, 園 (alone, the zoo of the sentence before), ほっと,
  ストレス, 課題. 同士's gloss gains the suffix the app's N2 text uses
  (町どうし, "the towns among themselves"), which read as 同志's
  "comrade" before.

Issue 672: **お邪魔します was held twice**, in kanji at N1 and in kana
at N2, the pair plan 314 merged for お願いします. It is one card at N5,
the owner's call over plan 260's rule (the lists say N2, where two
signals would have stopped), as for お願いします: the N5 friend-home
scene asks a learner to *say* it, the phrase on stepping into any home.
It is written in the kanji the pages write (two `MOVES` lines; 邪 and 魔
are above N5, and a card's level is the word's), its gloss names the
pair お邪魔しました, and the kana card's written sentences went, as
お願いします's did; the kanji card's own are in N5's kanji. The breakdown reads it
as the card (`card_lookup.resolve_visit`), where it read お + 邪魔
"hindrance" + する. And 水をください's ください is the N5 card "please
(give me)", where it was the N4 verb くださる (`resolve_morpheme`; the
verb's own forms keep くださる). `LOCAL_REV` 59.

The deck is 7,983. Deploy, then `migrate_vocab_ids --yes`.

### 355 — five spellings, ten words, 困る (2026-12-22)

Issue 679 read forty words of the lists with no card (candidates 41 to
80); issue 676 found one gloss.

- **Five cards respelled** (`MOVES`, "Plan 355"). お襁褓 → おむつ, 左程 →
  さほど and 有りのまま → ありのまま are kana cards: JMdict marks each
  usually kana and its kanji form rare, and no text of the app writes the
  kanji, which is plan 260's rule whole. The course writes only the
  first in kana; the other two are said nowhere, and their own sentences
  write the kana. 庖丁 → 包丁 (its own sentence, the corpus and JMdict's
  headword); 引返す → 引き返す, whose card was an arrow, and whose two
  written sentences went, 引き返す having JMdict's. The pool's 然程 went
  with さほど.
- **Ten cards added** (decision 1: the lowest text that says the word, or
  the lists): ふるさと (kana, the pool's 故郷 read so; 故郷 こきょう stays
  its own card) and 水着 at N4; 実家, 見つめる and 思い切って at N3; 見上げる
  and 水面 at N2; ありふれる (two sentences written), ふらふら and 洗面所 at
  N1. Five of their Tatoeba sentences are corrected.
- **困る is trouble, not worry**: its gloss led with "to be worried" in
  English, Spanish and Indonesian, which no dictionary gives it and which
  a duel asked as the right answer.
- **Left**: the seventeen words only a list and a rank ask for, and the
  issue's two classes outside its slice (the other kanji cards JMdict
  flags rare, 偶々 and 厭々 among them; the minority spellings, 溜息 and
  奇麗 among them), each a later slice's.

The deck is 7,993. Deploy, then `migrate_vocab_ids --yes` and
`migrate_pool_cards --yes`.

### 364 — the words behind the new lessons (2026-12-25)

The catalogue's new points are written on words the deck did not hold: a
line lit the point and had no card for the word it hangs on.

- **Seven cards added.** つい at N3 (〜つい〜てしまう); ちなみに, かといって and
  そもそも at N2, kana cards all three, since the course writes them so;
  拍子, 矢先 and 羽目 at N1, for 〜拍子に, 〜矢先に and 〜羽目になる. Each sits
  at the level of the lesson that teaches it.
- **Their sentences**: six written (ちなみに, かといって, 拍子), four Tatoeba
  ones corrected, and 矢先 and 羽目 filed under the sense they use.
- Five came out of the pool (`pool_moves.json`), so a learner who studied
  one there keeps that history.

The deck is 8,000. Deploy, then `migrate_pool_cards --yes`.

## Order and dependencies

103 → 104 → 105 → (106, 107, 108 in any order) → 109 → 110. 103 and 104
are a day; 105 and 106 are content work with a migration at the end;
107 is a data reshuffle with a small reader change; 108 and 109 run as
audit slices over weeks; 110 closes.

## Traps worth knowing before you touch it

- **Correcting a surface field orphans SRS rows** (CLAUDE.md, "Database
  maintenance"): every 106 change needs its `MOVES` line, and
  `test_vocab_deck.py` refuses a target the deck does not serve, a
  chain, and a level change.
- **`vocab_frequency.json` must hold every deck key** — the 頻度 tier
  code resolves through it; a key left out is a card no tier can reach.
  102 inserted its two beside their honorifics; do the same.
- **`audit_slice`'s vocab rotation is risk-ordered over the deck**, so
  adding entries reshuffles which forty a given date audits.
  `tests/test_audit_slice.py` holds the promises, not the members; check
  it after 105.
- **The pool overlap test is exact**: an added card that JMdict holds
  fails it until listed. List, do not delete rows from the sqlite — a
  hand edit is a 76 MB diff and the next rebuild undoes it anyway.
- **`resolve_lemma` runs ungated before `resolve_kana`.** 104 must not
  add bare-kana keys to `_VOCAB_BY_LEMMA` (the こと/もの hazard its
  docstring explains); the katakana fold belongs in the kana index.
- **The reading-badge scanner is also the difficulty gate.** Widening
  its merge (to lemmas, to three morphemes) changes `difficulty.report`
  and therefore which curated sentences pass `test_reading_sentences`;
  do it deliberately, with the bank rerun, or leave it.

## Verification

- 103's report, before and after each plan, checked into the plan's
  record as the two tables above.
- Backend: `pytest` green with the migrations' tests; the N5 count and
  the overlap set updated with each addition.
- The sentence that started this, on the phone: 母 with an N5 badge that
  opens, 日よう日 one row reading にちようび, and 一日中 reading いちにち
  after 106.
