from datetime import timedelta

from django.db import models
from django.utils import timezone


class BigIntegerTextField(models.CharField):
    """An integer stored as decimal text: u64 ids and i128 amounts overflow SQLite integers."""

    def __init__(self, *args, **kwargs):
        kwargs.setdefault("max_length", 40)
        super().__init__(*args, **kwargs)

    def from_db_value(self, value, expression, connection):
        return None if value is None else int(value)

    def to_python(self, value):
        return None if value is None else int(value)

    def get_prep_value(self, value):
        return None if value is None else str(int(value))


SEEN_EVERY = timedelta(seconds=30)


class Vault(models.Model):
    """A merchant's vault, the key that opens its book, and how far its events have been read."""

    contract_id = models.CharField(max_length=56, unique=True)
    key_hash = models.CharField(max_length=64, unique=True)
    start_ledger = models.PositiveBigIntegerField()
    cursor = models.CharField(max_length=64, blank=True)
    synced_at = models.DateTimeField(null=True)
    seen_at = models.DateTimeField(null=True)
    next_invoice = models.PositiveBigIntegerField(default=1)

    def touch(self) -> None:
        """Records that someone is looking at this vault, so the watcher keeps it fresh."""
        now = timezone.now()
        if self.seen_at is None or now - self.seen_at > SEEN_EVERY:
            self.seen_at = now
            self.save(update_fields=["seen_at"])


class Invoice(models.Model):
    """A request for payment. Its number is the muxed id of its deposit address."""

    vault = models.ForeignKey(Vault, on_delete=models.CASCADE, related_name="invoices")
    number = models.PositiveBigIntegerField()
    token = models.CharField(max_length=56)
    amount_due = BigIntegerTextField()
    description = models.CharField(max_length=200, blank=True)
    expires_at = models.DateTimeField(null=True)
    created_at = models.DateTimeField(auto_now_add=True)
    notified_status = models.CharField(max_length=10, default="pending")

    class Meta:
        ordering = ["-number"]
        constraints = [models.UniqueConstraint(fields=["vault", "number"], name="invoice_number_per_vault")]


class Deposit(models.Model):
    """A token payment into the vault, as reported by the token contract's event."""

    vault = models.ForeignKey(Vault, on_delete=models.CASCADE, related_name="%(class)ss")
    event_id = models.CharField(max_length=64, unique=True)
    tx_hash = models.CharField(max_length=64)
    ledger = models.PositiveBigIntegerField()
    closed_at = models.DateTimeField()
    token = models.CharField(max_length=56)
    sender = models.CharField(max_length=69, null=True)
    amount = BigIntegerTextField()
    muxed_id = BigIntegerTextField(null=True, db_index=True)

    class Meta:
        ordering = ["ledger", "event_id"]


class Refund(models.Model):
    """A refund paid out by the vault, as reported by its `refunded` event."""

    vault = models.ForeignKey(Vault, on_delete=models.CASCADE, related_name="%(class)ss")
    event_id = models.CharField(max_length=64, unique=True)
    tx_hash = models.CharField(max_length=64)
    ledger = models.PositiveBigIntegerField()
    closed_at = models.DateTimeField()
    token = models.CharField(max_length=56)
    ref_id = BigIntegerTextField(db_index=True)
    recipient = models.CharField(max_length=69)
    amount = BigIntegerTextField()

    class Meta:
        ordering = ["ledger", "event_id"]
