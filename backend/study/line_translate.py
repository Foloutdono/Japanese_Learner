# ── A translation under every line (plan 235) ────────────────────
# The owner (2026-10-16): "add the translation for each sentence". The
# analyser's stage drew a line's translation only once Explain had
# bought the line's deep tier (plan 161), one model call a line --
# which docs/adr/0001 refuses to make for every line of a video.
#
# So a translation is not the deep tier. It is asked for a BLOCK of
# lines at once, as the learner reaches them: one call for twenty
# lines, the two either side given as context and not translated, the
# video's title and channel where the player knows them. A subtitle is
# translated better that way than alone -- a line that is half a
# sentence is read as the half of the sentence it is -- and at about a
# twentieth of the calls. Each translation is kept where the Passage is
# kept, by the line's text -- a video's on its session (routes/video.py),
# a typed or photographed Passage's on its history row (routes/phrase.py)
# -- so a chorus is paid once and the next opening pays nothing.
#
# translate_block rations the calls (core/daily_limit.py, LINE_TRANSLATION_
# DAILY_LIMIT blocks a day, for both kinds of Passage) and scripts/
# llm_cost_model.py costs them. The routes keep what it found.
#
# Since plan 242 a video's lines are first read off the video's own
# translation, where its makers wrote one (from_track, below), and only
# what that leaves is asked of the model.
import bisect
import json
import logging
import os
import re

from core import daily_limit
from study.llm_shared import chat
from study.romaji import spells_out
from study.text_normalize import japanese_ratio

logger = logging.getLogger(__name__)

# Lines one call translates, and lines either side it is shown.
# frontend/src/components/analysis/useLineTranslations.js asks by the
# same block (tests/test_line_translate.py holds the two equal).
BLOCK = 20
CONTEXT = 2

# 60 blocks is 1,200 lines a day, a feature film's whole track.
LINE_TRANSLATION_FEATURE = "line_translation"
LINE_TRANSLATION_DAILY_LIMIT = int(os.environ.get("LINE_TRANSLATION_DAILY_LIMIT", "60"))

# What is being translated, as the prompt names it.
KINDS = {
    "video": "the Japanese subtitles of a video",
    "text": "a Japanese text, a sentence or a part of one to a line,",
}

SYSTEM_TEMPLATE = """You translate {what} into {lang_name}, for a learner of Japanese who reads each line beside its translation.

You are given numbered lines, in order, and the lines just before and after them as context. Respond with ONLY one JSON object (no markdown fences, no commentary):

{{"lines": {{"1": "...", "2": "..."}}}}

- One entry per numbered line, keyed by its number, and nothing for the context lines.
- Each value is that line alone translated into {lang_name}, natural, as a subtitle would give it. A line that is only part of a sentence is translated as that part: never pull in words from the line before or after it.
- Use the context and the title, when there is one, to get the meaning right (who is speaking, what a pronoun or a dropped subject refers to), but do not translate it.
- No notes, no romaji, no alternatives, no quotation marks around the line.

The key "lines" and the numbers stay exactly as shown, whatever {lang_name} is."""


class OverLimit(RuntimeError):
    """Today's LINE_TRANSLATION_DAILY_LIMIT blocks are spent."""


def user_message(lines: list[str], before: list[str], after: list[str],
                 title: str = "", channel: str = "") -> str:
    parts = []
    about = " -- ".join(part for part in (title.strip(), channel.strip()) if part)
    if about:
        parts += [f"Video: {about}", ""]
    if before:
        parts += ["Context before (do not translate):", *before, ""]
    parts.append("Lines to translate:")
    parts += [f"{i}. {line}" for i, line in enumerate(lines, 1)]
    if after:
        parts += ["", "Context after (do not translate):", *after]
    return "\n".join(parts)


def _parse(content: str):
    cleaned = re.sub(r"^```(?:json)?|```$", "", (content or "").strip(), flags=re.MULTILINE).strip()
    try:
        parsed = json.loads(cleaned)
    except json.JSONDecodeError:
        start, end = cleaned.find("{"), cleaned.rfind("}")
        if start == -1 or end <= start:
            return None
        try:
            parsed = json.loads(cleaned[start:end + 1])
        except json.JSONDecodeError:
            return None
    if isinstance(parsed, dict) and "lines" in parsed:
        parsed = parsed["lines"]
    if isinstance(parsed, list):
        parsed = {str(i): value for i, value in enumerate(parsed, 1)}
    return parsed if isinstance(parsed, dict) else None


def parse_translations(content: str, count: int) -> list[str | None]:
    """The model's reply as `count` translations, in order; None for a
    line it left out or answered with anything but a sentence."""
    parsed = _parse(content) or {}
    out = []
    for i in range(1, count + 1):
        value = parsed.get(str(i))
        out.append(value.strip() if isinstance(value, str) and value.strip() else None)
    return out


def translate_lines(lines: list[str], before: list[str], after: list[str], lang_name: str,
                    title: str = "", channel: str = "", kind: str = "video") -> list[str | None]:
    """One call: `lines` translated into `lang_name`, in order, None
    where the reply had none. Raises LLMUnavailable as chat() does.

    max_tokens: twenty subtitles of a dozen words and their keys, with
    room. reasoning off: a translation of text in hand, and a thinking
    pass on the models that bill one crowded the answer out before."""
    if not lines:
        return []
    content = chat(
        [
            {"role": "system", "content": SYSTEM_TEMPLATE.format(lang_name=lang_name, what=KINDS[kind])},
            {"role": "user", "content": user_message(lines, before, after, title, channel)},
        ],
        timeout=45, max_tokens=2000, reasoning=False, task="line-translation",
        # A reply that is no JSON of lines is another model's turn.
        accept=lambda reply: _parse(reply) is not None,
    )
    return parse_translations(content, len(lines))


def translate_block(user_id: str, lines: list[dict], index: int, lang_name: str, known: dict,
                    title: str = "", channel: str = "", kind: str = "video") -> tuple[int, list, dict]:
    """The block of `lines` (each {"text", "foreign"?}) that `index`
    falls in, translated: (its first index, one translation or None per
    line of it, the translations it had to ask for). A line `known`
    already holds is not asked again, and a line repeated in the block
    is asked once. A block with something to ask claims one of today's
    LINE_TRANSLATION_DAILY_LIMIT calls before the call is made (raises
    OverLimit past it); raises LLMUnavailable as chat() does.

    A translation that is only the line in the alphabet (romaji.
    spells_out, plan 311: «Kanshin wa mada bokura») is none: never kept
    from a reply, never shown, and one kept before is asked again."""
    start = index - index % BLOCK
    block = lines[start:start + BLOCK]

    def usable(text: str, tr) -> bool:
        return isinstance(tr, str) and bool(tr) and not spells_out(tr, text)

    wanted = list(dict.fromkeys(
        s["text"] for s in block
        if not s.get("foreign") and s.get("text") and not usable(s["text"], known.get(s["text"]))
    ))
    found = {}
    if wanted:
        limit = daily_limit.ceiling(user_id, LINE_TRANSLATION_FEATURE, LINE_TRANSLATION_DAILY_LIMIT)  # plan 342
        if daily_limit.claim(user_id, LINE_TRANSLATION_FEATURE, limit) > limit:
            raise OverLimit()
        end = start + len(block)
        before = [s.get("text") or "" for s in lines[max(0, start - CONTEXT):start]]
        after = [s.get("text") or "" for s in lines[end:end + CONTEXT]]
        with daily_limit.refund_unbilled(user_id, LINE_TRANSLATION_FEATURE):
            got = translate_lines(wanted, [b for b in before if b], [a for a in after if a],
                                  lang_name, title, channel, kind)
        found = {text: tr for text, tr in zip(wanted, got) if usable(text, tr)}
    merged = {**known, **found}
    return start, [
        merged[s["text"]] if not s.get("foreign") and usable(s.get("text"), merged.get(s.get("text"))) else None
        for s in block
    ], found


# ── The video's own translation (plan 242) ──────────────────────────
# The owner (2026-10-17): "If the subtitles translated are available
# take them, if not make them." A video whose makers wrote French or
# English subtitles beside the Japanese has its lines translated by the
# people who made it, and for nothing: the link fetch and the grab bring
# that track too (study/captions.py, lib/captionGrab.js), each Japanese
# cue takes the translated lines said in its time, and the session
# keeps them as if they had been asked (routes/video.py). translate_block
# then asks only for the lines the track left.
#
# Only where the two tracks line up. A translated line that straddles
# two cues is neither's, and its cues are left to the model rather than
# given half a sentence. A cue study/line_cut cuts in pieces takes none
# of it either (study/cue_sentences.py): its translation says the whole
# cue, and stood under one piece it would say more than the piece, which
# the model's are held never to do.
#
# Hand-written tracks only. YouTube's machine translation (its tlang)
# translates each cue alone, half a sentence as a whole one, which is
# what translate_block's context is there to avoid.

# The languages a learner reads the app in: a video's track is looked
# for in each, so a learner who switches finds theirs too.
TRACK_LANGS = ("fr", "en", "es")

# The share of a translated line's time that must fall inside one cue
# for it to be that cue's.
_INSIDE = 0.6
# Cues looked back over from a translated line's end: subtitles overlap
# their neighbours at most, never a dozen lines back.
_LOOK_BACK = 8


def track_lang(code: str) -> str | None:
    """The TRACK_LANGS language a track's language code is, a region
    tag dropped ("fr-CA" is French); None for any other."""
    base = str(code or "").strip().lower().replace("_", "-").split("-")[0]
    return base if base in TRACK_LANGS else None


def from_track(cues: list[dict], track: list[dict]) -> list[str | None]:
    """One translation or None per cue of `cues`, read off `track`, a
    translated Track in parse_track's shape: the translated lines said
    within each cue, in order, joined. None for a cue a translated line
    straddles, and a line of the track in Japanese translates nothing."""
    order = sorted(range(len(cues)), key=lambda i: cues[i]["start"])
    starts = [cues[i]["start"] for i in order]
    taken: list[list[str]] = [[] for _ in cues]
    straddled: set[int] = set()
    for line in track:
        text = " ".join((line.get("text") or "").split())
        if not text or japanese_ratio(text) > 0.5:
            continue
        start, end = line["start"], line["end"]
        hi = bisect.bisect_left(starts, end) if end > start else bisect.bisect_right(starts, start)
        best, best_overlap, touched = None, 0.0, []
        for k in range(hi - 1, max(-1, hi - 1 - _LOOK_BACK), -1):
            cue = cues[order[k]]
            if end > start:
                overlap = min(end, cue["end"]) - max(start, cue["start"])
            else:
                # A line with no length is the cue's it is said in.
                overlap = 1.0 if cue["start"] <= start < cue["end"] else 0.0
            if overlap <= 0:
                continue
            touched.append(order[k])
            if overlap > best_overlap:
                best, best_overlap = order[k], overlap
        if best is None:
            continue
        if end > start and best_overlap < _INSIDE * (end - start):
            straddled.update(touched)
            continue
        taken[best].append(text)
    return [None if i in straddled or not parts else " ".join(parts)
            for i, parts in enumerate(taken)]


# The rows a Passage's translations are kept on: a video's session, a
# typed or photographed Passage's history row. Both are the learner's
# and erased with the account (routes/account.py).
_TABLES = frozenset({"video_sessions", "phrase_history"})


def keep(table: str, row_id: int, lang: str, found: dict) -> None:
    """`found` merged into the row's translations in `lang`, never
    written over whole: two blocks asked at once must both land."""
    if table not in _TABLES:
        raise ValueError(table)
    from core.db import db_conn

    conn = db_conn()
    try:
        with conn.cursor() as cur:
            cur.execute(
                f"""
                UPDATE {table}
                   SET translations = jsonb_set(
                         translations, ARRAY[%s],
                         COALESCE(translations -> %s, '{{}}'::jsonb) || %s::jsonb)
                 WHERE id = %s
                """,
                (lang, lang, json.dumps(found, ensure_ascii=False), row_id),
            )
        conn.commit()
    finally:
        conn.close()
