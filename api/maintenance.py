"""Restore or clear the sample data in the database named by DATABASE_URL.

    uv run python -m api.maintenance seed [--email address [--force]]
    uv run python -m api.maintenance empty

`seed` puts the sample settings and history back for the sample person, and the
Small Business sample records if none remain. With --email, the sample settings
go to that account instead, which must have signed in before, and that account
also gets sample Money Mastery progress if it has none. An account that already
has settings is left alone unless --force replaces them. `empty` deletes loans,
payments, income and sample Money Mastery progress only: settings and their
history, and real challenge progress, are never touched.
"""

import argparse
import os
import sys
from collections.abc import Sequence
from datetime import date

from dotenv import load_dotenv
from sqlalchemy import Engine, delete, select

from api.app import utc_now
from api.migrations import migrate
from api.sample_data import (
    SAMPLE_PERSON_ID,
    restore_sample_profile,
    restore_sample_records,
    seed_sample_progress,
)
from api.shared.db import create_db_engine, transaction
from api.shared.settings import Settings
from api.shared.tables import (
    challenge_progress,
    income,
    loans,
    payments,
    people,
    profiles,
)


class UnknownAccountError(Exception):
    pass


def _person_id_for(engine: Engine, email: str) -> str:
    with transaction(engine) as connection:
        found = connection.execute(
            select(people.c.id).where(people.c.email == email)
        ).scalar_one_or_none()
    if found is None:
        raise UnknownAccountError(
            f"No account with that email has signed in yet: {email}"
        )
    return found


class ProfileExistsError(Exception):
    pass


def _has_profile(engine: Engine, person_id: str) -> bool:
    with transaction(engine) as connection:
        return (
            connection.execute(
                select(profiles.c.person_id).where(profiles.c.person_id == person_id)
            ).first()
            is not None
        )


def seed(
    engine: Engine,
    today: date,
    now: str,
    email: str | None = None,
    force: bool = False,
) -> None:
    migrate(engine)
    person_id = _person_id_for(engine, email) if email else SAMPLE_PERSON_ID
    if email and not force and _has_profile(engine, person_id):
        raise ProfileExistsError(
            f"{email} already has settings and history. "
            "Run again with --force to replace them."
        )
    restore_sample_records(engine, today, now)
    restore_sample_profile(engine, person_id)
    if email:
        seed_sample_progress(engine, [email], now)


def empty(engine: Engine) -> None:
    """Delete the Small Business records and sample challenge progress, nothing else."""
    migrate(engine)
    with transaction(engine) as connection:
        for table in (payments, loans, income):
            connection.execute(delete(table))
        connection.execute(
            delete(challenge_progress).where(challenge_progress.c.is_sample)
        )


def main(argv: Sequence[str] | None = None) -> int:
    parser = argparse.ArgumentParser(prog="api.maintenance")
    commands = parser.add_subparsers(dest="command", required=True)
    seed_command = commands.add_parser("seed")
    seed_command.add_argument("--email")
    seed_command.add_argument("--force", action="store_true")
    commands.add_parser("empty")
    arguments = parser.parse_args(argv)

    load_dotenv()
    engine = create_db_engine(Settings.from_environment(os.environ).database_url)
    try:
        if arguments.command == "seed":
            seed(
                engine,
                date.today(),
                utc_now().isoformat(),
                arguments.email,
                arguments.force,
            )
        else:
            empty(engine)
    except (UnknownAccountError, ProfileExistsError) as error:
        print(error, file=sys.stderr)
        return 1
    print(f"Done: {arguments.command}.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
