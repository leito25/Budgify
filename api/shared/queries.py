import json
from typing import Any

from sqlalchemy import Connection, Engine, Row, func, select
from sqlalchemy.dialects.postgresql import insert as postgres_insert
from sqlalchemy.dialects.sqlite import insert as sqlite_insert
from sqlalchemy.exc import IntegrityError

from api.shared.db import transaction
from api.shared.schemas import PROFILE_FIELDS, People, PersonRef, ProfileIn
from api.shared.tables import (
    business_settings,
    challenge_progress,
    income,
    loans,
    payments,
    people,
    preferences,
    profile_history,
    profiles,
)

SAMPLE_PERSON_ID = "sample-person"


def load_people(connection: Connection) -> People:
    rows = connection.execute(select(people)).all()
    return {
        row.id: PersonRef(id=row.id, name=row.name, email=row.email) for row in rows
    }


def find_loan(connection: Connection, loan_id: str) -> Row[Any] | None:
    return connection.execute(select(loans).where(loans.c.id == loan_id)).first()


def find_income(connection: Connection, income_id: str) -> Row[Any] | None:
    return connection.execute(select(income).where(income.c.id == income_id)).first()


def find_payment(
    connection: Connection, loan_id: str, installment_index: int
) -> Row[Any] | None:
    return connection.execute(
        select(payments).where(
            payments.c.loan_id == loan_id,
            payments.c.installment_index == installment_index,
        )
    ).first()


def load_business_settings(connection: Connection, lock: bool = False) -> Row[Any]:
    query = select(business_settings).where(business_settings.c.id == 1)
    return connection.execute(query.with_for_update() if lock else query).one()


def load_attached_people(connection: Connection) -> list[PersonRef]:
    """Everyone who has used the API, except the made-up sample person."""
    label = func.lower(func.coalesce(people.c.name, people.c.email))
    rows = connection.execute(
        select(people)
        .where(people.c.id != SAMPLE_PERSON_ID)
        .order_by(label, people.c.email)
    ).all()
    return [PersonRef(id=r.id, name=r.name, email=r.email) for r in rows]


# Every profile query below takes the person id and has no form without it.
def get_profile(connection: Connection, person_id: str) -> Row[Any] | None:
    return connection.execute(
        select(profiles).where(profiles.c.person_id == person_id)
    ).first()


def _changes(stored: Row[Any] | None, values: dict[str, str]) -> dict[str, Any]:
    changes: dict[str, Any] = {}
    for field in PROFILE_FIELDS:
        before = getattr(stored, field) if stored else ""
        if before != values[field]:
            changes[field] = {"from": before, "to": values[field]}
    return changes


def _write_profile(
    connection: Connection,
    person_id: str,
    stored: Row[Any] | None,
    values: dict[str, str],
    now: str,
) -> None:
    if stored is None:
        connection.execute(
            profiles.insert().values(person_id=person_id, updated_at=now, **values)
        )
    else:
        connection.execute(
            profiles.update()
            .where(profiles.c.person_id == person_id)
            .values(updated_at=now, **values)
        )


def _save_profile_once(
    connection: Connection, person_id: str, values: dict[str, str], now: str
) -> Row[Any]:
    # The row is locked on Postgres, so a second save waits and then diffs against this one.
    stored = connection.execute(
        select(profiles).where(profiles.c.person_id == person_id).with_for_update()
    ).first()
    changes = _changes(stored, values)
    if changes:
        _write_profile(connection, person_id, stored, values, now)
        connection.execute(
            profile_history.insert().values(
                person_id=person_id, changed_at=now, changes=json.dumps(changes)
            )
        )
    row = get_profile(connection, person_id)
    assert row is not None
    return row


def save_profile(
    engine: Engine, person_id: str, profile: ProfileIn, now: str
) -> Row[Any]:
    """Save the settings and, when something changed, one history entry with them."""
    values = {field: getattr(profile, field) for field in PROFILE_FIELDS}
    try:
        with transaction(engine) as connection:
            return _save_profile_once(connection, person_id, values, now)
    except IntegrityError:
        # A first save by the same person landed between the read and the insert.
        with transaction(engine) as connection:
            return _save_profile_once(connection, person_id, values, now)


def list_history(
    connection: Connection, person_id: str, limit: int, offset: int
) -> tuple[list[Row[Any]], int]:
    mine = profile_history.c.person_id == person_id
    total = connection.execute(
        select(func.count()).select_from(profile_history).where(mine)
    ).scalar_one()
    rows = connection.execute(
        select(profile_history)
        .where(mine)
        .order_by(profile_history.c.changed_at.desc(), profile_history.c.id.desc())
        .limit(limit)
        .offset(offset)
    ).all()
    return list(rows), total


class IncompletePreferencesError(Exception):
    """A first save has to make all three choices."""


# Like the profile queries, these have no form without the person id.
def get_preferences(connection: Connection, person_id: str) -> Row[Any] | None:
    return connection.execute(
        select(preferences).where(preferences.c.person_id == person_id)
    ).first()


def _save_preferences_once(
    connection: Connection, person_id: str, choices: dict[str, str], now: str
) -> Row[Any]:
    if get_preferences(connection, person_id) is not None:
        connection.execute(
            preferences.update()
            .where(preferences.c.person_id == person_id)
            .values(updated_at=now, **choices)
        )
    elif {"workspace", "currency", "language"} <= choices.keys():
        connection.execute(
            preferences.insert().values(person_id=person_id, updated_at=now, **choices)
        )
    else:
        raise IncompletePreferencesError
    row = get_preferences(connection, person_id)
    assert row is not None
    return row


def save_preferences(
    engine: Engine, person_id: str, choices: dict[str, str], now: str
) -> Row[Any]:
    try:
        with transaction(engine) as connection:
            return _save_preferences_once(connection, person_id, choices, now)
    except IntegrityError:
        # Another first save landed between the read and the insert.
        with transaction(engine) as connection:
            return _save_preferences_once(connection, person_id, choices, now)


def load_challenge_rows(connection: Connection, person_id: str) -> list[Row[Any]]:
    return list(
        connection.execute(
            select(challenge_progress)
            .where(challenge_progress.c.person_id == person_id)
            .order_by(challenge_progress.c.challenge_number)
        ).all()
    )


def lock_challenge_row(connection: Connection, person_id: str, number: int) -> Row[Any]:
    """Create the row if missing, then lock it so two answers can't both count."""
    insert = {"sqlite": sqlite_insert, "postgresql": postgres_insert}[
        connection.dialect.name
    ]
    connection.execute(
        insert(challenge_progress)
        .values(
            person_id=person_id,
            challenge_number=number,
            wrong_attempts=0,
            finished=False,
            revealed=False,
            is_sample=False,
        )
        .on_conflict_do_nothing()
    )
    row = connection.execute(
        select(challenge_progress)
        .where(
            challenge_progress.c.person_id == person_id,
            challenge_progress.c.challenge_number == number,
        )
        .with_for_update()
    ).one()
    return row


def save_challenge_row(
    connection: Connection,
    person_id: str,
    number: int,
    values: dict[str, Any],
) -> None:
    connection.execute(
        challenge_progress.update()
        .where(
            challenge_progress.c.person_id == person_id,
            challenge_progress.c.challenge_number == number,
        )
        .values(**values)
    )
