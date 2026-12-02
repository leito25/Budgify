from datetime import date

from sqlalchemy import Engine, func, select

from api.migrations import migrate
from api.sample_data import (
    SAMPLE_PERSON_EMAIL,
    empty_sample_data,
    ensure_sample_data,
    seed_sample_progress,
)
from api.shared.tables import challenge_progress, income, loans, people
from scripts.empty import main as empty_main

NOW = "2026-11-23T12:00:00+00:00"


def count(engine: Engine, table) -> int:
    with engine.connect() as connection:
        return connection.execute(select(func.count()).select_from(table)).scalar_one()


def test_sample_data_is_written_once(engine: Engine):
    migrate(engine)
    assert ensure_sample_data(engine, date(2026, 11, 23), NOW) is True
    assert ensure_sample_data(engine, date(2030, 1, 1), NOW) is False
    assert count(engine, loans) == 3
    assert count(engine, income) == 2


def test_sample_dates_are_relative_to_the_given_date(engine: Engine):
    migrate(engine)
    ensure_sample_data(engine, date(2026, 11, 23), NOW)
    with engine.connect() as connection:
        due = connection.execute(
            select(loans.c.name, loans.c.first_due_date).order_by(
                loans.c.first_due_date
            )
        ).all()
    assert due == [
        ("Coffee equipment", "2026-11-28"),
        ("Bakery oven", "2026-12-08"),
        ("Delivery equipment", "2026-12-18"),
    ]


def test_the_sample_person_has_a_made_up_ng_email(engine: Engine):
    migrate(engine)
    ensure_sample_data(engine, date(2026, 11, 23), NOW)
    assert SAMPLE_PERSON_EMAIL.endswith(".ng")
    with engine.connect() as connection:
        emails = connection.execute(select(people.c.email)).scalars().all()
    assert emails == [SAMPLE_PERSON_EMAIL]


def test_starting_the_app_writes_the_sample_data(client, ana):
    loans_ = client.get("/api/workspace", headers=ana).json()["loans"]
    assert {loan["addedBy"]["email"] for loan in loans_} == {SAMPLE_PERSON_EMAIL}


def test_sample_records_are_stamped_with_the_given_time(engine: Engine):
    migrate(engine)
    ensure_sample_data(engine, date(2026, 11, 23), NOW)
    with engine.connect() as connection:
        stamps = connection.execute(select(loans.c.added_at, loans.c.changed_at)).all()
    assert set(stamps) == {(NOW, NOW)}


def person(engine: Engine, person_id: str, email: str) -> None:
    with engine.begin() as connection:
        connection.execute(
            people.insert().values(id=person_id, email=email, name=None, updated_at=NOW)
        )


def real_progress(engine: Engine, person_id: str) -> None:
    with engine.begin() as connection:
        connection.execute(
            challenge_progress.insert().values(
                person_id=person_id,
                challenge_number=1,
                wrong_attempts=1,
                finished=True,
                revealed=False,
                is_sample=False,
            )
        )


def progress_of(engine: Engine, person_id: str) -> list[tuple[int, bool]]:
    query = select(
        challenge_progress.c.challenge_number, challenge_progress.c.is_sample
    ).where(challenge_progress.c.person_id == person_id)
    with engine.connect() as connection:
        return [(row[0], row[1]) for row in connection.execute(query)]


def test_seed_adds_sample_progress_and_skips_unknown_emails(engine: Engine):
    migrate(engine)
    person(engine, "p1", "demo@sample.ng")
    result = seed_sample_progress(engine, ["demo@sample.ng", "no@one.ng"], NOW)
    assert result == (["demo@sample.ng"], ["no@one.ng"])
    assert progress_of(engine, "p1") == [(1, True), (2, True), (3, True)]


def test_seed_leaves_a_person_with_progress_alone(engine: Engine):
    migrate(engine)
    person(engine, "p1", "demo@sample.ng")
    real_progress(engine, "p1")
    _, skipped = seed_sample_progress(engine, ["demo@sample.ng"], NOW)
    assert skipped == ["demo@sample.ng"]
    assert progress_of(engine, "p1") == [(1, False)]


def test_empty_removes_sample_data_and_keeps_real_progress(engine: Engine):
    migrate(engine)
    ensure_sample_data(engine, date(2026, 11, 23), NOW)
    person(engine, "p1", "demo@sample.ng")
    person(engine, "p2", "real@sample.ng")
    seed_sample_progress(engine, ["demo@sample.ng"], NOW)
    real_progress(engine, "p2")
    removed = empty_sample_data(engine)
    assert removed["challenge_progress"] == 3
    assert (count(engine, loans), count(engine, income)) == (0, 0)
    assert progress_of(engine, "p1") == []
    assert progress_of(engine, "p2") == [(1, False)]


def test_empty_refuses_without_its_flag(capsys):
    assert empty_main([]) == 1
    assert "--yes" in capsys.readouterr().out
