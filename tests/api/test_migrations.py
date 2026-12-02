from sqlalchemy import Engine, inspect, select

from api.migrations import MIGRATIONS, _applied, m0001_create_tables, migrate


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


def test_the_profile_tables_come_from_their_own_migration(engine: Engine):
    migrate(engine)
    inspector = inspect(engine)
    assert {"profiles", "profile_history"} <= set(inspector.get_table_names())
    assert [column["name"] for column in inspector.get_columns("profiles")] == [
        "person_id",
        "name",
        "address",
        "email",
        "phone",
        "updated_at",
    ]
    assert [i["name"] for i in inspector.get_indexes("profile_history")] == [
        "ix_profile_history_person_time"
    ]


def test_the_profile_migration_runs_without_row_level_security_on_sqlite(
    engine: Engine,
):
    migrate(engine)
    with engine.connect() as connection:
        ran = connection.execute(select(_applied.c.name)).scalars().all()
    assert "m0002_create_profiles" in ran


def test_an_existing_database_gets_only_the_new_tables(engine: Engine):
    with engine.begin() as connection:
        m0001_create_tables.upgrade(connection)
    assert "profiles" not in inspect(engine).get_table_names()
