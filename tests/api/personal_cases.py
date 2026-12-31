"""Shared helpers for the Personal tests."""

from fastapi.testclient import TestClient

Headers = dict[str, str]


def open_personal(client: TestClient, who: Headers, currency: str = "COP") -> dict:
    answer = client.post("/api/personal", json={"baseCurrency": currency}, headers=who)
    assert answer.status_code == 200
    return answer.json()


def records(client: TestClient, who: Headers) -> dict:
    return client.get("/api/personal", headers=who).json()


def add(client: TestClient, who: Headers, path: str, body: dict) -> dict:
    answer = client.post(f"/api/personal/{path}", json=body, headers=who)
    assert answer.status_code == 201, answer.text
    return answer.json()


def names(workspace: dict) -> list[str]:
    return [loan["name"] for loan in workspace["loans"]]


def sources(workspace: dict) -> list[str]:
    return [entry["source"] for entry in workspace["income"]]
