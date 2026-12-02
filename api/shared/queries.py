from typing import Any

from sqlalchemy import Connection, Row, select
from sqlalchemy.dialects.postgresql import insert as postgres_insert
from sqlalchemy.dialects.sqlite import insert as sqlite_insert

from api.shared.schemas import People, PersonRef
from api.shared.tables import challenge_progress, income, loans, payments, people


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
