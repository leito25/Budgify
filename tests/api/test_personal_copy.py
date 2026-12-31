import pytest

from api.shared import personal_queries
from tests.api.personal_cases import names, open_personal, records, sources
from tests.api.samples import INCOME, LOAN, PAYMENT


def device_copy(
    copy_id: str = "copy-1", tag: str = "Phone", currency: str = "COP"
) -> dict:
    return {
        "copyId": copy_id,
        "baseCurrency": currency,
        "loans": [
            {
                **LOAN,
                "id": "device-loan",
                "name": f"{tag} loan",
                "createdAt": "2026-11-01",
            }
        ],
        "payments": [{**PAYMENT, "loanId": "device-loan", "installmentIndex": 1}],
        "income": [{**INCOME, "source": f"{tag} income"}],
    }


def send(client, who, body):
    return client.post("/api/personal/copies", json=body, headers=who)


def test_copied_records_are_added_beside_the_others(client, ana):
    before = open_personal(client, ana)

    assert send(client, ana, device_copy()).status_code == 204

    after = records(client, ana)
    assert after["loans"][:2] == before["loans"]
    assert after["income"][:2] == before["income"]
    loan = after["loans"][2]
    assert loan["id"] != "device-loan"
    assert (loan["name"], loan["createdAt"]) == ("Phone loan", "2026-11-01")
    assert [p["loanId"] for p in after["payments"]] == [loan["id"]]


def test_copies_from_three_devices_are_all_there(client, ana):
    open_personal(client, ana)
    for number, tag in enumerate(["Browser", "Phone", "Computer"]):
        assert send(client, ana, device_copy(f"copy-{number}", tag)).is_success

    after = records(client, ana)
    assert names(after)[2:] == ["Browser loan", "Phone loan", "Computer loan"]
    assert sources(after)[2:] == ["Browser income", "Phone income", "Computer income"]
    assert len(after["payments"]) == 3


def test_a_repeat_adds_nothing(client, ana):
    open_personal(client, ana)
    send(client, ana, device_copy())
    before = records(client, ana)

    assert send(client, ana, device_copy()).status_code == 204
    assert records(client, ana) == before


def test_a_repeat_after_reset_adds_nothing(client, ana):
    open_personal(client, ana)
    send(client, ana, device_copy())
    reset = client.post("/api/personal/reset", headers=ana).json()

    assert send(client, ana, device_copy()).status_code == 204
    assert records(client, ana) == reset


def test_two_accounts_may_use_the_same_copy_id(client, ana, sam):
    open_personal(client, ana)
    open_personal(client, sam)
    send(client, ana, device_copy())
    send(client, sam, device_copy())

    assert "Phone loan" in names(records(client, sam))


def test_one_bad_record_copies_nothing_and_is_named(client, ana):
    before = open_personal(client, ana)
    body = device_copy()
    body["income"].append({**INCOME, "amountMinor": 0})

    answer = send(client, ana, body)

    assert answer.status_code == 422
    assert answer.json()["detail"][0]["loc"] == ["body", "income", 1, "amountMinor"]
    assert records(client, ana) == before


@pytest.mark.parametrize(
    "change",
    [
        {"name": " "},
        {"principalMinor": 0},
        {"principalMinor": 10**16},
        {"termMonths": 0},
        {"rate": -1},
        {"rateBasis": "daily"},
        {"penaltyRateAnnual": -0.1},
        {"firstDueDate": "soon"},
    ],
)
def test_the_apps_rules_apply(client, ana, change):
    open_personal(client, ana)
    body = device_copy()
    body["loans"][0].update(change)

    assert send(client, ana, body).status_code == 422


def test_a_payment_must_belong_to_a_copied_loan(client, ana):
    before = open_personal(client, ana)
    body = device_copy()
    body["payments"][0]["loanId"] = before["loans"][0]["id"]

    assert send(client, ana, body).status_code == 422
    assert records(client, ana) == before


def test_values_past_the_edit_limits_are_accepted(client, ana):
    open_personal(client, ana)
    body = device_copy()
    body["loans"][0].update({"termMonths": 1200, "rate": 150.0})
    body["payments"][0]["installmentIndex"] = 1100

    assert send(client, ana, body).status_code == 204


def test_too_many_records_are_refused(client, ana):
    open_personal(client, ana)
    body = {**device_copy(), "income": [INCOME] * 5001}

    assert send(client, ana, body).status_code == 422


def test_a_failure_part_way_copies_nothing(client, ana, monkeypatch):
    before = open_personal(client, ana)

    def fail(*_args: object) -> None:
        raise RuntimeError("down")

    with monkeypatch.context() as patched:
        patched.setattr(personal_queries, "insert_income", fail)
        with pytest.raises(RuntimeError):
            send(client, ana, device_copy())

    assert records(client, ana) == before
    assert send(client, ana, device_copy()).status_code == 204
    assert "Phone loan" in names(records(client, ana))


def test_another_currency_is_refused(client, ana):
    before = open_personal(client, ana, "USD")

    assert send(client, ana, device_copy(currency="COP")).status_code == 409
    assert records(client, ana) == before


def test_a_copy_needs_a_workspace(client, ana):
    assert send(client, ana, device_copy()).status_code == 409
