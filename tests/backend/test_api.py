from datetime import timedelta

import pytest
from django.utils import timezone
from factories import OTHER_CONTRACT, PAYER, USDC, VAULT, XLM
from stellar_sdk.contract.exceptions import SimulationFailedError

from billing import views
from billing.models import Invoice, Refund, Vault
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

MERCHANT_PATHS = ["/api/vault/", "/api/invoices/", "/api/invoices/1/", "/api/deposits/unmatched/"]


@pytest.mark.parametrize("path", MERCHANT_PATHS)
def test_merchant_endpoints_need_a_vault_key(anonymous, vault, path):
    assert anonymous.get(path).status_code == 403
    anonymous.credentials(HTTP_X_API_KEY="wrong")
    assert anonymous.get(path).status_code == 403


def test_creating_an_invoice_needs_a_vault_key(anonymous, vault):
    assert anonymous.post("/api/invoices/", {"amount": "1"}, format="json").status_code == 403
    assert Invoice.objects.count() == 0


def test_checkout_endpoints_are_public(anonymous, make_invoice):
    row = make_invoice()
    assert anonymous.get("/api/network/").status_code == 200
    assert anonymous.get(f"/api/pay/{VAULT}/{row.number}/").status_code == 200


@pytest.mark.django_db
def test_network_lists_the_known_assets(anonymous):
    body = anonymous.get("/api/network/").json()
    assert {"code": "XLM", "contract": XLM, "decimals": 7} in body["tokens"]
    assert body["network_passphrase"] == "Test SDF Network ; September 2015"


# --- vaults ---------------------------------------------------------------


@pytest.mark.django_db
def test_registering_a_vault_returns_the_key_that_opens_it(anonymous, net):
    response = anonymous.post("/api/vaults/", {"contract_id": VAULT}, format="json")
    assert response.status_code == 201
    body = response.json()
    assert body["contract_id"] == VAULT
    assert Vault.objects.get().start_ledger == 5000

    anonymous.credentials(HTTP_X_API_KEY=body["api_key"])
    assert anonymous.get("/api/vault/").json()["contract_id"] == VAULT


@pytest.mark.django_db
def test_the_key_is_not_stored(anonymous, net):
    key = anonymous.post("/api/vaults/", {"contract_id": VAULT}, format="json").json()["api_key"]
    assert len(key) >= 40
    assert key not in str(Vault.objects.values().get())


@pytest.mark.django_db
def test_registering_a_vault_can_start_from_an_earlier_ledger(anonymous, net):
    anonymous.post("/api/vaults/", {"contract_id": VAULT, "start_ledger": 1234}, format="json")
    assert Vault.objects.get().start_ledger == 1234


@pytest.mark.django_db
@pytest.mark.parametrize("contract_id", [OTHER_CONTRACT, PAYER, "nonsense"])
def test_only_muxpay_vaults_can_be_registered(anonymous, net, contract_id):
    assert anonymous.post("/api/vaults/", {"contract_id": contract_id}, format="json").status_code == 400
    assert Vault.objects.count() == 0


def test_a_registered_vault_cannot_be_claimed_again(anonymous, net, vault):
    response = anonymous.post("/api/vaults/", {"contract_id": VAULT}, format="json")
    assert response.status_code == 409
    assert "api_key" not in response.json()


def test_each_server_can_hold_many_vaults(anonymous, net, vault):
    net.vaults = (VAULT, OTHER_CONTRACT)
    assert anonymous.post("/api/vaults/", {"contract_id": OTHER_CONTRACT}, format="json").status_code == 201
    assert Vault.objects.count() == 2


def test_looking_at_a_vault_marks_it_as_watched(api, anonymous, vault, make_invoice):
    row = make_invoice()
    assert vault.seen_at is None
    anonymous.get(f"/api/pay/{VAULT}/{row.number}/")
    vault.refresh_from_db()
    assert vault.seen_at is not None


# --- one vault cannot see another -------------------------------------------


def test_each_vault_numbers_its_own_invoices(api, other_api):
    first = api.post("/api/invoices/", {"amount": "1"}, format="json").json()
    second = api.post("/api/invoices/", {"amount": "1"}, format="json").json()
    other = other_api.post("/api/invoices/", {"amount": "1"}, format="json").json()
    assert (first["id"], second["id"], other["id"]) == (1, 2, 1)
    assert other["deposit_address"] == deposit_address(OTHER_CONTRACT, 1)
    assert other["deposit_address"] != first["deposit_address"]


def test_a_key_only_opens_its_own_vault(api, other_api, make_invoice, make_deposit):
    row = make_invoice(amount_due=100)
    make_deposit(100, muxed_id=row.number)
    make_deposit(5)

    assert other_api.get("/api/vault/").json()["contract_id"] == OTHER_CONTRACT
    assert other_api.get("/api/invoices/").json() == []
    assert other_api.get(f"/api/invoices/{row.number}/").status_code == 404
    assert other_api.get("/api/deposits/unmatched/").json() == []
    assert len(api.get("/api/invoices/").json()) == 1


def test_a_payment_to_one_vault_does_not_pay_the_same_number_in_another(api, other_api, make_invoice, make_deposit):
    row = make_invoice(amount_due=100)
    make_deposit(100, muxed_id=row.number)
    other = other_api.post("/api/invoices/", {"amount": "0.00001"}, format="json").json()
    assert other["id"] == row.number
    assert other_api.get(f"/api/invoices/{other['id']}/").json()["status"] == "pending"
    assert api.get(f"/api/invoices/{row.number}/").json()["status"] == "paid"


def test_checkout_needs_the_right_vault(anonymous, other_vault, make_invoice):
    row = make_invoice()
    assert anonymous.get(f"/api/pay/{OTHER_CONTRACT}/{row.number}/").status_code == 404


# --- invoices -------------------------------------------------------------


def test_create_invoice(api, vault):
    response = api.post("/api/invoices/", {"amount": "10.5", "description": "Order 7"}, format="json")
    assert response.status_code == 201
    body = response.json()
    row = Invoice.objects.get()
    assert (row.amount_due, row.token) == (105_000_000, XLM)
    assert body["deposit_address"] == deposit_address(VAULT, row.number)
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
    make_deposit(100, muxed_id=paid.number)
    make_deposit(40, muxed_id=partial.number)

    body = api.get("/api/invoices/").json()
    assert [(i["id"], i["status"]) for i in body] == [
        (pending.number, "pending"),
        (partial.number, "partial"),
        (paid.number, "paid"),
    ]
    assert [i["id"] for i in api.get("/api/invoices/?status=paid").json()] == [paid.number]


def test_invoice_detail_lists_its_deposits(api, vault, make_invoice, make_deposit):
    row = make_invoice(amount_due=100)
    deposit = make_deposit(130, muxed_id=row.number)
    Refund.objects.create(
        vault=vault,
        event_id="refund-1",
        tx_hash="tx-refund",
        ledger=200,
        closed_at="2026-12-15T00:00:00Z",
        token=XLM,
        ref_id=row.number,
        recipient=PAYER,
        amount=30,
    )
    body = api.get(f"/api/invoices/{row.number}/").json()
    assert (body["status"], body["received"], body["refunded"]) == ("paid", "0.000013", "0.000003")
    assert body["deposits"] == [
        {"tx_hash": deposit.tx_hash, "ledger": deposit.ledger, "sender": PAYER, "amount": "0.000013"}
    ]


def test_unknown_invoice(api, anonymous, vault):
    assert api.get("/api/invoices/999/").status_code == 404
    assert anonymous.get(f"/api/pay/{VAULT}/999/").status_code == 404


def test_invoice_expires(api, make_invoice):
    row = make_invoice(expires_at=timezone.now() - timedelta(minutes=1))
    assert api.get(f"/api/invoices/{row.number}/").json()["status"] == "expired"


def test_overpaid_invoice_has_a_negative_balance(api, make_invoice, make_deposit):
    row = make_invoice(amount_due=100)
    make_deposit(130, muxed_id=row.number)
    body = api.get(f"/api/invoices/{row.number}/").json()
    assert (body["status"], body["balance_due"]) == ("overpaid", "-0.000003")


def test_amounts_beyond_64_bits_survive_the_database(api, make_invoice, make_deposit):
    huge = 10**30
    row = make_invoice(amount_due=huge)
    make_deposit(huge, muxed_id=row.number)
    body = api.get(f"/api/invoices/{row.number}/").json()
    assert (body["status"], body["received"]) == ("paid", "1" + "0" * 23)


# --- checkout and unmatched deposits ---------------------------------------


def test_checkout_view_shows_no_payer_data(anonymous, make_invoice, make_deposit):
    row = make_invoice(amount_due=100, description="Order 7")
    make_deposit(40, muxed_id=row.number)
    body = anonymous.get(f"/api/pay/{VAULT}/{row.number}/").json()
    assert set(body) == {
        "id",
        "vault",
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
    make_deposit(30, muxed_id=row.number, token=USDC)

    body = api.get("/api/deposits/unmatched/").json()
    assert [(d["amount"], d["muxed_id"], d["reason"], d["asset"]) for d in body] == [
        ("0.000001", None, "no_id", "XLM"),
        ("0.000002", str(U64_MAX), "unknown_id", "XLM"),
        ("0.000003", str(row.number), "wrong_token", "USDC"),
    ]
    assert api.get(f"/api/invoices/{row.number}/").json()["status"] == "pending"


def test_unmatched_deposits_show_what_was_refunded(api, vault, make_deposit):
    make_deposit(30)
    make_deposit(50, muxed_id=77)
    Refund.objects.create(
        vault=vault,
        event_id="refund-stray",
        tx_hash="tx-refund-stray",
        ledger=900,
        closed_at="2026-12-15T00:00:00Z",
        token=XLM,
        ref_id=0,
        recipient=PAYER,
        amount=10,
    )
    body = api.get("/api/deposits/unmatched/").json()
    assert [(d["reason"], d["refunded"], d["remaining"], d["refund_ref"]) for d in body] == [
        ("no_id", "0.000001", "0.000002", "0"),
        ("unknown_id", "0", "0.000005", "77"),
    ]


def test_invoices_are_numbered_from_one_so_reference_zero_stays_free(api):
    assert api.post("/api/invoices/", {"amount": "1"}, format="json").json()["id"] == 1
