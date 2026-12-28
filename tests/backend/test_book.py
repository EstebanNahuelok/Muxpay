from types import SimpleNamespace

import pytest
from factories import OTHER_CONTRACT, PAYER, XLM, refunded, transfer

from billing.book import current_book, ingest, sync
from billing.models import Deposit, Refund

U64_MAX = 2**64 - 1


class FakeNet:
    """Yields scripted event pages and records how it was asked to resume."""

    def __init__(self, *pages):
        self.pages = pages
        self.calls = []

    def event_pages(self, filters, start_ledger=None, cursor=None):
        self.calls.append({"start_ledger": start_ledger, "cursor": cursor})
        for page in self.pages:
            if isinstance(page, Exception):
                raise page
            yield page


def page(events, cursor):
    return SimpleNamespace(events=events, cursor=cursor)


def test_ingest_stores_deposits_and_refunds(vault):
    events = [
        transfer(500, muxed_id=7, event_id="e1", tx_hash="t1", ledger=101),
        refunded(30, ref_id=7, event_id="e2", tx_hash="t2", ledger=102),
    ]
    assert ingest(events, vault) == 2

    deposit, refund = Deposit.objects.get(), Refund.objects.get()
    assert (deposit.tx_hash, deposit.ledger, deposit.token, deposit.sender) == ("t1", 101, XLM, PAYER)
    assert (deposit.amount, deposit.muxed_id) == (500, 7)
    assert (refund.tx_hash, refund.ref_id, refund.recipient, refund.amount) == ("t2", 7, PAYER, 30)


def test_ingest_is_idempotent(vault):
    events = [transfer(500, muxed_id=7, event_id="e1"), refunded(event_id="e2")]
    ingest(events, vault)
    assert ingest(events, vault) == 0
    assert (Deposit.objects.count(), Refund.objects.count()) == (1, 1)


def test_ingest_ignores_events_that_are_not_about_the_vault(vault):
    events = [transfer(to=OTHER_CONTRACT, event_id="e1"), refunded(contract_id=OTHER_CONTRACT, event_id="e2")]
    assert ingest(events, vault) == 0


def test_deposit_without_id_is_stored_without_id(vault):
    ingest([transfer(500, event_id="e1")], vault)
    assert Deposit.objects.get().muxed_id is None


def test_u64_ids_keep_every_digit(vault):
    ingest([transfer(500, muxed_id=U64_MAX, event_id="e1")], vault)
    assert Deposit.objects.get(muxed_id=U64_MAX).muxed_id == U64_MAX


def test_book_matches_stored_deposits_to_invoices(vault, make_invoice, make_deposit):
    row = make_invoice(amount_due=100)
    make_deposit(100, muxed_id=row.number)
    make_deposit(5)
    book = current_book(vault)
    assert book.state(row.number).status.value == "paid"
    assert [u.reason.value for u in book.unmatched] == ["no_id"]


def test_first_sync_starts_at_the_vaults_start_ledger(vault):
    net = FakeNet(page([transfer(event_id="e1")], "cursor-1"))
    assert sync(net, vault) == 1
    assert net.calls == [{"start_ledger": 100, "cursor": None}]
    vault.refresh_from_db()
    assert vault.cursor == "cursor-1"
    assert vault.synced_at is not None


def test_later_syncs_resume_from_the_saved_cursor(vault):
    sync(FakeNet(page([], "cursor-1")), vault)
    net = FakeNet(page([transfer(event_id="e2")], "cursor-2"))
    assert sync(net, vault) == 1
    assert net.calls == [{"start_ledger": None, "cursor": "cursor-1"}]


def test_interrupted_sync_keeps_the_pages_it_finished(vault):
    net = FakeNet(page([transfer(event_id="e1")], "cursor-1"), ConnectionError("rpc went away"))
    with pytest.raises(ConnectionError):
        sync(net, vault)
    vault.refresh_from_db()
    assert vault.cursor == "cursor-1"
    assert Deposit.objects.count() == 1


def test_a_malformed_event_does_not_hide_the_good_ones_around_it(vault):
    from factories import event
    from stellar_sdk import scval

    topics = [scval.to_symbol("transfer"), scval.to_address(PAYER), scval.to_address(vault.contract_id)]
    junk = event(OTHER_CONTRACT, topics, scval.to_string("lots"), event_id="e2")
    events = [transfer(500, muxed_id=7, event_id="e1"), junk, transfer(40, muxed_id=8, event_id="e3")]
    assert ingest(events, vault) == 2
    assert sorted(Deposit.objects.values_list("amount", flat=True)) == [40, 500]
