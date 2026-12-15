import pytest

from muxpay.reconcile import Deposit, Invoice, Reason, Refund, Status, reconcile

XLM = "CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC"
USDC = "CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA"
NOW = 1_800_000_000


def invoice(muxed_id=1, amount_due=100, token=XLM, expires_at=None):
    return Invoice(muxed_id=muxed_id, token=token, amount_due=amount_due, expires_at=expires_at)


def deposit(amount, muxed_id=1, token=XLM):
    return Deposit(
        tx_hash=f"tx-{amount}-{muxed_id}", ledger=1, token=token, sender="GPAYER", amount=amount, muxed_id=muxed_id
    )


def refund(amount, ref_id=1, token=XLM):
    return Refund(tx_hash=f"refund-{amount}", ledger=2, token=token, ref_id=ref_id, recipient="GPAYER", amount=amount)


@pytest.mark.parametrize(
    ("amounts", "status", "balance_due"),
    [
        ([], Status.PENDING, 100),
        ([40], Status.PARTIAL, 60),
        ([100], Status.PAID, 0),
        ([40, 60], Status.PAID, 0),
        ([130], Status.OVERPAID, -30),
    ],
)
def test_status_follows_amount_received(amounts, status, balance_due):
    state = reconcile([invoice()], [deposit(a) for a in amounts]).state(1)
    assert (state.status, state.balance_due, state.received) == (status, balance_due, sum(amounts))
    assert len(state.deposits) == len(amounts)


def test_deposits_are_matched_by_muxed_id():
    book = reconcile([invoice(1), invoice(2)], [deposit(100, muxed_id=2)])
    assert book.state(1).status is Status.PENDING
    assert book.state(2).status is Status.PAID
    assert book.unmatched == ()


@pytest.mark.parametrize(
    ("stray", "reason"),
    [
        (deposit(100, muxed_id=None), Reason.NO_ID),
        (deposit(100, muxed_id=999), Reason.UNKNOWN_ID),
        (deposit(100, token=USDC), Reason.WRONG_TOKEN),
    ],
)
def test_stray_deposits_are_set_aside_and_never_counted(stray, reason):
    book = reconcile([invoice()], [stray])
    assert [(u.deposit, u.reason) for u in book.unmatched] == [(stray, reason)]
    assert book.state(1).status is Status.PENDING


def test_refunding_the_excess_settles_an_overpaid_invoice():
    state = reconcile([invoice()], [deposit(130)], [refund(30)]).state(1)
    assert (state.status, state.net, state.refunded) == (Status.PAID, 100, 30)


def test_full_refund():
    assert reconcile([invoice()], [deposit(100)], [refund(100)]).state(1).status is Status.REFUNDED


def test_refunds_for_other_invoices_or_tokens_are_ignored():
    book = reconcile([invoice()], [deposit(100)], [refund(100, ref_id=2), refund(100, token=USDC)])
    assert book.state(1).status is Status.PAID


@pytest.mark.parametrize(
    ("amounts", "now", "status"),
    [
        ([], NOW + 1, Status.EXPIRED),
        ([40], NOW + 1, Status.EXPIRED),
        ([100], NOW + 1, Status.PAID),
        ([], NOW, Status.PENDING),
        ([], None, Status.PENDING),
    ],
)
def test_unsettled_invoices_expire(amounts, now, status):
    book = reconcile([invoice(expires_at=NOW)], [deposit(a) for a in amounts], now=now)
    assert book.state(1).status is status
