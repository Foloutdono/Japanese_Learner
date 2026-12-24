"""衣替え -- the style a learner chose (plan 360) is the account's, as their
language is: GET /api/profile hands it back, PATCH /api/profile/learning
writes it, and nothing else does (frontend/src/stores/skin.js). The styles
are the client's, name for name."""
import re
from pathlib import Path

import pytest

from core import events
from core.auth import DEV_USER_ID
from core.db import db_conn
from routes import profile

SRC = Path(__file__).resolve().parents[2] / "frontend" / "src"


def _set(value):
    conn = db_conn()
    try:
        with conn.cursor() as cur:
            cur.execute("UPDATE user_profiles SET ui_skin = %s WHERE user_id = %s", (value, DEV_USER_ID))
        conn.commit()
    finally:
        conn.close()


@pytest.fixture(autouse=True)
def _clean(client):
    client.get("/api/profile")   # seeds the row
    _set(None)
    yield
    _set(None)


def test_a_learner_who_never_chose_has_no_style(client):
    assert client.get("/api/profile").json()["uiSkin"] is None


def test_the_choice_is_kept_on_the_account(client):
    for skin in ("dream", "station", "dream"):
        r = client.patch("/api/profile/learning", json={"uiSkin": skin})
        assert r.status_code == 200 and r.json()["uiSkin"] == skin
        assert client.get("/api/profile").json()["uiSkin"] == skin


def test_another_setting_never_moves_it_nor_it_another(client):
    client.patch("/api/profile/learning", json={"uiLang": "en"})
    client.patch("/api/profile/learning", json={"uiSkin": "dream"})
    client.patch("/api/profile/learning", json={"readingPace": "slow"})
    said = client.get("/api/profile").json()
    assert (said["uiSkin"], said["uiLang"]) == ("dream", "en")
    client.patch("/api/profile/learning", json={"uiLang": "fr"})


@pytest.mark.parametrize("value", ["", "Dream", "psp", "dark"])
def test_a_style_the_app_does_not_have_is_refused(client, value):
    client.patch("/api/profile/learning", json={"uiSkin": "dream"})
    assert client.patch("/api/profile/learning", json={"uiSkin": value}).status_code == 422
    assert client.get("/api/profile").json()["uiSkin"] == "dream"


def test_a_style_retired_later_reads_as_never_chosen(client):
    _set("a-style-of-another-year")
    assert client.get("/api/profile").json()["uiSkin"] is None


def test_the_client_the_server_and_the_trail_name_the_same_styles():
    said = re.search(r"export const SKINS = \[([^\]]+)\]", (SRC / "domain" / "skin.js").read_text(encoding="utf-8"))
    client = set(re.findall(r"'([a-z]+)'", said.group(1)))
    assert client == set(profile.UI_SKINS)
    assert client == events.VALUES["session_start"]["skin"] == events.VALUES["boarding_done"]["skin"]
    assert client <= events.VALUES["setting_change"]["value"]
