from sqlalchemy import Connection, text

from api.shared.tables import (
    metadata,
    personal_copies,
    personal_income,
    personal_loans,
    personal_payments,
    personal_workspaces,
)

TABLES = [
    personal_workspaces,
    personal_loans,
    personal_payments,
    personal_income,
    personal_copies,
]


def upgrade(connection: Connection) -> None:
    metadata.create_all(connection, tables=TABLES)
    # Postgres only: Supabase's auth.uid() does not exist on SQLite.
    if connection.dialect.name != "postgresql":
        return
    own = "(auth.uid()::text = person_id)"
    for table in TABLES:
        for statement in (
            f"ALTER TABLE {table.name} ENABLE ROW LEVEL SECURITY",
            (
                f"CREATE POLICY {table.name}_own_row ON {table.name} FOR ALL "
                f"USING {own} WITH CHECK {own}"
            ),
        ):
            connection.execute(text(statement))
