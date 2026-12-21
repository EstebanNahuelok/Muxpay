import hashlib
import secrets

from rest_framework.permissions import BasePermission

from .models import Vault


def new_key() -> str:
    return secrets.token_urlsafe(32)


def hash_key(key: str) -> str:
    """Keys are random and long, so a plain digest is enough to keep them out of the database."""
    return hashlib.sha256(key.encode()).hexdigest()


class HasVaultKey(BasePermission):
    """Allows requests whose `X-Api-Key` header opens a vault, and puts it in `request.vault`."""

    def has_permission(self, request, view) -> bool:
        sent = request.headers.get("X-Api-Key", "")
        vault = Vault.objects.filter(key_hash=hash_key(sent)).first() if sent else None
        if vault is None:
            return False
        vault.touch()
        request.vault = vault
        return True
