"""
A grammar point as a lesson, and as a contrast drill (plan 087).

lesson_payload() is what every reading surface shows -- the run's gate
before a new card, the door on every card, the station's lesson sheet,
the dictionary's plate: the steps, the neighbours, the examples, all in
the learner's language. contrast_payload() is the drill that asks the
"why not the other one" the lesson explains: one of the point's
contrast examples with the pattern blanked, and the rivals as the
choices.
"""
import logging
import random
from functools import lru_cache

from content.grammar_points_data import GRAMMAR_POINTS_BY_LEVEL, find, gloss, grammar_to_id, localise, texts
from study.grammar_choose import choose_items, choose_payload
from study.grammar_examples import (
    blank_span, blanked_payload, example_payload, pattern_furigana, structure_furigana,
)
from study.grammar_forms import choice_forms, form_text
from study.grammar_match import contains_pattern, verifiable
from study.mcq import pick_distractors

logger = logging.getLogger(__name__)

# The choices a contrast card offers, the answer included.
CONTRAST_CHOICES = 4


@lru_cache(maxsize=1)
def _wholes() -> dict[str, tuple[str, ...]]:
    """The points each point is a part of, in the catalogue's own order
    (plan 364): `parts`, read the other way."""
    out: dict[str, list[str]] = {}
    for entries in GRAMMAR_POINTS_BY_LEVEL.values():
        for e in entries:
            for part in e.get("parts", []):
                out.setdefault(part, []).append(e["pattern"])
    return {part: tuple(wholes) for part, wholes in out.items()}


def _door(pattern: str, lang: str) -> dict | None:
    """A point as another lesson names it: what it is, and its card id."""
    found = find(pattern)
    if found is None:
        return None
    level, entry = found
    return {
        "pattern": entry["pattern"],
        "furigana": pattern_furigana(entry["pattern"], entry.get("reading")),
        "raw_id": grammar_to_id(entry, level),
        "level": level,
        "meaning": gloss(entry, lang),
    }


def lesson_payload(level: str, entry: dict, lang: str) -> dict:
    """
    {pattern_furigana, structure_furigana, register, steps: [{kind, text}],
    parts: [door], groups: [door],
    compare: [{pattern, furigana, raw_id, level, meaning, text}],
    examples: [example_payload...]}

    `parts` are the points this one is made of and `groups` the points it
    is a part of (plan 364), each {pattern, furigana, raw_id, level,
    meaning}: the singles keep their lessons and the whole has its own, a
    tap apart either way.

    `pattern_furigana` and `structure_furigana` are the plate's headword
    and formation as ruby, and a rival's `furigana` its pattern's (the
    catalogue's own readings, study/grammar_examples); every caller
    already puts the pattern and the formation beside the lesson.

    A rival the catalogue no longer holds is dropped with a warning
    rather than shipped as a door onto nothing. The gate makes that
    impossible on a committed catalogue; this is for the moment between
    an edit and its test.
    """
    pattern = entry["pattern"]
    compare = []
    for rival in entry.get("compare", []):
        door = _door(rival["pattern"], lang)
        if door is None:
            logger.warning("%s %s compares %r, which is not in the catalogue", level, pattern, rival["pattern"])
            continue
        compare.append({**door, "text": localise(texts(rival), lang)})
    return {
        "pattern_furigana": pattern_furigana(pattern, entry.get("reading")),
        "structure_furigana": structure_furigana(entry, lang),
        "register": entry.get("register"),
        "steps": [
            {"kind": step["kind"], "text": localise(texts(step), lang)}
            for step in entry.get("steps", [])
        ],
        "parts": [door for part in entry.get("parts", []) if (door := _door(part, lang))],
        "groups": [door for whole in _wholes().get(pattern, ()) if (door := _door(whole, lang))],
        "compare": compare,
        "examples": [example_payload(ex, pattern, lang) for ex in entry.get("examples", [])],
    }


@lru_cache(maxsize=None)
def _same_family(pattern: str) -> frozenset[str]:
    """Every point the catalogue's `same` marks join to `pattern`, either
    way and through one another (plan 319): なきゃ／なくちゃ is the twin of
    なくてはいけない, which is the twin of ないといけない, so none of them
    is drawn as a filler in another's hole, where it would say the same.

    The whole chain, not one link (plan 334b): it finds the twins no
    compare line names (のみならず in ばかりか's hole, なら in 場合's,
    としても in たところで's), and the points it joins that are not twins
    (通りに and うちに, through とともに) are only fillers that would have
    been wrong, which the level has others to replace
    (tests/test_contrast_fill.py holds both)."""
    edges: dict[str, set[str]] = {}
    for entries in GRAMMAR_POINTS_BY_LEVEL.values():
        for e in entries:
            for r in e.get("compare", []):
                if r.get("same"):
                    edges.setdefault(e["pattern"], set()).add(r["pattern"])
                    edges.setdefault(r["pattern"], set()).add(e["pattern"])
    seen, todo = {pattern}, [pattern]
    while todo:
        for nxt in edges.get(todo.pop(), ()):
            if nxt not in seen:
                seen.add(nxt)
                todo.append(nxt)
    return frozenset(seen - {pattern})


def contrast_payload(level: str, entry: dict, grammar_list: list[dict], lang: str,
                     rng: random.Random | None = None, turn: int | None = None,
                     example: dict | None = None, offer: str | None = None,
                     authored: bool = True) -> dict | None:
    """
    {jp, tr, furigana (one blank part), fill, choices, answer, why,
    readings, rules?}: the choices are what each option prints, the form
    its rule would take in the hole (plan 254, study/grammar_forms), the
    answer one of them, `why` the lesson's line on a rival keyed by its
    form, `readings` the forms' ruby and `rules` the pattern behind each
    form (an authored question's choices are its own fillings, and it
    has no `rules`).
    `turn` picks the sentence deterministically where given (the
    ladder's review count). `example` is the sentence itself, one of the
    point's contrast examples, where the caller has chosen it (the tour's
    quiz, which asks each sentence once, plan 195); `offer` is a rival
    that must stand among the choices, for a question asked from its
    side: the sentence is the rival's, the point the wrong answer to it.
    for one of the point's contrast examples, or None when it has none
    -- the pool filter (card_index.contrast_ok) should have kept such a
    point out, so None is defensive rather than expected.

    The pool is the point's marked sentences and, where it has them, its
    own `choose` questions (plan 201, study/grammar_choose.py), which are
    drawn the same way and answered by their own fillings rather than by
    patterns. `authored=False` leaves those out, for the one caller that
    draws a specimen from the marked sentence beside it (routes/station).

    Choices are the rivals the lesson names, first -- never one it marks
    `same` in meaning (plan 319), which is as right in the hole; when fewer than
    CONTRAST_CHOICES - 1 of them exist, same-level verifiable patterns
    that do NOT also occur in the sentence fill the gap (the rule
    study/placement.py uses, so an item never has two right answers).

    A point the stems cannot point at (a bare particle, plan 190) is
    drawn only on a sentence the detector blanks (blank_span), and is
    offered its named rivals alone: a particle's gap takes too many
    other particles -- パン＿食べます takes だけ, まで and から as well
    as を -- for a filler to be certainly wrong, and its author marked
    the sentence against the rivals only.
    """
    rng = rng or random
    pattern = entry["pattern"]
    checkable = verifiable(pattern)
    if example is None:
        pool = [ex for ex in entry.get("examples", []) if ex.get("contrast")]
        if not checkable:
            pool = [ex for ex in pool if blank_span(ex["jp"], pattern, level)]
        if authored:
            pool += choose_items(entry)
        if not pool:
            return None
        if turn is None:
            example = rng.choice(pool)
        else:
            # The ladder's Choisir asks another sentence each review (plan
            # 194): the pool in a fixed order per point, walked by the turn.
            order = list(pool)
            random.Random(f"contrast:{level}:{pattern}").shuffle(order)
            example = order[turn % len(order)]
        if "choices" in example:
            return choose_payload(level, entry, example, lang, rng)
    sentence = example["jp"]
    blanked = blanked_payload(example, pattern, lang, level)
    fill = "".join(p["text"] for p in blanked.get("fill", []))
    lines = {r["pattern"]: r["en"] for r in entry.get("compare", [])}
    # A rival the lesson calls the same in meaning (`same`, plan 319: だろう
    # beside でしょう, ずに beside ないで) stands in the point's hole as well
    # as the point, and no translation tells them apart: it is never a
    # wrong answer, named or drawn as a filler.
    same = {r["pattern"] for r in entry.get("compare", []) if r.get("same")}

    rivals = [
        r["pattern"] for r in entry.get("compare", [])
        if r["pattern"] != pattern and r["pattern"] not in same
        and not (verifiable(r["pattern"]) and contains_pattern(sentence, r["pattern"]))
    ]
    if offer in rivals:
        rivals.remove(offer)
        rivals.insert(0, offer)
    choices = list(dict.fromkeys(rivals))[: CONTRAST_CHOICES - 1]
    if checkable and len(choices) < CONTRAST_CHOICES - 1:
        family = same | _same_family(pattern)
        fillers = [
            g["pattern"] for g in grammar_list
            if g["pattern"] != pattern and g["pattern"] not in choices and g["pattern"] not in family
            and verifiable(g["pattern"]) and not contains_pattern(sentence, g["pattern"])
        ]
        # Drawn in a random order, each kept only where it prints as no
        # option before it does (plan 254): もう〜ました is ました, which
        # 〜ました／〜ませんでした already says beside 〜ています. The order is
        # `rng`'s, so a seeded caller (the tour's quiz) draws the same
        # fillers in every process: `fillers` is in the catalogue's order.
        taken = {f.text for f in choice_forms(pattern, fill, [pattern] + choices, lines).values()}
        for filler in pick_distractors(fillers, lambda p: p, pattern, len(fillers), rng=rng):
            if len(choices) == CONTRAST_CHOICES - 1:
                break
            form = form_text(pattern, fill, filler)
            if form not in taken:
                taken.add(form)
                choices.append(filler)
    if not choices:
        return None
    # Each option prints the one form its rule would take in the hole
    # (plan 254): あの and あれ for あの人, not この／その／あの／どの against
    # これ／それ／あれ／どれ. The rivals choose theirs first, the fillers after.
    forms = choice_forms(pattern, fill, [pattern] + choices, lines)
    choices.append(pattern)
    rng.shuffle(choices)

    # What each named rival is not (plan 194): the lesson's own line on it,
    # said when that rival is the choice taken -- the trap explained.
    why = {
        forms[r["pattern"]].text: localise(texts(r), lang)
        for r in entry.get("compare", []) if r["pattern"] != pattern and r["pattern"] in forms
    }
    return {
        **blanked,
        "choices": [forms[c].text for c in choices],
        "answer": forms[pattern].text,
        "why": why,
        "readings": {f.text: f.parts for f in forms.values() if f.parts},
        "rules": {forms[c].text: c for c in choices},
    }
