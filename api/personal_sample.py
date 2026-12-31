"""The records a new Personal workspace starts with."""

import uuid
from datetime import date, timedelta

from sqlalchemy import Connection

from api.shared import personal_queries
from api.shared.personal_queries import Values


def _loan(
    name: str,
    principal_minor: int,
    term_months: int,
    first_due: date,
    rate: float,
    interest_type: str,
    created_at: str,
) -> Values:
    return {
        "id": str(uuid.uuid4()),
        "name": name,
        "description": "",
        "principal_minor": principal_minor,
        "term_months": term_months,
        "rate": rate,
        "rate_basis": "apr",
        "interest_type": interest_type,
        "penalty_rate_annual": 0.12,
        "first_due_date": first_due.isoformat(),
        "created_at": created_at,
    }


def _income(source: str, amount_minor: int, received: date, frequency: str) -> Values:
    return {
        "id": str(uuid.uuid4()),
        "source": source,
        "description": "",
        "amount_minor": amount_minor,
        "date_received": received.isoformat(),
        "frequency": frequency,
    }


def write_samples(connection: Connection, person_id: str, now: str) -> None:
    """Dated from the server's clock, on its UTC day."""
    today = date.fromisoformat(now[:10])
    ten_days = timedelta(10)
    personal_queries.insert_loans(
        connection,
        person_id,
        [
            _loan(
                "Grocery installment",
                270_000,
                3,
                today - ten_days,
                0.18,
                "simple",
                now,
            ),
            _loan(
                "Personal microloan",
                550_000,
                8,
                today + ten_days,
                0.24,
                "compound",
                now,
            ),
        ],
    )
    personal_queries.insert_income(
        connection,
        person_id,
        [
            _income("Monthly salary", 480_000, today, "recurring"),
            _income("One-time bonus", 75_000, today, "one_time"),
        ],
    )
