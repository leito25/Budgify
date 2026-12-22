from sqlalchemy import Engine, func, select

from api.challenges import CORRECT_OPTIONS, Attempts, apply_answer, next_unfinished
from api.shared.tables import challenge_progress

WRONG = {"a": "d", "b": "d", "c": "d", "d": "a"}


def right(number: int) -> dict:
    return {"option": CORRECT_OPTIONS[number]}


def wrong(number: int) -> dict:
    return {"option": WRONG[CORRECT_OPTIONS[number]]}


def answer(client, headers, number: int, body: dict):
    return client.post(f"/api/challenges/{number}/answer", json=body, headers=headers)


def progress(client, headers) -> dict:
    return client.get("/api/challenges", headers=headers).json()


def test_progress_starts_at_zero(client, ana):
    body = progress(client, ana)
    assert body["finishedCount"] == 0
    assert body["nextChallenge"] == 1
    assert len(body["challenges"]) == 10
    assert not any(entry["finished"] for entry in body["challenges"])


def test_a_right_answer_finishes_and_explains(client, ana):
    body = answer(client, ana, 1, right(1)).json()
    assert body["result"] == "correct"
    assert body["challenge"]["finished"] is True
    assert body["challenge"]["revealed"] is False
    assert body["challenge"]["explanationKey"] == "quest.mastery.1.explanation"
    assert progress(client, ana)["finishedCount"] == 1


def test_a_first_wrong_answer_counts_and_gives_nothing_away(client, ana):
    response = answer(client, ana, 1, wrong(1))
    body = response.json()
    assert body["result"] == "wrong"
    assert body["challenge"]["wrongAttempts"] == 1
    assert body["challenge"]["finished"] is False
    assert body["challenge"]["correctOption"] is None
    assert body["challenge"]["explanationKey"] is None
    assert "correct" not in response.text.replace("correctOption", "")


def test_a_second_wrong_answer_reveals_and_finishes(client, ana):
    answer(client, ana, 1, wrong(1))
    body = answer(client, ana, 1, wrong(1)).json()
    assert body["result"] == "revealed"
    assert body["challenge"]["revealed"] is True
    assert body["challenge"]["correctOption"] == "b"
    assert progress(client, ana)["finishedCount"] == 1


def test_a_wrong_then_right_answer_loses_nothing(client, ana):
    answer(client, ana, 1, wrong(1))
    answer(client, ana, 1, right(1))
    assert progress(client, ana)["finishedCount"] == 1


def test_a_finished_challenge_cannot_change(client, ana):
    answer(client, ana, 1, right(1))
    body = answer(client, ana, 1, wrong(1)).json()
    assert body["result"] == "finished"
    assert body["challenge"]["wrongAttempts"] == 0
    assert body["challenge"]["revealed"] is False


def test_the_progress_read_hides_unfinished_answers(client, ana):
    answer(client, ana, 1, wrong(1))
    entries = progress(client, ana)["challenges"]
    assert all(entry["correctOption"] is None for entry in entries)


def test_challenges_go_in_order(client, ana):
    assert answer(client, ana, 2, right(2)).status_code == 409
    answer(client, ana, 1, right(1))
    assert answer(client, ana, 2, right(2)).status_code == 200


def test_four_finished_opens_only_the_fifth(client, engine: Engine, ana):
    for number in range(1, 5):
        answer(client, ana, number, right(number))
    rows = select(func.count()).select_from(challenge_progress)
    assert answer(client, ana, 6, right(6)).status_code == 409
    assert answer(client, ana, 7, right(7)).status_code == 409
    with engine.connect() as connection:
        assert connection.execute(rows).scalar_one() == 4
    assert answer(client, ana, 5, right(5)).status_code == 200


def test_numbers_outside_the_range_are_not_found(client, ana):
    assert answer(client, ana, 0, {"option": "a"}).status_code == 404
    assert answer(client, ana, 11, {"option": "a"}).status_code == 404


def test_a_bad_option_is_rejected(client, ana):
    assert answer(client, ana, 1, {"option": "e"}).status_code == 422
    assert answer(client, ana, 1, {}).status_code == 422


def test_signed_out_requests_are_refused(client):
    assert client.get("/api/challenges").status_code == 401
    response = client.post("/api/challenges/1/answer", json={"option": "a"})
    assert response.status_code == 401


def test_two_people_have_separate_progress(client, ana, sam):
    answer(client, ana, 1, right(1))
    assert progress(client, ana)["finishedCount"] == 1
    assert progress(client, sam)["finishedCount"] == 0


def test_the_person_comes_from_the_token(client, engine: Engine, ana):
    body = {**right(1), "personId": "test-person-sam", "person_id": "test-person-sam"}
    answer(client, ana, 1, body)
    with engine.connect() as connection:
        owners = connection.execute(select(challenge_progress.c.person_id)).scalars()
        assert set(owners) == {"test-person-ana"}


def test_progress_is_the_same_in_both_workspaces(client, ana):
    answer(client, ana, 1, right(1))
    # Progress belongs to the person, so the workspace read never changes it.
    client.get("/api/workspace", headers=ana)
    assert progress(client, ana)["finishedCount"] == 1


def test_repeating_a_wrong_answer_cannot_count_a_third_attempt(client, engine, ana):
    for _ in range(3):
        answer(client, ana, 1, wrong(1))
    with engine.connect() as connection:
        attempts = connection.execute(
            select(func.max(challenge_progress.c.wrong_attempts))
        ).scalar_one()
    assert attempts == 2


def test_all_ten_can_be_finished(client, ana):
    for number in range(1, 11):
        assert answer(client, ana, number, right(number)).status_code == 200
    body = progress(client, ana)
    assert body["finishedCount"] == 10
    assert body["nextChallenge"] is None


def test_rules_are_pure():
    assert next_unfinished({1, 2, 4}) == 3
    assert next_unfinished(set(range(1, 11))) is None
    state, result = apply_answer(3, Attempts(1), "a")
    assert (result, state.revealed) == ("revealed", True)
