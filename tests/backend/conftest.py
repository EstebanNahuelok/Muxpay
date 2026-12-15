import pytest
from factories import PAYER, VAULT, XLM
from rest_framework.test import APIClient

from billing.models import Deposit, Invoice, Vault

API_KEY = "test-key"


@pytest.fixture
def api() -> APIClient:
    """A client that sends the merchant's API key."""
    client = APIClient()
    client.credentials(HTTP_X_API_KEY=API_KEY)
    return client


@pytest.fixture
def anonymous() -> APIClient:
    return APIClient()


@pytest.fixture
def vault(db) -> Vault:
    return Vault.objects.create(contract_id=VAULT, start_ledger=100)


@pytest.fixture
def make_invoice(vault):
    def make(amount_due=100, token=XLM, **fields) -> Invoice:
        return Invoice.objects.create(token=token, amount_due=amount_due, **fields)

    return make


@pytest.fixture
def make_deposit(vault):
    counter = iter(range(1, 1_000_000))

    def make(amount, muxed_id=None, token=XLM) -> Deposit:
        n = next(counter)
        return Deposit.objects.create(
            event_id=f"event-{n}",
            tx_hash=f"tx-{n}",
            ledger=100 + n,
            closed_at="2026-12-15T00:00:00Z",
            token=token,
            sender=PAYER,
            amount=amount,
            muxed_id=muxed_id,
        )

    return make
