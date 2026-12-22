"""Stores chain events and builds the merchant's book from them."""

import time
from collections.abc import Iterable

from django.db import transaction
from django.utils import timezone
from stellar_sdk.soroban_rpc import EventInfo

from muxpay import reconcile
from muxpay.chain import Testnet
from muxpay.events import parse_event, vault_filters

from .models import Deposit, Refund, Vault


def current_book(vault: Vault, now: int | None = None) -> reconcile.Book:
    invoices = [
        reconcile.Invoice(
            muxed_id=row.number,
            token=row.token,
            amount_due=row.amount_due,
            expires_at=int(row.expires_at.timestamp()) if row.expires_at else None,
        )
        for row in vault.invoices.all()
    ]
    deposits = [
        reconcile.Deposit(row.tx_hash, row.ledger, row.token, row.sender, row.amount, row.muxed_id)
        for row in vault.deposits.all()
    ]
    refunds = [
        reconcile.Refund(row.tx_hash, row.ledger, row.token, row.ref_id, row.recipient, row.amount)
        for row in vault.refunds.all()
    ]
    return reconcile.reconcile(invoices, deposits, refunds, now=int(time.time()) if now is None else now)


def ingest(events: Iterable[EventInfo], vault: Vault) -> int:
    """Stores the deposits and refunds among `events`. Returns how many were new."""
    added = 0
    for event in events:
        record = parse_event(event, vault.contract_id)
        common = {
            "vault": vault,
            "tx_hash": event.transaction_hash,
            "ledger": event.ledger,
            "closed_at": event.ledger_close_at,
        }
        if isinstance(record, reconcile.Deposit):
            fields = {"token": record.token, "sender": record.sender, "amount": record.amount}
            _, created = Deposit.objects.get_or_create(
                event_id=event.id, defaults={**common, **fields, "muxed_id": record.muxed_id}
            )
        elif isinstance(record, reconcile.Refund):
            fields = {"token": record.token, "recipient": record.recipient, "amount": record.amount}
            _, created = Refund.objects.get_or_create(
                event_id=event.id, defaults={**common, **fields, "ref_id": record.ref_id}
            )
        else:
            continue
        added += created
    return added


def sync(net: Testnet, vault: Vault) -> int:
    """Reads the vault's events from where the last sync stopped up to the tip.

    The cursor is saved with each page, so an interrupted sync resumes without gaps.
    """
    resume = {"cursor": vault.cursor} if vault.cursor else {"start_ledger": vault.start_ledger}
    added = 0
    for page in net.event_pages(vault_filters(vault.contract_id), **resume):
        with transaction.atomic():
            added += ingest(page.events, vault)
            vault.cursor = page.cursor
            vault.synced_at = timezone.now()
            vault.save(update_fields=["cursor", "synced_at"])
    return added
