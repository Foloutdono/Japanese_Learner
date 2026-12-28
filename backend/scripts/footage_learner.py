"""
The learner the landing page's footage is filmed on (plan 283).

    python -m scripts.footage_learner                   # report only, changes nothing
    python -m scripts.footage_learner --seed --yes      # board, study a month, keep it
    python -m scripts.footage_learner --restore --yes   # put it back as kept, moved on to now

FOOTAGE_DATABASE_URL names the database, and it must be a local one
(localhost or a socket) that holds nobody else: this script rewrites
every timestamp in it. --seed wants it empty (createdb), and lays
srs/data_structure.sql in it first. frontend/landing/footage/film.mjs
runs --restore before each clip; frontend/landing/README.md, "Footage",
has the rest.

WHY THIS EXISTS
---------------
A clip of the app is only as good as the account in it. A fresh one
shows an empty gate, no streak and a level of 1; a real learner's
cannot be filmed. So this one is made the way a learner is: boarded at
N5 with N4 as the goal (the beginner's path, kana included), then
DAYS days of study answered through the app's own routes, each day's
queue cleared as the gate serves it. Between two days every timestamp
in the database moves back one day, so the month ends yesterday and
today has its reviews due.

WHAT IT CHANGES AFTER THE MONTH
-------------------------------
- The answers of a day are spaced 7 seconds apart: the simulation
  answers in milliseconds, and the gate's "≈ 7 min" is read off those
  gaps (srs._review_pace).
- The XP is cut to XP_KEPT of itself. A month of days cleared without
  fail pays a level (60) that reads as a year's; the cut leaves the
  level of the same month studied more gently (27).
- Part of today is answered, down to TODAY_LEFT cards, so the gate
  shows a day under way and no catch-up offer.
- The fare card is filled, the interface is French, and the
  early-access rating and the transfer offer are marked as already
  asked, so no sheet opens over a clip.

Then the database is dumped (pg_dump) beside its time, in
datas/footage/ (gitignored). --restore puts the dump back and moves
every timestamp on by the time since, so each clip opens on the same
gate whatever the hour it is filmed at.

WHO ELSE IS THERE
-----------------
Two screens are only themselves with others on them: a duel needs a run
to beat, and the video library holds what other learners brought. So
--restore then writes them, over whatever a last one left (company()):

- a few rivals (ids RIVAL…, who no other script would make), the ranked
  sprints the learner played against them on the evenings before, and one
  run waiting for its opponent, all played through study/duels.py on a
  clock of its own. What they paid is taken back: the other clips' gate
  keeps its credits and its level;
- the library's videos (VIDEOS). They are samples, never a real video:
  an id YouTube cannot have given, lines written here, and a picture of
  ours the scene lays under it (frontend/landing/footage/scenes/
  bibliotheque.mjs), so nobody's video is shown on our page.
"""
import argparse
import json
import os
import random
import subprocess
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path
from urllib.parse import urlparse

USER = "footage-learner"
RIVAL = "footage-rival-"
DAYS = 30
TODAY_LEFT = 62
XP_KEPT = 0.27
SPACING_S = 7
LOCAL_HOSTS = {"", "localhost", "127.0.0.1", "::1"}
KEEP = Path(__file__).resolve().parent.parent / "datas" / "footage"
DUMP = KEEP / "learner.dump"
STAMP = KEEP / "learner.json"
SCHEMA = Path(__file__).resolve().parent.parent / "srs" / "data_structure.sql"

# Every timestamp column of every table, moved by an interval: what
# both the month's days and --restore move.
_SHIFT = """
DO $$ DECLARE r record; BEGIN
FOR r IN SELECT c.table_name, c.column_name FROM information_schema.columns c
  JOIN information_schema.tables t USING (table_schema, table_name)
  WHERE c.table_schema = 'public' AND t.table_type = 'BASE TABLE'
    AND c.data_type IN ({types}) LOOP
  EXECUTE format('UPDATE %I SET %I = %I + ''{by}''::interval WHERE %I IS NOT NULL',
                 r.table_name, r.column_name, r.column_name, r.column_name);
END LOOP; END $$;
"""
_STAMPS = "'timestamp with time zone', 'timestamp without time zone'"
_ALL = _STAMPS + ", 'date'"


def database_url() -> str:
    url = os.environ.get("FOOTAGE_DATABASE_URL", "")
    if not url:
        sys.exit("FOOTAGE_DATABASE_URL is unset: name a local database this script may rewrite.")
    host = urlparse(url).hostname
    if host is not None and host not in LOCAL_HOSTS:
        sys.exit(f"Refused: {host} is not local. This script rewrites every timestamp it finds.")
    return url


def connect(url: str):
    import psycopg2
    conn = psycopg2.connect(url)
    conn.autocommit = True
    return conn


def shift(conn, days: int = 0, seconds: int = 0, types: str = _STAMPS) -> None:
    def run(d, s):
        with conn.cursor() as cur:
            cur.execute(_SHIFT.format(types=types, by=f"{d} days {s} seconds"))
    try:
        run(days, seconds)
    except Exception:
        # A unique key on a date (day_clears) collides row by row when
        # every day moves one step: go round through a far offset.
        run(-10000, 0)
        run(10000 + days, seconds)


def others(conn) -> list[str]:
    with conn.cursor() as cur:
        cur.execute("SELECT to_regclass('public.user_profiles')")
        if cur.fetchone()[0] is None:
            return []
        cur.execute("SELECT user_id FROM user_profiles WHERE user_id <> %s AND NOT starts_with(user_id, %s)",
                    (USER, RIVAL))
        return [r[0] for r in cur.fetchall()]


def seed(url: str) -> None:
    conn = connect(url)
    with conn.cursor() as cur:
        cur.execute("SELECT to_regclass('public.user_profiles')")
        if cur.fetchone()[0] is None:
            # A fresh database: the whole schema first, as CLAUDE.md's
            # "Local Postgres" stands one up. Not every table is made by
            # its module on import (phrase_history is not), and the
            # analyser needs that one.
            cur.execute(SCHEMA.read_text())
    os.environ["DATABASE_URL"] = url
    os.environ["DEV_USER_ID"] = USER
    from fastapi.testclient import TestClient
    import main
    from core.srs_instance import srs
    import core.credits
    import core.user_level

    c = TestClient(main.app)
    rng = random.Random(7)
    if others(conn):
        sys.exit("Refused: the database holds other learners. Use one of its own.")

    def ok(r):
        if r.status_code >= 400:
            sys.exit(f"{r.request.method} {r.request.url} -> {r.status_code} {r.text[:300]}")
        return r.json()

    def forget():
        srs.forget_all_history()
        core.credits._cache.clear()
        core.user_level._cache.clear()

    def quality():
        x = rng.random()
        return 5 if x < 0.2 else 4 if x < 0.82 else 3 if x < 0.9 else 1

    def answer(card):
        return c.post("/api/today/review", json={"card_id": card["card_id"], "mode": card["mode"],
                                                 "quality": quality(), "prev_stage": card.get("stage")})

    ok(c.post("/api/onboarding/complete", json={
        "jlptLevel": "N5", "goalLevel": "N4", "goalTargetDate": "2027-07-04", "dailyNewTarget": 15,
        "dailyDeparture": "pm", "motive": "trip", "notifications": False, "tzOffsetMin": 0,
        "lines": ["vocab", "kanji", "grammar"], "cardName": "Hana",
    }))
    ok(c.post("/api/onboarding/ride/done", json={"skipped": True}))
    for gate in ("today", "learn", "practice", "dictionary", "profile"):
        c.post(f"/api/onboarding/guided/{gate}")
    shift(conn, days=-1, types=_ALL)
    forget()

    for day in range(DAYS, 0, -1):
        done, held = 0, []
        while done < 150:
            cards = ok(c.get("/api/today/cards", params={"count": 10, "exclude": ",".join(held)}))["cards"]
            if not cards:
                break
            for card in cards:
                if answer(card).status_code >= 400:
                    held.append(f"{card['card_id']}|{card['mode']}")
                else:
                    done += 1
        cleared = c.post("/api/today/clear").json().get("cleared")
        print(f"  day -{day}: {done} answers, cleared={cleared}")
        shift(conn, days=-1, types=_ALL)
        forget()

    with conn.cursor() as cur:
        cur.execute("UPDATE review_log SET xp_earned = round(xp_earned * %s)", (XP_KEPT,))
        cur.execute("UPDATE xp_ledger SET xp = round(xp * %s)", (XP_KEPT,))
        cur.execute(f"""
            WITH r AS (SELECT id, row_number() OVER (PARTITION BY date_trunc('day', reviewed_at) ORDER BY reviewed_at, id) n,
                              min(reviewed_at) OVER (PARTITION BY date_trunc('day', reviewed_at)) m
                       FROM review_log)
            UPDATE review_log l SET reviewed_at = r.m - interval '20 minutes' + r.n * interval '{SPACING_S} seconds'
                                                 + random() * interval '4 seconds'
            FROM r WHERE l.id = r.id""")
    forget()

    today = 0
    while ok(c.get("/api/today"))["total"] > TODAY_LEFT:
        cards = ok(c.get("/api/today/cards", params={"count": 5}))["cards"]
        if not cards:
            break
        answer(cards[0])
        today += 1
    with conn.cursor() as cur:
        cur.execute(f"""
            WITH r AS (SELECT id, row_number() OVER (ORDER BY reviewed_at DESC, id DESC) k FROM review_log
                       WHERE reviewed_at > NOW() - interval '1 hour')
            UPDATE review_log l SET reviewed_at = NOW() - interval '3 hours' - r.k * interval '{SPACING_S + 1} seconds'
            FROM r WHERE l.id = r.id""")
        cur.execute("SELECT COALESCE(SUM(delta), 0) FROM credit_ledger WHERE user_id = %s", (USER,))
        balance = cur.fetchone()[0]
        # A full card: below the day's fare the gate says how many cards
        # wait for credits, which is no thing to film.
        if balance < core.credits.CAP:
            cur.execute("INSERT INTO credit_ledger (user_id, delta, reason, ref) VALUES (%s, %s, 'adjust', 'footage')",
                        (USER, core.credits.CAP - balance))
        cur.execute("""UPDATE user_profiles SET ui_lang = 'fr', feedback_asked_at = NOW(),
                       store_asked_at = NOW(), transfer_offered_at = NOW() WHERE user_id = %s""", (USER,))
    forget()
    gate = ok(c.get("/api/today"))
    print(f"  today: {today} answered, {gate['total']} left {gate['by_source']}, "
          f"{gate['seconds_per_review']} s a card, streak {gate['day_clear']['preview']['streak']}")

    KEEP.mkdir(parents=True, exist_ok=True)
    subprocess.run(["pg_dump", "-Fc", "-f", str(DUMP), url], check=True)
    STAMP.write_text(json.dumps({"kept_at": datetime.now(timezone.utc).isoformat()}))
    print(f"Kept in {DUMP}.")


def told(conn) -> None:
    """What Today announces once (the duels, the missions), told already: a
    learner kept before a feature would open every clip under its sheet."""
    with conn.cursor() as cur:
        cur.execute("""SELECT column_name FROM information_schema.columns
                       WHERE table_name = 'user_profiles' AND column_name LIKE '%\\_news\\_at'""")
        for (column,) in cur.fetchall():
            cur.execute(f"UPDATE user_profiles SET {column} = COALESCE({column}, NOW())")


# The rivals and the Elo each starts from, and the evenings before: who
# was met, how many days ago, and how surely each of the two answered.
RIVALS = {"Ren": 1040, "Mika": 1010, "Leo": 960, "Nora": 1075, "Sora": 1120}
MET = [("Leo", 9, .86, .7), ("Mika", 8, .7, .84), ("Ren", 6, .9, .78), ("Nora", 5, .88, .8),
       ("Leo", 4, .92, .74), ("Sora", 2, .78, .9), ("Mika", 1, .94, .8)]
WAITING = ("Ren", .84)
# The paper it was run on, which the scene knows it by (duels.mjs).
WAITING_SEED = 200

# The library's videos, newest first: the picture it is shown under (by
# name, the scene's), its kind, and its lines, the first of which it is
# listed by.
VIDEOS = [
    ("mise", "vlog", ["新しいお店に行ってみました。", "小さいですが、とてもきれいです。", "パンとコーヒーを買いました。", "また来たいと思います。"]),
    ("fuji", "vlog", ["今日は湖から富士山を見ます。", "朝の空気は冷たいですね。", "写真をたくさん撮りました。"]),
    ("gohan", "lesson", ["今日の昼ごはんは鮭です。", "まず、ご飯を炊きます。", "次に、みそ汁を作ります。"]),
    ("school", "drama", ["ねえ、ここ、座ってもいい？", "もちろん。どうぞ。", "ありがとう。よろしくね。"]),
    ("station", "podcast", ["駅で友達を待っています。", "電車が少し遅れています。", "もうすぐ着くと思います。"]),
    ("ocha", "variety", ["冷たいお茶が飲みたいですね。", "どちらが好きですか。"]),
    ("rouka", "drama", ["授業が終わったら、映画に行かない？", "いいね。何時に会う？"]),
    ("torii", "news", ["昨日、古い神社でお祭りがありました。", "町の人がたくさん集まりました。"]),
    ("taihen", "podcast", ["宿題が多くて、大変です。", "でも、毎日少しずつ勉強しています。"]),
    ("kawa", "music", ["川のそばを歩いて、", "君の歌を思い出す。"]),
    ("souji", "lesson", ["日曜日は部屋を掃除します。", "窓も開けましょう。"]),
    ("haru", "vlog", ["駅の桜がきれいに咲きました。", "来週は友達と見に来ます。"]),
]


def company(conn, url: str) -> None:
    """Who else is there, written over what the last restore left: see
    WHO ELSE IS THERE, above."""
    os.environ["DATABASE_URL"] = url
    from study import duel_elo, duel_paper, duels
    from study.analysis import LOCAL_REV, analyze_local
    from study.line_cut import CUT_REV

    now = datetime.now(timezone.utc)
    rng = random.Random(7)
    clock = {"now": now}
    duels._now = lambda: clock["now"]
    with conn.cursor() as cur:
        for table in ("pvp_duels", "pvp_ratings", "pvp_friends", "video_library", "video_sessions"):
            cur.execute(f"DELETE FROM {table}")
        cur.execute("DELETE FROM credit_ledger WHERE starts_with(user_id, %s)", (RIVAL,))
        cur.execute("DELETE FROM xp_ledger WHERE starts_with(user_id, %s)", (RIVAL,))
        cur.execute("DELETE FROM user_profiles WHERE starts_with(user_id, %s)", (RIVAL,))
        for name, elo in RIVALS.items():
            uid = RIVAL + name.lower()
            cur.execute("INSERT INTO user_profiles (user_id, username, jlpt_level, goal_level, onboarded_at, credits_accrued_at) "
                        "VALUES (%s, %s, 'N5', 'N4', %s, %s)", (uid, name, now, now))
            cur.execute("INSERT INTO credit_ledger (user_id, delta, reason, ref) VALUES (%s, 100, 'adjust', 'footage')", (uid,))
            cur.execute("INSERT INTO pvp_ratings (user_id, rating, games, wins, losses, peak, placed_level, placed_at) "
                        "VALUES (%s, %s, 18, 10, 8, %s, 'N5', %s)", (uid, elo, elo + 24, now))
        duel_elo.start(cur, USER, "N5")
        cur.execute("SELECT COALESCE(MAX(id), 0) FROM credit_ledger")
        fares = cur.fetchone()[0]

    def sprint(who: str, duel_id: int, sure: float) -> None:
        run = duels.run(duels.start, who, duel_id)
        with conn.cursor() as cur:
            items = duels._paper(cur, duel_id)["items"]
        for n, item in enumerate(items):
            with conn.cursor() as cur:
                cur.execute("SELECT served_at, finished_at FROM pvp_entries WHERE duel_id = %s AND user_id = %s", (duel_id, who))
                served, finished = cur.fetchone()
            if finished:
                break
            clock["now"] = served + timedelta(milliseconds=rng.randint(1700, 4600))
            wrong = rng.choice([i for i in range(len(item["choices"])) if i != item["answer"]])
            if duels.run(duels.answer, who, duel_id, n, item["answer"] if rng.random() < sure else wrong).get("over"):
                break
        clock["now"] = max(clock["now"], datetime.fromisoformat(run["endsAt"])) + timedelta(seconds=5)

    def deal(who: str, seed: int) -> int:
        with conn.cursor() as cur:
            mix = duel_paper.mix_of(duels._elo_of(cur, who))
            paper = duel_paper.build_paper(seed, mix=mix)
            at = clock["now"]
            duel_id = duels._insert_duel(cur, "ranked", "async", paper["level"], seed, paper, at, at + duels.WAIT)
            duels._seat(cur, duel_id, who, "challenger", at)
        return duel_id

    for k, (name, days, mine, theirs) in enumerate(MET):
        clock["now"] = now - timedelta(days=days, hours=3)
        who = RIVAL + name.lower()
        duel_id = deal(who, 100 + k)
        sprint(who, duel_id, theirs)
        with conn.cursor() as cur:
            duels._seat(cur, duel_id, USER, "opponent", clock["now"])
        sprint(USER, duel_id, mine)
    clock["now"] = now - timedelta(hours=2)
    who = RIVAL + WAITING[0].lower()
    sprint(who, deal(who, WAITING_SEED), WAITING[1])

    with conn.cursor() as cur:
        cur.execute("DELETE FROM credit_ledger WHERE user_id = %s AND id > %s", (USER, fares))
        cur.execute("DELETE FROM xp_ledger WHERE user_id = %s AND source = 'duel'", (USER,))
        for k, (picture, kind, lines) in enumerate(VIDEOS):
            sentences = [{**analyze_local(line), "cue_start": 4.0 * i + 1, "cue_end": 4.0 * i + 4.6,
                          "local_rev": LOCAL_REV, "cut_rev": CUT_REV} for i, line in enumerate(lines)]
            cur.execute("INSERT INTO video_library (video_id, category, sentences, line_count, first_line, created_at) "
                        "VALUES (%s, %s, %s, %s, %s, %s)",
                        (picture.rjust(11, "_"), kind, json.dumps(sentences, ensure_ascii=False), len(lines), lines[0],
                         now - timedelta(hours=7 * k + 1)))
        print(f"Rivals: {len(RIVALS)}, sprints: {len(MET)}, one waiting; library: {len(VIDEOS)} videos.")


def restore(url: str) -> None:
    if not DUMP.exists():
        sys.exit(f"Nothing kept yet: run --seed --yes first ({DUMP}).")
    kept_at = datetime.fromisoformat(json.loads(STAMP.read_text())["kept_at"])
    conn = connect(url)
    if others(conn):
        sys.exit("Refused: the database holds other learners. Use one of its own.")
    conn.close()
    subprocess.run(["pg_restore", "--clean", "--if-exists", "--no-owner", "-d", url, str(DUMP)], check=True)
    now = datetime.now(timezone.utc)
    since = now - kept_at
    conn = connect(url)
    shift(conn, seconds=int(since.total_seconds()))
    # A date column is a calendar day (UTC, as the server keeps them):
    # it moves by the days the calendar turned, not by the hours.
    days = (now.date() - kept_at.date()).days
    if days:
        shift(conn, days=days, types="'date'")
    told(conn)
    company(conn, url)
    print(f"Restored, moved on by {since}.")


def main() -> None:
    p = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    p.add_argument("--seed", action="store_true", help="board the learner, play the month, keep it")
    p.add_argument("--restore", action="store_true", help="put the kept learner back, moved on to now")
    p.add_argument("--yes", action="store_true", help="do it (without it, report only)")
    a = p.parse_args()
    url = database_url()
    host = urlparse(url).hostname or "a local socket"
    kept = json.loads(STAMP.read_text())["kept_at"] if STAMP.exists() else None
    if not a.yes or not (a.seed or a.restore):
        print(f"Database: {urlparse(url).path.lstrip('/')} on {host}. Learner: {USER}.")
        print(f"Kept: {kept or 'nothing yet'} ({DUMP}).")
        print("--seed --yes boards and plays the month; --restore --yes puts the kept one back.")
        return
    seed(url) if a.seed else restore(url)


if __name__ == "__main__":
    main()
