import json

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import Engine, func, select
from sqlalchemy.exc import IntegrityError

from api.shared.queries import save_profile
from api.shared.schemas import PROFILE_MESSAGES, ProfileIn
from api.shared.tables import profile_history, profiles
from tests.api.conftest import Clock
from tests.api.profile_cases import INVALID, VALID

FIRST_SAVE = {
    "name": "Ana Torres",
    "address": "Calle 10 #5-20\nMedellín",
    "email": "ana.torres@budgify.ng",
    "phone": "+57 (000) 000-0000",
}
BLANK = {"name": "", "address": "", "email": "", "phone": "", "updatedAt": None}
NOW = "2026-11-23T12:00:00+00:00"


def save(client: TestClient, headers: dict[str, str], body: dict):
    return client.put("/api/profile", json=body, headers=headers)


def history(client: TestClient, headers: dict[str, str], **query: int):
    return client.get("/api/profile/history", params=query, headers=headers).json()


def row_count(engine: Engine, table, person_id: str = "test-person-ana") -> int:
    """Rows of one person; the sample person's own settings are not counted."""
    with engine.connect() as connection:
        return connection.execute(
            select(func.count())
            .select_from(table)
            .where(table.c.person_id == person_id)
        ).scalar_one()


def test_a_person_with_no_profile_gets_blank_fields(client, ana):
    response = client.get("/api/profile", headers=ana)
    assert response.status_code == 200
    assert response.json() == BLANK


def test_a_save_returns_the_record_stamped_with_the_server_time(client, ana):
    response = save(client, ana, FIRST_SAVE)
    assert response.status_code == 200
    assert response.json() == {**FIRST_SAVE, "updatedAt": NOW}
    assert client.get("/api/profile", headers=ana).json() == response.json()


@pytest.mark.parametrize(
    "body", [body for _, body in VALID], ids=[name for name, _ in VALID]
)
def test_valid_values_are_accepted(client, ana, body):
    assert save(client, ana, body).status_code == 200


@pytest.mark.parametrize(
    ("body", "errors"),
    [(body, errors) for _, body, errors in INVALID],
    ids=[name for name, _, _ in INVALID],
)
def test_invalid_values_are_refused_with_field_messages(client, ana, body, errors):
    response = save(client, ana, body)
    assert response.status_code == 422
    problems = {item["field"]: item for item in response.json()["detail"]}
    assert {field: item["key"] for field, item in problems.items()} == errors
    for item in problems.values():
        assert item["message"] == PROFILE_MESSAGES[item["key"]]
    assert client.get("/api/profile", headers=ana).json() == BLANK


def test_unknown_fields_are_refused(client, ana):
    response = save(client, ana, {"name": "Ana", "role": "admin"})
    assert response.status_code == 422
    assert response.json()["detail"][0]["key"] == "field.unknown"


def test_values_of_the_wrong_type_are_refused(client, ana):
    assert save(client, ana, {"name": 7}).status_code == 422


def test_a_body_that_is_not_an_object_is_refused(client, ana):
    assert client.put("/api/profile", json=["Ana"], headers=ana).status_code == 422


def test_blank_address_email_and_phone_are_accepted(client, ana):
    saved = save(client, ana, {"name": "Ana", "address": "", "email": "", "phone": ""})
    assert saved.status_code == 200


def test_values_are_trimmed_and_line_breaks_are_kept(client, ana):
    saved = save(
        client,
        ana,
        {"name": "  Ana  ", "address": "\n Line one\nLine two \n", "email": " a@b.co "},
    ).json()
    assert saved["name"] == "Ana"
    assert saved["address"] == "Line one\nLine two"
    assert saved["email"] == "a@b.co"


def test_the_first_save_lists_every_filled_field_as_changed_from_blank(client, ana):
    save(client, ana, {**FIRST_SAVE, "phone": ""})
    entries = history(client, ana)["entries"]
    assert len(entries) == 1
    assert entries[0]["changedAt"] == NOW
    assert entries[0]["changes"] == {
        "name": {"from": "", "to": "Ana Torres"},
        "address": {"from": "", "to": "Calle 10 #5-20\nMedellín"},
        "email": {"from": "", "to": "ana.torres@budgify.ng"},
    }


def test_a_later_save_records_only_the_changed_fields(client, ana, clock: Clock):
    save(client, ana, FIRST_SAVE)
    clock.advance()
    save(client, ana, {**FIRST_SAVE, "phone": "+57 300 111 2222"})
    newest = history(client, ana)["entries"][0]
    assert newest["changes"] == {
        "phone": {"from": "+57 (000) 000-0000", "to": "+57 300 111 2222"}
    }


def test_a_save_with_the_same_values_writes_nothing(
    client, engine: Engine, ana, clock: Clock
):
    first = save(client, ana, FIRST_SAVE).json()
    clock.advance(30)
    again = save(client, ana, {**FIRST_SAVE, "name": "  Ana Torres "}).json()
    assert again["updatedAt"] == first["updatedAt"]
    assert row_count(engine, profile_history) == 1


def test_history_is_newest_first_and_pages(client, ana, clock: Clock):
    for number in range(5):
        clock.advance()
        save(client, ana, {"name": f"Ana {number}"})
    page = history(client, ana, limit=2, offset=0)
    assert page["total"] == 5
    names = [entry["changes"]["name"]["to"] for entry in page["entries"]]
    assert names == ["Ana 4", "Ana 3"]
    older = history(client, ana, limit=2, offset=4)
    assert [entry["changes"]["name"]["to"] for entry in older["entries"]] == ["Ana 0"]


@pytest.mark.parametrize("query", ["limit=101", "limit=0", "offset=-1"])
def test_oversized_or_negative_paging_is_refused(client, ana, query):
    assert client.get(f"/api/profile/history?{query}", headers=ana).status_code == 422


def test_no_history_gives_an_empty_page(client, ana):
    assert history(client, ana) == {"entries": [], "total": 0}


def test_two_people_keep_separate_records(client, ana, sam):
    save(client, ana, {"name": "Ana Torres", "phone": "1234567"})
    save(client, sam, {"name": "Sam Rivera"})
    assert client.get("/api/profile", headers=ana).json()["name"] == "Ana Torres"
    assert client.get("/api/profile", headers=sam).json()["phone"] == ""
    assert history(client, sam)["total"] == 1


def test_a_body_naming_another_person_is_refused_and_changes_nobody(client, ana, sam):
    save(client, ana, {"name": "Ana Torres"})
    response = save(client, sam, {"name": "Sam", "personId": "test-person-ana"})
    assert response.status_code == 422
    assert client.get("/api/profile", headers=ana).json()["name"] == "Ana Torres"
    assert client.get("/api/profile", headers=sam).json() == BLANK


def test_other_people_cannot_read_a_profile_or_its_history(client, ana, sam):
    save(client, ana, FIRST_SAVE)
    assert client.get("/api/profile", headers=sam).json() == BLANK
    assert history(client, sam) == {"entries": [], "total": 0}


def test_the_routes_have_no_way_to_name_a_person(client):
    paths = client.app.openapi()["paths"]
    mine = {path: paths[path] for path in paths if path.startswith("/api/profile")}
    assert sorted(mine) == ["/api/profile", "/api/profile/history"]
    for operations in mine.values():
        for operation in operations.values():
            names = {item["name"] for item in operation.get("parameters", [])}
            assert names <= {"limit", "offset", "authorization"}


@pytest.mark.parametrize(
    "headers",
    [
        {},
        {"Authorization": "Bearer not-a-token"},
        {"Authorization": "Bearer test-expired:ana"},
    ],
    ids=["signed out", "invalid token", "expired token"],
)
@pytest.mark.parametrize(
    ("method", "path"),
    [("get", "/api/profile"), ("put", "/api/profile"), ("get", "/api/profile/history")],
)
def test_signed_out_requests_get_401(client, headers, method, path):
    kwargs = {"json": {"name": "Ana"}} if method == "put" else {}
    response = getattr(client, method)(path, headers=headers, **kwargs)
    assert response.status_code == 401


def test_error_messages_do_not_echo_the_values(client, ana):
    secret = "secret-not-an-email"
    response = save(client, ana, {"name": "Ana", "email": secret, "phone": "1x2"})
    assert response.status_code == 422
    assert secret not in response.text
    assert "1x2" not in response.text


def _profile(name: str) -> ProfileIn:
    return ProfileIn.model_validate({"name": name})


def test_a_first_save_race_leaves_one_row_and_a_correct_history(
    engine: Engine, client, ana, monkeypatch: pytest.MonkeyPatch
):
    client.get("/api/me", headers=ana)  # creates the person
    real_insert = profiles.insert
    raced: list[bool] = []

    def insert_after_a_rival(*args, **kwargs):
        if not raced:
            raced.append(True)
            with engine.begin() as connection:
                connection.execute(
                    real_insert().values(
                        person_id="test-person-ana",
                        name="Rival",
                        address="",
                        email="",
                        phone="",
                        updated_at="2026-11-23T11:00:00+00:00",
                    )
                )
        return real_insert(*args, **kwargs)

    monkeypatch.setattr(profiles, "insert", insert_after_a_rival)
    row = save_profile(engine, "test-person-ana", _profile("Ana"), NOW)
    assert row.name == "Ana"
    assert row_count(engine, profiles) == 1
    with engine.connect() as connection:
        entry = connection.execute(
            select(profile_history.c.changes).where(
                profile_history.c.person_id == "test-person-ana"
            )
        ).scalar_one()
    assert json.loads(entry) == {"name": {"from": "Rival", "to": "Ana"}}


def test_a_failed_history_write_leaves_no_half_saved_profile(
    engine: Engine, client, ana, monkeypatch: pytest.MonkeyPatch
):
    client.get("/api/me", headers=ana)

    def fail(*_args, **_kwargs):
        raise IntegrityError("insert", {}, Exception("boom"))

    monkeypatch.setattr(profile_history, "insert", fail)
    with pytest.raises(IntegrityError):
        save_profile(engine, "test-person-ana", _profile("Ana"), NOW)
    assert row_count(engine, profiles) == 0


def test_updated_at_moves_with_each_real_change(client, ana, clock: Clock):
    save(client, ana, {"name": "Ana"})
    clock.advance(10)
    saved = save(client, ana, {"name": "Ana B"}).json()
    assert saved["updatedAt"] == "2026-11-23T12:10:00+00:00"


def test_the_test_reset_route_restores_one_persons_sample_state(client, ana, sam):
    save(client, ana, {"name": "Changed"})
    save(client, sam, {"name": "Sam"})
    assert client.post("/testing/profile/ana/reset").status_code == 204
    assert client.post("/testing/profile/sam/reset").status_code == 204
    assert client.get("/api/profile", headers=ana).json()["name"] == "Ana Torres"
    assert client.get("/api/profile", headers=sam).json() == BLANK
    assert history(client, sam)["total"] == 0
    assert history(client, ana)["total"] == 2


def test_the_test_reset_route_refuses_anyone_else(client):
    assert client.post("/testing/profile/eve/reset").status_code == 404
