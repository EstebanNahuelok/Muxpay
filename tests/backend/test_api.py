from datetime import timedelta

import pytest
from django.utils import timezone
from factories import OTHER_CONTRACT, PAYER, USDC, VAULT, XLM
from stellar_sdk.contract.exceptions import SimulationFailedError

from billing import views
from billing.models import Deposit, Invoice, Refund, Vault
from muxpay.addresses import deposit_address

U64_MAX = 2**64 - 1


class FakeNet:
    """Stands in for the testnet client when registering a vault."""

    def __init__(self, vaults=(VAULT,), latest_ledger=5000):
        self.vaults = vaults
        self.latest = latest_ledger

    def read(self, contract_id, function, args=None):
        if contract_id not in self.vaults:
            raise SimulationFailedError("HostError: Error(WasmVm, MissingValue)", None)
        return {"owner": "G1", "operator": "G2", "treasury": "G3"}

    def latest_ledger(self):
        return self.latest


@pytest.fixture
def net(monkeypatch):
    fake = FakeNet()
    monkeypatch.setattr(views, "testnet", lambda: fake)
    return fake


# --- access ---------------------------------------------------------------


@pytest.mark.parametrize("path", ["/api/invoices/", "/api/invoices/1/", "/api/deposits/unmatched/"])
def test_merchant_endpoints_need_the_api_key(anonymous, vault, path):
    assert anonymous.get(path).status_code == 403
    anonymous.credentials(HTTP_X_API_KEY="wrong")
    assert anonymous.get(path).status_code == 403


def test_writes_need_the_api_key(anonymous, vault):
    assert anonymous.post("/api/invoices/", {"amount": "1"}, format="json").status_code == 403
    assert anonymous.put("/api/vault/", {"contract_id": VAULT}, format="json").status_code == 403
    assert Invoice.objects.count() == 0


def test_checkout_endpoints_are_public(anonymous, make_invoice):
    row = make_invoice()
    assert anonymous.get("/api/vault/").status_code == 200
    assert anonymous.get(f"/api/pay/{row.pk}/").status_code == 200


# --- vault ----------------------------------------------------------------


@pytest.mark.django_db
def test_vault_starts_unregistered(anonymous):
    body = anonymous.get("/api/vault/").json()
    assert body["contract_id"] is None
    assert {"code": "XLM", "contract": XLM, "decimals": 7} in body["tokens"]


@pytest.mark.django_db
def test_registering_a_vault_starts_reading_from_the_current_ledger(api, net):
    response = api.put("/api/vault/", {"contract_id": VAULT}, format="json")
    assert response.status_code == 201
    assert response.json()["contract_id"] == VAULT
    assert Vault.objects.get().start_ledger == 5000


@pytest.mark.django_db
def test_registering_a_vault_can_start_from_an_earlier_ledger(api, net):
    api.put("/api/vault/", {"contract_id": VAULT, "start_ledger": 1234}, format="json")
    assert Vault.objects.get().start_ledger == 1234


@pytest.mark.django_db
@pytest.mark.parametrize("contract_id", [OTHER_CONTRACT, PAYER, "nonsense"])
def test_only_muxpay_vaults_can_be_registered(api, net, contract_id):
    assert api.put("/api/vault/", {"contract_id": contract_id}, format="json").status_code == 400
    assert Vault.objects.count() == 0


def test_registering_the_same_vault_again_changes_nothing(api, net, vault):
    assert api.put("/api/vault/", {"contract_id": VAULT}, format="json").status_code == 200
    assert Vault.objects.get().start_ledger == 100


def test_vault_cannot_change_once_it_has_invoices(api, net, make_invoice):
    net.vaults = (VAULT, OTHER_CONTRACT)
    make_invoice()
    assert api.put("/api/vault/", {"contract_id": OTHER_CONTRACT}, format="json").status_code == 409
    assert Vault.objects.get().contract_id == VAULT


def test_replacing_an_unused_vault_drops_its_events(api, net, make_deposit):
    net.vaults = (VAULT, OTHER_CONTRACT)
    make_deposit(100)
    assert api.put("/api/vault/", {"contract_id": OTHER_CONTRACT}, format="json").status_code == 201
    assert Vault.objects.get().contract_id == OTHER_CONTRACT
    assert Deposit.objects.count() == 0


# --- invoices -------------------------------------------------------------


@pytest.mark.django_db
def test_invoices_need_a_vault(api):
    assert api.post("/api/invoices/", {"amount": "1"}, format="json").status_code == 409
    assert api.get("/api/invoices/").status_code == 409


def test_create_invoice(api, vault):
    response = api.post("/api/invoices/", {"amount": "10.5", "description": "Order 7"}, format="json")
    assert response.status_code == 201
    body = response.json()
    row = Invoice.objects.get()
    assert (row.amount_due, row.token) == (105_000_000, XLM)
    assert body["deposit_address"] == deposit_address(VAULT, row.pk)
    assert (body["amount"], body["asset"], body["status"]) == ("10.5", "XLM", "pending")
    assert (body["received"], body["balance_due"], body["deposits"]) == ("0", "10.5", [])


@pytest.mark.parametrize("asset", ["USDC", "usdc", USDC])
def test_create_invoice_in_another_asset(api, vault, asset):
    body = api.post("/api/invoices/", {"amount": "1", "asset": asset}, format="json").json()
    assert (body["token"], body["asset"]) == (USDC, "USDC")


def test_create_invoice_for_a_token_without_a_known_code(api, vault):
    body = api.post("/api/invoices/", {"amount": "1", "asset": OTHER_CONTRACT}, format="json").json()
    assert (body["token"], body["asset"]) == (OTHER_CONTRACT, None)


@pytest.mark.parametrize(
    "payload",
    [
        {},
        {"amount": "0"},
        {"amount": "-1"},
        {"amount": "0.00000001"},
        {"amount": "abc"},
        {"amount": "1", "asset": "DOGE"},
        {"amount": "1", "asset": PAYER},
        {"amount": "1", "description": "x" * 201},
    ],
)
def test_create_invoice_rejects_bad_input(api, vault, payload):
    assert api.post("/api/invoices/", payload, format="json").status_code == 400
    assert Invoice.objects.count() == 0


def test_list_shows_each_invoice_with_its_status(api, make_invoice, make_deposit):
    paid, partial, pending = make_invoice(), make_invoice(), make_invoice()
    make_deposit(100, muxed_id=paid.pk)
    make_deposit(40, muxed_id=partial.pk)

    body = api.get("/api/invoices/").json()
    assert [(i["id"], i["status"]) for i in body] == [
        (pending.pk, "pending"),
        (partial.pk, "partial"),
        (paid.pk, "paid"),
    ]
    assert [i["id"] for i in api.get("/api/invoices/?status=paid").json()] == [paid.pk]


def test_invoice_detail_lists_its_deposits(api, make_invoice, make_deposit):
    row = make_invoice(amount_due=100)
    deposit = make_deposit(130, muxed_id=row.pk)
    Refund.objects.create(
        event_id="refund-1",
        tx_hash="tx-refund",
        ledger=200,
        closed_at="2026-12-15T00:00:00Z",
        token=XLM,
        ref_id=row.pk,
        recipient=PAYER,
        amount=30,
    )
    body = api.get(f"/api/invoices/{row.pk}/").json()
    assert (body["status"], body["received"], body["refunded"]) == ("paid", "0.000013", "0.000003")
    assert body["deposits"] == [
        {"tx_hash": deposit.tx_hash, "ledger": deposit.ledger, "sender": PAYER, "amount": "0.000013"}
    ]


def test_unknown_invoice(api, anonymous, vault):
    assert api.get("/api/invoices/999/").status_code == 404
    assert anonymous.get("/api/pay/999/").status_code == 404


def test_invoice_expires(api, make_invoice):
    row = make_invoice(expires_at=timezone.now() - timedelta(minutes=1))
    assert api.get(f"/api/invoices/{row.pk}/").json()["status"] == "expired"


def test_overpaid_invoice_has_a_negative_balance(api, make_invoice, make_deposit):
    row = make_invoice(amount_due=100)
    make_deposit(130, muxed_id=row.pk)
    body = api.get(f"/api/invoices/{row.pk}/").json()
    assert (body["status"], body["balance_due"]) == ("overpaid", "-0.000003")


def test_amounts_beyond_64_bits_survive_the_database(api, make_invoice, make_deposit):
    huge = 10**30
    row = make_invoice(amount_due=huge)
    make_deposit(huge, muxed_id=row.pk)
    body = api.get(f"/api/invoices/{row.pk}/").json()
    assert (body["status"], body["received"]) == ("paid", "1" + "0" * 23)


# --- checkout and unmatched deposits ---------------------------------------


def test_checkout_view_shows_no_payer_data(anonymous, make_invoice, make_deposit):
    row = make_invoice(amount_due=100, description="Order 7")
    make_deposit(40, muxed_id=row.pk)
    body = anonymous.get(f"/api/pay/{row.pk}/").json()
    assert set(body) == {
        "id",
        "deposit_address",
        "token",
        "asset",
        "amount",
        "balance_due",
        "status",
        "description",
        "expires_at",
    }
    assert (body["status"], body["balance_due"]) == ("partial", "0.000006")


def test_unmatched_deposits_say_why(api, make_invoice, make_deposit):
    row = make_invoice()
    make_deposit(10)
    make_deposit(20, muxed_id=U64_MAX)
    make_deposit(30, muxed_id=row.pk, token=USDC)

    body = api.get("/api/deposits/unmatched/").json()
    assert [(d["amount"], d["muxed_id"], d["reason"], d["asset"]) for d in body] == [
        ("0.000001", None, "no_id", "XLM"),
        ("0.000002", str(U64_MAX), "unknown_id", "XLM"),
        ("0.000003", str(row.pk), "wrong_token", "USDC"),
    ]
    assert api.get(f"/api/invoices/{row.pk}/").json()["status"] == "pending"
