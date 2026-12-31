import pytest
from sqlalchemy.exc import OperationalError

from api.shared import personal_queries
from tests.api.personal_cases import add, names, open_personal, records, sources
from tests.api.samples import INCOME, LOAN, PAYMENT

SAMPLE_LOANS = ["Grocery installment", "Personal microloan"]
SAMPLE_INCOME = ["Monthly salary", "One-time bonus"]


def test_nothing_exists_until_it_is_created(client, ana):
    answer = client.get("/api/personal", headers=ana)
    assert answer.status_code == 200
    assert answer.json() is None
    assert answer.headers["cache-control"] == "no-store"


def test_a_new_workspace_holds_the_samples_in_the_currency_sent(client, ana):
    made = open_personal(client, ana, "USD")

    assert made["baseCurrency"] == "USD"
    assert names(made) == SAMPLE_LOANS
    assert sources(made) == SAMPLE_INCOME
    assert made["payments"] == []
    grocery, microloan = made["loans"]
    assert (grocery["principalMinor"], grocery["termMonths"]) == (270_000, 3)
    assert (grocery["interestType"], grocery["firstDueDate"]) == (
        "simple",
        "2026-11-13",
    )
    assert (microloan["rate"], microloan["firstDueDate"]) == (0.24, "2026-12-03")
    assert made["income"][0]["dateReceived"] == "2026-11-23"
    assert "addedBy" not in grocery
    assert records(client, ana) == made


def test_samples_are_created_once(client, ana):
    made = open_personal(client, ana, "USD")

    assert open_personal(client, ana, "COP") == made


def test_samples_do_not_come_back_after_everything_is_deleted(client, ana):
    made = open_personal(client, ana)
    for loan in made["loans"]:
        client.delete(f"/api/personal/loans/{loan['id']}", headers=ana)
    for entry in made["income"]:
        client.delete(f"/api/personal/income/{entry['id']}", headers=ana)

    again = open_personal(client, ana)

    assert (again["loans"], again["income"]) == ([], [])


def test_records_need_a_workspace(client, ana):
    answer = client.post("/api/personal/loans", json=LOAN, headers=ana)
    assert answer.status_code == 409


def test_a_loan_is_added_changed_and_deleted(client, ana):
    open_personal(client, ana)
    loan = add(client, ana, "loans", LOAN)
    assert loan["createdAt"].startswith("2026-11-23")
    assert names(records(client, ana)) == [*SAMPLE_LOANS, "Test loan"]

    path = f"/api/personal/loans/{loan['id']}"
    changed = client.put(path, json={**LOAN, "name": "New name"}, headers=ana)
    assert changed.status_code == 200
    assert names(records(client, ana))[-1] == "New name"

    assert client.delete(path, headers=ana).status_code == 204
    assert names(records(client, ana)) == SAMPLE_LOANS


def test_income_is_added_changed_and_deleted(client, ana):
    open_personal(client, ana)
    entry = add(client, ana, "income", INCOME)
    path = f"/api/personal/income/{entry['id']}"

    client.put(path, json={**INCOME, "source": "Rent"}, headers=ana)
    assert sources(records(client, ana))[-1] == "Rent"

    assert client.delete(path, headers=ana).status_code == 204
    assert sources(records(client, ana)) == SAMPLE_INCOME


def test_an_installment_is_settled_once(client, ana):
    open_personal(client, ana)
    loan = add(client, ana, "loans", LOAN)

    saved = add(client, ana, f"loans/{loan['id']}/payments", PAYMENT)
    again = client.post(
        f"/api/personal/loans/{loan['id']}/payments", json=PAYMENT, headers=ana
    )

    assert saved["loanId"] == loan["id"]
    assert again.status_code == 409
    assert records(client, ana)["payments"] == [saved]


def test_deleting_a_loan_deletes_its_payments(client, ana):
    open_personal(client, ana)
    loan = add(client, ana, "loans", LOAN)
    add(client, ana, f"loans/{loan['id']}/payments", PAYMENT)

    client.delete(f"/api/personal/loans/{loan['id']}", headers=ana)

    assert records(client, ana)["payments"] == []


@pytest.mark.parametrize(
    ("path", "body"),
    [
        ("/api/personal/loans", {**LOAN, "name": "  "}),
        ("/api/personal/loans", {**LOAN, "principalMinor": 0}),
        ("/api/personal/loans", {**LOAN, "rate": 101}),
        ("/api/personal/loans", {**LOAN, "firstDueDate": "2026-02-30"}),
        ("/api/personal/income", {**INCOME, "amountMinor": -1}),
        ("/api/personal/income", {**INCOME, "frequency": "weekly"}),
    ],
)
def test_invalid_values_change_nothing(client, ana, path, body):
    made = open_personal(client, ana)

    assert client.post(path, json=body, headers=ana).status_code == 422
    assert records(client, ana) == made


def test_an_unknown_currency_is_refused(client, ana):
    answer = client.post("/api/personal", json={"baseCurrency": "EUR"}, headers=ana)

    assert answer.status_code == 422
    assert records(client, ana) is None


@pytest.mark.parametrize(
    "change",
    [
        {"principalMinor": 1},
        {"termMonths": 13},
        {"rate": 0.3},
        {"rateBasis": "apr"},
        {"interestType": "simple"},
        {"penaltyRateAnnual": 0.2},
        {"firstDueDate": "2027-01-01"},
    ],
)
def test_the_terms_of_a_paid_loan_are_locked(client, ana, change):
    open_personal(client, ana)
    loan = add(client, ana, "loans", LOAN)
    add(client, ana, f"loans/{loan['id']}/payments", PAYMENT)
    before = records(client, ana)

    answer = client.put(
        f"/api/personal/loans/{loan['id']}", json={**LOAN, **change}, headers=ana
    )

    assert answer.status_code == 409
    assert records(client, ana) == before


def test_a_paid_loan_can_still_be_renamed(client, ana):
    open_personal(client, ana)
    loan = add(client, ana, "loans", {**LOAN, "rate": 0.07})
    add(client, ana, f"loans/{loan['id']}/payments", PAYMENT)

    # The form's percent round trip leaves the rate a hair off.
    renamed = {**LOAN, "rate": 0.07 * 100 / 100, "name": "Car", "description": "Mine"}
    answer = client.put(f"/api/personal/loans/{loan['id']}", json=renamed, headers=ana)

    assert answer.status_code == 200
    assert (answer.json()["name"], answer.json()["description"]) == ("Car", "Mine")
    assert answer.json()["rate"] == 0.07


def test_a_failed_write_leaves_records_as_they_were(client, ana, monkeypatch):
    open_personal(client, ana)
    loan = add(client, ana, "loans", LOAN)
    add(client, ana, f"loans/{loan['id']}/payments", PAYMENT)
    before = records(client, ana)

    def fail(*_args: object) -> None:
        raise OperationalError("delete", {}, Exception("down"))

    monkeypatch.setattr(personal_queries, "delete_loan_row", fail)
    with pytest.raises(OperationalError):
        client.delete(f"/api/personal/loans/{loan['id']}", headers=ana)

    assert records(client, ana) == before


def test_reset_restores_the_samples_and_keeps_the_currency(client, ana, sam):
    open_personal(client, ana, "USD")
    open_personal(client, sam)
    add(client, sam, "loans", LOAN)
    loan = add(client, ana, "loans", LOAN)
    add(client, ana, f"loans/{loan['id']}/payments", PAYMENT)
    client.patch(
        "/api/preferences",
        json={"workspace": "personal", "currency": "COP", "language": "es"},
        headers=ana,
    )
    others = records(client, sam)
    business = client.get("/api/workspace", headers=ana).json()
    preferences = client.get("/api/preferences", headers=ana).json()

    answer = client.post("/api/personal/reset", headers=ana)

    assert answer.status_code == 200
    assert answer.json() == records(client, ana)
    assert answer.json()["baseCurrency"] == "USD"
    assert names(answer.json()) == SAMPLE_LOANS
    assert sources(answer.json()) == SAMPLE_INCOME
    assert answer.json()["payments"] == []
    assert records(client, sam) == others
    assert client.get("/api/workspace", headers=ana).json() == business
    assert client.get("/api/preferences", headers=ana).json() == preferences
