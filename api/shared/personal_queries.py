"""Every query on Personal records. Each takes the owner's id, with no other form."""

from collections.abc import Sequence
from typing import Any

from sqlalchemy import Connection, Row, Table, func, select
from sqlalchemy.dialects.postgresql import insert as postgres_insert
from sqlalchemy.dialects.sqlite import insert as sqlite_insert

from api.shared.tables import (
    personal_copies,
    personal_income,
    personal_loans,
    personal_payments,
    personal_workspaces,
)

Values = dict[str, Any]


def _insert_if_new(connection: Connection, table: Table, values: Values) -> bool:
    insert = {"sqlite": sqlite_insert, "postgresql": postgres_insert}[
        connection.dialect.name
    ]
    result = connection.execute(insert(table).values(**values).on_conflict_do_nothing())
    return result.rowcount == 1


def create_workspace(connection: Connection, person_id: str, currency: str) -> bool:
    """False if the person already has one."""
    values = {"person_id": person_id, "base_currency": currency}
    return _insert_if_new(connection, personal_workspaces, values)


def record_copy(connection: Connection, person_id: str, copy_id: str) -> bool:
    """False if this copy was taken before."""
    values = {"person_id": person_id, "copy_id": copy_id}
    return _insert_if_new(connection, personal_copies, values)


def find_currency(connection: Connection, person_id: str) -> str | None:
    return connection.execute(
        select(personal_workspaces.c.base_currency).where(
            personal_workspaces.c.person_id == person_id
        )
    ).scalar_one_or_none()


def _owned(table: Table, person_id: str):
    return select(table).where(table.c.person_id == person_id)


def list_loans(connection: Connection, person_id: str) -> Sequence[Row[Any]]:
    query = _owned(personal_loans, person_id)
    order = (personal_loans.c.position, personal_loans.c.id)
    return connection.execute(query.order_by(*order)).all()


def list_income(connection: Connection, person_id: str) -> Sequence[Row[Any]]:
    query = _owned(personal_income, person_id)
    order = (personal_income.c.position, personal_income.c.id)
    return connection.execute(query.order_by(*order)).all()


def list_payments(connection: Connection, person_id: str) -> Sequence[Row[Any]]:
    query = _owned(personal_payments, person_id)
    order = (personal_payments.c.loan_id, personal_payments.c.installment_index)
    return connection.execute(query.order_by(*order)).all()


def find_loan(
    connection: Connection, person_id: str, loan_id: str, lock: bool = False
) -> Row[Any] | None:
    """With `lock`, a change of terms and a settlement wait for each other."""
    query = _owned(personal_loans, person_id).where(personal_loans.c.id == loan_id)
    return connection.execute(query.with_for_update() if lock else query).first()


def find_income(
    connection: Connection, person_id: str, income_id: str
) -> Row[Any] | None:
    query = _owned(personal_income, person_id)
    return connection.execute(query.where(personal_income.c.id == income_id)).first()


def find_payment(
    connection: Connection, person_id: str, loan_id: str, installment_index: int
) -> Row[Any] | None:
    query = _owned(personal_payments, person_id).where(
        personal_payments.c.loan_id == loan_id,
        personal_payments.c.installment_index == installment_index,
    )
    return connection.execute(query).first()


def has_payments(connection: Connection, person_id: str, loan_id: str) -> bool:
    query = _owned(personal_payments, person_id)
    found = connection.execute(query.where(personal_payments.c.loan_id == loan_id))
    return found.first() is not None


def _append(
    connection: Connection, table: Table, person_id: str, rows: list[Values]
) -> None:
    """Add the rows after the person's existing ones, in the order given."""
    if not rows:
        return
    last = connection.execute(
        select(func.coalesce(func.max(table.c.position), 0)).where(
            table.c.person_id == person_id
        )
    ).scalar_one()
    connection.execute(
        table.insert(),
        [
            {**row, "person_id": person_id, "position": last + number}
            for number, row in enumerate(rows, start=1)
        ],
    )


def insert_loans(connection: Connection, person_id: str, rows: list[Values]) -> None:
    _append(connection, personal_loans, person_id, rows)


def insert_income(connection: Connection, person_id: str, rows: list[Values]) -> None:
    _append(connection, personal_income, person_id, rows)


def insert_payments(connection: Connection, person_id: str, rows: list[Values]) -> None:
    if rows:
        owned = [{**row, "person_id": person_id} for row in rows]
        connection.execute(personal_payments.insert(), owned)


def update_loan(
    connection: Connection, person_id: str, loan_id: str, values: Values
) -> None:
    connection.execute(
        personal_loans.update()
        .where(personal_loans.c.person_id == person_id, personal_loans.c.id == loan_id)
        .values(**values)
    )


def update_income(
    connection: Connection, person_id: str, income_id: str, values: Values
) -> None:
    connection.execute(
        personal_income.update()
        .where(
            personal_income.c.person_id == person_id,
            personal_income.c.id == income_id,
        )
        .values(**values)
    )


def delete_loan_row(connection: Connection, person_id: str, loan_id: str) -> None:
    for table, key in ((personal_payments, "loan_id"), (personal_loans, "id")):
        connection.execute(
            table.delete().where(
                table.c.person_id == person_id, table.c[key] == loan_id
            )
        )


def delete_income_row(connection: Connection, person_id: str, income_id: str) -> None:
    connection.execute(
        personal_income.delete().where(
            personal_income.c.person_id == person_id,
            personal_income.c.id == income_id,
        )
    )


def delete_records(connection: Connection, person_id: str) -> None:
    """The loans, payments and income; the workspace and copy ids stay."""
    for table in (personal_payments, personal_loans, personal_income):
        connection.execute(table.delete().where(table.c.person_id == person_id))
