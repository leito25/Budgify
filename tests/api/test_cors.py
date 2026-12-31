import pytest
from fastapi.testclient import TestClient

APP = "https://localhost"
OTHERS = [
    "http://localhost",
    "https://localhost:8080",
    "https://localhost.example.ng",
    "https://other.example.ng",
    "null",
]
PATHS = ["/api/preferences", "/api/personal", "/config.json"]
ALLOW = "access-control-allow-origin"


def preflight(client: TestClient, origin: str, method: str, path: str):
    return client.options(
        path,
        headers={
            "Origin": origin,
            "Access-Control-Request-Method": method,
            "Access-Control-Request-Headers": "authorization,content-type",
        },
    )


@pytest.mark.parametrize("method", ["GET", "POST", "PUT", "PATCH", "DELETE"])
def test_the_app_may_call_with_its_token(client: TestClient, method: str):
    answer = preflight(client, APP, method, "/api/preferences")

    assert answer.status_code == 200
    assert answer.headers[ALLOW] == APP
    assert method in answer.headers["access-control-allow-methods"]
    assert "Authorization" in answer.headers["access-control-allow-headers"]
    assert "access-control-allow-credentials" not in answer.headers


@pytest.mark.parametrize("path", PATHS)
@pytest.mark.parametrize("origin", OTHERS)
def test_other_origins_are_refused(client: TestClient, origin: str, path: str):
    assert preflight(client, origin, "GET", path).status_code == 400
    assert ALLOW not in preflight(client, origin, "GET", path).headers
    assert ALLOW not in client.get(path, headers={"Origin": origin}).headers


def test_the_app_can_read_the_settings_file(client: TestClient):
    answer = client.get("/config.json", headers={"Origin": APP})

    assert answer.headers[ALLOW] == APP


@pytest.mark.parametrize("token", [{}, {"Authorization": "Bearer nonsense"}])
def test_the_app_origin_still_needs_a_sign_in(client: TestClient, token: dict):
    answer = client.get("/api/preferences", headers={"Origin": APP, **token})

    assert answer.status_code == 401
    assert answer.headers[ALLOW] == APP
