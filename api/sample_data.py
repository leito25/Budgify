import json
from datetime import date, timedelta

from sqlalchemy import Connection, Engine, delete, select

from api.shared.db import transaction
from api.shared.queries import SAMPLE_PERSON_ID
from api.shared.tables import (
    business_settings,
    challenge_progress,
    income,
    loans,
    payments,
    people,
    profile_history,
    profiles,
    workspace_settings,
)

SAMPLE_PERSON_EMAIL = "team@sample-business.ng"


def _loan(
    key: str,
    name: str,
    principal_minor: int,
    term_months: int,
    first_due: date,
    rate: float,
) -> dict[str, object]:
    return {
        "id": f"business-{key}",
        "name": name,
        "description": "",
        "principal_minor": principal_minor,
        "term_months": term_months,
        "rate": rate,
        "rate_basis": "effective_annual",
        "interest_type": "compound",
        "penalty_rate_annual": 0.12,
        "first_due_date": first_due.isoformat(),
    }


def _income(
    key: str, source: str, amount_minor: int, received: date, frequency: str
) -> dict[str, object]:
    return {
        "id": f"business-{key}",
        "source": source,
        "description": "",
        "amount_minor": amount_minor,
        "date_received": received.isoformat(),
        "frequency": frequency,
    }


def _sample_loans(today: date) -> list[dict[str, object]]:
    return [
        _loan("cafe", "Coffee equipment", 18_000_000, 18, today - timedelta(10), 0.24),
        _loan("bakery", "Bakery oven", 12_500_000, 12, today + timedelta(15), 0.22),
        _loan(
            "delivery", "Delivery equipment", 9_000_000, 10, today + timedelta(25), 0.2
        ),
    ]


def _sample_income(today: date) -> list[dict[str, object]]:
    return [
        _income("sales", "Monthly sales", 60_000_000, today, "recurring"),
        _income("order", "Panadería seasonal order", 4_000_000, today, "one_time"),
    ]


def _sample_business_settings(now: str) -> dict[str, object]:
    return {
        "company_name": "Casa Norte Café",
        "address": "Calle 1 # 2-3\nLocal 4",
        "email": "hola@casa-norte.ng",
        "phone": "+000 000 000 0000",
        "tax_rate": 19.0,
        "tax_label": "IVA",
        "payment_terms": 30,
        "quote_prefix": "QUO-",
        "invoice_prefix": "INV-",
        "changed_by": SAMPLE_PERSON_ID,
        "changed_at": now,
    }


# A made-up person who fits the sample loans. The .ng address and the phone number
# (a 000 area code) cannot be reached. The times are fixed and in the past.
SAMPLE_PROFILE_HISTORY: list[tuple[str, dict[str, dict[str, str]]]] = [
    (
        "2026-10-05T15:30:00+00:00",
        {
            "name": {"from": "", "to": "Ana Torres"},
            "address": {"from": "", "to": "Calle 10 #5-20\nMedellín"},
            "email": {"from": "", "to": "ana.torres@budgify.ng"},
            "phone": {"from": "", "to": "+57 (000) 000-0000"},
        },
    ),
    (
        "2026-11-02T09:10:00+00:00",
        {
            "address": {
                "from": "Calle 10 #5-20\nMedellín",
                "to": "Carrera 43A #1-50\nApartamento 301\nMedellín",
            }
        },
    ),
]
SAMPLE_PROFILE = {
    "name": "Ana Torres",
    "address": "Carrera 43A #1-50\nApartamento 301\nMedellín",
    "email": "ana.torres@budgify.ng",
    "phone": "+57 (000) 000-0000",
}


def _write_sample_profile(connection: Connection, person_id: str) -> None:
    updated_at = SAMPLE_PROFILE_HISTORY[-1][0]
    connection.execute(
        profiles.insert().values(
            person_id=person_id, updated_at=updated_at, **SAMPLE_PROFILE
        )
    )
    connection.execute(
        profile_history.insert(),
        [
            {
                "person_id": person_id,
                "changed_at": changed_at,
                "changes": json.dumps(changes),
            }
            for changed_at, changes in SAMPLE_PROFILE_HISTORY
        ],
    )


def ensure_sample_profile(engine: Engine, person_id: str) -> bool:
    """Give a person the sample settings, only if they have none. Never overwrites."""
    with transaction(engine) as connection:
        if connection.execute(
            select(profiles.c.person_id).where(profiles.c.person_id == person_id)
        ).first():
            return False
        _write_sample_profile(connection, person_id)
    return True


def restore_sample_profile(engine: Engine, person_id: str) -> None:
    """Put the sample settings and history back, replacing whatever the person has."""
    with transaction(engine) as connection:
        connection.execute(
            delete(profile_history).where(profile_history.c.person_id == person_id)
        )
        connection.execute(delete(profiles).where(profiles.c.person_id == person_id))
        _write_sample_profile(connection, person_id)


def _ensure_sample_person(connection: Connection, now: str) -> None:
    if connection.execute(
        select(people.c.id).where(people.c.id == SAMPLE_PERSON_ID)
    ).first():
        return
    connection.execute(
        people.insert().values(
            id=SAMPLE_PERSON_ID,
            email=SAMPLE_PERSON_EMAIL,
            name="Sample Team",
            updated_at=now,
        )
    )


def _write_sample_records(connection: Connection, today: date, now: str) -> None:
    audit = {
        "added_by": SAMPLE_PERSON_ID,
        "added_at": now,
        "changed_by": SAMPLE_PERSON_ID,
        "changed_at": now,
    }
    connection.execute(
        loans.insert(), [{**row, **audit} for row in _sample_loans(today)]
    )
    connection.execute(
        income.insert(), [{**row, **audit} for row in _sample_income(today)]
    )


def ensure_sample_data(engine: Engine, today: date, now: str) -> bool:
    """Write the sample records the first time, and never again."""
    with transaction(engine) as connection:
        if connection.execute(select(workspace_settings.c.id)).first():
            return False
        _ensure_sample_person(connection, now)
        connection.execute(
            workspace_settings.insert().values(id=1, region="CO", base_currency="COP")
        )
        connection.execute(
            business_settings.update()
            .where(business_settings.c.id == 1)
            .values(**_sample_business_settings(now))
        )
        _write_sample_records(connection, today, now)
        _write_sample_profile(connection, SAMPLE_PERSON_ID)
    return True


def restore_sample_records(engine: Engine, today: date, now: str) -> bool:
    """Write the Small Business sample records back, if no loans or income remain."""
    with transaction(engine) as connection:
        _ensure_sample_person(connection, now)
        if not connection.execute(select(workspace_settings.c.id)).first():
            connection.execute(
                workspace_settings.insert().values(
                    id=1, region="CO", base_currency="COP"
                )
            )
        has_records = connection.execute(select(loans.c.id)).first() or (
            connection.execute(select(income.c.id)).first()
        )
        if has_records:
            return False
        _write_sample_records(connection, today, now)
    return True


SAMPLE_FINISHED_CHALLENGES = 3
SAMPLE_ID_PATTERN = "business-%"


def _has_progress(connection: Connection, person_id: str) -> bool:
    return (
        connection.execute(
            select(challenge_progress.c.person_id).where(
                challenge_progress.c.person_id == person_id
            )
        ).first()
        is not None
    )


def seed_sample_progress(
    engine: Engine, emails: list[str], now: str
) -> tuple[list[str], list[str]]:
    """Give each known person a few finished challenges. Returns (seeded, skipped).

    A person who already has any progress is skipped, so real progress is never touched.
    """
    seeded: list[str] = []
    skipped: list[str] = []
    with transaction(engine) as connection:
        for email in emails:
            person_id = connection.execute(
                select(people.c.id).where(people.c.email == email)
            ).scalar()
            if person_id is None or _has_progress(connection, person_id):
                skipped.append(email)
                continue
            connection.execute(
                challenge_progress.insert(),
                [
                    {
                        "person_id": person_id,
                        "challenge_number": number,
                        "wrong_attempts": 0,
                        "finished": True,
                        "revealed": False,
                        "finished_at": now,
                        "is_sample": True,
                    }
                    for number in range(1, SAMPLE_FINISHED_CHALLENGES + 1)
                ],
            )
            seeded.append(email)
    return seeded, skipped


def empty_sample_data(engine: Engine) -> dict[str, int]:
    """Remove sample progress and the sample loans and income. Real rows stay."""
    removed: dict[str, int] = {}
    with transaction(engine) as connection:
        sample_loans = select(loans.c.id).where(loans.c.id.like(SAMPLE_ID_PATTERN))
        removed["payments"] = connection.execute(
            payments.delete().where(payments.c.loan_id.in_(sample_loans))
        ).rowcount
        removed["loans"] = connection.execute(
            loans.delete().where(loans.c.id.like(SAMPLE_ID_PATTERN))
        ).rowcount
        removed["income"] = connection.execute(
            income.delete().where(income.c.id.like(SAMPLE_ID_PATTERN))
        ).rowcount
        removed["challenge_progress"] = connection.execute(
            challenge_progress.delete().where(challenge_progress.c.is_sample)
        ).rowcount
    return removed
