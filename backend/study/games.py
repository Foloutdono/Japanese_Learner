"""
遊び — the solo games' content (plan 359).

Six games stand on the Practice gate's « Jouer » side beside the duels
(the owner's pick B on the canvas "Tsuji — où placer les jeux", each
played as a prototype first and all six kept). This module deals them
from what the course already teaches and keeps nothing:

  crossword  a grid of the level's words, asked by their meaning and
             answered in kana, one kana a cell
  mystery    a word of four kana in six tries; the day's is one word
             for everyone at a level, and more can be asked for
  karuta     twelve cards laid out, ten of them said aloud
  shiritori  a chain of words against the app
  pieces     a kanji put together from its parts (KanjiVG's own groups)
  cross      the kanji that makes a word with each of four others

── A cell is one full-size kana ──
A Japanese grid prints しゃしん as シヤシン: a small kana takes a cell of
its own and is written large. Every game a learner spells in reads and
compares words that way (`cells`), so the keyboard has no small kana.

── A level is offered where the course can fill it ──
`OFFERED` is the owner's rule: a game is offered at the levels with
enough to play with, never thinly at one that has not. Shiritori opens
at N4 (one N5 word in nine ends on a kana no N5 word begins with) and
the cross at N3 (N4's compounds make a dozen). The client's copy is
frontend/src/domain/games.js, held equal by tests/test_games.py, which
also counts what each offered level holds.

── The learner's own words first ──
Where the learner has met enough of a level's words the game is dealt
from those (`among`): a grid of eight words never seen is a wall, not a
game. A learner who has met few is dealt the level's, commonest first.
"""
import hashlib
import random
import re
import unicodedata
import xml.etree.ElementTree as ET
from collections import defaultdict
from datetime import date
from functools import lru_cache

from content import frequency_data, vocab_jmdict_data
from content.kanji_data import DECK_BY_CHAR, LEVELS, get_kanji
from content.vocab_data import get_vocab, vocab_to_id
from study.glyph_tour import KANJIVG_DIR
from translations import get_meaning
from translations.course import KANJI_GLOSSES, VOCAB_GLOSSES

GAMES = ("crossword", "mystery", "karuta", "shiritori", "pieces", "cross")

OFFERED = {
    "crossword": LEVELS,
    "mystery": LEVELS,
    "karuta": LEVELS,
    "shiritori": LEVELS[1:],
    "pieces": LEVELS,
    "cross": LEVELS[2:],
}

# The ones a device plays with no connection (plan 371), from deals it was
# given ahead (routes/offline.py): the other two ask the dictionary about
# each word the learner types. domain/games.js' OFFLINE_GAMES, held equal.
OFFLINE = ("crossword", "karuta", "pieces", "cross")

# A game's best is the least of its figure for these two (a grid's
# seconds, a word's tries) and the most for the others.
LOWER = frozenset({"crossword", "mystery"})
# What a game may report, bounded (plan 211).
MOST = {"crossword": 24 * 60 * 60, "mystery": 6, "karuta": 1500, "shiritori": 8, "pieces": 8, "cross": 8}

# ── Kana ─────────────────────────────────────────────────────────

_FULL = str.maketrans("ぁぃぅぇぉっゃゅょゎ", "あいうえおつやゆよわ")
_I_ROW = "きしちにひみりぎじぢびぴ"
_KANA = re.compile(r"[ぁ-ゖァ-ヶー]+")
_JAPANESE = re.compile(r"[ぁ-ゖァ-ヶ一-鿿]")
_KANJI = re.compile(r"[一-鿿々]")


def hiragana(text: str) -> str:
    return "".join(chr(ord(c) - 0x60) if "ァ" <= c <= "ヶ" else c for c in text)


def cells(kana: str) -> str:
    """The word as a grid writes it: hiragana, every kana full size."""
    return hiragana(kana).translate(_FULL)


def bare(c: str) -> str:
    """A kana without its ゛ or ゜: a chain may answer か for が."""
    return unicodedata.normalize("NFD", c)[0]


# ── The words ────────────────────────────────────────────────────

# A gloss longer than this is no clue at a glance.
CLUE_MAX = 40
_CLUE_LINE = 34


def clue(gloss: str) -> str | None:
    """A gloss cut to a line: its first sense, without its asides, as
    many of its words as fit. None where nothing short is left, or where
    it prints the Japanese it asks for."""
    first = re.split(r"\s*[;；]\s*", gloss or "")[0]
    first = re.sub(r"\s*\([^)]*\)", "", first).strip(" ,")
    parts = [p.strip() for p in first.split(",") if p.strip()]
    if not parts:
        return None
    line = parts[0]
    for part in parts[1:]:
        if len(line) + 2 + len(part) > _CLUE_LINE:
            break
        line += f", {part}"
    return None if len(line) > CLUE_MAX or _JAPANESE.search(line) else line


@lru_cache(maxsize=1)
def _ranks() -> dict[str, int]:
    return {key: n for n, key in enumerate(frequency_data.standard_order("vocab"))}


@lru_cache(maxsize=None)
def words(level: str) -> tuple[dict, ...]:
    """The level's words a game can spell, commonest first: read one
    way, in kana alone, one card per spelling in cells."""
    out, seen = [], set()
    for entry in get_vocab(level):
        kana = entry["kana"]
        if not _KANA.fullmatch(kana):   # two readings, or a mark
            continue
        spelt = cells(kana)
        if not 2 <= len(spelt) <= 8 or spelt[0] in "ーん" or spelt in seen:
            continue
        seen.add(spelt)
        out.append({
            "id": vocab_to_id(entry, level), "entry": entry, "cells": spelt,
            "written": entry["kanji"] or kana, "kana": kana,
            "rank": _ranks().get(f"{entry['kanji']}::{kana}", 10 ** 6),
        })
    return tuple(sorted(out, key=lambda w: (w["rank"], w["id"])))


@lru_cache(maxsize=1)
def _taught() -> dict[str, dict]:
    """Every deck word by its cells, the lowest level's first."""
    out: dict[str, dict] = {}
    for level in LEVELS:
        for word in words(level):
            out.setdefault(word["cells"], word)
    return out


def meaning(word: dict, lang: str) -> str:
    return get_meaning(word["entry"], lang, VOCAB_GLOSSES)


def card(word: dict, lang: str) -> dict:
    """What a game prints of a word."""
    gloss = meaning(word, lang)
    return {"written": word["written"], "kana": word["kana"], "cells": word["cells"], "meaning": clue(gloss) or gloss}


def among(pool, met: set[str], need: int) -> list[dict]:
    """The words of `pool` the learner has met, where they are at least
    `need`; the whole pool otherwise."""
    own = [w for w in pool if w["id"] in met]
    return own if len(own) >= need else list(pool)


# ── 辞書 — is this a word? ───────────────────────────────────────

# The longest word the keyboard is asked for (shiritori's seven cells).
SPELT_MAX = 7


def _spellings(spelt: str) -> list[str]:
    """Every way the cells may be written: a つ or a や after き may be a
    small one, and a word in katakana may set any vowel small."""
    hira, kata = [""], [""]
    for n, c in enumerate(spelt):
        small = c == "つ" and n > 0 or c in "やゆよ" and n > 0 and spelt[n - 1] in _I_ROW
        hira = [h + x for h in hira for x in ((c, chr(ord(c) - 1)) if small else (c,))]
        small = small or c in "あいうえお" and n > 0
        kata = [k + x for k in kata for x in ((c, chr(ord(c) - 1)) if small else (c,))]
    kata = ["".join(chr(ord(c) + 0x60) if "ぁ" <= c <= "ゖ" else c for c in k) for k in kata]
    return hira + kata


def find(spelt: str, lang: str) -> dict | None:
    """The word these cells spell, or None: the course's own card where
    it teaches one, else the dictionary's commonest."""
    own = _taught().get(spelt)
    if own:
        return card(own, lang)
    entry = vocab_jmdict_data.commonest_read(_spellings(spelt))
    if entry is None:
        return None
    gloss = get_meaning(entry, lang, VOCAB_GLOSSES)
    return {"written": entry["kanji"] or entry["kana"], "kana": entry["kana"], "cells": spelt, "meaning": clue(gloss) or gloss}


# ── Mots croisés ─────────────────────────────────────────────────

# The side and the words of a grid. N5's is a stop smaller.
GRID = {"N5": (7, 8)}
GRID_ELSE = (8, 10)
# Words offered to a grid, and the grids drawn to keep the best of.
_GRID_POOL, _GRID_TRIES = 160, 12
# Fewer met than this and the grid is the level's.
CROSSWORD_MET = 60


def _lay(spelt: list[str], side: int, target: int, rng: random.Random) -> tuple[dict, list]:
    """One grid, greedily: each word crosses one already down, the one
    that crosses the most taken first, and none touches another beside
    it. Returns {(row, col): kana} and [(word, row, col, across)]."""
    grid: dict[tuple[int, int], str] = {}
    placed: list[tuple[str, int, int, bool]] = []
    used: set[str] = set()
    by_kana: dict[str, list[tuple[str, int]]] = defaultdict(list)
    for word in spelt:
        for n, c in enumerate(word):
            by_kana[c].append((word, n))

    def crossings(word, r, c, dr, dc) -> int:
        size = len(word)
        if r < 0 or c < 0 or r + dr * (size - 1) >= side or c + dc * (size - 1) >= side:
            return 0
        if (r - dr, c - dc) in grid or (r + dr * size, c + dc * size) in grid:
            return 0
        met = 0
        for n, ch in enumerate(word):
            at = (r + dr * n, c + dc * n)
            if at in grid:
                if grid[at] != ch:
                    return 0
                met += 1
            elif (at[0] + dc, at[1] + dr) in grid or (at[0] - dc, at[1] - dr) in grid:
                return 0
        return met if met < size else 0

    def put(word, r, c, dr, dc):
        for n, ch in enumerate(word):
            grid[(r + dr * n, c + dc * n)] = ch
        placed.append((word, r, c, dc == 1))
        used.add(word)

    long = [w for w in spelt if len(w) >= 5] or spelt
    first = rng.choice(long)
    put(first, side // 2, (side - len(first)) // 2, 0, 1)
    while len(placed) < target:
        best = None
        for (r, c), ch in list(grid.items()):
            for word, n in by_kana[ch]:
                if word in used:
                    continue
                for dr, dc in ((0, 1), (1, 0)):
                    met = crossings(word, r - dr * n, c - dc * n, dr, dc)
                    if met:
                        worth = met * 3 + len(word) + rng.random() * 3
                        if best is None or worth > best[0]:
                            best = (worth, word, r - dr * n, c - dc * n, dr, dc)
        if best is None:
            break
        put(*best[1:])
    return grid, placed


def crossword(level: str, lang: str, met: set[str], rng: random.Random) -> dict:
    side, target = GRID.get(level, GRID_ELSE)
    fits = [w for w in words(level) if len(w["cells"]) <= side and clue(meaning(w, lang))]
    pool = among(fits, met, CROSSWORD_MET)
    best = None
    for _ in range(_GRID_TRIES):
        by_cells = {w["cells"]: w for w in rng.sample(pool, min(len(pool), _GRID_POOL))}
        grid, placed = _lay(sorted(by_cells), side, target, rng)
        # More words, then more crossings; two words on one kanji (長い,
        # 長さ) and a crowd of two-cell words make a poor grid.
        heads = [by_cells[p[0]]["written"][0] for p in placed if _KANJI.match(by_cells[p[0]]["written"])]
        worth = (min(len(placed), target) * 4 + sum(len(p[0]) for p in placed) - len(grid)
                 - 3 * (len(heads) - len(set(heads))) - 2 * sum(len(p[0]) == 2 for p in placed))
        if best is None or worth > best[0]:
            best = (worth, grid, [(by_cells[p[0]], *p[1:]) for p in placed])
    _, grid, placed = best
    top, left = min(r for r, _ in grid), min(c for _, c in grid)
    return {
        "rows": max(r for r, _ in grid) - top + 1,
        "cols": max(c for _, c in grid) - left + 1,
        "words": [{**card(w, lang), "row": r - top, "col": c - left, "across": across} for w, r, c, across in placed],
    }


# ── Mot mystère ──────────────────────────────────────────────────

MYSTERY_CELLS = 4
MYSTERY_MET = 40


@lru_cache(maxsize=None)
def _four(level: str) -> tuple[dict, ...]:
    return tuple(w for w in words(level) if len(w["cells"]) == MYSTERY_CELLS and "ー" not in w["cells"])


def of_the_day(level: str, day: date) -> dict:
    """The day's word at a level, everyone's: the level's words in an
    order of their own (a hash's, so it says nothing), one a day."""
    order = sorted(_four(level), key=lambda w: hashlib.sha256(w["id"].encode()).digest())
    return order[day.toordinal() % len(order)]


def mystery(level: str, lang: str, met: set[str], rng: random.Random, day: date | None) -> dict:
    word = of_the_day(level, day) if day else rng.choice(among(_four(level), met, MYSTERY_MET))
    return {"word": card(word, lang), "day": day.isoformat() if day else None}


# ── Karuta ───────────────────────────────────────────────────────

LAID, SAID = 12, 10
# The level's commonest, for a learner who has met few.
_KARUTA_POOL = 90
KARUTA_MET = 24
# Words a lone card cannot say: affixes, counters and grammar in kanji.
_NOT_A_CARD = frozenset("為 者 否 方 他 居る 無し 的 第 事 物 分 別 御 等 氏 弱 権 住 通 奴 一体 同士 所 訳 様 君".split())


def karuta(level: str, lang: str, met: set[str], rng: random.Random) -> dict:
    """Cards no two of which are read alike or mean the same."""
    fits = [w for w in words(level)
            if _KANJI.search(w["written"]) and len(w["written"]) <= 3 and w["written"] not in _NOT_A_CARD
            and len(clue(meaning(w, lang)) or " " * 99) <= 24]
    own = [w for w in fits if w["id"] in met]
    pool = own if len(own) >= KARUTA_MET else fits[:_KARUTA_POOL]
    laid, glosses = [], set()
    for word in rng.sample(pool, len(pool)):
        heads = {g.strip().lower() for g in (clue(meaning(word, lang)) or "").split(",")}
        if heads & glosses:
            continue
        glosses |= heads
        laid.append(word)
        if len(laid) == LAID:
            break
    said = rng.sample(range(len(laid)), min(SAID, len(laid)))
    return {"cards": [card(w, lang) for w in laid], "said": said}


# ── Shiritori ────────────────────────────────────────────────────

CHAIN = 8
# The app's words a kana may start, as the client is handed them.
_A_KANA = 14


def tail(spelt: str) -> str:
    """The kana the next word starts with: a long mark is not one."""
    return (spelt.rstrip("ー") or spelt)[-1]


def shiritori(level: str, lang: str, met: set[str], rng: random.Random) -> dict:
    """The words the app may answer with, up to the learner's level and
    their own first, a handful a starting kana, never one ending in ん."""
    pool: dict[str, list[dict]] = defaultdict(list)
    for lv in LEVELS[:LEVELS.index(level) + 1]:
        for word in words(lv):
            if len(word["cells"]) <= SPELT_MAX and tail(word["cells"]) != "ん":
                pool[word["cells"][0]].append(word)
    out = []
    for kana in sorted(pool):
        mixed = rng.sample(pool[kana], len(pool[kana]))
        mixed.sort(key=lambda w: w["id"] not in met)
        out += [card(w, lang) for w in mixed[:_A_KANA]]
    starts = [k for k in sorted(pool) if len(pool[k]) >= _A_KANA]
    return {"words": out, "start": rng.choice(starts), "goal": CHAIN}


# ── Kanji en pièces ──────────────────────────────────────────────

ROUND, TRAY = 8, 6
PIECES_MET = 24
_SVG = "{http://www.w3.org/2000/svg}"
_KVG = "{http://kanjivg.tagaini.net}"


@lru_cache(maxsize=4096)
def parts(char: str) -> tuple[tuple[str, tuple[str, ...]], ...] | None:
    """The two or three parts KanjiVG draws a kanji in, each named by its
    element (an altered form by its original: 亻 is 人) with its strokes,
    or None: a kanji drawn whole, one whose parts are split around
    another, twice the same part, or a part of a single stroke."""
    try:
        text = (KANJIVG_DIR / f"{ord(char):05x}.svg").read_text(encoding="utf-8")
    except OSError:
        return None
    text = text[text.index("<svg"):].replace("<svg ", '<svg xmlns:kvg="http://kanjivg.tagaini.net" ', 1)
    whole = ET.fromstring(text).find(f"{_SVG}g/{_SVG}g")
    if whole is None:
        return None
    groups = list(whole)
    if not 2 <= len(groups) <= 3 or any(g.tag != f"{_SVG}g" for g in groups):
        return None
    out = []
    for g in groups:
        element = g.get(f"{_KVG}original") or g.get(f"{_KVG}element")
        strokes = tuple(p.get("d") for p in g.iter(f"{_SVG}path"))
        if not element or len(strokes) < 2 or g.get(f"{_KVG}part") or g.get(f"{_KVG}partial"):
            return None
        out.append((element, strokes))
    return tuple(out) if len({e for e, _ in out}) == len(out) else None


def _readings(entry: dict) -> list[str]:
    """Up to three of a kanji's readings, as they are said."""
    clean = [re.sub(r"[.~～\-]", "", r) for r in re.split(r"[・/]", entry.get("kana", ""))]
    return list(dict.fromkeys(r for r in clean if r))[:3]


def pieces(level: str, lang: str, met: set[str], rng: random.Random) -> dict:
    chars = [e["kanji"] for e in get_kanji(level)]
    own = [c for c in chars if c in met and parts(c)]
    chars = own if len(own) >= PIECES_MET else chars
    # Enough for the round, and for the wrong pieces beside it.
    found = []
    for char in rng.sample(chars, len(chars)):
        made = parts(char)
        if made:
            found.append((char, made))
        if len(found) == ROUND * 3:
            break
    spare = [part for _, made in found for part in made]
    out = []
    for char, made in found[:ROUND]:
        names, tray = {e for e, _ in made}, []
        for part in rng.sample(spare, len(spare)):
            if len(tray) + len(made) == TRAY:
                break
            if part[0] not in names:
                names.add(part[0])
                tray.append(part)
        entry = DECK_BY_CHAR[char][1]
        gloss = get_meaning(entry, lang, KANJI_GLOSSES)
        out.append({
            "char": char, "meaning": ", ".join(g.strip() for g in gloss.split(";")[:2]), "readings": _readings(entry),
            "parts": [{"name": e, "strokes": list(s)} for e, s in made],
            "wrong": [{"name": e, "strokes": list(s)} for e, s in tray],
        })
    return {"kanji": out}


# ── Croix de kanji ───────────────────────────────────────────────

@lru_cache(maxsize=None)
def _compounds(level: str) -> tuple[dict, dict, dict]:
    """Up to a level, the words written in two different kanji: by their
    second kanji, by their first, and by their writing."""
    ends, starts, by_written = defaultdict(list), defaultdict(list), {}
    for lv in LEVELS[:LEVELS.index(level) + 1]:
        for word in words(lv):
            w = word["written"]
            if len(w) == 2 and w[0] != w[1] and _KANJI.fullmatch(w[0]) and _KANJI.fullmatch(w[1]) and "々" not in w and w not in by_written:
                by_written[w] = word
                ends[w[1]].append(w)
                starts[w[0]].append(w)
    return dict(ends), dict(starts), by_written


@lru_cache(maxsize=None)
def centres(level: str) -> tuple[str, ...]:
    """The kanji two words end on and two begin with."""
    ends, starts, _ = _compounds(level)
    return tuple(sorted(c for c in ends if len(ends[c]) >= 2 and len(starts.get(c, ())) >= 2))


def cross(level: str, lang: str, met: set[str], rng: random.Random) -> dict:
    """Eight crosses. A wrong kanji makes a word with one of the four at
    least, so it has to be read, and never with all four, in the whole
    dictionary."""
    ends, starts, by_written = _compounds(level)
    chars = sorted({c for w in by_written for c in w})
    out = []
    for centre in rng.sample(centres(level), len(centres(level))):
        if len(out) == ROUND:
            break
        around = rng.sample(ends[centre], 2) + rng.sample(starts[centre], 2)
        four = [around[0][0], around[1][0], around[2][1], around[3][1]]
        if len({*four, centre}) < 5:
            continue

        def makes(c, four=four):
            return [four[0] + c, four[1] + c, c + four[2], c + four[3]]
        near = [c for c in chars if c != centre and c not in four and any(w in by_written for w in makes(c))]
        wrong = []
        for c in sorted(rng.sample(near, len(near)), key=lambda c: -sum(w in by_written for w in makes(c))):
            if not all(w in by_written or vocab_jmdict_data.has_form(w) for w in makes(c)):
                wrong.append(c)
            if len(wrong) == TRAY - 1:
                break
        if len(wrong) < TRAY - 1:
            continue
        out.append({"centre": centre, "around": four, "wrong": wrong,
                    "words": [card(by_written[w], lang) for w in around]})
    return {"crosses": out}


# ── The deal ─────────────────────────────────────────────────────

def deal(game: str, level: str, lang: str, met: set[str], rng: random.Random, day: date | None = None) -> dict:
    """What a game is played on. `met` is the learner's own: the ids of
    the words answered, or the characters for `pieces`."""
    if game == "mystery":
        return mystery(level, lang, met, rng, day)
    return {"crossword": crossword, "karuta": karuta, "shiritori": shiritori, "pieces": pieces, "cross": cross}[game](level, lang, met, rng)
