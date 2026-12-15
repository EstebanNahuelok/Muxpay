from django.conf import settings
from django.db import transaction
from django.shortcuts import get_object_or_404
from rest_framework import status
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import AllowAny
from rest_framework.response import Response

from muxpay.chain import EXPLORER_URL, PASSPHRASE, cursor_ledger

from .auth import ReadOnlyOrApiKey
from .book import current_book
from .chain import is_vault, testnet
from .models import Deposit, Invoice, Refund, Vault
from .presenters import DECIMALS, invoice_json, public_invoice_json, to_stroops, unmatched_json
from .serializers import InvoiceInput, VaultInput


def vault_json(row: Vault | None) -> dict:
    return {
        "contract_id": row.contract_id if row else None,
        "network_passphrase": PASSPHRASE,
        "rpc_url": settings.MUXPAY_RPC_URL,
        "explorer_url": EXPLORER_URL,
        "tokens": [
            {"code": code, "contract": contract, "decimals": DECIMALS}
            for code, contract in settings.MUXPAY_TOKENS.items()
        ],
        "synced_ledger": cursor_ledger(row.cursor) if row and row.cursor else None,
        "synced_at": row.synced_at.isoformat() if row and row.synced_at else None,
    }


def conflict(detail: str) -> Response:
    return Response({"detail": detail}, status=status.HTTP_409_CONFLICT)


def no_vault() -> Response:
    return conflict("No vault registered yet. Register one with PUT /api/vault/.")


@api_view(["GET", "PUT"])
@permission_classes([ReadOnlyOrApiKey])
def vault(request):
    """GET is public: a checkout needs the network and the vault. PUT registers the vault."""
    current = Vault.current()
    if request.method == "GET":
        return Response(vault_json(current))

    data = VaultInput(data=request.data)
    data.is_valid(raise_exception=True)
    contract_id = data.validated_data["contract_id"]
    if current and current.contract_id == contract_id:
        return Response(vault_json(current))
    if Invoice.objects.exists():
        return conflict("This server already has invoices for another vault.")

    net = testnet()
    if not is_vault(net, contract_id):
        return Response({"contract_id": ["Not a Muxpay vault on this network."]}, status=status.HTTP_400_BAD_REQUEST)
    start_ledger = data.validated_data.get("start_ledger") or net.latest_ledger()
    with transaction.atomic():
        Vault.objects.all().delete()
        Deposit.objects.all().delete()
        Refund.objects.all().delete()
        current = Vault.objects.create(contract_id=contract_id, start_ledger=start_ledger)
    return Response(vault_json(current), status=status.HTTP_201_CREATED)


@api_view(["GET", "POST"])
def invoices(request):
    current = Vault.current()
    if current is None:
        return no_vault()

    if request.method == "POST":
        data = InvoiceInput(data=request.data)
        data.is_valid(raise_exception=True)
        fields = data.validated_data
        row = Invoice.objects.create(
            token=fields["asset"],
            amount_due=to_stroops(fields["amount"]),
            description=fields["description"],
            expires_at=fields["expires_at"],
        )
        state = current_book().state(row.pk)
        return Response(invoice_json(state, row, current.contract_id), status=status.HTTP_201_CREATED)

    rows = Invoice.objects.in_bulk()
    states = current_book().invoices
    wanted = request.query_params.get("status")
    return Response(
        [
            invoice_json(state, rows[state.invoice.muxed_id], current.contract_id)
            for state in sorted(states, key=lambda s: -s.invoice.muxed_id)
            if wanted in (None, state.status.value)
        ]
    )


@api_view(["GET"])
def invoice(request, invoice_id: int):
    current = Vault.current()
    if current is None:
        return no_vault()
    row = get_object_or_404(Invoice, pk=invoice_id)
    return Response(invoice_json(current_book().state(row.pk), row, current.contract_id))


@api_view(["GET"])
def unmatched_deposits(request):
    """Payments that reached the vault but match no invoice: no id, unknown id or wrong token."""
    return Response([unmatched_json(unmatched) for unmatched in current_book().unmatched])


@api_view(["GET"])
@permission_classes([AllowAny])
def pay(request, invoice_id: int):
    """Public view of one invoice for the checkout page."""
    current = Vault.current()
    if current is None:
        return no_vault()
    row = get_object_or_404(Invoice, pk=invoice_id)
    return Response(public_invoice_json(current_book().state(row.pk), row, current.contract_id))
