import pytest
from fastapi.testclient import TestClient
from sqlalchemy import Engine, select, text
from sqlalchemy.exc import IntegrityError

from api.shared.tables import people, preferences

FULL = {"workspace": "personal", "currency": "COP", "language": "es"}
BUSINESS = {"workspace": "business", "currency": "USD", "language": "en"}


def read(client: TestClient, headers: dict[str, str]):
    return client.get("/api/preferences", headers=headers).json()["preferences"]


def save(client: TestClient, headers: dict[str, str], body: object):
    return client.patch("/api/preferences", json=body, headers=headers)


def test_no_record_reads_as_null(client, ana):
    response = client.get("/api/preferences", headers=ana)
    assert response.status_code == 200
    assert response.json() == {"preferences": None}


@pytest.mark.parametrize("missing", ["workspace", "currency", "language"])
def test_a_first_save_needs_all_three(client, ana, missing: str):
    body = {key: value for key, value in FULL.items() if key != missing}
    assert save(client, ana, body).status_code == 422
    assert read(client, ana) is None


@pytest.mark.parametrize("record", [FULL, BUSINESS], ids=["personal", "business"])
def test_both_workspaces_save_and_read_back(client, ana, record):
    response = save(client, ana, record)
    assert response.status_code == 200
    assert response.json() == record
    assert read(client, ana) == record


def test_a_partial_save_keeps_the_other_choices(client, ana):
    save(client, ana, FULL)
    assert save(client, ana, {"currency": "USD"}).json() == {**FULL, "currency": "USD"}
    save(client, ana, {"language": "en"})
    assert read(client, ana) == {**FULL, "currency": "USD", "language": "en"}


def test_a_later_save_of_the_same_choice_wins(client, ana):
    save(client, ana, FULL)
    save(client, ana, {"workspace": "business"})
    save(client, ana, {"workspace": "personal"})
    assert read(client, ana) == FULL


@pytest.mark.parametrize(
    "body",
    [
        {"workspace": "family"},
        {"currency": "EUR"},
        {"language": "fr"},
        {"currency": 1},
        {"currency": None},
        {"currency": "USD", "language": None},
        {},
        {"theme": "dark"},
        {"currency": "USD", "region": "US"},
        ["USD"],
    ],
)
def test_bad_bodies_are_refused_and_change_nothing(client, ana, body):
    save(client, ana, FULL)
    assert save(client, ana, body).status_code == 422
    assert read(client, ana) == FULL


@pytest.mark.parametrize("method", ["get", "patch"])
def test_signed_out_is_refused(client, method: str):
    assert client.request(method, "/api/preferences", json=FULL).status_code == 401


def test_each_person_sees_only_their_own_record(client, ana, sam):
    save(client, ana, FULL)
    assert read(client, sam) is None
    save(client, sam, BUSINESS)
    assert read(client, ana) == FULL
    assert read(client, sam) == BUSINESS


def test_a_forged_person_id_is_refused(client, ana, sam):
    save(client, ana, FULL)
    forged = {**BUSINESS, "person_id": "test-person-ana"}
    assert save(client, sam, forged).status_code == 422
    client.patch(
        "/api/preferences?person_id=test-person-ana", json=BUSINESS, headers=sam
    )
    assert read(client, ana) == FULL


@pytest.mark.parametrize("column", ["workspace", "currency", "language"])
def test_the_database_refuses_a_bad_value(client, engine: Engine, column: str):
    row = {"person_id": "p", "updated_at": "t", **FULL, column: "nope"}
    with pytest.raises(IntegrityError), engine.begin() as connection:
        connection.execute(
            people.insert().values(id="p", email="p@budgify.ng", updated_at="t")
        )
        connection.execute(preferences.insert().values(**row))


def test_a_failed_write_leaves_the_record_as_it_was(client, engine: Engine, ana):
    save(client, ana, FULL)
    with engine.begin() as connection:
        connection.execute(
            text(
                "CREATE TRIGGER refuse_update AFTER UPDATE ON preferences "
                "BEGIN SELECT RAISE(ABORT, 'disk full'); END"
            )
        )
    with pytest.raises(IntegrityError):
        save(client, ana, BUSINESS)
    with engine.connect() as connection:
        row = connection.execute(select(preferences)).one()
    assert (row.workspace, row.currency, row.language) == ("personal", "COP", "es")
