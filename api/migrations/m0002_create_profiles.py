from sqlalchemy import Connection, text

from api.shared.tables import metadata, profile_history, profiles

# Postgres only: Supabase's auth.uid() does not exist on SQLite. The history can be
# read and added to by its owner, but never changed or deleted.
_POLICIES = [
    "ALTER TABLE profiles ENABLE ROW LEVEL SECURITY",
    "ALTER TABLE profile_history ENABLE ROW LEVEL SECURITY",
    (
        "CREATE POLICY profiles_own_row ON profiles FOR ALL "
        "USING (auth.uid()::text = person_id) WITH CHECK (auth.uid()::text = person_id)"
    ),
    (
        "CREATE POLICY profile_history_read_own ON profile_history FOR SELECT "
        "USING (auth.uid()::text = person_id)"
    ),
    (
        "CREATE POLICY profile_history_add_own ON profile_history FOR INSERT "
        "WITH CHECK (auth.uid()::text = person_id)"
    ),
]


def upgrade(connection: Connection) -> None:
    metadata.create_all(connection, tables=[profiles, profile_history])
    if connection.dialect.name != "postgresql":
        return
    for statement in _POLICIES:
        connection.execute(text(statement))
