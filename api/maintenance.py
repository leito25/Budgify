"""Restore or clear the sample data in the database named by DATABASE_URL.

    uv run python -m api.maintenance seed [--email address]
    uv run python -m api.maintenance empty

`seed` puts the sample settings and history back for the sample person, and the
Small Business sample records if none remain. With --email, the sample settings
go to that account instead, which must have signed in before. `empty` deletes
loans, payments and income only: settings and their history are never touched.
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
)
from api.shared.db import create_db_engine, transaction
from api.shared.settings import Settings
from api.shared.tables import income, loans, payments, people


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


def seed(engine: Engine, today: date, now: str, email: str | None = None) -> None:
    migrate(engine)
    restore_sample_records(engine, today, now)
    person_id = _person_id_for(engine, email) if email else SAMPLE_PERSON_ID
    restore_sample_profile(engine, person_id)


def empty(engine: Engine) -> None:
    """Delete the Small Business records, and nothing else."""
    migrate(engine)
    with transaction(engine) as connection:
        for table in (payments, loans, income):
            connection.execute(delete(table))


def main(argv: Sequence[str] | None = None) -> int:
    parser = argparse.ArgumentParser(prog="api.maintenance")
    commands = parser.add_subparsers(dest="command", required=True)
    commands.add_parser("seed").add_argument("--email")
    commands.add_parser("empty")
    arguments = parser.parse_args(argv)

    load_dotenv()
    engine = create_db_engine(Settings.from_environment(os.environ).database_url)
    try:
        if arguments.command == "seed":
            seed(engine, date.today(), utc_now().isoformat(), arguments.email)
        else:
            empty(engine)
    except UnknownAccountError as error:
        print(error, file=sys.stderr)
        return 1
    print(f"Done: {arguments.command}.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
