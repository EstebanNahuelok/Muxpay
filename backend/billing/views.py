from django.conf import settings
from django.db import transaction
from django.shortcuts import get_object_or_404
from rest_framework import status
from rest_framework.decorators import api_view, permission_classes, throttle_classes
from rest_framework.permissions import AllowAny
from rest_framework.response import Response

from muxpay.chain import EXPLORER_URL, PASSPHRASE, cursor_ledger

from .auth import hash_key, new_key
from .book import current_book
from .chain import is_vault, testnet
from .models import Invoice, Vault
from .presenters import DECIMALS, invoice_json, public_invoice_json, to_stroops, unmatched_json
from .serializers import InvoiceInput, VaultInput
from .throttles import RegisterThrottle


def vault_json(row: Vault) -> dict:
    return {
        "contract_id": row.contract_id,
        "synced_ledger": cursor_ledger(row.cursor) if row.cursor else None,
        "synced_at": row.synced_at.isoformat() if row.synced_at else None,
    }


@api_view(["GET"])
@permission_classes([AllowAny])
def network(request):
    """What a browser needs to talk to the chain: the network and the assets this server knows."""
    return Response(
        {
            "network_passphrase": PASSPHRASE,
            "rpc_url": settings.MUXPAY_RPC_URL,
            "explorer_url": EXPLORER_URL,
            "tokens": [
                {"code": code, "contract": contract, "decimals": DECIMALS}
                for code, contract in settings.MUXPAY_TOKENS.items()
            ],
        }
    )


@api_view(["POST"])
@permission_classes([AllowAny])
@throttle_classes([RegisterThrottle])
def register_vault(request):
    """Starts a book for a vault and returns the key that opens it. The key is shown once."""
    data = VaultInput(data=request.data)
    data.is_valid(raise_exception=True)
    contract_id = data.validated_data["contract_id"]
    if Vault.objects.filter(contract_id=contract_id).exists():
        return Response({"detail": "This vault is already registered."}, status=status.HTTP_409_CONFLICT)

    net = testnet()
    if not is_vault(net, contract_id):
        return Response({"contract_id": ["Not a Muxpay vault on this network."]}, status=status.HTTP_400_BAD_REQUEST)
    key = new_key()
    row = Vault.objects.create(
        contract_id=contract_id,
        key_hash=hash_key(key),
        start_ledger=data.validated_data.get("start_ledger") or net.latest_ledger(),
    )
    row.touch()
    return Response({**vault_json(row), "api_key": key}, status=status.HTTP_201_CREATED)


@api_view(["GET"])
def vault(request):
    return Response(vault_json(request.vault))


def create_invoice(vault: Vault, fields: dict) -> Invoice:
    """The invoice takes the vault's next number, which becomes the id in its deposit address."""
    with transaction.atomic():
        locked = Vault.objects.select_for_update().get(pk=vault.pk)
        row = Invoice.objects.create(
            vault=vault,
            number=locked.next_invoice,
            token=fields["asset"],
            amount_due=to_stroops(fields["amount"]),
            description=fields["description"],
            expires_at=fields["expires_at"],
        )
        locked.next_invoice += 1
        locked.save(update_fields=["next_invoice"])
    return row


@api_view(["GET", "POST"])
def invoices(request):
    if request.method == "POST":
        data = InvoiceInput(data=request.data)
        data.is_valid(raise_exception=True)
        row = create_invoice(request.vault, data.validated_data)
        state = current_book(request.vault).state(row.number)
        return Response(invoice_json(state, row), status=status.HTTP_201_CREATED)

    rows = {row.number: row for row in request.vault.invoices.select_related("vault")}
    states = current_book(request.vault).invoices
    wanted = request.query_params.get("status")
    return Response(
        [
            invoice_json(state, rows[state.invoice.muxed_id])
            for state in sorted(states, key=lambda s: -s.invoice.muxed_id)
            if wanted in (None, state.status.value)
        ]
    )


@api_view(["GET"])
def invoice(request, invoice_id: int):
    row = get_object_or_404(Invoice, vault=request.vault, number=invoice_id)
    return Response(invoice_json(current_book(request.vault).state(row.number), row))


@api_view(["GET"])
def unmatched_deposits(request):
    """Payments that reached the vault but match no invoice: no id, unknown id or wrong token."""
    return Response([unmatched_json(unmatched) for unmatched in current_book(request.vault).unmatched])


@api_view(["GET"])
@permission_classes([AllowAny])
def pay(request, contract_id: str, invoice_id: int):
    """Public view of one invoice for the checkout page."""
    row = get_object_or_404(Invoice.objects.select_related("vault"), vault__contract_id=contract_id, number=invoice_id)
    row.vault.touch()
    return Response(public_invoice_json(current_book(row.vault).state(row.number), row))
