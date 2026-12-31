from datetime import date
from unittest.mock import MagicMock

import pytest
from sqlalchemy import Connection, Engine, inspect, select

from api.migrations import (
    MIGRATIONS,
    _applied,
    m0001_create_tables,
    m0003_create_preferences,
    m0004_create_personal,
    migrate,
)
from api.sample_data import ensure_sample_data
from api.shared.tables import (
    business_settings,
    challenge_progress,
    metadata,
    people,
)

BUSINESS_SETTINGS = "m0002_business_settings"
PERSONAL_TABLES = [
    "personal_workspaces",
    "personal_loans",
    "personal_payments",
    "personal_income",
    "personal_copies",
]


def test_migrations_create_the_tables(engine: Engine):
    ran = migrate(engine)
    assert ran == [name for name, _ in MIGRATIONS]
    tables = set(inspect(engine).get_table_names())
    expected = {"people", "loans", "payments", "income", "workspace_settings"}
    expected |= {"business_settings", "business_settings_changes"}
    assert expected <= tables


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


def test_m0002_creates_progress_on_a_database_at_m0001(engine: Engine):
    later = {
        "challenge_progress",
        "profiles",
        "profile_history",
        "business_settings",
        "business_settings_changes",
        "preferences",
        *PERSONAL_TABLES,
    }
    tables = [t for t in metadata.sorted_tables if t.name not in later]
    metadata.create_all(engine, tables=tables)
    with engine.begin() as connection:
        _applied.create(connection)
        connection.execute(_applied.insert().values(name="m0001_create_tables"))
        connection.execute(
            people.insert().values(id="p", email="p@x.ng", name=None, updated_at="t")
        )
    assert migrate(engine) == [
        "m0002_create_profiles",
        "m0002_create_challenge_progress",
        "m0002_business_settings",
        "m0003_create_preferences",
        "m0004_create_personal",
    ]
    assert "challenge_progress" in inspect(engine).get_table_names()
    with engine.connect() as connection:
        assert connection.execute(select(people.c.id)).scalars().all() == ["p"]
        assert connection.execute(select(challenge_progress)).all() == []


def test_m0002_adds_one_blank_settings_row_to_a_database_stopped_at_m0001(
    engine: Engine,
):
    metadata.create_all(
        engine, tables=[t for t in metadata.sorted_tables if "business" not in t.name]
    )
    with engine.begin() as connection:
        _applied.create(connection, checkfirst=True)
        for name, _ in MIGRATIONS:
            if name != BUSINESS_SETTINGS:
                connection.execute(_applied.insert().values(name=name))
    assert migrate(engine) == [BUSINESS_SETTINGS]
    with engine.connect() as connection:
        rows = connection.execute(select(business_settings)).all()
    assert [(r.company_name, r.payment_terms, r.changed_by) for r in rows] == [
        ("", 30, None)
    ]


def test_m0002_keeps_a_row_that_m0001_already_made_room_for(engine: Engine):
    migrate(engine)
    with engine.begin() as connection:
        connection.execute(business_settings.update().values(company_name="Kept"))
        connection.execute(
            _applied.delete().where(_applied.c.name == BUSINESS_SETTINGS)
        )
    assert migrate(engine) == [BUSINESS_SETTINGS]
    with engine.connect() as connection:
        names = connection.execute(select(business_settings.c.company_name)).scalars()
        assert list(names) == ["Kept"]


def test_the_preferences_table_is_added_to_an_existing_database(engine: Engine):
    migrate(engine)
    with engine.begin() as connection:
        metadata.tables["preferences"].drop(connection)
        connection.execute(
            _applied.delete().where(_applied.c.name == "m0003_create_preferences")
        )
    assert migrate(engine) == ["m0003_create_preferences"]
    columns = inspect(engine).get_columns("preferences")
    assert [column["name"] for column in columns] == [
        "person_id",
        "workspace",
        "currency",
        "language",
        "updated_at",
    ]


def test_on_postgres_preferences_get_an_own_row_rule(
    monkeypatch: pytest.MonkeyPatch,
):
    monkeypatch.setattr(metadata, "create_all", MagicMock())
    connection = MagicMock()
    connection.dialect.name = "postgresql"
    m0003_create_preferences.upgrade(connection)
    statements = [str(call.args[0]) for call in connection.execute.call_args_list]
    assert statements == [
        "ALTER TABLE preferences ENABLE ROW LEVEL SECURITY",
        (
            "CREATE POLICY preferences_own_row ON preferences FOR ALL "
            "USING (auth.uid()::text = person_id) "
            "WITH CHECK (auth.uid()::text = person_id)"
        ),
    ]


def test_the_personal_tables_leave_small_business_data_unchanged(engine: Engine):
    migrate(engine)
    ensure_sample_data(engine, date(2026, 11, 23), "2026-11-23T12:00:00+00:00")
    with engine.begin() as connection:
        for name in reversed(PERSONAL_TABLES):
            metadata.tables[name].drop(connection)
        connection.execute(
            _applied.delete().where(_applied.c.name == "m0004_create_personal")
        )
        before = business_rows(connection)

    assert migrate(engine) == ["m0004_create_personal"]
    assert set(PERSONAL_TABLES) <= set(inspect(engine).get_table_names())
    with engine.connect() as connection:
        assert business_rows(connection) == before


def business_rows(connection: Connection) -> list:
    return [
        connection.execute(select(metadata.tables[name])).all()
        for name in ["loans", "payments", "income", "business_settings", "people"]
    ]


def test_on_postgres_each_personal_table_gets_an_own_row_rule(
    monkeypatch: pytest.MonkeyPatch,
):
    monkeypatch.setattr(metadata, "create_all", MagicMock())
    connection = MagicMock()
    connection.dialect.name = "postgresql"
    m0004_create_personal.upgrade(connection)
    statements = [str(call.args[0]) for call in connection.execute.call_args_list]
    assert statements == [
        statement
        for table in PERSONAL_TABLES
        for statement in (
            f"ALTER TABLE {table} ENABLE ROW LEVEL SECURITY",
            (
                f"CREATE POLICY {table}_own_row ON {table} FOR ALL "
                "USING (auth.uid()::text = person_id) "
                "WITH CHECK (auth.uid()::text = person_id)"
            ),
        )
    ]
