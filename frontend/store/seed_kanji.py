"""Store screenshots, before the kanji step: 学 met for the first time, every other N5 kanji
already learned and not due, so the kanji run opens on 学's first tour. Local dev database only.
    python frontend/store/seed_kanji.py          # set it up
    python frontend/store/seed_kanji.py --again  # 学 new again after a capture (its tour forgotten)"""
import os, sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'backend')); os.chdir(sys.path[0])
from dotenv import load_dotenv; load_dotenv('.env')
from core.srs_instance import srs
from core.auth import prefixed
from core.db import db_conn
from study import card_index as ci

UID, MODE, TARGET = 'local-dev-user', 'kanji.flashcard.f2b', '学'
conn = db_conn(); cur = conn.cursor()
if '--again' not in sys.argv:
    cur.execute("SELECT card_id FROM card_modes WHERE card_id LIKE %s AND mode = %s", (UID + ':kanji_%', MODE))
    have = {r[0] for r in cur.fetchall()}
    for raw in ci.raw_ids('kanji', 'N5', MODE):
        p = prefixed([raw], UID)[0]
        if TARGET not in raw and p not in have:
            srs.review(p, MODE, 4)
    # the reviews just written are dated two days back, or they spend today's new cards and the
    # run never deals 学
    cur.execute("UPDATE review_log SET reviewed_at = reviewed_at - interval '2 days' WHERE card_id LIKE %s AND reviewed_at >= date_trunc('day', NOW())", (UID + ':%',))
cur.execute("DELETE FROM card_modes WHERE card_id LIKE %s", (f'{UID}:kanji_N5_{TARGET}%',))
cur.execute("DELETE FROM glyph_tours WHERE user_id = %s AND card_id LIKE %s", (UID, f'%{TARGET}%'))
cur.execute("UPDATE card_modes SET next_review = NOW() + interval '6 days' WHERE card_id LIKE %s", (UID + ':kanji_%',))
conn.commit(); conn.close(); srs.forget_history(UID)
print('kanji ready:', TARGET, 'new')
