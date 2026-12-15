"""Builders for RPC events as the SDK returns them."""

from stellar_sdk import scval
from stellar_sdk.soroban_rpc import EventInfo

VAULT = "CDKOD7DVXJ4FECCFR23FZ3Q4XDMFEFQU3Y5FL4HSYS7P3SZNOI5ABU6Z"
OTHER_CONTRACT = "CAWQLIFDRMCN7HHS2ZGX6ZQYKN7YBI3MOB445DDEEWT7KKDQMPC3CXAG"
XLM = "CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC"
USDC = "CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA"
PAYER = "GCUJPMWOEKBKECOMKQIYIV6G3QHFT2FPLXT3X54WJ24BZETMCGOBFLRF"


def event(contract_id, topics, value, event_id="0000000429496729600-0000000001", tx_hash="abc123", ledger=100):
    return EventInfo.model_validate(
        {
            "type": "contract",
            "ledger": ledger,
            "ledgerClosedAt": "2026-12-15T00:00:00Z",
            "contractId": contract_id,
            "id": event_id,
            "topic": [topic.to_xdr() for topic in topics],
            "value": value.to_xdr(),
            "operationIndex": 0,
            "transactionIndex": 0,
            "txHash": tx_hash,
        }
    )


def muxed_value(amount, muxed_id):
    return scval.to_map(
        {scval.to_symbol("amount"): scval.to_int128(amount), scval.to_symbol("to_muxed_id"): scval.to_uint64(muxed_id)}
    )


def transfer(amount=500, muxed_id=None, to=VAULT, token=XLM, asset_topic=True, **kwargs):
    """A token `transfer` event. With `muxed_id`, the payment went to a W... address."""
    topics = [scval.to_symbol("transfer"), scval.to_address(PAYER), scval.to_address(to)]
    if asset_topic:
        topics.append(scval.to_string("native"))
    value = scval.to_int128(amount) if muxed_id is None else muxed_value(amount, muxed_id)
    return event(token, topics, value, **kwargs)


def refunded(amount=30, ref_id=1001, contract_id=VAULT, token=XLM, **kwargs):
    """A vault `refunded` event."""
    topics = [scval.to_symbol("refunded"), scval.to_address(token), scval.to_uint64(ref_id)]
    value = scval.to_map(
        {scval.to_symbol("amount"): scval.to_int128(amount), scval.to_symbol("to"): scval.to_address(PAYER)}
    )
    return event(contract_id, topics, value, **kwargs)
