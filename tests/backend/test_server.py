"""The server as a whole: the web app it serves, its headers and its limits."""

import pytest
from django.core.cache import cache
from factories import VAULT

from billing import views
from billing.throttles import RegisterThrottle


@pytest.fixture
def web_app(settings, tmp_path):
    (tmp_path / "index.html").write_text("<!doctype html><title>Muxpay</title>", encoding="utf-8")
    settings.WEB_APP_DIR = tmp_path
    return tmp_path


@pytest.mark.parametrize("path", ["/", "/app", f"/pay/{VAULT}/1", "/anything/else"])
def test_every_page_of_the_web_app_is_the_same_file(anonymous, web_app, path):
    response = anonymous.get(path)
    assert response.status_code == 200
    assert b"<title>Muxpay</title>" in b"".join(response.streaming_content)


def test_without_a_built_web_app_pages_say_so(anonymous, settings, tmp_path):
    settings.WEB_APP_DIR = tmp_path / "missing"
    assert anonymous.get("/app").status_code == 404


@pytest.mark.django_db
def test_unknown_api_paths_are_not_answered_with_the_web_app(anonymous, web_app):
    response = anonymous.get("/api/nope/")
    assert response.status_code == 404
    assert b"<title>Muxpay</title>" not in response.content


@pytest.mark.django_db
def test_responses_carry_basic_security_headers(anonymous):
    response = anonymous.get("/api/network/")
    assert response["X-Content-Type-Options"] == "nosniff"
    assert response["X-Frame-Options"] == "DENY"
    assert response["Referrer-Policy"] == "same-origin"


@pytest.mark.django_db
def test_registering_vaults_is_rate_limited_per_client(anonymous, monkeypatch):
    """Registering is public, so one client must not be able to fill the server with vaults."""
    cache.clear()
    monkeypatch.setattr(RegisterThrottle, "rate", "2/hour")
    monkeypatch.setattr(views, "testnet", lambda: pytest.fail("a throttled request must not reach the chain"))
    statuses = [
        anonymous.post("/api/vaults/", {"contract_id": "nonsense"}, format="json").status_code for _ in range(3)
    ]
    assert statuses == [400, 400, 429]
    # Another client is not affected.
    other = anonymous.post("/api/vaults/", {"contract_id": "nonsense"}, format="json", REMOTE_ADDR="10.0.0.9")
    assert other.status_code == 400
