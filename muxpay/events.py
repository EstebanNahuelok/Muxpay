"""Turns Soroban RPC events into deposits and refunds for one vault."""

from stellar_sdk import scval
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


def parse_event(event: EventInfo, vault: str) -> Deposit | Refund | None:
    """A deposit into `vault`, a refund out of it, or None for anything else."""
    topics = [scval.to_native(topic) for topic in event.topic]
    data = scval.to_native(event.value)
    kind = topics[0] if topics else None

    if kind == "refunded" and event.contract_id == vault and len(topics) == 3:
        return Refund(
            tx_hash=event.transaction_hash,
            ledger=event.ledger,
            token=topics[1].address,
            ref_id=topics[2],
            recipient=data["to"].address,
            amount=data["amount"],
        )

    if kind == "transfer" and len(topics) >= 3:
        sender, recipient = topics[1].address, topics[2].address
    elif kind == "mint" and len(topics) >= 2:
        sender, recipient = None, topics[1].address
    else:
        return None
    if recipient != vault:
        return None

    # A payment to a muxed address carries a map; a payment to a plain address, a bare amount.
    amount, muxed_id = (data["amount"], data.get("to_muxed_id")) if isinstance(data, dict) else (data, None)
    return Deposit(
        tx_hash=event.transaction_hash,
        ledger=event.ledger,
        token=event.contract_id,
        sender=sender,
        amount=amount,
        muxed_id=muxed_id,
    )
