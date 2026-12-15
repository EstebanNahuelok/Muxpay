from stellar_sdk import scval
from stellar_sdk.soroban_rpc import EventInfo

from muxpay.addresses import deposit_address
from muxpay.events import parse_event, vault_filters
from muxpay.reconcile import Deposit, Refund

VAULT = "CDKOD7DVXJ4FECCFR23FZ3Q4XDMFEFQU3Y5FL4HSYS7P3SZNOI5ABU6Z"
OTHER_CONTRACT = "CAWQLIFDRMCN7HHS2ZGX6ZQYKN7YBI3MOB445DDEEWT7KKDQMPC3CXAG"
XLM = "CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC"
PAYER = "GCUJPMWOEKBKECOMKQIYIV6G3QHFT2FPLXT3X54WJ24BZETMCGOBFLRF"


def event(contract_id, topics, value):
    return EventInfo.model_validate(
        {
            "type": "contract",
            "ledger": 100,
            "ledgerClosedAt": "2026-12-15T00:00:00Z",
            "contractId": contract_id,
            "id": "0000000429496729600-0000000001",
            "topic": [topic.to_xdr() for topic in topics],
            "value": value.to_xdr(),
            "operationIndex": 0,
            "transactionIndex": 0,
            "txHash": "abc123",
        }
    )


def transfer(to=VAULT, value=None, asset=True):
    topics = [scval.to_symbol("transfer"), scval.to_address(PAYER), scval.to_address(to)]
    if asset:
        topics.append(scval.to_string("native"))
    return event(XLM, topics, value if value is not None else scval.to_int128(500))


def muxed_value(amount, muxed_id):
    return scval.to_map(
        {scval.to_symbol("amount"): scval.to_int128(amount), scval.to_symbol("to_muxed_id"): scval.to_uint64(muxed_id)}
    )


def test_transfer_to_muxed_address_is_a_deposit_with_its_id():
    assert parse_event(transfer(value=muxed_value(500, 1001)), VAULT) == Deposit(
        tx_hash="abc123", ledger=100, token=XLM, sender=PAYER, amount=500, muxed_id=1001
    )


def test_transfer_to_plain_address_is_a_deposit_without_id():
    assert parse_event(transfer(), VAULT) == Deposit(
        tx_hash="abc123", ledger=100, token=XLM, sender=PAYER, amount=500, muxed_id=None
    )


def test_sep41_transfer_without_asset_topic():
    assert parse_event(transfer(asset=False), VAULT).amount == 500


def test_mint_to_vault_is_a_deposit_without_sender():
    minted = event(XLM, [scval.to_symbol("mint"), scval.to_address(VAULT)], muxed_value(70, 5))
    assert parse_event(minted, VAULT) == Deposit(
        tx_hash="abc123", ledger=100, token=XLM, sender=None, amount=70, muxed_id=5
    )


def test_transfers_to_other_addresses_are_ignored():
    assert parse_event(transfer(to=OTHER_CONTRACT), VAULT) is None
    assert parse_event(transfer(to=PAYER), VAULT) is None


def test_vault_refund_event():
    refunded = event(
        VAULT,
        [scval.to_symbol("refunded"), scval.to_address(XLM), scval.to_uint64(1001)],
        scval.to_map({scval.to_symbol("amount"): scval.to_int128(30), scval.to_symbol("to"): scval.to_address(PAYER)}),
    )
    assert parse_event(refunded, VAULT) == Refund(
        tx_hash="abc123", ledger=100, token=XLM, ref_id=1001, recipient=PAYER, amount=30
    )


def test_refund_event_from_another_contract_is_ignored():
    forged = event(
        OTHER_CONTRACT,
        [scval.to_symbol("refunded"), scval.to_address(XLM), scval.to_uint64(1001)],
        scval.to_map({scval.to_symbol("amount"): scval.to_int128(30), scval.to_symbol("to"): scval.to_address(PAYER)}),
    )
    assert parse_event(forged, VAULT) is None


def test_other_events_are_ignored():
    assert parse_event(event(VAULT, [scval.to_symbol("swept"), scval.to_address(XLM)], scval.to_void()), VAULT) is None


def test_filters_use_the_plain_vault_address_not_a_muxed_one():
    token_filter, refund_filter = vault_filters(VAULT)
    assert all(scval.to_address(VAULT).to_xdr() in topics for topics in token_filter.topics)
    assert all(scval.to_address(deposit_address(VAULT, 1)).to_xdr() not in topics for topics in token_filter.topics)
    assert refund_filter.contract_ids == [VAULT]
