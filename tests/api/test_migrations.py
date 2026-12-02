from sqlalchemy import Engine, inspect, select

from api.migrations import MIGRATIONS, _applied, migrate
from api.shared.tables import challenge_progress, metadata, people


def test_migrations_create_the_tables(engine: Engine):
    ran = migrate(engine)
    assert ran == [name for name, _ in MIGRATIONS]
    tables = set(inspect(engine).get_table_names())
    assert {"people", "loans", "payments", "income", "workspace_settings"} <= tables


def test_running_again_applies_nothing(engine: Engine):
    migrate(engine)
    assert migrate(engine) == []
    with engine.connect() as connection:
        rows = connection.execute(select(_applied.c.name)).all()
    assert len(rows) == len(MIGRATIONS)


def test_m0002_creates_progress_on_a_database_at_m0001(engine: Engine):
    tables = [t for t in metadata.sorted_tables if t.name != "challenge_progress"]
    metadata.create_all(engine, tables=tables)
    with engine.begin() as connection:
        _applied.create(connection)
        connection.execute(_applied.insert().values(name="m0001_create_tables"))
        connection.execute(
            people.insert().values(id="p", email="p@x.ng", name=None, updated_at="t")
        )
    assert migrate(engine) == ["m0002_create_challenge_progress"]
    assert "challenge_progress" in inspect(engine).get_table_names()
    with engine.connect() as connection:
        assert connection.execute(select(people.c.id)).scalars().all() == ["p"]
        assert connection.execute(select(challenge_progress)).all() == []
