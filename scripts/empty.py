"""Remove sample records and sample Money Mastery progress.

    npm run empty -- --yes

This deletes rows from the database in DATABASE_URL (read from .env), so it
refuses to run without --yes. Only sample rows are touched.
"""

import os
import sys

from dotenv import load_dotenv

from api.sample_data import empty_sample_data
from api.shared.db import create_db_engine


def main(arguments: list[str]) -> int:
    if arguments != ["--yes"]:
        print("This deletes sample data from the database. Run: npm run empty -- --yes")
        return 1
    load_dotenv()
    engine = create_db_engine(os.environ["DATABASE_URL"])
    for table, count in empty_sample_data(engine).items():
        print(f"{table}: removed {count}")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
