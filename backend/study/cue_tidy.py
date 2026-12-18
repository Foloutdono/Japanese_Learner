# ── A subtitle track tidied before it is studied (plan 348) ───────
# What the analyser's history showed (2026-12-18, 21 sessions, 3,140
# lines): a track is often not the line it means to show.
#
#   - YouTube's recogniser writes what it hears that is no word as a
#     note in square brackets, [音楽], [笑い], [鼻息], and drops it
#     anywhere: between two lines, and inside a word (悩んでいまし[音楽]た,
#     見える[音楽]んです, 13[咳払い]時頃). 166 of one video's 1,000 lines
#     were [音楽] and nothing else, and every note inside a line cut the
#     word or the chain it fell in, so the breakdown lost it.
#   - A recognised track's cue ends where the recogniser's window did,
#     not where a word does: 知っ | ていました。, 郵便 | 局を見つけた。,
#     ヘッド | ライトだけが, 調べ | てほしい。 Each half was studied alone:
#     ていました read as nothing, 調べ lost 〜てほしい, and 登って | いく。
#     taught a casual request, 〜て（依頼）, where the line said 〜ていく.
#   - A space where a line was wrapped, or typed between two halves of a
#     word, is a stop to the breakdown (plan 335: a space closes the
#     phrase before it), so a word cut by one lost its card.
#   - A lyric track may carry each line's romaji behind it, 無いまま namida
#     nagasu koto sura nai mama: the Latin was read as words, and widened
#     the line until it was cut through its Japanese.
#
# So every track is tidied as it is read (routes/video._materialize), and
# a stored session once, under line_cut.CUT_REV (routes/video._current):
#
#   tidy_cue   a cue's notes taken out (a note in square brackets, or a
#              sound in round ones: （笑）, （拍手）), a space inside a word
#              or before what cannot open a phrase closed, a romaji tail
#              that spells the line out dropped -- and None for a cue
#              left with nothing, which is no line of the track.
#   rejoin     two cues one line, where the boundary between them falls
#              inside a word or a chain (_cut_kind's STRONG cuts), or, on
#              a recogniser's track, before a particle (its WEAK ones):
#              the one place a cue is not a Sentence
#              (study/cue_sentences.py). The joined line is cut again by
#              study/line_cut, which cuts only where a cut loses nothing.
#              A song's lines are sung lines and never joined.
#
# A phrase's space stays (ずーるい ずるい, 愛してた　あなたとともに): it
# is where the line breathes. A note in round brackets that is not a
# sound stays too: （君の名を） is a backing vocal, sung. Each edit
# keeps a cue's word times on the words they time (study/captions.py's
# `words`, [offset, seconds]).
#
# Without a tokenizer only the notes and the romaji are taken out: the
# spaces and the boundaries need the words to be found.
import re
from difflib import SequenceMatcher

from study import morphology
from study.text_normalize import JAPANESE_SCRIPT

# ── Notes ─────────────────────────────────────────────────────────
# Square brackets are never punctuation in Japanese: whatever a track
# puts in them is about the line, never in it -- the recogniser's
# [音楽], a hand-written track's ［拍手］ or [Music].
_SQUARE_NOTE_RE = re.compile(r"[\[［]([^\[\]［］\n]{1,16})[\]］]")
# Round and lenticular ones hold words that are said too: a backing
# vocal, a reading, a name. Only a sound is a note there.
_ROUND_NOTE_RE = re.compile(r"[（(【]([^()（）【】\n]{1,12})[)）】]")
_SOUNDS = frozenset({
    "音楽", "拍手", "歓声", "笑", "笑い", "笑い声", "間奏", "前奏", "後奏", "イントロ", "アウトロ",
    "効果音", "bgm", "se", "music", "applause", "laughter", "laughs", "cheering", "instrumental",
    "intro", "outro", "interlude", "silence", "inaudible", "foreign", "♪", "♫",
    "ため息", "溜息", "咳", "咳払い", "悲鳴", "泣き声", "叫び声", "鼻息", "荒い息", "歌声", "ノック",
    "チャイム", "ベル", "雷鳴", "爆発音", "足音", "物音", "銃声", "息をのむ音", "息を呑む音",
})
# (足音, 物音, 銃声, 叫び声, 泣き声: a sound, a voice or a breath, named.)
_SOUND_TAILS = ("音", "声", "息")


def _a_sound(words: str) -> bool:
    words = words.strip(" 　♪♫♬♩").lower()
    return not words or words in _SOUNDS or (
        len(words) <= 6 and words.endswith(_SOUND_TAILS) and re.fullmatch(f"{JAPANESE_SCRIPT}+", words) is not None)


def _note_spans(text: str) -> list[tuple[int, int]]:
    spans = [(m.start(), m.end()) for m in _SQUARE_NOTE_RE.finditer(text)
             if not re.search(r"[。！？!?]", m.group(1))]
    spans += [(m.start(), m.end()) for m in _ROUND_NOTE_RE.finditer(text) if _a_sound(m.group(1))]
    return sorted(spans)


# ── Edits that keep the word times ────────────────────────────────
def _edit(text: str, words, cuts: list[tuple[int, int, str]]):
    """`text` with each (start, end, put) of `cuts` made, in order and
    apart, and `words` moved with it: an anchor inside a stretch taken
    out goes with it (the note was its word), one after it moves back."""
    out, at, moved = [], 0, []
    shift = []  # (old offset where a stretch ends, how far what follows moves)
    total = 0
    for start, end, put in cuts:
        out.append(text[at:start])
        out.append(put)
        total += len(put) - (end - start)
        shift.append((start, end, total))
        at = end
    out.append(text[at:])
    for offset, seconds in words or []:
        gone = False
        delta = 0
        for start, end, moved_by in shift:
            if start <= offset < end and end > start:
                gone = True
                break
            if offset >= end:
                delta = moved_by
        if not gone:
            moved.append((offset + delta, seconds))
    return "".join(out), moved


def _anchors(text: str, words) -> list[list]:
    from study.captions import _tidy_anchors

    stripped = text.strip()
    lead = len(text) - len(text.lstrip())
    return _tidy_anchors(stripped, list(words or []), lead)


def strip_notes(text: str, words=None) -> tuple[str, list[list]]:
    """`text` without its notes, and its whitespace closed up where they
    were: a run of spaces left is one, and none at either end."""
    spans = _note_spans(text)
    if not spans:
        return text, list(words or [])
    text, moved = _edit(text, words, [(a, b, "") for a, b in spans])
    cuts = [(m.start(), m.end(), m.group(0)[0]) for m in re.finditer(r"[ \t　]{2,}", text)]
    text, moved = _edit(text, moved, cuts)
    return text.strip(), _anchors(text, moved)


# ── Spaces ────────────────────────────────────────────────────────
# A space after Japanese or a figure (2年3 ヶ月), before Japanese or
# what closes a phrase.
_SPACE_RE = re.compile(f"(?<=[぀-ゟ゠-ヿ一-鿿0-9０-９])[ \t　]+(?={JAPANESE_SCRIPT}|[、。！？!?」』）)])")


# The verbs a て-form is carried on by (知って|いる, 登って|いく, 調べて|
# ほしい): after a て, one of them goes on with what is before it. Any
# other verb after a て starts a phrase of its own (隠して 忘れたい).
_TE_TAILS = frozenset({
    "居る", "いる", "有る", "ある", "置く", "おく", "仕舞う", "しまう", "行く", "いく", "来る", "くる",
    "見る", "みる", "貰う", "もらう", "呉れる", "くれる", "上げる", "あげる", "遣る", "やる",
    "下さる", "くださる", "頂く", "いただく", "欲しい", "ほしい", "御座る", "ござる",
})
# The forms a word is never left in: a verb's or an adjective's sound
# change, made only before the て or the た that follows it (知っ, 届い,
# 読ん), and the forms only an ending completes (つか|ない, ありませ|ん,
# 行け|ば). An ending's 仮定形 is a whole conditional (なら, たら).
_HALF_FORMS = ("連用形-促音便", "連用形-イ音便", "連用形-撥音便")
_NUMERALS = frozenset("0123456789０１２３４５６７８９")
_OPENING_MARKS = frozenset("、。，．,.!?！？」』）)")
# The particles a sentence that has ended never takes: a line that opens
# on one after a finished verb opens a sentence (叩いた | でも壊れない).
_CASE_MARKS = frozenset({"で", "を", "に", "へ", "は", "も"})


def _a_word(written: str) -> bool:
    """Whether the deck or the dictionary writes a word `written`."""
    from content import vocab_jmdict_data

    if len(written) < 2:
        return False
    if any(kanji == written or (not kanji and kana == written) for kanji, kana in morphology._deck_forms()):
        return True
    try:
        return vocab_jmdict_data.has_form(written)
    except Exception:
        return False


def _around(tokens, at: int, after: int | None = None):
    """The words either side of `at` (of `after`, where the text read has
    something between the two, a space)."""
    after = at if after is None else after
    prev = next((t for t in reversed(tokens) if t.end <= at and t.surface.strip()), None)
    nxt = next((t for t in tokens if t.start >= after and t.surface.strip()), None)
    return prev, nxt


def _ends_a_word(prev, nxt) -> bool:
    """Whether `nxt` ends the word or the chain `prev` is in: an ending
    (知っ|た, 読み|ます), a て after a verb (調べ|て), a verb a て is carried
    on by (知って|いる), one a stem is (食べ|始める), ございます's ござる."""
    if nxt.pos in ("auxiliary", "suffix"):
        return prev.pos != "symbol"
    if nxt.lemma in ("御座る", "ござる"):
        return True
    if nxt.conjunctive and nxt.surface in ("て", "で"):
        return prev.pos in ("verb", "adjective", "auxiliary")
    if prev.conjunctive:
        return prev.surface in ("て", "で") and nxt.lemma in _TE_TAILS
    if prev.pos == "verb" and prev.cform.startswith("連用形"):
        return bool(nxt.auxiliary_use and nxt.pos == "verb")
    return prev.pos == "noun" and prev.verbal and nxt.lemma in ("為る", "する")


STRONG, WEAK = "strong", "weak"


def _cut_kind(tokens, at: int, apart) -> str | None:
    """Whether a line cut at `at` of the text `tokens` read cuts a word or
    a chain in two, and how sure that is.

    `apart` is the two words either side of the cut as the text reads in
    its two pieces (a space left in it, two lines tokenized apart). A
    text closed up can read otherwise (なるんだ|からくり is no だから, 匂い|
    雨 no 小雨's 雨), so a rule read off the words is believed only where
    both readings have them.

    STRONG: no line is ever left so, whoever wrote it -- a word of the
    tokenizer's across the cut whose halves the pieces read (ヘッド|
    ライト), two nouns the dictionary writes as one (郵便|局), a figure
    and its counter (8|ヶ月), a mark opening a line (持たれています|。),
    a form only what follows completes (知っ|ていました, ありませ|ん), an
    ending or a chain's verb opening it (知って|いる, 調べ|てほしい).

    WEAK: a particle opening a line that reads it alone too (抜けられます|
    か, ところ|が; never a case particle after a finished verb, 叩いた |
    でも), a modifier closing one (あの|テープ). A hand-written line is
    cut so on purpose, a song's above all (…くせに | ねぇ、), so this one
    only counts on a recogniser's track (rejoin)."""
    before, after = apart
    for t in tokens:
        if t.start < at < t.end and not t.unknown:
            whole = before is not None and after is not None and before.surface == t.surface[:at - t.start] \
                and after.surface == t.surface[at - t.start:]
            return STRONG if whole else None
    prev, nxt = _around(tokens, at)
    if prev is None or nxt is None or prev.end != at or nxt.start != at:
        return None
    if nxt.surface[:1] in _OPENING_MARKS and nxt.pos == "symbol":
        return STRONG
    if before is None or after is None:
        return None
    same_prev, same_next = before.surface == prev.surface, after.surface == nxt.surface
    if same_prev and same_next and all(c in _NUMERALS for c in prev.surface) and (nxt.counter or nxt.pos == "suffix"):
        return STRONG
    if (same_prev and same_next and prev.pos in ("noun", "prefix") and nxt.pos == "noun"
            and _a_word(prev.surface + nxt.surface)):
        return STRONG
    if (prev.pos in ("verb", "adjective", "auxiliary") and (same_prev or same_next)
            and (prev.cform in _HALF_FORMS or prev.cform.startswith("未然形")
                 or (prev.cform.startswith("仮定形") and prev.pos != "auxiliary"))):
        return STRONG
    if same_prev and same_next and after.pos == nxt.pos and (
            (prev.pos == "prefix" and before.pos == "prefix") or _ends_a_word(prev, nxt)):
        return STRONG
    if prev.pos in ("symbol", "interjection", "filler"):
        return None
    if nxt.pos == "particle" and same_next and not (prev.cform.startswith("終止形") and nxt.surface in _CASE_MARKS):
        return WEAK
    return WEAK if prev.pos == "adnominal" and same_prev else None


def close_spaces(text: str, words=None) -> tuple[str, list[list]]:
    """`text` without the spaces that cut a word or a chain in two. A space
    between two phrases is kept: it is where a lyric or a subtitle stops
    (plan 335). Only a STRONG cut is closed: a particle after a space is
    a phrase that opens on it as often as one cut."""
    runs = list(_SPACE_RE.finditer(text))
    if not runs or not morphology.MORPHOLOGY_AVAILABLE:
        return text, list(words or [])
    closed, positions = "", []
    at = 0
    for m in runs:
        closed += text[at:m.start()]
        positions.append(len(closed))
        at = m.end()
    closed += text[at:]
    joined = morphology.tokenize(closed) or []
    spaced = morphology.tokenize(text) or []
    if not joined or not spaced:
        return text, list(words or [])
    cuts = [(m.start(), m.end(), "") for m, at in zip(runs, positions)
            if _cut_kind(joined, at, _around(spaced, m.start(), m.end())) == STRONG]
    if not cuts:
        return text, list(words or [])
    text, moved = _edit(text, words, cuts)
    return text, _anchors(text, moved)


# ── A romaji tail ─────────────────────────────────────────────────
_TAIL_RE = re.compile(r"^(.*?[぀-ヿ一-鿿々〆][^A-Za-z]*?)[ \t　]+([“\"‘']?[A-Za-z][A-Za-z0-9 \t'’\-,.!?“”\"…:;]*)$")


def _spells(tail: str, japanese: str) -> bool:
    """Whether `tail`, every word of it romaji, is `japanese` spelled out
    -- whole, or the end of the cue `japanese` was cut from (a session
    stored before this cut through the line before the tail)."""
    from study import romaji

    words = re.findall(r"[A-Za-z'’\-]+", tail)
    if not words or any(romaji._word_kana(w) is None for w in words):
        return False
    said = romaji.fold(tail)
    line, _count = romaji._line_romaji(japanese)
    if not said or not line:
        return False
    if SequenceMatcher(None, said, line, autojunk=False).ratio() >= romaji.SPELLED_LIKENESS:
        return True
    return len(line) >= 4 and len(said) > len(line) and SequenceMatcher(
        None, said[-len(line):], line, autojunk=False).ratio() >= 0.85


def drop_romaji(text: str, words=None) -> tuple[str, list[list]]:
    m = _TAIL_RE.match(text)
    if not m or not _spells(m.group(2), m.group(1)):
        return text, list(words or [])
    head = m.group(1).rstrip()
    return head, _anchors(head, [w for w in words or [] if w[0] < len(head)])


# ── A cue ─────────────────────────────────────────────────────────
def _japanese(text: str) -> bool:
    return re.search(JAPANESE_SCRIPT, text or "") is not None


def tidy_cue(cue: dict) -> dict | None:
    """`cue` ({"text", "start", "end", "words"?, ...}) as the line it
    means to show, or None where nothing is left of it. A cue nothing
    changed is returned as it came."""
    text, words = cue.get("text") or "", cue.get("words")
    text, words = strip_notes(text, words)
    if not text.strip():
        return None
    if _japanese(text):
        text, words = close_spaces(text, words)
        text, words = drop_romaji(text, words)
    if text == cue.get("text") and (words or None) == (cue.get("words") or None):
        return cue
    out = {k: v for k, v in cue.items() if k != "words"}
    out["text"] = text
    if words:
        out["words"] = words
    return out


def tidy_track(cues: list[dict]) -> list[dict]:
    return [c for c in (tidy_cue(cue) for cue in cues) if c is not None]


# ── Two cues one line ─────────────────────────────────────────────
# The widest a line is joined to: three lines' worth, which line_cut
# cuts down again. A recognised track with no mark at all is a run of
# boundaries, and joining every one would make the whole track a line.
_MAX_JOINED_WIDTH = 66
# Seconds of silence between two cues past which they are two things
# said, whatever the words.
_MAX_GAP = 8.0
# What a line may end on and still be its own: a mark that closes it.
_CLOSES = frozenset("、。，．,.!?！？…‥」』）)♪")


def _reading(text: str, cache: dict):
    if text not in cache:
        cache[text] = morphology.tokenize(text) or []
    return cache[text]


def _cut_through(a: str, b: str, cache: dict | None = None) -> str | None:
    """How surely `a` and `b`, two lines in a row, are one cut in the
    wrong place (_cut_kind): inside a word (郵便|局), before an ending
    (知っ|ていました, ありませ|ん), before a particle or a mark that
    belongs to the line before (抜けられます|か, 持たれています|。)."""
    cache = {} if cache is None else cache
    if not a or not b or a[-1].isspace() or b[0].isspace() or a[-1] in _CLOSES:
        return None
    if not (_japanese(a[-1]) or a[-1].isdigit()) or not (_japanese(b[0]) or b[0] in "、。！？!?」』）)"):
        return None
    tokens = _reading(a + b, cache)
    if not tokens:
        return None
    before = next((t for t in reversed(_reading(a, cache)) if t.surface.strip()), None)
    after = next((t for t in _reading(b, cache) if t.surface.strip()), None)
    return _cut_kind(tokens, len(a), (before, after))


def _joined(a: dict, b: dict) -> dict:
    from study.captions import _tidy_anchors

    at = len(a["text"])
    text = a["text"] + b["text"]
    words = [tuple(w) for w in a.get("words") or []]
    if b.get("start") is not None:
        words.append((at, b["start"]))
    words += [(o + at, t) for o, t in b.get("words") or []]
    words = _tidy_anchors(text, sorted(words), 0)
    ends = [x for x in (a.get("end"), b.get("end")) if x is not None]
    out = {**a, "text": text, "end": max(ends) if ends else None}
    out.pop("words", None)
    if words:
        out["words"] = words
    ta, tb = a.get("tr") or {}, b.get("tr") or {}
    tr = {lang: f"{ta[lang]} {tb[lang]}" for lang in ta if lang in tb}
    out.pop("tr", None)
    if tr:
        out["tr"] = tr
    return out


# A recogniser's track shows itself by its cuts: one in every twenty-five
# of its boundaries at least, and three, falls where no hand would cut
# (知っ|ていました, ありませ|ん, 郵便|局). The history's hand-written
# tracks, songs among them, had none.
_RECOGNISED_SHARE = 0.04
_RECOGNISED_MIN = 3


def _joinable(prev: dict | None, cue: dict) -> bool:
    from study.line_cut import line_width

    return (prev is not None and _japanese(prev.get("text"))
            and (_japanese(cue.get("text")) or (cue.get("text") or "")[:1] in _OPENING_MARKS)
            and line_width(prev["text"] + cue["text"]) <= _MAX_JOINED_WIDTH
            and not (prev.get("end") is not None and cue.get("start") is not None
                     and cue["start"] - prev["end"] > _MAX_GAP))


def recognised(cues: list[dict], cache: dict | None = None) -> bool:
    """Whether `cues` read as a recogniser's track (_RECOGNISED_SHARE)."""
    cache = {} if cache is None else cache
    pairs = [(a, b) for a, b in zip(cues, cues[1:]) if _joinable(a, b)]
    strong = sum(1 for a, b in pairs if _cut_through(a["text"], b["text"], cache) == STRONG)
    return strong >= _RECOGNISED_MIN and strong >= _RECOGNISED_SHARE * len(pairs)


def rejoin(cues: list[dict], recognised_track: bool | None = None) -> list[dict]:
    """`cues` with each pair cut through a word joined into one line, in
    order; the rest as they came. A WEAK cut is joined only on a
    recogniser's track, told by `recognised_track` or read off the cues."""
    if not morphology.MORPHOLOGY_AVAILABLE or len(cues) < 2:
        return cues
    cache: dict = {}
    loose = recognised(cues, cache) if recognised_track is None else recognised_track
    out: list[dict] = []
    for cue in cues:
        prev = out[-1] if out else None
        if _joinable(prev, cue):
            kind = _cut_through(prev["text"], cue["text"], cache)
            if kind == STRONG or (kind == WEAK and loose):
                out[-1] = _joined(prev, cue)
                continue
        out.append(cue)
    return out
