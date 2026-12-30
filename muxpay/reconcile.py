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


# A refund names what it pays back with a u64. Payments without an id are refunded under 0,
# which is why invoices are numbered from 1.
NO_ID_REF = 0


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
    refunded: int = 0

    @property
    def remaining(self) -> int:
        return self.deposit.amount - self.refunded

    @property
    def ref_id(self) -> int:
        """The reference a refund of this deposit carries."""
        return NO_ID_REF if self.deposit.muxed_id is None else self.deposit.muxed_id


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

    # A refund counts for the invoice it names; any other pays back stray deposits.
    refunded: dict[int, int] = defaultdict(int)
    stray_refunds: dict[tuple[str, int], int] = defaultdict(int)
    for refund in refunds:
        invoice = by_id.get(refund.ref_id)
        if invoice is not None and invoice.token == refund.token:
            refunded[invoice.muxed_id] += refund.amount
        else:
            stray_refunds[(refund.token, refund.ref_id)] += refund.amount
    unmatched = _refund_strays(unmatched, stray_refunds)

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


def _refund_strays(unmatched: list[UnmatchedDeposit], refunds: dict[tuple[str, int], int]) -> list[UnmatchedDeposit]:
    """Spreads each refund over the stray deposits of its token and id, oldest first."""
    paid_back: dict[int, int] = {}
    for index in sorted(range(len(unmatched)), key=lambda i: unmatched[i].deposit.ledger):
        stray = unmatched[index]
        key = (stray.deposit.token, stray.ref_id)
        paid_back[index] = min(stray.deposit.amount, refunds.get(key, 0))
        refunds[key] = refunds.get(key, 0) - paid_back[index]
    return [UnmatchedDeposit(stray.deposit, stray.reason, paid_back[index]) for index, stray in enumerate(unmatched)]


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
