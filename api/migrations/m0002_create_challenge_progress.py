from sqlalchemy import Connection

from api.shared.tables import challenge_progress


def upgrade(connection: Connection) -> None:
    # m0001 creates every table in the metadata, so a fresh database already has it.
    challenge_progress.create(connection, checkfirst=True)
