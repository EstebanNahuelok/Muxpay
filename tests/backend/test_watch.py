from datetime import timedelta
from io import StringIO
from types import SimpleNamespace

import pytest
import requests
from django.core.management import call_command
from django.utils import timezone
from factories import transfer
from stellar_sdk.exceptions import SorobanRpcErrorResponse

from billing.management.commands import watch
from billing.models import Deposit, Invoice, Vault

STALE_CURSOR = SorobanRpcErrorResponse(-32600, "startLedger must be within the ledger range: 9000 - 9999")


class FakeNet:
    """An RPC that answers each sync with the next scripted outcome."""

    def __init__(self, *outcomes, oldest_ledger=9000):
        self.outcomes = list(outcomes)
        self.calls = []
        self.server = SimpleNamespace(get_health=lambda: SimpleNamespace(oldest_ledger=oldest_ledger))

    def event_pages(self, filters, start_ledger=None, cursor=None):
        self.calls.append({"start_ledger": start_ledger, "cursor": cursor})
        outcome = self.outcomes.pop(0)
        if isinstance(outcome, Exception):
            raise outcome
        yield outcome


def page(events, cursor="cursor-1"):
    return SimpleNamespace(events=events, cursor=cursor)


def run_once(monkeypatch, net) -> tuple[str, str]:
    monkeypatch.setattr(watch, "testnet", lambda: net)
    out, err = StringIO(), StringIO()
    call_command("watch", once=True, stdout=out, stderr=err)
    return out.getvalue(), err.getvalue()


@pytest.mark.django_db
def test_waits_for_a_vault(monkeypatch):
    out, _ = run_once(monkeypatch, FakeNet())
    assert "no vault registered" in out


def test_stores_new_events_and_updates_invoice_status(monkeypatch, make_invoice):
    row = make_invoice(amount_due=500)
    out, _ = run_once(monkeypatch, FakeNet(page([transfer(500, muxed_id=row.number)])))
    assert "1 new events" in out
    assert Deposit.objects.count() == 1
    assert Invoice.objects.get().notified_status == "paid"


def test_cursor_older_than_rpc_retention_restarts_from_the_oldest_ledger(monkeypatch, vault):
    vault.cursor = "ancient-cursor"
    vault.save()
    net = FakeNet(STALE_CURSOR, page([transfer()], "fresh-cursor"))
    _, err = run_once(monkeypatch, net)

    assert net.calls == [
        {"start_ledger": None, "cursor": "ancient-cursor"},
        {"start_ledger": 9000 + watch.RETENTION_MARGIN, "cursor": None},
    ]
    assert "may be missing" in err
    vault.refresh_from_db()
    assert vault.cursor == "fresh-cursor"
    assert Deposit.objects.count() == 1


@pytest.mark.parametrize(
    "failure",
    [requests.ConnectionError("rpc unreachable"), SorobanRpcErrorResponse(-32001, "processing limit")],
)
def test_transient_failures_do_not_stop_the_watcher(monkeypatch, vault, failure):
    _, err = run_once(monkeypatch, FakeNet(failure))
    assert "will retry" in err


def test_invalid_start_ledger_is_reported_not_swallowed_as_a_stale_cursor(monkeypatch, vault):
    net = FakeNet(STALE_CURSOR)
    _, err = run_once(monkeypatch, net)
    assert "will retry" in err
    assert len(net.calls) == 1


def test_one_failing_vault_does_not_block_the_others(monkeypatch, vault, other_vault):
    net = FakeNet(requests.ConnectionError("rpc unreachable"), page([transfer(to=other_vault.contract_id)]))
    out, err = run_once(monkeypatch, net)
    assert f"{vault.contract_id}: sync failed" in err
    assert f"{other_vault.contract_id}: 1 new events" in out
    assert Deposit.objects.get().vault == other_vault


def test_idle_vaults_are_read_less_often(vault, other_vault):
    now = timezone.now()
    Vault.objects.update(synced_at=now, seen_at=now - timedelta(hours=1))
    assert list(watch.due_vaults(everything=False)) == []

    Vault.objects.filter(pk=vault.pk).update(seen_at=now)
    assert list(watch.due_vaults(everything=False)) == [vault]

    Vault.objects.update(seen_at=None, synced_at=now - watch.IDLE_EVERY - timedelta(seconds=1))
    assert set(watch.due_vaults(everything=False)) == {vault, other_vault}


def test_an_unexpected_error_in_one_vault_does_not_stop_the_watcher(monkeypatch, vault, other_vault):
    net = FakeNet(RuntimeError("something nobody planned for"), page([transfer(to=other_vault.contract_id)]))
    out, err = run_once(monkeypatch, net)
    assert f"{vault.contract_id}: sync failed" in err
    assert f"{other_vault.contract_id}: 1 new events" in out
