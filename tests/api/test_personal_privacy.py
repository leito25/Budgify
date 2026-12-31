import re

import pytest

from tests.api.personal_cases import add, open_personal, records
from tests.api.samples import INCOME, LOAN, PAYMENT

COPY = {
    "copyId": "copy-1",
    "baseCurrency": "COP",
    "loans": [],
    "payments": [],
    "income": [],
}

# Every Personal route. {loan} and {income} are another person's records.
ROUTES = [
    ("get", "/api/personal", None),
    ("post", "/api/personal", {"baseCurrency": "COP"}),
    ("post", "/api/personal/loans", LOAN),
    ("put", "/api/personal/loans/{loan}", LOAN),
    ("delete", "/api/personal/loans/{loan}", None),
    ("post", "/api/personal/loans/{loan}/payments", PAYMENT),
    ("post", "/api/personal/income", INCOME),
    ("put", "/api/personal/income/{income}", INCOME),
    ("delete", "/api/personal/income/{income}", None),
    ("get", "/api/personal/search?q=secret", None),
    ("post", "/api/personal/reset", None),
    ("post", "/api/personal/copies", COPY),
]


@pytest.fixture
def anas(client, ana) -> dict:
    """Ana's records, with names nobody else has."""
    open_personal(client, ana)
    loan = add(client, ana, "loans", {**LOAN, "name": "Secret loan"})
    entry = add(client, ana, "income", {**INCOME, "source": "Secret income"})
    return {"loan": loan["id"], "income": entry["id"]}


def call(client, method, path, body, headers):
    return client.request(method.upper(), path, json=body, headers=headers)


@pytest.mark.parametrize(("method", "path", "body"), ROUTES)
def test_signed_out_is_refused(client, method, path, body):
    path = path.format(loan="x", income="x")
    assert call(client, method, path, body, {}).status_code == 401


@pytest.mark.parametrize(("method", "path", "body"), ROUTES)
def test_a_second_person_reaches_only_their_own(
    client, ana, sam, anas, method, path, body
):
    open_personal(client, sam)
    before = records(client, ana)

    answer = call(client, method, path.format(**anas), body, sam)

    if "{" in path:
        assert answer.status_code == 404
        missing = call(
            client, method, path.format(loan="none", income="none"), body, sam
        )
        assert answer.json() == missing.json()
    else:
        assert answer.is_success
        assert "Secret" not in answer.text
    assert records(client, ana) == before


def test_the_list_covers_every_personal_route(client):
    listed = {(m, re.sub(r"\{\w+\}", "x", p.split("?")[0])) for m, p, _ in ROUTES}
    served = {
        (method, re.sub(r"\{\w+\}", "x", path))
        for path, operations in client.app.openapi()["paths"].items()
        if path.startswith("/api/personal")
        for method in operations
    }
    assert served == listed


def test_a_forged_person_id_changes_nothing(client, ana, sam, anas):
    open_personal(client, sam)
    before = records(client, ana)
    forged = {"person_id": "test-person-ana", "personId": "test-person-ana"}

    add(client, sam, "loans", {**LOAN, **forged, "name": "Sam's"})
    client.post("/api/personal/reset", json=forged, headers=sam)

    assert records(client, ana) == before


def test_personal_records_do_not_show_in_small_business(client, ana, anas):
    workspace = client.get("/api/workspace", headers=ana)
    search = client.get("/api/search", params={"q": "secret"}, headers=ana)
    people = client.get("/api/business-settings", headers=ana)

    assert "Secret" not in workspace.text
    assert "Grocery" not in workspace.text
    assert search.json() == []
    assert "Secret" not in people.text


def test_search_finds_only_the_owners_records(client, ana, sam, anas):
    open_personal(client, sam)

    def found(who):
        answer = client.get("/api/personal/search", params={"q": "secret"}, headers=who)
        return [(r["kind"], r["name"]) for r in answer.json()]

    assert found(ana) == [("loan", "Secret loan"), ("income", "Secret income")]
    assert found(sam) == []
