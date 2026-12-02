from sqlalchemy import Engine, inspect, select

from api.migrations import MIGRATIONS, _applied, migrate
from api.shared.tables import business_settings, metadata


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


def test_m0002_adds_one_blank_settings_row_to_a_database_stopped_at_m0001(
    engine: Engine,
):
    metadata.create_all(
        engine, tables=[t for t in metadata.sorted_tables if "business" not in t.name]
    )
    with engine.begin() as connection:
        _applied.create(connection, checkfirst=True)
        connection.execute(_applied.insert().values(name=MIGRATIONS[0][0]))
    assert migrate(engine) == [MIGRATIONS[1][0]]
    with engine.connect() as connection:
        rows = connection.execute(select(business_settings)).all()
    assert [(r.company_name, r.payment_terms, r.changed_by) for r in rows] == [
        ("", 30, None)
    ]


def test_m0002_keeps_a_row_that_m0001_already_made_room_for(engine: Engine):
    migrate(engine)
    with engine.begin() as connection:
        connection.execute(business_settings.update().values(company_name="Kept"))
        connection.execute(_applied.delete().where(_applied.c.name == MIGRATIONS[1][0]))
    assert migrate(engine) == [MIGRATIONS[1][0]]
    with engine.connect() as connection:
        names = connection.execute(select(business_settings.c.company_name)).scalars()
        assert list(names) == ["Kept"]
