from typing import Any

from sqlalchemy import Connection, Row, func, select

from api.shared.schemas import People, PersonRef
from api.shared.tables import business_settings, income, loans, payments, people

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
