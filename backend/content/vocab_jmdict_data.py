"""
JMdict vocabulary pool — every JMdict term/reading pair NOT already
covered by the app's own curated JLPT deck (vocab_data.py).

MEMORY NOTE (2026-08): this used to eagerly load vocab_jmdict.json
(292,848 entries) into a Python list at import time. Once parsed into
real Python objects (dict + str overhead per field, per entry), that
list is several times heavier than the ~28 MB of JSON it comes from —
comfortably enough on its own to blow a 512 MB deploy's memory budget
once vocab_jmdict_meanings.json's senses were merged in on top of it.

Backed by datas/vocab/vocab_jmdict.sqlite3 instead (built offline by
build_jmdict_db.py). SQLite doesn't load the file into the process —
it reads only the pages a query touches, so RSS stays roughly constant
regardless of pool size. The trade-off is a query instead of a dict
lookup; at this table size (292k rows, indexed) that's sub-millisecond,
irrelevant next to the DB file's own disk I/O.

Public surface kept close to the old module so callers (dictionary.py,
frequency_data.py) don't need a rewrite, but note the real change:

  - VOCAB_JMDICT (the full in-memory list) is GONE. Nothing should hold
    the whole pool in memory at once — callers that used to do
    `for w in VOCAB_JMDICT: ...` need to become a `search()` call
    (indexed SQL, also just plain faster than a 292k-row Python scan).

CARD-ID SCHEME (2026-08 fix): vocab_jmdict_to_id used to build the SRS
card id from entry["seq"] — the JMdict sequence number. seq is NOT
unique per kanji/kana pair (a headword with several readings shares
one seq: measured 781 rows across 290 seq groups out of 212,460
entries in the shipped vocab_jmdict.sqlite3 — e.g. seq=1063550 covers
both シングルス "singles (tennis)" and シングルズ "single people").
Two different words collided onto the same SRS card id, and studying
one silently advanced the other.

It now uses entry["id"] instead — the row's own primary key, unique by
construction, one per kanji/kana pair. This also fixes a second,
independent bug it happened to mask: reading.py's
_known_words_for_mastery() decodes the "vocab_jmdict_<n>" suffix and
passes it straight to get_by_id(), which has ALWAYS queried the `id`
column. While the suffix was really a seq (range ~1,000,000-9,999,999,
disjoint from id's range 0-212,459), that lookup returned None for
essentially every JMdict-pool word — so no JMdict word could ever
count as "known" for reading-difficulty purposes. Now that the suffix
really is an id, that lookup starts working.

Changing the id an existing SRS card is stored under orphans any
progress already recorded against the old (seq-based) id — see
scripts/migrate_jmdict_card_ids.py, which must be run against the
production database once this ships. Until that migration has run,
every returning user's JMdict-pool progress reverts to "new" the
moment they open a word they'd studied before; the migration exists
specifically to prevent that.
"""
import os
import sqlite3
import threading
import unicodedata
from array import array
from functools import lru_cache

from study import search_match

# One level up: this module now lives in a package, and datas/
# is still at the backend root.
_BASE_DIR = os.path.dirname(os.path.dirname(__file__))
_DATA_DIR = os.path.join(_BASE_DIR, "datas", "vocab")
_DB_PATH = os.path.join(_DATA_DIR, "vocab_jmdict.sqlite3")

_COLUMNS = ("id", "seq", "kanji", "kana", "meaning", "freq_rank", "has_examples")


def _row_to_entry(row: tuple) -> dict:
    return dict(zip(_COLUMNS, row))


# One read-only connection per thread (sqlite3 connections aren't
# thread-safe to share). FastAPI/uvicorn workers are process-based, so
# this is a handful of connections per worker process, not per request.
_local = threading.local()


_FR_PATH = os.path.join(_DATA_DIR, "jmdict_fr.sqlite3")
# The layers over the pool a gloss query also reads, by the alias each is
# attached under: French (plan 215) and Spanish (plan 302).
_LAYER_PATHS = {"fr": _FR_PATH, "es": os.path.join(_DATA_DIR, "jmdict_es.sqlite3")}


def _conn() -> sqlite3.Connection:
    conn = getattr(_local, "conn", None)
    if conn is None:
        # uri=True + mode=ro: never accidentally write to the shipped DB.
        conn = sqlite3.connect(f"file:{_DB_PATH}?mode=ro", uri=True)
        search_match.register_sql(conn)
        # The French and Spanish layers (content/jmdict_fr.py, plans 215
        # and 302), attached so a gloss query in either can be one
        # predicate over the pool. A layer's absence only means a query
        # in its language matches the other glosses alone, as it did
        # before it existed.
        _local.layers = []
        for lang, path in _LAYER_PATHS.items():
            if os.path.exists(path):
                conn.execute(f"ATTACH DATABASE ? AS {lang}", (f"file:{path}?mode=ro",))
                _local.layers.append(lang)
        _local.conn = conn
    return conn


def _layers() -> list[str]:
    """The languages whose pool lines are attached ("fr", "es")."""
    _conn()
    return list(getattr(_local, "layers", ()))


def _layer_clause(q: str, match: str, lang: str) -> tuple[str, list]:
    """The pool words whose line in `lang` (plans 215, 302) holds `q` --
    one subquery over the layer's lines, run once per query rather than
    per pool row, on the line folded at build time (lowercase, no
    accents), so « epee » finds « épée » without a Python call per row.
    "word" and "start" keep the LIKE as the prefilter and ask
    search_match the real question of what it finds, as the English
    clause does. `lang` is one of _LAYER_PATHS', never the request's."""
    needle = search_match.fold(q)
    if match == "any":
        return (f"(kanji, kana) IN (SELECT kanji, kana FROM {lang}.pool_line WHERE fold LIKE ?)",
                [f"%{needle}%"])
    return (f"(kanji, kana) IN (SELECT kanji, kana FROM {lang}.pool_line "
            f"WHERE fold LIKE ? AND sm_text({lang}, ?, ?))", [f"%{needle}%", q, match])


def vocab_jmdict_key(entry: dict) -> str:
    """Same "<kanji>::<kana>" shape vocab_extras.py's _find_senses()
    already looks senses up by."""
    return f"{entry.get('kanji', '')}::{entry.get('kana', '')}"


def vocab_jmdict_to_id(entry: dict, _level: str | None = None) -> str:
    """entry["id"] (unique per row), not entry["seq"] (shared by
    multi-reading headwords) — see the module docstring's CARD-ID
    SCHEME note. Any already-issued seq-based card id needs
    scripts/migrate_jmdict_card_ids.py run against production before
    this ships, or existing progress under the old id becomes
    unreachable."""
    return f"vocab_jmdict_{entry['id']}"


def has_form(text: str) -> bool:
    """Whether any entry in the pool is WRITTEN or READ exactly this way.

    Two indexed key lookups (idx_entries_kana, idx_entries_kanji), not a
    scan — study/word_tts.py asks this per request to decide whether a
    string is something the app can be asked to pronounce, and the pool
    is 292k rows.
    """
    conn = _conn()
    return bool(
        conn.execute("SELECT 1 FROM entries WHERE kana = ? LIMIT 1", (text,)).fetchone()
        or conn.execute("SELECT 1 FROM entries WHERE kanji = ? LIMIT 1", (text,)).fetchone()
    )


def every_form() -> list[tuple[str, str]]:
    """Every (kanji, kana) of the pool, for a script: 212,000 rows, never
    for a request."""
    return _conn().execute("SELECT kanji, kana FROM entries").fetchall()


def get_by_id(entry_id: int) -> dict | None:
    row = _conn().execute(
        "SELECT id, seq, kanji, kana, meaning, freq_rank, has_examples FROM entries WHERE id = ?",
        (entry_id,),
    ).fetchone()
    return _row_to_entry(row) if row else None


def sample_rank_range_with_examples(start_rank: int, end_rank_inclusive: int, limit: int) -> list[dict]:
    """Random sample of up to `limit` entries in [start_rank,
    end_rank_inclusive] that have at least one example sentence — used
    by reading.py's frequency-tier sentence source. Uses the
    (has_examples, freq_rank) index: SQLite can narrow to the
    has_examples=1 rows within the range before the ORDER BY RANDOM(),
    so this stays cheap even though the tier itself may have very few
    example-bearing words (~11% of the pool overall)."""
    rows = _conn().execute(
        "SELECT id, seq, kanji, kana, meaning, freq_rank, has_examples FROM entries "
        "WHERE has_examples = 1 AND freq_rank BETWEEN ? AND ? "
        "ORDER BY RANDOM() LIMIT ?",
        (start_rank, end_rank_inclusive, limit),
    ).fetchall()
    return [_row_to_entry(r) for r in rows]


def iter_rank_head(horizon: int):
    """Stream (kanji, kana, meaning, freq_rank) for every entry in the
    pool's RANKED head -- the rows whose freq_rank is a real ordering
    rather than the dump's own sequence, which it becomes at about rank
    23,000 (the caller sets the horizon; content/theme_data.py has the
    same note about the column).

    study/kana_words.py folds these into a 250-key index of the words a
    kana is read in and keeps four rows per key, so this is a generator
    over a server-side cursor and over four columns rather than seven:
    nothing holds 23k rows, and the ones the index drops are collected
    as it goes. idx_entries_freq_rank covers the range, so it is not the
    212k-row scan the whole table would be.
    """
    yield from _conn().execute(
        "SELECT kanji, kana, meaning, freq_rank FROM entries WHERE freq_rank <= ?",
        (horizon,),
    )


def get_by_key(kanji: str, kana: str) -> dict | None:
    row = _conn().execute(
        "SELECT id, seq, kanji, kana, meaning, freq_rank, has_examples FROM entries WHERE kanji = ? AND kana = ?",
        (kanji, kana),
    ).fetchone()
    return _row_to_entry(row) if row else None


# ── A pool word as a card (plan 148) ──────────────────────────
# A pool word has always had a card id (vocab_jmdict_to_id), studied
# from the frequency line's JMdict tiers. Plan 148 lets a learner put
# one in a deck of their own, from the analyser or the dictionary, so
# the id now travels on its own -- in deck_cards, in a breakdown's
# token -- and has to be read back into its entry.
POOL_ID_PREFIX = "vocab_jmdict_"


def is_pool_id(raw_id: str | None) -> bool:
    return bool(raw_id) and raw_id.startswith(POOL_ID_PREFIX)


def entry_for_raw_id(raw_id: str) -> dict | None:
    """The pool entry a `vocab_jmdict_<id>` card id names, or None when
    it names none -- a malformed id, or a row a rebuild of the pool no
    longer holds. Round-tripped through vocab_jmdict_to_id, so an id
    this module would not have issued never resolves."""
    if not is_pool_id(raw_id):
        return None
    suffix = raw_id[len(POOL_ID_PREFIX):]
    if not suffix.isdigit():
        return None
    entry = get_by_id(int(suffix))
    if entry is None or vocab_jmdict_to_id(entry) != raw_id:
        return None
    return entry


def neighbours(entry: dict, count: int = 40) -> list[dict]:
    """Up to `count` pool words ranked either side of `entry`, itself
    among them -- the distractor pool a card of it draws wrong answers
    from, as the frequency line's JMdict tiers draw theirs: words of
    comparable frequency. One indexed range read."""
    rank = int(entry.get("freq_rank") or 0)
    half = max(1, count // 2)
    return get_by_rank_range(max(0, rank - half), rank + half)


def by_kanji(kanji: str, limit: int = 8) -> list[dict]:
    """Every pool row written `kanji`, commonest first."""
    rows = _conn().execute(
        "SELECT id, seq, kanji, kana, meaning, freq_rank, has_examples FROM entries "
        "WHERE kanji = ? ORDER BY freq_rank LIMIT ?",
        (kanji, limit),
    ).fetchall()
    return [_row_to_entry(r) for r in rows]


# ── The words a kanji is written in (plan 177) ────────────────
# study/kanji_words.py fills a kanji's readings from the deck, and a
# reading no deck word demonstrates (桃 もも, 腿 もも, 躾 しつけ) used to
# stay a bare chip under "no example words yet". The pool has a word for
# nearly all of them; what it lacked was a way to ask "which pool words
# contain this character" without a `LIKE '%桃%'` over 212k rows, which a
# catalogue page of fifty kanji would pay fifty times.
#
# So one streamed pass in rank order folds the pool into character ->
# ids, the way study/kana_words.py folds it into kana -> rows, and keeps
# the first KANJI_INDEX_CAP of each: 4-byte ids in an array, ~350k of
# them at most -- about 1.4 MB for the whole pool, which is what this
# adds to a worker. Rank order is the commonest first, so the cap cuts
# the arbitrary tail, not the words anyone meets.
KANJI_INDEX_CAP = 400


def _is_kanji_char(c: str) -> bool:
    # The same range study/furigana.is_kanji draws, which is what the
    # aligner can divide a word by.
    return "一" <= c <= "龯"


@lru_cache(maxsize=1)
def _kanji_index() -> dict[str, array]:
    index: dict[str, array] = {}
    for entry_id, kanji in _conn().execute(
        "SELECT id, kanji FROM entries WHERE kanji != '' ORDER BY freq_rank"
    ):
        for char in {c for c in kanji if _is_kanji_char(c)}:
            ids = index.get(char)
            if ids is None:
                index[char] = array("I", (entry_id,))
            elif len(ids) < KANJI_INDEX_CAP:
                ids.append(entry_id)
    return index


def by_kanji_char(char: str, limit: int = KANJI_INDEX_CAP) -> list[dict]:
    """The pool words written with `char` anywhere in them, commonest
    first, up to `limit` (and never more than KANJI_INDEX_CAP): 桃色,
    胡桃, 桃源郷 for 桃. By id from the index above, so one indexed read
    for the rows and none for the search."""
    ids = list(_kanji_index().get(char, ()))[:limit]
    if not ids:
        return []
    rows = _conn().execute(
        "SELECT id, seq, kanji, kana, meaning, freq_rank, has_examples FROM entries "
        f"WHERE id IN ({','.join('?' * len(ids))}) ORDER BY freq_rank",
        ids,
    ).fetchall()
    return [_row_to_entry(r) for r in rows]


def all_with_kanji(char: str) -> list[tuple[str, str]]:
    """(kanji, kana) for EVERY pool word written with `char`, uncapped:
    the count behind a reading's share of all JMdict (plan 177). One
    scan of the kanji column (~50 ms warm), asked per character on
    demand and cached by the caller -- the capped index above is for the
    few example words a page shows, not for counting."""
    if not char:
        return []
    return list(_conn().execute(
        "SELECT kanji, kana FROM entries WHERE instr(kanji, ?) > 0", (char,),
    ))


def by_kana(kana: str, limit: int = 8) -> list[dict]:
    """Every pool row read `kana` (written with kanji or without),
    commonest first."""
    rows = _conn().execute(
        "SELECT id, seq, kanji, kana, meaning, freq_rank, has_examples FROM entries "
        "WHERE kana = ? ORDER BY freq_rank LIMIT ?",
        (kana, limit),
    ).fetchall()
    return [_row_to_entry(r) for r in rows]


def commonest_read(kanas: list[str]) -> dict | None:
    """The commonest pool row read any of these ways, or None: a game's
    word spelt without its small kana may be written several (plan 359)."""
    marks = ",".join("?" * len(kanas))
    row = _conn().execute(
        "SELECT id, seq, kanji, kana, meaning, freq_rank, has_examples FROM entries "
        f"WHERE kana IN ({marks}) ORDER BY freq_rank LIMIT 1",
        kanas,
    ).fetchone()
    return _row_to_entry(row) if row else None


def get_by_rank_range(start_rank: int, end_rank_inclusive: int) -> list[dict]:
    """Entries whose freq_rank falls in [start_rank, end_rank_inclusive]
    (0-indexed) — the DB-backed equivalent of slicing the old in-memory
    frequency-order list. Uses the freq_rank index, no table scan."""
    rows = _conn().execute(
        "SELECT id, seq, kanji, kana, meaning, freq_rank, has_examples FROM entries "
        "WHERE freq_rank BETWEEN ? AND ? ORDER BY freq_rank",
        (start_rank, end_rank_inclusive),
    ).fetchall()
    return [_row_to_entry(r) for r in rows]


def count() -> int:
    return _conn().execute("SELECT COUNT(*) FROM entries").fetchone()[0]


# ── The search predicate ──────────────────────────────────────
# `q` is the term as the learner typed it; `kana_forms` are the kana a
# ROMAJI query spells (study/search_match.to_kana gives both scripts, so
# "mizu" arrives here as ("みず", "ミズ")) and are empty for every other
# query. Each form is matched only against columns that could hold it:
# this table has zero rows with an ASCII letter in kanji or kana, and
# zero with a CJK character in meaning, so the other pairings are a
# full-table LIKE that cannot match. A `%…%` LIKE scans 212k rows, so
# that routing is the difference between a romaji search costing what an
# English one does and costing three times as much.


def _match(q: str, kana_forms: tuple[str, ...], match: str = "any",
           field: str = "all", alts: tuple[str, ...] = ()) -> tuple[str, tuple]:
    """(SQL predicate, parameters) for one query in all its forms.

    `match` and `field` are study/search_match's: how strictly, and
    where. "any" is plain `%…%`; "word" and "start" keep that LIKE as a
    prefilter and ask search_match (registered on the connection) the
    real question of the rows it finds — or, for a reading, ask it in
    SQL outright, `kana = ?` / `kana LIKE 'form%'`. The default here is
    "any" so a caller that never heard of strictness gets what it got.

    "" is the browse (no query at all); "0" a query that has nowhere to
    look — letters that are not romaji, with the glosses turned off.
    """
    clauses, params = [], []
    # A gloss query also reads the pool's French and Spanish lines
    # (plans 215, 302), in any session language, as the deck half matches
    # every gloss whichever is displayed (routes/dictionary._deck_matches).
    # They are Latin script whether or not they are ASCII: « épée » and
    # «canción» are glosses, never a kanji or a reading.
    layers = _layers() if bool(q) and field != "japanese" and _is_latin(q) else []
    if q:
        if q.isascii():
            if field != "japanese":
                if match == "any":
                    clauses.append("meaning LIKE ?")
                    params.append(f"%{q}%")
                else:
                    clauses.append("(meaning LIKE ? AND sm_text(meaning, ?, ?))")
                    params += [f"%{q}%", q, match]
        elif field != "meaning" and not layers:
            like = f"{q}%" if match == "start" else f"%{q}%"
            clauses.append("(kanji LIKE ? OR kana LIKE ?)")
            params += [like, like]
        for lang in layers:
            clause, extra = _layer_clause(q, match, lang)
            clauses.append(clause)
            params += extra
        # Spain's word asked the Latin-American way too (plan 303,
        # study/search_match.spain_alternatives): the Spanish lines hold it.
        if "es" in layers:
            for alt in alts:
                clause, extra = _layer_clause(alt, match, "es")
                clauses.append(clause)
                params += extra
    if field != "meaning":
        for form in kana_forms:
            # The READING column alone. A kana form is a reading, and the
            # kana column carries every entry's in full — a word written
            # with kanji has its reading here too, so matching the kanji
            # column as well finds nothing the kana column has not already
            # found, at the price of a second scan of 212k rows.
            if match == "word":
                clauses.append("kana = ?")
                params.append(form)
            else:
                clauses.append("kana LIKE ?")
                params.append(f"{form}%" if match == "start" else f"%{form}%")
    if not clauses:
        return ("0" if q else ""), ()
    return " OR ".join(clauses), tuple(params)


def _is_latin(q: str) -> bool:
    """Letters, and every one of them Latin -- "épée", "cheval", not
    水 and not a stray digit run."""
    return any(c.isalpha() for c in q) and all(
        not c.isalpha() or "LATIN" in unicodedata.name(c, "") for c in q)


def _order(q: str, kana_forms: tuple[str, ...]) -> tuple[str, tuple]:
    """The ORDER BY for a query: what it names exactly first, then the
    rest, each by frequency. Plain SQL — no callback — because in "any"
    it runs over every row the query matched, which can be most of the
    table."""
    if not q:
        return "freq_rank", ()
    exact = ["kanji = ?", "kana = ?"]
    params = [q, q]
    for form in kana_forms:
        exact.append("kana = ?")
        params.append(form)
    if q.isascii():
        exact += ["meaning = ?", "meaning LIKE ?", "meaning LIKE ?", "meaning LIKE ?"]
        params += [q, f"{q};%", f"{q},%", f"{q} (%"]
    return f"CASE WHEN {' OR '.join(exact)} THEN 0 ELSE 1 END, freq_rank", tuple(params)


def count_matching(q: str, kana_forms: tuple[str, ...] = (),
                   match: str = "any", field: str = "all", alts: tuple[str, ...] = ()) -> int:
    """How many pool entries match — the same predicate search() pages
    through, without paying for a page of rows.

    dictionary.py's merged vocabulary collection needs the pool's total
    on every request (it is half the collection's count) but only needs
    pool ROWS once a page runs past the curated deck.
    """
    where, params = _match(q, kana_forms, match, field, alts)
    if not where:
        return count()
    return _conn().execute(
        f"SELECT COUNT(*) FROM entries WHERE {where}", params,
    ).fetchone()[0]


def search(q: str, limit: int, offset: int,
           kana_forms: tuple[str, ...] = (), match: str = "any",
           field: str = "all", alts: tuple[str, ...] = ()) -> tuple[list[dict], int]:
    """Substring search over kanji/kana/meaning, same semantics as the
    old `for w in VOCAB_JMDICT: if q in ... ` loop in dictionary.py, but
    as an indexed-where-possible SQL query instead of a 292k-row Python
    scan. Returns (page_of_entries, total_matches).

    Ordered by freq_rank, NOT by id. id is the word's position in the
    JMdict dump — an arbitrary order that put 蒿雀 on page one and 事
    tens of thousands of rows later. The dictionary serves this pool as
    the tail of its vocabulary collection (routes/dictionary.py), where
    "what comes first" is the whole question: the commonest word a
    query matches is the one the reader almost certainly means.
    idx_entries_freq_rank covers the ORDER BY, so paging never sorts.
    """
    return (page(q, limit, offset, kana_forms, match, field, alts),
            count_matching(q, kana_forms, match, field, alts))


def page(q: str, limit: int, offset: int,
         kana_forms: tuple[str, ...] = (), match: str = "any",
         field: str = "all", alts: tuple[str, ...] = ()) -> list[dict]:
    """search()'s rows without its count.

    A `%…%` LIKE over 212k rows is a full scan, and the count is one of
    those scans. The dictionary needs the total on every request but the
    rows only when a page runs past the curated deck (routes/dictionary.py),
    so the two halves are separable and the caller that needs one should
    not pay for both.
    """
    where, params = _match(q, kana_forms, match, field, alts)
    order, order_params = _order(q if where else "", kana_forms)
    sql = "SELECT id, seq, kanji, kana, meaning, freq_rank, has_examples FROM entries "
    if where:
        sql += f"WHERE {where} "
    args = (*params, *order_params, limit, offset)
    rows = _conn().execute(sql + f"ORDER BY {order} LIMIT ? OFFSET ?", args).fetchall()
    return [_row_to_entry(r) for r in rows]


def get_senses(kanji: str, kana: str) -> list[dict] | None:
    """The per-word senses blob (tags/term_tags/glossary/examples) —
    used by vocab_extras.py's JMdict fallback layer. None if this word
    has no JMdict pool entry or no recorded senses."""
    import json
    row = _conn().execute(
        "SELECT senses.blob FROM senses JOIN entries ON entries.id = senses.id "
        "WHERE entries.kanji = ? AND entries.kana = ?",
        (kanji, kana),
    ).fetchone()
    return json.loads(row[0]) if row else None


def iter_kanji_kana_pairs():
    """Lightweight (kanji, kana) stream over every JMdict-pool entry —
    for vocab_extras.py's furigana reading table, which only ever needs
    these two columns, never the (much heavier) senses/examples data.
    A generator over a server-side cursor: never holds more than one
    page of rows in memory at a time."""
    cursor = _conn().execute("SELECT kanji, kana FROM entries WHERE kanji != ''")
    for kanji, kana in cursor:
        yield kanji, kana
