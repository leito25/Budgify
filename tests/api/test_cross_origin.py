"""The desktop app's origin may not read the API across origins: the app forwards
its requests from its own process instead. The Android app's origin is in test_cors."""

import pytest

ORIGINS = ["app://budgify", "https://elsewhere.ng", "null"]
PATHS = ["/config.json", "/api/workspace"]


@pytest.mark.parametrize("origin", ORIGINS)
@pytest.mark.parametrize("path", PATHS)
def test_a_preflight_allows_no_origin(client, origin: str, path: str):
    response = client.options(
        path,
        headers={
            "Origin": origin,
            "Access-Control-Request-Method": "GET",
            "Access-Control-Request-Headers": "authorization",
        },
    )
    assert "access-control-allow-origin" not in response.headers


@pytest.mark.parametrize("origin", ORIGINS)
@pytest.mark.parametrize("path", PATHS)
def test_a_request_allows_no_origin(client, ana, origin: str, path: str):
    response = client.get(path, headers={**ana, "Origin": origin})
    assert response.status_code == 200
    assert "access-control-allow-origin" not in response.headers
