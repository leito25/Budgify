"""Add sample Money Mastery progress for people who have already signed in.

    npm run seed -- person@example.ng other@example.ng

Unknown emails and people with progress are skipped. Reads DATABASE_URL from .env.
"""

import os
import sys
from datetime import UTC, datetime

from dotenv import load_dotenv

from api.migrations import migrate
from api.sample_data import seed_sample_progress
from api.shared.db import create_db_engine


def main(emails: list[str]) -> int:
    if not emails:
        print("Give the emails of the demo accounts: npm run seed -- a@x.ng b@y.ng")
        return 1
    load_dotenv()
    engine = create_db_engine(os.environ["DATABASE_URL"])
    migrate(engine)
    now = datetime.now(UTC).isoformat()
    seeded, skipped = seed_sample_progress(engine, emails, now)
    print(f"Seeded: {', '.join(seeded) or 'nobody'}")
    print(f"Skipped (unknown or has progress): {', '.join(skipped) or 'nobody'}")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
