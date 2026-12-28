"""What the device works out alone is held to the server's rules (plan 369)."""
import pytest

from scripts import build_check_vectors, schedule_vectors


@pytest.mark.parametrize("vectors", [schedule_vectors, build_check_vectors], ids=["schedule", "build_check"])
def test_the_vectors_are_what_the_server_answers(vectors):
    """The files the device's copies are tested against: its scheduler
    (frontend src/domain/schedule.js) and its check of a Construire
    (buildCheck.js). A rule changed here and not there would schedule a
    phone's cards, or judge its answers, by the old one. Rewrite the file
    with `python -m scripts.schedule_vectors` or `scripts.build_check_vectors`,
    then bring the copy to it."""
    assert vectors.FILE.read_text(encoding="utf-8") == vectors.text()
