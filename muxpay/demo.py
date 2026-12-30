"""End-to-end demo on testnet. No secrets needed: every account is new and funded by friendbot.

Deploys a vault, creates invoices, takes five payments (exact, short, over, without id and
with an unknown id), rebuilds the merchant's book from chain events, then exercises the
custody rules. Exits non-zero if anything differs from what the README claims.

Run: python -m muxpay.demo
"""

import sys
import time
from collections.abc import Callable

from stellar_sdk import Keypair, scval
from stellar_sdk.exceptions import PrepareTransactionException

from .addresses import deposit_address
from .chain import NATIVE_TOKEN, Testnet, tx_url
from .events import parse_event, vault_filters
from .reconcile import NO_ID_REF, Book, Deposit, Invoice, Refund, reconcile

XLM = 10_000_000
UNKNOWN_ID = 9999

transactions: list[tuple[str, str]] = []
failures: list[str] = []


def xlm(stroops: int) -> str:
    return f"{stroops / XLM:g} XLM"


def step(title: str) -> None:
    print(f"\n== {title}")


def record(label: str, tx_hash: str) -> None:
    transactions.append((label, tx_hash))
    print(f"   {label}\n     tx {tx_hash}")


def check(label: str, actual, expected) -> None:
    ok = actual == expected
    print(f"   [{'ok' if ok else 'FAIL'}] {label}: {actual}" + ("" if ok else f" (expected {expected})"))
    if not ok:
        failures.append(label)


def rejection(call: Callable[[], object]) -> str | None:
    """The contract's error if it rejects `call`, or None if the call goes through."""
    try:
        call()
    except PrepareTransactionException as e:
        return e.simulate_transaction_response.error.splitlines()[0]
    return None


def pay(net: Testnet, payer: Keypair, to: str, amount: int) -> str:
    args = [scval.to_address(payer.public_key), scval.to_address(to), scval.to_int128(amount)]
    return net.invoke(payer, NATIVE_TOKEN, "transfer", args)


def load_book(net: Testnet, vault: str, start_ledger: int, invoices: list[Invoice], expected: int) -> Book:
    """Rebuilds the book from chain events, waiting until RPC has indexed `expected` of them."""
    for _ in range(20):
        events = net.events(start_ledger, vault_filters(vault))
        records = [r for r in (parse_event(e, vault) for e in events) if r is not None]
        if len(records) >= expected:
            deposits = [r for r in records if isinstance(r, Deposit)]
            refunds = [r for r in records if isinstance(r, Refund)]
            return reconcile(invoices, deposits, refunds)
        time.sleep(2)
    raise TimeoutError(f"RPC returned fewer than {expected} events for the vault")


def print_book(book: Book, vault: str) -> None:
    print(f"   {'id':<6}{'due':<9}{'received':<10}{'refunded':<10}{'status':<10}deposit address")
    for state in book.invoices:
        invoice = state.invoice
        print(
            f"   {invoice.muxed_id:<6}{xlm(invoice.amount_due):<9}{xlm(state.received):<10}"
            f"{xlm(state.refunded):<10}{state.status.value:<10}{deposit_address(vault, invoice.muxed_id)}"
        )
    for stray in book.unmatched:
        deposit = stray.deposit
        refunded = f", {xlm(stray.refunded)} refunded" if stray.refunded else ""
        print(f"   unmatched: {xlm(deposit.amount)} from {deposit.sender} ({stray.reason.value}{refunded})")


def main() -> int:
    net = Testnet()

    step("1. Accounts (new, funded by friendbot)")
    owner, operator, treasury, alice, bob = (net.funded_account() for _ in range(5))
    for name, keypair in [("owner", owner), ("operator", operator), ("treasury", treasury)]:
        print(f"   {name:<9}{keypair.public_key}")

    step("2. Deploy the vault")
    start_ledger = net.latest_ledger()
    vault = net.deploy_vault(owner, operator.public_key, treasury.public_key)
    print(f"   vault    {vault}")

    step("3. Invoices: one W... address each, no transaction needed")
    invoices = [Invoice(muxed_id, NATIVE_TOKEN, 10 * XLM) for muxed_id in (1001, 1002, 1003, 1004)]
    for invoice in invoices:
        print(f"   #{invoice.muxed_id}  {xlm(invoice.amount_due)}  {deposit_address(vault, invoice.muxed_id)}")

    step("4. Payments")
    record("alice pays 10 XLM to #1001 (exact)", pay(net, alice, deposit_address(vault, 1001), 10 * XLM))
    record("bob pays 4 XLM to #1002 (short)", pay(net, bob, deposit_address(vault, 1002), 4 * XLM))
    record("alice pays 12 XLM to #1003 (over)", pay(net, alice, deposit_address(vault, 1003), 12 * XLM))
    record("bob pays 3 XLM to the plain C... address (no id)", pay(net, bob, vault, 3 * XLM))
    record("bob pays 1 XLM to an id nobody issued", pay(net, bob, deposit_address(vault, UNKNOWN_ID), 1 * XLM))

    step("5. The book, rebuilt from chain events")
    book = load_book(net, vault, start_ledger, invoices, expected=5)
    print_book(book, vault)
    check("#1001", book.state(1001).status.value, "paid")
    check("#1002", book.state(1002).status.value, "partial")
    check("#1003", book.state(1003).status.value, "overpaid")
    check("#1004", book.state(1004).status.value, "pending")
    check("unmatched", sorted(u.reason.value for u in book.unmatched), ["no_id", "unknown_id"])
    check("vault balance", xlm(net.balance(NATIVE_TOKEN, vault)), "30 XLM")

    step("6. Custody rules")
    token = scval.to_address(NATIVE_TOKEN)
    treasury_before = net.balance(NATIVE_TOKEN, treasury.public_key)

    def refund(amount: int, to: Keypair = alice, ref_id: int = 1003) -> str:
        args = [token, scval.to_address(to.public_key), scval.to_int128(amount), scval.to_uint64(ref_id)]
        return net.invoke(operator, vault, "refund", args)

    record("operator sweeps 20 XLM", net.invoke(operator, vault, "sweep", [token, scval.to_int128(20 * XLM)]))
    check("treasury received", xlm(net.balance(NATIVE_TOKEN, treasury.public_key) - treasury_before), "20 XLM")
    check("refund with no limit set is rejected", rejection(lambda: refund(2 * XLM)), "HostError: Error(Contract, #2)")
    limit = [token, scval.to_int128(5 * XLM)]
    record("owner allows 5 XLM of refunds per day", net.invoke(owner, vault, "set_refund_limit", limit))
    record("operator refunds alice's 2 XLM overpayment on #1003", refund(2 * XLM))
    record("operator refunds bob's 3 XLM payment that had no id", refund(3 * XLM, to=bob, ref_id=NO_ID_REF))
    check(
        "refund above the remaining limit is rejected",
        rejection(lambda: refund(1 * XLM)),
        "HostError: Error(Contract, #2)",
    )

    step("7. The book after the refunds")
    book = load_book(net, vault, start_ledger, invoices, expected=7)
    print_book(book, vault)
    check("#1003", book.state(1003).status.value, "paid")
    left = {stray.reason.value: xlm(stray.remaining) for stray in book.unmatched}
    check("left of the unmatched payments", left, {"no_id": "0 XLM", "unknown_id": "1 XLM"})
    check("vault balance", xlm(net.balance(NATIVE_TOKEN, vault)), "5 XLM")

    step("Transactions")
    for label, tx_hash in transactions:
        print(f"   {label}\n     {tx_url(tx_hash)}")

    if failures:
        print(f"\nFAILED: {', '.join(failures)}")
        return 1
    print(f"\nOK: vault {vault} behaves as documented")
    return 0


if __name__ == "__main__":
    sys.exit(main())
