from django.db import models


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


class Vault(models.Model):
    """The merchant's vault and how far its events have been read. There is one row."""

    contract_id = models.CharField(max_length=56, unique=True)
    start_ledger = models.PositiveBigIntegerField()
    cursor = models.CharField(max_length=64, blank=True)
    synced_at = models.DateTimeField(null=True)

    @classmethod
    def current(cls) -> "Vault | None":
        return cls.objects.first()


class Invoice(models.Model):
    """A request for payment. Its primary key is the muxed id of its deposit address."""

    token = models.CharField(max_length=56)
    amount_due = BigIntegerTextField()
    description = models.CharField(max_length=200, blank=True)
    expires_at = models.DateTimeField(null=True)
    created_at = models.DateTimeField(auto_now_add=True)
    notified_status = models.CharField(max_length=10, default="pending")

    class Meta:
        ordering = ["-id"]


class Deposit(models.Model):
    """A token payment into the vault, as reported by the token contract's event."""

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
