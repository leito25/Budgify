from sqlalchemy import Connection

from api.shared.tables import (
    income,
    loans,
    metadata,
    payments,
    people,
    workspace_settings,
)

# Later tables belong to later migrations, so this one stays what it was.
TABLES = [people, workspace_settings, loans, payments, income]


def upgrade(connection: Connection) -> None:
    metadata.create_all(connection, tables=TABLES)
