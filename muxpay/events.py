"""Turns Soroban RPC events into deposits and refunds for one vault."""

from stellar_sdk import Address, scval
from stellar_sdk.soroban_rpc import EventFilter, EventFilterType, EventInfo

from .reconcile import Deposit, Refund

ANY = "*"


def _symbol(name: str) -> str:
    return scval.to_symbol(name).to_xdr()


def vault_filters(vault: str) -> list[EventFilter]:
    """Filters for everything the book needs: token payments into the vault from any
    token contract, and the vault's own refund events."""
    to_vault = scval.to_address(vault).to_xdr()
    transfer, mint = _symbol("transfer"), _symbol("mint")
    return [
        EventFilter(
            event_type=EventFilterType.CONTRACT,
            topics=[
                [transfer, ANY, to_vault],
                [transfer, ANY, to_vault, ANY],
                [mint, to_vault],
                [mint, to_vault, ANY],
            ],
        ),
        EventFilter(
            event_type=EventFilterType.CONTRACT,
            contract_ids=[vault],
            topics=[[_symbol("refunded"), ANY, ANY]],
        ),
    ]


U64_MAX = 2**64 - 1


def _is_int(value) -> bool:
    return isinstance(value, int) and not isinstance(value, bool)


def _address(value) -> str | None:
    return value.address if isinstance(value, Address) else None


def parse_event(event: EventInfo, vault: str) -> Deposit | Refund | None:
    """A deposit into `vault`, a refund out of it, or None for anything else.

    Any contract can emit an event named `transfer` with any payload, so nothing here is
    trusted to have the standard shape: an event that does not have it is set aside.
    """
    try:
        topics = [scval.to_native(topic) for topic in event.topic]
        data = scval.to_native(event.value)
    except (ValueError, TypeError, NotImplementedError):
        return None
    kind = topics[0] if topics else None

    if kind == "refunded" and event.contract_id == vault and len(topics) == 3:
        token, ref_id = _address(topics[1]), topics[2]
        recipient = _address(data.get("to")) if isinstance(data, dict) else None
        amount = data.get("amount") if isinstance(data, dict) else None
        if token is None or recipient is None or not _is_int(ref_id) or not _is_int(amount) or amount <= 0:
            return None
        return Refund(event.transaction_hash, event.ledger, token, ref_id, recipient, amount)

    if kind == "transfer" and len(topics) >= 3:
        sender, recipient = _address(topics[1]), _address(topics[2])
        if sender is None:
            return None
    elif kind == "mint" and len(topics) >= 2:
        sender, recipient = None, _address(topics[1])
    else:
        return None
    if recipient != vault:
        return None

    # A payment to a muxed address carries a map; a payment to a plain address, a bare amount.
    amount, muxed_id = (data.get("amount"), data.get("to_muxed_id")) if isinstance(data, dict) else (data, None)
    if not _is_int(amount) or amount <= 0:
        return None
    # Invoice ids are u64. Any other id cannot name an invoice, but the money did arrive.
    if not (_is_int(muxed_id) and 0 <= muxed_id <= U64_MAX):
        muxed_id = None
    return Deposit(
        tx_hash=event.transaction_hash,
        ledger=event.ledger,
        token=event.contract_id,
        sender=sender,
        amount=amount,
        muxed_id=muxed_id,
    )
