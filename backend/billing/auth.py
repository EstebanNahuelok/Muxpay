import hmac

from django.conf import settings
from rest_framework.permissions import SAFE_METHODS, BasePermission


class HasApiKey(BasePermission):
    """Allows requests that carry the merchant's key in the `X-Api-Key` header."""

    def has_permission(self, request, view) -> bool:
        sent = request.headers.get("X-Api-Key", "")
        return hmac.compare_digest(sent.encode(), settings.MUXPAY_API_KEY.encode())


class ReadOnlyOrApiKey(HasApiKey):
    def has_permission(self, request, view) -> bool:
        return request.method in SAFE_METHODS or super().has_permission(request, view)
