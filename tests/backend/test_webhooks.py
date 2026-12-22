import hashlib
import hmac
import json
from types import SimpleNamespace

import pytest
import requests

from billing import webhooks
from billing.book import current_book
from billing.models import Invoice
from billing.webhooks import SIGNATURE_HEADER, notify_changes, sign


@pytest.fixture
def outbox(monkeypatch, settings):
    """Captures webhook requests instead of sending them. Set `outbox.ok` to fail deliveries."""
    settings.MUXPAY_WEBHOOK_URL = "https://merchant.example/hooks"
    sent = SimpleNamespace(requests=[], ok=True)

    def post(url, data, headers, timeout):
        sent.requests.append(SimpleNamespace(url=url, body=data, headers=headers))
        return SimpleNamespace(ok=sent.ok)

    monkeypatch.setattr(webhooks.requests, "post", post)
    return sent


def test_signature_is_hmac_sha256_of_the_body():
    expected = hmac.new(b"hook-secret", b'{"a":1}', hashlib.sha256).hexdigest()
    assert sign(b'{"a":1}', "hook-secret") == f"sha256={expected}"


def test_status_change_is_sent_once_and_signed(outbox, vault, make_invoice, make_deposit):
    row = make_invoice(amount_due=100)
    assert notify_changes(current_book(vault), vault) == 0

    make_deposit(100, muxed_id=row.number)
    assert notify_changes(current_book(vault), vault) == 1
    assert notify_changes(current_book(vault), vault) == 0

    (request,) = outbox.requests
    payload = json.loads(request.body)
    assert request.url == "https://merchant.example/hooks"
    assert request.headers[SIGNATURE_HEADER] == sign(request.body, "hook-secret")
    assert payload["event"] == "invoice.updated"
    assert (payload["invoice"]["id"], payload["invoice"]["status"]) == (row.number, "paid")


def test_failed_delivery_is_retried(outbox, vault, make_invoice, make_deposit):
    row = make_invoice(amount_due=100)
    make_deposit(100, muxed_id=row.number)

    outbox.ok = False
    assert notify_changes(current_book(vault), vault) == 0
    assert Invoice.objects.get().notified_status == "pending"

    outbox.ok = True
    assert notify_changes(current_book(vault), vault) == 1
    assert Invoice.objects.get().notified_status == "paid"
    assert len(outbox.requests) == 2


def test_network_errors_count_as_failed_deliveries(monkeypatch, settings, vault, make_invoice, make_deposit):
    settings.MUXPAY_WEBHOOK_URL = "https://merchant.example/hooks"

    def post(*args, **kwargs):
        raise requests.ConnectionError("unreachable")

    monkeypatch.setattr(webhooks.requests, "post", post)
    row = make_invoice(amount_due=100)
    make_deposit(100, muxed_id=row.number)
    assert notify_changes(current_book(vault), vault) == 0
    assert Invoice.objects.get().notified_status == "pending"


def test_without_a_webhook_url_nothing_is_sent(monkeypatch, vault, make_invoice, make_deposit):
    monkeypatch.setattr(webhooks.requests, "post", lambda *a, **k: pytest.fail("no webhook is configured"))
    row = make_invoice(amount_due=100)
    make_deposit(100, muxed_id=row.number)
    assert notify_changes(current_book(vault), vault) == 0
    assert Invoice.objects.get().notified_status == "paid"
