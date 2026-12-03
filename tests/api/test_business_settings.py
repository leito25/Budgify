import json
from collections.abc import Callable
from pathlib import Path
from typing import Any

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import Engine, select

from api.migrations import MIGRATIONS, _applied
from api.shared.queries import SAMPLE_PERSON_ID
from api.shared.tables import (
    business_settings,
    business_settings_changes,
    metadata,
    people,
    workspace_settings,
)

URL = "/api/business-settings"
NOW = "2026-11-23T12:00:00+00:00"
FIXTURE = Path(__file__).parents[1] / "fixtures" / "business-settings-cases.json"
CASES = json.loads(FIXTURE.read_text(encoding="utf-8"))
BASE: dict[str, Any] = CASES["base"]
ANA = {"id": "test-person-ana", "name": "Ana Test", "email": "ana@budgify.ng"}
SAM = {"id": "test-person-sam", "name": None, "email": "sam@budgify.ng"}
BLANK = {
    "companyName": "",
    "address": "",
    "email": "",
    "phone": "",
    "taxRate": 0,
    "taxLabel": "",
    "paymentTerms": 30,
    "quotePrefix": "QUO-",
    "invoicePrefix": "INV-",
    "changedBy": None,
    "changedAt": None,
}


def build_payload(case: dict[str, Any]) -> dict[str, Any]:
    payload = {**BASE, **case.get("set", {})}
    for key in case.get("remove", []):
        del payload[key]
    for key, value in payload.items():
        if isinstance(value, str) and value.startswith("{x"):
            payload[key] = "x" * int(value[2:-1])
    return payload


def rows(engine: Engine, table: Any) -> list[Any]:
    with engine.connect() as connection:
        return list(connection.execute(select(table)).all())


def stored(client: TestClient, headers: dict[str, str]) -> dict[str, Any]:
    return client.get(URL, headers=headers).json()["settings"]


def make_database_that_stopped_at_m0001(engine: Engine) -> None:
    """Workspace data exists, the settings tables do not, and m0001 is recorded."""
    old = [t for t in metadata.sorted_tables if not t.name.startswith("business_")]
    metadata.create_all(engine, tables=old)
    with engine.begin() as connection:
        connection.execute(
            workspace_settings.insert().values(id=1, region="CO", base_currency="COP")
        )
        connection.execute(
            people.insert().values(id="p", email="p@x.ng", name=None, updated_at=NOW)
        )
        _applied.create(connection, checkfirst=True)
        connection.execute(_applied.insert().values(name=MIGRATIONS[0][0]))


def test_a_new_database_has_the_fictional_company(client, ana):
    response = client.get(URL, headers=ana).json()
    settings = response["settings"]
    assert settings["companyName"] == "Casa Norte Café"
    assert settings["changedBy"]["id"] == SAMPLE_PERSON_ID
    assert settings["changedAt"] == NOW
    assert settings["email"].endswith(".ng")
    assert SAMPLE_PERSON_ID not in [person["id"] for person in response["people"]]


def test_the_fictional_company_writes_no_change_records(client, ana, engine):
    client.get(URL, headers=ana)
    assert rows(engine, business_settings_changes) == []


def test_an_existing_database_gets_blank_settings_and_no_fictional_company(
    make_client: Callable[..., TestClient], engine: Engine, ana
):
    make_database_that_stopped_at_m0001(engine)
    with make_client() as client:
        assert stored(client, ana) == BLANK
    assert "Casa Norte" not in str(rows(engine, business_settings))


def test_a_restart_keeps_saved_settings(make_client: Callable[..., TestClient], ana):
    with make_client() as first:
        first.put(URL, json={**BASE, "companyName": "Saved Co"}, headers=ana)
    with make_client() as second:
        assert stored(second, ana)["companyName"] == "Saved Co"


@pytest.mark.parametrize("case", CASES["cases"], ids=lambda c: c["name"])
def test_every_shared_case(client, ana, engine, case):
    before = stored(client, ana)
    response = client.put(URL, json=build_payload(case), headers=ana)
    field = case["invalidField"]
    if field is None:
        assert response.status_code == 200
        return
    assert response.status_code == 422
    assert {error["loc"][-1] for error in response.json()["detail"]} == {field}
    assert stored(client, ana) == before
    assert rows(engine, business_settings_changes) == []


@pytest.mark.parametrize("text", ["Infinity", "NaN"])
def test_infinity_and_nan_are_refused(client, ana, text):
    body = json.dumps(BASE, separators=(",", ":")).replace(
        '"taxRate":19', f'"taxRate":{text}'
    )
    response = client.put(
        URL, content=body, headers={**ana, "Content-Type": "application/json"}
    )
    assert response.status_code == 422


def test_prefixes_are_stored_as_typed(client, ana):
    payload = {**BASE, "quotePrefix": "Quo-1", "invoicePrefix": "iNv-2"}
    saved = client.put(URL, json=payload, headers=ana).json()["settings"]
    assert (saved["quotePrefix"], saved["invoicePrefix"]) == ("Quo-1", "iNv-2")


def test_blank_optional_fields_save_as_blank(client, ana):
    payload = {**BASE, "address": "", "email": "  ", "phone": "", "taxLabel": ""}
    saved = client.put(URL, json=payload, headers=ana).json()["settings"]
    assert [saved[k] for k in ("address", "email", "phone", "taxLabel")] == [""] * 4


def test_a_save_returns_the_values_and_who_and_when(client, ana, sam, clock):
    clock.advance(5)
    saved = client.put(URL, json=BASE, headers=ana).json()["settings"]
    assert saved["companyName"] == BASE["companyName"]
    assert saved["changedBy"] == ANA
    assert saved["changedAt"] == "2026-11-23T12:05:00+00:00"
    assert stored(client, sam) == saved


def test_the_request_cannot_set_who_or_when(client, ana):
    forged = {**BASE, "changedBy": SAM, "changedAt": "2000", "personId": "x"}
    saved = client.put(URL, json=forged, headers=ana).json()["settings"]
    assert saved["changedBy"] == ANA
    assert saved["changedAt"] == NOW


def test_a_save_that_changes_two_fields_writes_two_records(
    client, ana, sam, engine, clock
):
    client.put(URL, json=BASE, headers=ana)
    clock.advance(1)
    client.put(URL, json={**BASE, "companyName": "New Co", "taxRate": 7.5}, headers=sam)
    added = [
        r for r in rows(engine, business_settings_changes) if r.changed_by == SAM["id"]
    ]
    assert sorted((r.field, r.old_value, r.new_value) for r in added) == [
        ("company_name", BASE["companyName"], "New Co"),
        ("tax_rate", "19", "7.5"),
    ]
    assert {r.changed_at for r in added} == {"2026-11-23T12:01:00+00:00"}


def test_a_save_that_changes_nothing_writes_nothing(client, ana, sam, engine, clock):
    first = client.put(URL, json=BASE, headers=ana).json()["settings"]
    records = len(rows(engine, business_settings_changes))
    clock.advance(10)
    again = client.put(URL, json=BASE, headers=sam).json()["settings"]
    assert again == first
    assert len(rows(engine, business_settings_changes)) == records


def test_a_first_save_on_a_blank_database_records_the_change_from_blank(
    make_client: Callable[..., TestClient], engine: Engine, ana
):
    make_database_that_stopped_at_m0001(engine)
    with make_client() as client:
        client.put(URL, json={**BASE, "taxRate": 0, "paymentTerms": 30}, headers=ana)
    changes = {
        r.field: (r.old_value, r.new_value)
        for r in rows(engine, business_settings_changes)
    }
    assert changes["company_name"] == ("", BASE["companyName"])
    assert "quote_prefix" not in changes
    assert "tax_rate" not in changes
    assert "payment_terms" not in changes


def test_people_are_listed_only_after_they_use_the_api(client, ana, sam):
    assert client.get(URL, headers=ana).json()["people"] == [ANA]
    assert client.get(URL, headers=sam).json()["people"] == [ANA, SAM]


def test_a_person_with_no_name_is_listed_by_email(client, sam):
    assert client.get(URL, headers=sam).json()["people"] == [SAM]


@pytest.mark.parametrize("method", ["get", "put"])
def test_signed_out_requests_are_refused(client, method):
    assert getattr(client, method)(URL).status_code == 401


def test_there_is_no_delete_route_and_no_route_for_the_record(client, ana):
    assert client.delete(URL, headers=ana).status_code == 405
    paths = client.app.openapi()["paths"]
    assert [p for p in paths if "business" in p] == [URL]
    assert sorted(paths[URL]) == ["get", "put"]
