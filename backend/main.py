import logging
import os
from pathlib import Path

# ── Local environment ─────────────────────────────────────────
# Nothing else reads backend/.env, so without this the file is purely
# decorative: DATABASE_URL comes back None and psycopg2 falls through
# to libpq's own defaults (localhost:5432), which is a confusing way
# to be told your configuration was never loaded — the error names a
# server you never configured rather than the setting you did.
#
# This has to run before the route imports below. core/srs_instance.py
# opens a connection pool at import time and core/auth.py reads its
# variables the same way, so by the time the first `from routes...`
# line executes the environment must already be complete.
#
# override=False (the default) leaves a real deployment untouched:
# there the variables are already in the process environment and no
# .env file exists, so this call does nothing at all.
from dotenv import load_dotenv
load_dotenv(Path(__file__).parent / ".env")

from fastapi import FastAPI
from fastapi.responses import JSONResponse                                      # noqa: E402
from fastapi.middleware.cors import CORSMiddleware               # noqa: E402
from fastapi.middleware.gzip import GZipMiddleware               # noqa: E402
from fastapi.staticfiles import StaticFiles                      # noqa: E402
from starlette.concurrency import run_in_threadpool               # noqa: E402
from starlette.exceptions import HTTPException as StarletteHTTPException  # noqa: E402

from core.concurrency import PerCallerConcurrency                # noqa: E402
from core.release_notice import ReleaseNoticeHeader              # noqa: E402
from study.exam_tts import audio_dir, is_stale                    # noqa: E402
from study.exam_audio_repair import restore_clip                  # noqa: E402

from routes.kana            import router as kana_router         # noqa: E402
from routes.vocab           import router as vocab_router
from routes.kanji           import router as kanji_router
from routes.stats           import router as stats_router
from routes.recap           import router as recap_router
from routes.mailbox         import router as mailbox_router
from routes.dictionary      import router as dictionary_router
from routes.favorites       import router as favorites_router
from routes.agenda          import router as agenda_router
from routes.decks           import router as decks_router
from routes.missions        import router as missions_router
from routes.referral        import router as referral_router
from routes.translations    import router as translations_router
from routes.grammar         import router as grammar_router
from routes.glyph           import router as glyph_router
from routes.phrase           import router as phrase_router
from routes.reading          import router as reading_router
from routes.dictation        import router as dictation_router
from routes.drill            import router as drill_router
from routes.speaking         import router as speaking_router
from routes.games            import router as games_router
from routes.composition      import router as composition_router
from routes.conversation     import router as conversation_router
from routes.ask              import router as ask_router
from routes.practice         import router as practice_router
from routes.profile          import router as profile_router
from routes.banzuke          import router as banzuke_router
from routes.frequency       import router as frequency_router
from routes.theme_vocab      import router as theme_vocab_router
from routes.translation import router as translation_router
from routes.exams           import router as exams_router
from routes.today           import router as today_router
from routes.basics          import router as basics_router
from routes.video           import router as video_router
from routes.video_library   import router as video_library_router
from routes.ocr             import router as ocr_router
from routes.onboarding      import router as onboarding_router
from routes.journey         import router as journey_router
from routes.review_plan     import router as review_plan_router
from routes.offline         import router as offline_router
from routes.account         import router as account_router
from routes.card_extras     import router as card_extras_router
from routes.set_aside       import router as set_aside_router
from routes.credits         import router as credits_router
from routes.events          import router as events_router
from routes.tts             import router as tts_router
from routes.station         import router as station_router
from routes.feedback        import router as feedback_router
from routes.release         import router as release_router
from routes.transfer        import router as transfer_router
from routes.pvp             import router as pvp_router
from routes.events          import router as events_router
from core.credits import OutOfCredits, LimitReached
# The shared daily counter's table is made here, at the app's start,
# rather than by whichever feature happens to count on it: DELETE
# /api/account erases daily_usage on every install (routes/account.py's
# PLAN), so the table has to exist on every install.
import core.daily_limit  # noqa: E402,F401

logging.basicConfig(level=logging.INFO)

app = FastAPI()

app.mount("/kanjivg", StaticFiles(directory="kanjivg"), name="kanjivg")

# Server-synthesized listening-section audio (study/exam_tts.py) --
# same mount pattern as kanjivg above, with two differences this
# directory has earned the hard way.
#
# The directory comes from exam_tts.audio_dir() rather than being read
# out of the environment a second time here: it is the same resolution
# the writer uses, fallbacks included, so files can never be served from
# a place nothing writes to. (That split -- a __file__-relative writer
# and a cwd-relative mount -- was the original bug; re-reading
# EXAM_AUDIO_DIR here fixed it only until the writer started falling
# back off an unwritable disk.)
#
# check_dir=False alone is NOT enough to survive a missing directory,
# which is the trap this hit in production: it only silences the
# constructor. StaticFiles.check_config() re-stats the directory on the
# FIRST REQUEST and raises RuntimeError, which surfaces as a 500 on an
# <audio> element -- so an unmounted disk turned every clip request into
# a server error instead of a 404. Both are needed.
class ExamAudioFiles(StaticFiles):
    """A missing directory is a 404, and a missing FILE gets one chance
    to be re-synthesized from the paper that references it (see
    study/exam_audio_repair.py) before becoming one.

    So does a STALE file -- one made by an earlier voice than the
    current one (study/exam_tts.py's voice epoch). It is remade in place
    before it is served, and if it cannot be remade the answer is 404,
    never the old voice: after a voice change, audio the app is no
    longer licensed to use must not keep playing just because it is
    still on the disk."""

    async def check_config(self) -> None:
        return

    def _stale(self, path: str) -> bool:
        # Resolved inside the mount only: `path` is the URL's, and this
        # stat runs before StaticFiles' own lookup has vetted it.
        root = os.path.realpath(self.directory)
        full = os.path.realpath(os.path.join(root, path))
        return full.startswith(root + os.sep) and is_stale(full)

    async def get_response(self, path: str, scope):
        if self._stale(path) and not await run_in_threadpool(restore_clip, path):
            raise StarletteHTTPException(status_code=404)
        try:
            return await super().get_response(path, scope)
        except StarletteHTTPException as exc:
            if exc.status_code != 404:
                raise
            # Synthesis is blocking network I/O, and this is an async
            # method: off the event loop it goes, like every other
            # blocking call FastAPI makes on our behalf.
            if not await run_in_threadpool(restore_clip, path):
                raise
            return await super().get_response(path, scope)


app.mount("/exam-audio", ExamAudioFiles(directory=audio_dir(), check_dir=False), name="exam-audio")

# ── CORS ──────────────────────────────────────────────────────
# The deployed frontend, plus anything CORS_ORIGINS adds — a
# comma-separated list, set in backend/.env so a local Vite server can
# be allowed without editing this file and without a localhost origin
# ever being hardcoded into the deployed list. Unset, which is the
# case in production, this is exactly the single-origin list it has
# always been.
#
# The native shell's own WebView origins (plan 066, ADR 0008) — hardcoded
# like the Vercel origin rather than fed through CORS_ORIGINS: they are
# what the shipped app IS, not a per-machine allowance, and a dashboard
# variable is exactly the invisible state the 2026-09-01 outage taught
# this repo to avoid. Neither is reachable by a browser page an attacker
# controls in any useful way — capacitor:// is not a navigable scheme,
# https://localhost names the user's own machine — and auth is a bearer
# header, never a cookie (allow_credentials stays off), so listing them
# widens nothing. Starlette matches Origin by exact string, so the
# scheme has to be spelled exactly as the WebView sends it.
NATIVE_ORIGINS = ["capacitor://localhost", "https://localhost"]

CORS_ORIGINS = ["https://japanese-learner-seven.vercel.app", *NATIVE_ORIGINS] + [
    o.strip() for o in os.environ.get("CORS_ORIGINS", "").split(",") if o.strip()
]

# A few requests at a time per learner (core/concurrency.py), so one
# learner flicking a selector cannot hold every worker thread and
# database connection. Added before CORS, which then wraps it: a 429
# still carries the CORS headers the native shell needs to read it.
app.add_middleware(PerCallerConcurrency)

# 工事 -- the release the workflow announced (plan 265,
# core/release_notice.py), on every /api answer, a 429 included. Exposed
# through CORS for the native shell, whose requests are cross-origin.
app.add_middleware(ReleaseNoticeHeader)

app.add_middleware(
    CORSMiddleware,
    allow_origins=CORS_ORIGINS,
    allow_methods=["*"],
    allow_headers=["*"],
    expose_headers=["X-Release-At"],
)

# The translation maps (/api/translations/*) are the whole kanji and
# vocab meaning tables, pulled on every cold load by
# frontend/src/lib/translationCache.js, and nothing in front of this
# process compresses them. On a phone that is the single largest
# transfer of a session. Small responses stay as they are.
app.add_middleware(GZipMiddleware, minimum_size=1024)

app.include_router(kana_router)
app.include_router(vocab_router)
app.include_router(kanji_router)
app.include_router(stats_router)
app.include_router(recap_router)
app.include_router(mailbox_router)
app.include_router(dictionary_router)
app.include_router(favorites_router)
app.include_router(agenda_router)
app.include_router(decks_router)
app.include_router(missions_router)
app.include_router(referral_router)
app.include_router(translations_router)
app.include_router(grammar_router)
app.include_router(glyph_router)
app.include_router(phrase_router)
app.include_router(reading_router)
app.include_router(dictation_router)
app.include_router(drill_router)
app.include_router(speaking_router)
app.include_router(games_router)
app.include_router(composition_router)
app.include_router(conversation_router)
app.include_router(ask_router)
app.include_router(practice_router)
app.include_router(profile_router)
app.include_router(banzuke_router)
app.include_router(frequency_router)
app.include_router(theme_vocab_router)
app.include_router(today_router)
app.include_router(basics_router)
app.include_router(translation_router)
app.include_router(exams_router)
app.include_router(video_router)
app.include_router(video_library_router)
app.include_router(ocr_router)
app.include_router(onboarding_router)
app.include_router(credits_router)
app.include_router(events_router)
app.include_router(tts_router)
app.include_router(station_router)
app.include_router(feedback_router)
app.include_router(transfer_router)
app.include_router(pvp_router)
app.include_router(release_router)


# ── 402 — the fare gate's three refusals (plan 069) ──
# Flat bodies, not HTTPException's {"detail": {...}}: the client reads
# `detail` as the code and the figures beside it. All three are dormant
# until CREDITS_ENFORCE=1 (core/credits.py).
@app.exception_handler(OutOfCredits)
async def _out_of_credits(request, exc: OutOfCredits):
    return JSONResponse(status_code=402, content={
        "detail": "out_of_credits", "balance": exc.balance, "nextCreditAt": exc.next_credit_at,
    })


@app.exception_handler(LimitReached)
async def _limit_reached(request, exc: LimitReached):
    return JSONResponse(status_code=402, content={
        "detail": "limit_reached", "what": exc.what, "limit": exc.limit,
    })
app.include_router(journey_router)
app.include_router(review_plan_router)
app.include_router(offline_router)
app.include_router(account_router)
app.include_router(card_extras_router)
app.include_router(set_aside_router)
app.include_router(events_router)

@app.get("/")
def root():
    return {"status": "ok"}


# What an app that has lost the server asks to know it is back (plan 374,
# frontend lib/reach.js): under /api, since the web's proxy carries nothing
# else, with no learner on it and nothing read.
@app.get("/api/health")
def health():
    return {"status": "ok"}
