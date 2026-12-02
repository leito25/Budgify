from datetime import date

from sqlalchemy import Engine, func, select

from api.migrations import migrate
from api.sample_data import (
    SAMPLE_PERSON_EMAIL,
    SAMPLE_PERSON_ID,
    SAMPLE_PROFILE,
    ensure_sample_data,
    ensure_sample_profile,
)
from api.shared.queries import get_profile, list_history
from api.shared.tables import income, loans, people, profile_history, profiles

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


def test_the_sample_person_gets_a_sample_profile_and_history(engine: Engine):
    migrate(engine)
    ensure_sample_data(engine, date(2026, 11, 23), NOW)
    with engine.connect() as connection:
        profile = get_profile(connection, SAMPLE_PERSON_ID)
        entries, total = list_history(connection, SAMPLE_PERSON_ID, 10, 0)
    assert profile is not None
    assert profile.name == SAMPLE_PROFILE["name"]
    assert total == 2
    assert entries[0].changed_at == profile.updated_at


def test_the_sample_profile_is_fictional_and_in_the_past():
    assert SAMPLE_PROFILE["email"].endswith(".ng")
    assert SAMPLE_PROFILE["phone"].startswith("+57 (000)")


def test_the_sample_history_ends_at_the_sample_settings(engine: Engine):
    migrate(engine)
    ensure_sample_data(engine, date(2026, 11, 23), NOW)
    with engine.connect() as connection:
        profile = get_profile(connection, SAMPLE_PERSON_ID)
        entries, _ = list_history(connection, SAMPLE_PERSON_ID, 10, 0)
    assert profile is not None
    assert profile.updated_at < NOW
    assert entries[-1].changes.count("Ana Torres") == 1


def test_a_changed_sample_profile_is_never_overwritten(engine: Engine):
    migrate(engine)
    ensure_sample_data(engine, date(2026, 11, 23), NOW)
    with engine.begin() as connection:
        connection.execute(
            profiles.update()
            .where(profiles.c.person_id == SAMPLE_PERSON_ID)
            .values(name="Changed")
        )
    assert ensure_sample_profile(engine, SAMPLE_PERSON_ID) is False
    ensure_sample_data(engine, date(2030, 1, 1), NOW)
    with engine.connect() as connection:
        kept = get_profile(connection, SAMPLE_PERSON_ID)
    assert kept is not None
    assert kept.name == "Changed"
    assert count(engine, profile_history) == 2
