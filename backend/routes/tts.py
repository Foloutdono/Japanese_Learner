# ── /api/tts — the spoken form of a card ─────────────────────────
# What a card says, on every device since plan 358 (docs/adr/0024); the
# browser's own SpeechSynthesis is what the client falls back to when
# this is late or fails. study/word_tts.py carries the whole
# argument for why this endpoint exists at all and what keeps it from
# being the open TTS proxy docs/adr/0006 refused.
#
# No auth dependency, deliberately, and it is the only route here
# without one. The clip is a reading out of a deck this app ships --
# the same public content /kanjivg and /exam-audio already serve
# unauthenticated -- and the <audio> path that plays it (lib/audio's
# buffer cache, and the service worker in front of it) sends no bearer
# token. Nothing per-learner is reachable through it: the text is
# either in the catalog or the answer is 404.
import logging

from fastapi import APIRouter, HTTPException, Query
from fastapi.responses import FileResponse

from study.exam_tts import TTSFailed
from study.word_tts import clip_for

router = APIRouter()
logger = logging.getLogger(__name__)

# A year, immutable: the bytes for one reading never change within one
# voice revision (the same text always resolves to the same clip), so a
# phone that has heard a word once should never fetch it again -- the
# round trip is the whole cost of this path over speaking on the device.
# A NEW voice, or a new reading aloud, is a new URL rather than new bytes
# behind the old one: the client adds `v` (lib/audio/speech.js's SAID_REV,
# which must equal study/voice_engine.SAID_REV), and that is all `v` is for
# -- it is never read here.
_CACHE_FOREVER = "public, max-age=31536000, immutable"


@router.get("/api/tts")
def study_audio(text: str = Query(min_length=1, max_length=64),
                v: str | None = Query(default=None, max_length=16),  # noqa: ARG001 -- cache key only
                made: bool = False):
    return _clip(text, made=made)


# A word with its kanji (`written`), which its pitch accent is read from
# (plan 358). A path of its own and not a parameter of the one above:
# the web client and this server deploy apart, and a server of before
# would answer an unknown parameter with the reading's clip, its accent
# unread, for the browser to keep a year. It answers this path 404,
# which nothing keeps.
@router.get("/api/tts/word")
def word_audio(text: str = Query(min_length=1, max_length=64),
               written: str = Query(min_length=1, max_length=64),
               v: str | None = Query(default=None, max_length=16),  # noqa: ARG001 -- cache key only
               made: bool = False):
    return _clip(text, written, made=made)


# `made` asks for a clip only if somebody has already had it made: what a
# phone packs for the days without a connection (plan 374) asks for a
# week's words at once, and must not queue them all on the voice engine.
def _clip(text: str, written: str | None = None, made: bool = False) -> FileResponse:
    try:
        path = clip_for(text, written, made_only=made)
    except ValueError:
        # Not a reading this app teaches. 404 rather than 400: the
        # caller asked for a clip that does not exist, and the client
        # treats it the same either way (silence, see speech.js).
        raise HTTPException(status_code=404, detail="no clip for this text")
    except TTSFailed as e:
        logger.warning("Study audio synthesis failed for %r: %s", text, e)
        raise HTTPException(status_code=503, detail="speech synthesis unavailable")
    return FileResponse(path, media_type="audio/mpeg", headers={"Cache-Control": _CACHE_FOREVER})


# ── /api/grammar/audio — a tour's lines (plan 187d) ──────────────
# The examples and the scene a grammar point's tour plays, each in the
# voice of who says it (study/grammar_audio.py). Unauthenticated for the
# reason above: a line is served only if the catalogue says it, by that
# speaker (or, for the reader, the reading bank or a Tatoeba sentence the
# app serves), so nothing per-learner and nothing invented is reachable.
@router.get("/api/grammar/audio")
def grammar_audio(text: str = Query(min_length=1, max_length=120),  # a Tatoeba sentence runs to 103
                  who: str = Query(default="reader", pattern="^(reader|them|me)$"),
                  v: str | None = Query(default=None, max_length=16),  # noqa: ARG001 -- cache key only
                  made: bool = False):
    from study import grammar_audio as lines
    try:
        path = lines.clip_for(text, who, made_only=made)
    except ValueError:
        raise HTTPException(status_code=404, detail="no such line in the tours")
    except TTSFailed as e:
        logger.warning("Tour audio synthesis failed for %s %r: %s", who, text, e)
        raise HTTPException(status_code=503, detail="speech synthesis unavailable")
    return FileResponse(path, media_type="audio/mpeg", headers={"Cache-Control": _CACHE_FOREVER})
