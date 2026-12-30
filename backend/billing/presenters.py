"""JSON shapes of the API. Amounts are decimal strings in asset units (7 decimals)."""

from decimal import Decimal

from django.conf import settings

from muxpay.addresses import deposit_address
from muxpay.reconcile import InvoiceState, UnmatchedDeposit

from .models import Invoice

DECIMALS = 7
UNIT = 10**DECIMALS


def to_stroops(amount: Decimal) -> int:
    return int(amount.scaleb(DECIMALS))


def from_stroops(stroops: int) -> str:
    whole, fraction = divmod(abs(stroops), UNIT)
    text = f"{whole}.{fraction:0{DECIMALS}d}".rstrip("0").rstrip(".")
    return f"-{text}" if stroops < 0 else text


def asset_code(token: str) -> str | None:
    return next((code for code, contract in settings.MUXPAY_TOKENS.items() if contract == token), None)


def public_invoice_json(state: InvoiceState, row: Invoice) -> dict:
    """What a payer may see: enough to pay and to know whether the payment arrived."""
    return {
        "id": row.number,
        "vault": row.vault.contract_id,
        "deposit_address": deposit_address(row.vault.contract_id, row.number),
        "token": row.token,
        "asset": asset_code(row.token),
        "amount": from_stroops(row.amount_due),
        "balance_due": from_stroops(state.balance_due),
        "status": state.status.value,
        "description": row.description,
        "expires_at": row.expires_at.isoformat() if row.expires_at else None,
    }


def invoice_json(state: InvoiceState, row: Invoice) -> dict:
    return {
        **public_invoice_json(state, row),
        "received": from_stroops(state.received),
        "refunded": from_stroops(state.refunded),
        "created_at": row.created_at.isoformat(),
        "deposits": [
            {
                "tx_hash": deposit.tx_hash,
                "ledger": deposit.ledger,
                "sender": deposit.sender,
                "amount": from_stroops(deposit.amount),
            }
            for deposit in state.deposits
        ],
    }


def unmatched_json(unmatched: UnmatchedDeposit) -> dict:
    deposit = unmatched.deposit
    return {
        "tx_hash": deposit.tx_hash,
        "ledger": deposit.ledger,
        "token": deposit.token,
        "asset": asset_code(deposit.token),
        "sender": deposit.sender,
        "amount": from_stroops(deposit.amount),
        # A u64 does not fit a JSON number safely, so the id travels as text.
        "muxed_id": None if deposit.muxed_id is None else str(deposit.muxed_id),
        "reason": unmatched.reason.value,
        "refunded": from_stroops(unmatched.refunded),
        "remaining": from_stroops(unmatched.remaining),
        # What a refund of this payment must carry as its reference, as text like the id.
        "refund_ref": str(unmatched.ref_id),
    }
