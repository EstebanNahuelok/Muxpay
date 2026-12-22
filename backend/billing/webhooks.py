"""Tells the merchant's server when an invoice changes status."""

import hashlib
import hmac
import json
import logging

import requests
from django.conf import settings

from muxpay.reconcile import Book

from .models import Vault
from .presenters import invoice_json

logger = logging.getLogger(__name__)

SIGNATURE_HEADER = "X-Muxpay-Signature"


def sign(body: bytes, secret: str) -> str:
    return "sha256=" + hmac.new(secret.encode(), body, hashlib.sha256).hexdigest()


def deliver(payload: dict) -> bool:
    body = json.dumps(payload, separators=(",", ":")).encode()
    headers = {"Content-Type": "application/json", SIGNATURE_HEADER: sign(body, settings.MUXPAY_WEBHOOK_SECRET)}
    try:
        return requests.post(settings.MUXPAY_WEBHOOK_URL, data=body, headers=headers, timeout=10).ok
    except requests.RequestException as e:
        logger.warning("webhook delivery failed: %s", e)
        return False


def notify_changes(book: Book, vault: Vault) -> int:
    """Sends `invoice.updated` for every invoice of `vault` whose status changed since the
    last successful delivery. A failed delivery is retried on the next call."""
    rows = {row.number: row for row in vault.invoices.select_related("vault")}
    sent = 0
    for state in book.invoices:
        row = rows[state.invoice.muxed_id]
        if row.notified_status == state.status.value:
            continue
        if settings.MUXPAY_WEBHOOK_URL:
            if not deliver({"event": "invoice.updated", "invoice": invoice_json(state, row)}):
                continue
            sent += 1
        row.notified_status = state.status.value
        row.save(update_fields=["notified_status"])
    return sent
