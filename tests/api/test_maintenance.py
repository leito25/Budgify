from datetime import date

import pytest
from sqlalchemy import Engine, select

from api.maintenance import ProfileExistsError, UnknownAccountError, empty, seed
from api.migrations import migrate
from api.sample_data import SAMPLE_PERSON_ID, SAMPLE_PROFILE, ensure_sample_data
from api.shared import personal_queries
from api.shared.tables import (
    income,
    loans,
    metadata,
    payments,
    people,
    preferences,
    profile_history,
    profiles,
)
from tests.api.test_sample_data import count

TODAY = date(2026, 11, 23)
NOW = "2026-11-23T12:00:00+00:00"


@pytest.fixture
def seeded(engine: Engine) -> Engine:
    migrate(engine)
    ensure_sample_data(engine, TODAY, NOW)
    return engine


def sample_name(engine: Engine, person_id: str = SAMPLE_PERSON_ID) -> str | None:
    with engine.connect() as connection:
        return connection.execute(
            select(profiles.c.name).where(profiles.c.person_id == person_id)
        ).scalar_one_or_none()


def test_seed_restores_changed_settings_and_history(seeded: Engine):
    with seeded.begin() as connection:
        connection.execute(profiles.update().values(name="Changed"))
        connection.execute(profile_history.delete())
    seed(seeded, TODAY, NOW)
    assert sample_name(seeded) == SAMPLE_PROFILE["name"]
    assert count(seeded, profile_history) == 2


def test_seed_restores_the_business_records_after_empty(seeded: Engine):
    empty(seeded)
    seed(seeded, TODAY, NOW)
    assert (count(seeded, loans), count(seeded, income)) == (3, 2)


def test_seed_does_not_duplicate_records_that_exist(seeded: Engine):
    seed(seeded, TODAY, NOW)
    assert (count(seeded, loans), count(seeded, income)) == (3, 2)


def test_seed_works_on_an_empty_database(engine: Engine):
    seed(engine, TODAY, NOW)
    assert sample_name(engine) == SAMPLE_PROFILE["name"]
    assert count(engine, loans) == 3


def test_empty_removes_loans_payments_and_income_and_keeps_settings(seeded: Engine):
    with seeded.begin() as connection:
        connection.execute(
            payments.insert().values(
                loan_id="business-cafe",
                installment_index=0,
                paid_date="2026-11-23",
                scheduled_amount_minor=1,
                penalty_minor=0,
                total_paid_minor=1,
                added_by=SAMPLE_PERSON_ID,
                added_at=NOW,
                changed_by=SAMPLE_PERSON_ID,
                changed_at=NOW,
                settled_by=SAMPLE_PERSON_ID,
                settled_at=NOW,
            )
        )
    empty(seeded)
    assert [count(seeded, table) for table in (loans, payments, income)] == [0, 0, 0]
    assert count(seeded, profiles) == 1
    assert count(seeded, profile_history) == 2
    assert count(seeded, people) == 1


def test_both_are_safe_to_run_twice(seeded: Engine):
    empty(seeded)
    empty(seeded)
    seed(seeded, TODAY, NOW)
    seed(seeded, TODAY, NOW)
    assert (count(seeded, loans), count(seeded, profiles)) == (3, 1)
    assert count(seeded, profile_history) == 2


def test_seed_with_an_email_gives_that_account_the_sample_settings(seeded: Engine):
    with seeded.begin() as connection:
        connection.execute(
            people.insert().values(
                id="real-person",
                email="real@budgify.ng",
                name=None,
                updated_at=NOW,
            )
        )
    seed(seeded, TODAY, NOW, email="real@budgify.ng")
    assert sample_name(seeded, "real-person") == SAMPLE_PROFILE["name"]


def test_seed_with_an_unknown_email_changes_nothing(seeded: Engine):
    with pytest.raises(UnknownAccountError):
        seed(seeded, TODAY, NOW, email="nobody@budgify.ng")


def test_seed_with_an_email_will_not_replace_existing_settings(seeded: Engine):
    with seeded.begin() as connection:
        connection.execute(
            people.insert().values(
                id="real-person", email="real@budgify.ng", name=None, updated_at=NOW
            )
        )
    seed(seeded, TODAY, NOW, email="real@budgify.ng")
    with seeded.begin() as connection:
        connection.execute(
            profiles.update()
            .where(profiles.c.person_id == "real-person")
            .values(name="Mine")
        )
    with pytest.raises(ProfileExistsError):
        seed(seeded, TODAY, NOW, email="real@budgify.ng")
    assert sample_name(seeded, "real-person") == "Mine"
    seed(seeded, TODAY, NOW, email="real@budgify.ng", force=True)
    assert sample_name(seeded, "real-person") == SAMPLE_PROFILE["name"]


@pytest.mark.parametrize("command", ["seed", "empty"])
def test_neither_touches_preferences(seeded: Engine, command: str):
    row = {
        "person_id": SAMPLE_PERSON_ID,
        "workspace": "business",
        "currency": "USD",
        "language": "es",
        "updated_at": NOW,
    }
    with seeded.begin() as connection:
        connection.execute(preferences.insert().values(**row))
    if command == "seed":
        seed(seeded, TODAY, NOW)
    else:
        empty(seeded)
    with seeded.connect() as connection:
        assert connection.execute(select(preferences)).one()._asdict() == row


def personal_rows(engine: Engine) -> list:
    with engine.connect() as connection:
        return [
            connection.execute(select(table)).all()
            for table in metadata.sorted_tables
            if table.name.startswith("personal_")
        ]


@pytest.mark.parametrize("command", ["seed", "empty"])
def test_neither_touches_personal_records(seeded: Engine, command: str):
    with seeded.begin() as connection:
        personal_queries.create_workspace(connection, SAMPLE_PERSON_ID, "COP")
        personal_queries.insert_income(
            connection,
            SAMPLE_PERSON_ID,
            [
                {
                    "id": "mine",
                    "source": "Mine",
                    "description": "",
                    "amount_minor": 1,
                    "date_received": "2026-11-23",
                    "frequency": "one_time",
                }
            ],
        )
    before = personal_rows(seeded)
    if command == "seed":
        seed(seeded, TODAY, NOW)
    else:
        empty(seeded)
    assert personal_rows(seeded) == before
