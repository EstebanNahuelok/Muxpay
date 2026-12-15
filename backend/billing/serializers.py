from decimal import Decimal

from django.conf import settings
from rest_framework import serializers
from stellar_sdk import StrKey


class InvoiceInput(serializers.Serializer):
    amount = serializers.DecimalField(max_digits=28, decimal_places=7, min_value=Decimal("0.0000001"))
    asset = serializers.CharField(default="XLM")
    description = serializers.CharField(max_length=200, allow_blank=True, default="")
    expires_at = serializers.DateTimeField(required=False, allow_null=True, default=None)

    def validate_asset(self, value: str) -> str:
        """Accepts a known asset code or any token contract id; returns the contract id."""
        token = settings.MUXPAY_TOKENS.get(value.upper(), value)
        if not StrKey.is_valid_contract(token):
            raise serializers.ValidationError("Use a known asset code or a token contract id (C...).")
        return token


class VaultInput(serializers.Serializer):
    contract_id = serializers.CharField()
    start_ledger = serializers.IntegerField(min_value=1, required=False)

    def validate_contract_id(self, value: str) -> str:
        if not StrKey.is_valid_contract(value):
            raise serializers.ValidationError("Not a contract id (C...).")
        return value
