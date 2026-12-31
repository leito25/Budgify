from sqlalchemy import Connection, CursorResult, Table, func, select

from api.shared.schemas import SearchResult
from api.shared.tables import income, loans, personal_income, personal_loans

MAX_RESULTS = 20
# "!" rather than a backslash: its meaning does not depend on how the database
# treats backslashes in string literals, so SQLite and Postgres agree.
ESCAPE = "!"


def like_pattern(text: str) -> str:
    """Match the text anywhere, with %, _ and the escape character as plain characters."""
    escaped = text.lower().replace(ESCAPE, ESCAPE * 2)
    escaped = escaped.replace("%", f"{ESCAPE}%").replace("_", f"{ESCAPE}_")
    return f"%{escaped}%"


def search_workspace(
    connection: Connection, text: str, owner: str | None = None
) -> list[SearchResult]:
    """Search Small Business, or with an owner, that person's Personal records."""
    query = text.strip()
    if not query:
        return []
    pattern = like_pattern(query)
    loan_table = loans if owner is None else personal_loans
    income_table = income if owner is None else personal_income

    def matching(table: Table, label: str) -> CursorResult:
        name = table.c[label]
        wanted = (
            select(table.c.id, name.label("name"))
            .where(func.lower(name).like(pattern, escape=ESCAPE))
            .order_by(name)
            .limit(MAX_RESULTS)
        )
        if owner is not None:
            wanted = wanted.where(table.c.person_id == owner)
        return connection.execute(wanted)

    return [
        SearchResult(kind=kind, id=row.id, name=row.name)
        for kind, table, label in (
            ("loan", loan_table, "name"),
            ("income", income_table, "source"),
        )
        for row in matching(table, label)
    ]
