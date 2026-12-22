from sqlalchemy import Connection, text

from api.shared.tables import metadata, preferences

# Postgres only: Supabase's auth.uid() does not exist on SQLite.
_POLICIES = [
    "ALTER TABLE preferences ENABLE ROW LEVEL SECURITY",
    (
        "CREATE POLICY preferences_own_row ON preferences FOR ALL "
        "USING (auth.uid()::text = person_id) WITH CHECK (auth.uid()::text = person_id)"
    ),
]


def upgrade(connection: Connection) -> None:
    metadata.create_all(connection, tables=[preferences])
    if connection.dialect.name != "postgresql":
        return
    for statement in _POLICIES:
        connection.execute(text(statement))
