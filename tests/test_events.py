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
