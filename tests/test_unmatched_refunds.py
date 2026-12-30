"""Refunds of payments that match no invoice.

The vault's refund carries a u64 reference. A refund is counted against an invoice when the
reference and the token name one; otherwise it pays back stray deposits of that token sent
to that id, oldest first. Payments without an id use reference 0.
"""

from muxpay.reconcile import NO_ID_REF, Deposit, Invoice, Reason, Refund, Status, reconcile

XLM = "CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC"
USDC = "CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA"


def deposit(amount, muxed_id=None, token=XLM, ledger=1):
    return Deposit(f"tx-{amount}-{muxed_id}-{ledger}", ledger, token, "GPAYER", amount, muxed_id)


def refund(amount, ref_id=NO_ID_REF, token=XLM):
    return Refund(f"refund-{amount}-{ref_id}", 9, token, ref_id, "GPAYER", amount)


def strays(book):
    return [(u.reason, u.deposit.amount, u.refunded, u.remaining) for u in book.unmatched]


def test_a_stray_deposit_starts_with_nothing_refunded():
    book = reconcile([], [deposit(30)])
    assert strays(book) == [(Reason.NO_ID, 30, 0, 30)]


def test_refund_with_reference_zero_pays_back_a_deposit_without_id():
    book = reconcile([], [deposit(30)], [refund(30)])
    assert strays(book) == [(Reason.NO_ID, 30, 30, 0)]


def test_partial_refund_leaves_the_rest_to_refund():
    book = reconcile([], [deposit(30)], [refund(10)])
    assert strays(book) == [(Reason.NO_ID, 30, 10, 20)]


def test_refund_with_an_unknown_id_pays_back_deposits_sent_to_that_id():
    deposits = [deposit(30, muxed_id=77), deposit(5, muxed_id=78), deposit(8)]
    book = reconcile([], deposits, [refund(30, ref_id=77)])
    assert strays(book) == [(Reason.UNKNOWN_ID, 30, 30, 0), (Reason.UNKNOWN_ID, 5, 0, 5), (Reason.NO_ID, 8, 0, 8)]


def test_refunds_fill_the_oldest_deposit_first():
    deposits = [deposit(10, ledger=5), deposit(10, ledger=2), deposit(10, ledger=8)]
    book = reconcile([], deposits, [refund(15)])
    by_ledger = {u.deposit.ledger: u.refunded for u in book.unmatched}
    assert by_ledger == {2: 10, 5: 5, 8: 0}


def test_several_refunds_add_up():
    book = reconcile([], [deposit(30)], [refund(10), refund(15)])
    assert strays(book) == [(Reason.NO_ID, 30, 25, 5)]


def test_refunding_more_than_arrived_never_shows_a_negative_remainder():
    book = reconcile([], [deposit(30)], [refund(50)])
    assert strays(book) == [(Reason.NO_ID, 30, 30, 0)]


def test_refund_in_another_token_does_not_touch_the_deposit():
    book = reconcile([], [deposit(30)], [refund(30, token=USDC)])
    assert strays(book) == [(Reason.NO_ID, 30, 0, 30)]


def test_wrong_token_deposit_is_refunded_in_the_token_it_was_paid_in():
    invoice = Invoice(muxed_id=1, token=XLM, amount_due=100)
    book = reconcile([invoice], [deposit(40, muxed_id=1, token=USDC)], [refund(40, ref_id=1, token=USDC)])
    assert strays(book) == [(Reason.WRONG_TOKEN, 40, 40, 0)]
    assert (book.state(1).status, book.state(1).refunded) == (Status.PENDING, 0)


def test_a_refund_that_names_an_invoice_counts_for_the_invoice_not_for_strays():
    invoice = Invoice(muxed_id=1, token=XLM, amount_due=100)
    deposits = [deposit(130, muxed_id=1), deposit(30)]
    book = reconcile([invoice], deposits, [refund(30, ref_id=1)])
    assert (book.state(1).status, book.state(1).refunded) == (Status.PAID, 30)
    assert strays(book) == [(Reason.NO_ID, 30, 0, 30)]
