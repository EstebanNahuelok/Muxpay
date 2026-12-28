import pytest
from django.core.cache import cache
from factories import OTHER_CONTRACT, PAYER, VAULT, XLM
from rest_framework.test import APIClient

from billing.auth import hash_key
from billing.models import Deposit, Invoice, Vault

API_KEY = "test-key"
OTHER_KEY = "other-key"


@pytest.fixture
def api(vault) -> APIClient:
    """A client that sends the key of `vault`."""
    client = APIClient()
    client.credentials(HTTP_X_API_KEY=API_KEY)
    return client


@pytest.fixture
def anonymous() -> APIClient:
    return APIClient()


@pytest.fixture
def vault(db) -> Vault:
    return Vault.objects.create(contract_id=VAULT, key_hash=hash_key(API_KEY), start_ledger=100)


@pytest.fixture
def other_vault(db) -> Vault:
    return Vault.objects.create(contract_id=OTHER_CONTRACT, key_hash=hash_key(OTHER_KEY), start_ledger=100)


@pytest.fixture
def other_api(other_vault) -> APIClient:
    client = APIClient()
    client.credentials(HTTP_X_API_KEY=OTHER_KEY)
    return client


@pytest.fixture
def make_invoice(vault):
    def make(amount_due=100, token=XLM, **fields) -> Invoice:
        number = vault.next_invoice
        vault.next_invoice += 1
        vault.save(update_fields=["next_invoice"])
        return Invoice.objects.create(vault=vault, number=number, token=token, amount_due=amount_due, **fields)

    return make


@pytest.fixture
def make_deposit(vault):
    counter = iter(range(1, 1_000_000))

    def make(amount, muxed_id=None, token=XLM) -> Deposit:
        n = next(counter)
        return Deposit.objects.create(
            vault=vault,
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


@pytest.fixture(autouse=True)
def fresh_rate_limits():
    """Rate limits are counted in the cache; no test inherits another's count."""
    cache.clear()
