"""Matches on-chain deposits and refunds to invoices. Pure functions, no I/O."""

from collections import defaultdict
from collections.abc import Iterable
from dataclasses import dataclass
from enum import Enum


@dataclass(frozen=True)
class Invoice:
    muxed_id: int
    token: str
    amount_due: int
    expires_at: int | None = None


@dataclass(frozen=True)
class Deposit:
    tx_hash: str
    ledger: int
    token: str
    sender: str | None
    amount: int
    muxed_id: int | None


@dataclass(frozen=True)
class Refund:
    tx_hash: str
    ledger: int
    token: str
    ref_id: int
    recipient: str
    amount: int


class Status(str, Enum):
    PENDING = "pending"
    PARTIAL = "partial"
    PAID = "paid"
    OVERPAID = "overpaid"
    REFUNDED = "refunded"
    EXPIRED = "expired"


class Reason(str, Enum):
    NO_ID = "no_id"
    UNKNOWN_ID = "unknown_id"
    WRONG_TOKEN = "wrong_token"


@dataclass(frozen=True)
class InvoiceState:
    invoice: Invoice
    status: Status
    received: int
    refunded: int
    deposits: tuple[Deposit, ...]

    @property
    def net(self) -> int:
        return self.received - self.refunded

    @property
    def balance_due(self) -> int:
        return self.invoice.amount_due - self.net


@dataclass(frozen=True)
class UnmatchedDeposit:
    deposit: Deposit
    reason: Reason


@dataclass(frozen=True)
class Book:
    invoices: tuple[InvoiceState, ...]
    unmatched: tuple[UnmatchedDeposit, ...]

    def state(self, muxed_id: int) -> InvoiceState:
        return next(s for s in self.invoices if s.invoice.muxed_id == muxed_id)


def reconcile(
    invoices: Iterable[Invoice],
    deposits: Iterable[Deposit],
    refunds: Iterable[Refund] = (),
    now: int | None = None,
) -> Book:
    """Builds the merchant's book. `now` (unix seconds) decides which invoices expired."""
    by_id = {invoice.muxed_id: invoice for invoice in invoices}
    matched: dict[int, list[Deposit]] = defaultdict(list)
    unmatched = []
    for deposit in deposits:
        invoice = by_id.get(deposit.muxed_id) if deposit.muxed_id is not None else None
        if deposit.muxed_id is None:
            unmatched.append(UnmatchedDeposit(deposit, Reason.NO_ID))
        elif invoice is None:
            unmatched.append(UnmatchedDeposit(deposit, Reason.UNKNOWN_ID))
        elif invoice.token != deposit.token:
            unmatched.append(UnmatchedDeposit(deposit, Reason.WRONG_TOKEN))
        else:
            matched[invoice.muxed_id].append(deposit)

    refunded: dict[int, int] = defaultdict(int)
    for refund in refunds:
        invoice = by_id.get(refund.ref_id)
        if invoice is not None and invoice.token == refund.token:
            refunded[invoice.muxed_id] += refund.amount

    states = []
    for invoice in by_id.values():
        received = sum(deposit.amount for deposit in matched[invoice.muxed_id])
        states.append(
            InvoiceState(
                invoice=invoice,
                status=_status(invoice, received, refunded[invoice.muxed_id], now),
                received=received,
                refunded=refunded[invoice.muxed_id],
                deposits=tuple(matched[invoice.muxed_id]),
            )
        )
    return Book(tuple(states), tuple(unmatched))


def _status(invoice: Invoice, received: int, refunded: int, now: int | None) -> Status:
    net = received - refunded
    if received and net <= 0:
        return Status.REFUNDED
    if net > invoice.amount_due:
        return Status.OVERPAID
    if net == invoice.amount_due:
        return Status.PAID
    if invoice.expires_at is not None and now is not None and now > invoice.expires_at:
        return Status.EXPIRED
    return Status.PARTIAL if net else Status.PENDING
