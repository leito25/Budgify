from sqlalchemy import Connection

from api.shared.tables import metadata


def upgrade(connection: Connection) -> None:
    metadata.create_all(connection)
