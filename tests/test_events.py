import pytest
from factories import OTHER_CONTRACT, PAYER, VAULT, XLM, event, muxed_value, refunded, transfer
from stellar_sdk import scval

from muxpay.addresses import deposit_address
from muxpay.events import parse_event, vault_filters
from muxpay.reconcile import Deposit, Refund


def test_transfer_to_muxed_address_is_a_deposit_with_its_id():
    assert parse_event(transfer(500, muxed_id=1001), VAULT) == Deposit(
        tx_hash="abc123", ledger=100, token=XLM, sender=PAYER, amount=500, muxed_id=1001
    )


def test_transfer_to_plain_address_is_a_deposit_without_id():
    assert parse_event(transfer(500), VAULT) == Deposit(
        tx_hash="abc123", ledger=100, token=XLM, sender=PAYER, amount=500, muxed_id=None
    )


def test_sep41_transfer_without_asset_topic():
    assert parse_event(transfer(500, asset_topic=False), VAULT).amount == 500


def test_mint_to_vault_is_a_deposit_without_sender():
    minted = event(XLM, [scval.to_symbol("mint"), scval.to_address(VAULT)], muxed_value(70, 5))
    assert parse_event(minted, VAULT) == Deposit(
        tx_hash="abc123", ledger=100, token=XLM, sender=None, amount=70, muxed_id=5
    )


def test_transfers_to_other_addresses_are_ignored():
    assert parse_event(transfer(to=OTHER_CONTRACT), VAULT) is None
    assert parse_event(transfer(to=PAYER), VAULT) is None


def test_vault_refund_event():
    assert parse_event(refunded(30, ref_id=1001), VAULT) == Refund(
        tx_hash="abc123", ledger=100, token=XLM, ref_id=1001, recipient=PAYER, amount=30
    )


def test_refund_event_from_another_contract_is_ignored():
    assert parse_event(refunded(contract_id=OTHER_CONTRACT), VAULT) is None


def test_other_events_are_ignored():
    swept = event(VAULT, [scval.to_symbol("swept"), scval.to_address(XLM)], scval.to_void())
    assert parse_event(swept, VAULT) is None


def test_filters_use_the_plain_vault_address_not_a_muxed_one():
    token_filter, refund_filter = vault_filters(VAULT)
    assert all(scval.to_address(VAULT).to_xdr() in topics for topics in token_filter.topics)
    assert all(scval.to_address(deposit_address(VAULT, 1)).to_xdr() not in topics for topics in token_filter.topics)
    assert refund_filter.contract_ids == [VAULT]


# --- events from contracts that do not follow the token standard ---------------------
# Anyone can deploy a contract that emits a `transfer` to the vault with any payload, so a
# malformed event must be set aside, never raise: one bad event would stop the watcher.

TRANSFER_TOPICS = [scval.to_symbol("transfer"), scval.to_address(PAYER), scval.to_address(VAULT)]


def amount_map(**entries):
    return scval.to_map({scval.to_symbol(key): value for key, value in entries.items()})


@pytest.mark.parametrize(
    "value",
    [
        scval.to_string("lots"),
        scval.to_void(),
        scval.to_bool(True),
        scval.to_int128(0),
        scval.to_int128(-5),
        amount_map(to_muxed_id=scval.to_uint64(7)),
        amount_map(amount=scval.to_string("500")),
        amount_map(amount=scval.to_int128(-1), to_muxed_id=scval.to_uint64(7)),
    ],
    ids=["text", "void", "bool", "zero", "negative", "no-amount", "text-amount", "negative-in-map"],
)
def test_transfer_with_a_malformed_amount_is_ignored(value):
    assert parse_event(event(OTHER_CONTRACT, TRANSFER_TOPICS, value), VAULT) is None


@pytest.mark.parametrize(
    "topics",
    [
        [scval.to_symbol("transfer"), scval.to_string("someone"), scval.to_address(VAULT)],
        [scval.to_symbol("transfer"), scval.to_address(PAYER), scval.to_string(VAULT)],
        [scval.to_symbol("mint"), scval.to_uint64(1)],
        [scval.to_uint64(1), scval.to_address(PAYER), scval.to_address(VAULT)],
    ],
    ids=["sender-not-address", "recipient-not-address", "mint-to-number", "kind-not-symbol"],
)
def test_transfer_with_malformed_topics_is_ignored(topics):
    assert parse_event(event(OTHER_CONTRACT, topics, scval.to_int128(500)), VAULT) is None


@pytest.mark.parametrize(
    "muxed_id",
    [scval.to_string("order-7"), scval.to_bytes(b"\x01" * 32), scval.to_int128(-1), scval.to_bool(True)],
    ids=["text", "bytes", "negative", "bool"],
)
def test_deposit_with_an_id_that_is_not_u64_is_kept_without_id(muxed_id):
    """The money did arrive, so the deposit is recorded; it just cannot name an invoice."""
    value = amount_map(amount=scval.to_int128(500), to_muxed_id=muxed_id)
    deposit = parse_event(event(XLM, TRANSFER_TOPICS, value), VAULT)
    assert (deposit.amount, deposit.muxed_id) == (500, None)


@pytest.mark.parametrize(
    "value",
    [
        scval.to_int128(30),
        amount_map(amount=scval.to_int128(30)),
        amount_map(amount=scval.to_int128(30), to=scval.to_string("someone")),
        amount_map(amount=scval.to_int128(0), to=scval.to_address(PAYER)),
    ],
    ids=["bare-amount", "no-recipient", "recipient-not-address", "zero"],
)
def test_malformed_refund_event_is_ignored(value):
    topics = [scval.to_symbol("refunded"), scval.to_address(XLM), scval.to_uint64(7)]
    assert parse_event(event(VAULT, topics, value), VAULT) is None
