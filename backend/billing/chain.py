from django.conf import settings
from stellar_sdk.contract.exceptions import SimulationFailedError

from muxpay.chain import Testnet

VAULT_ROLES = {"owner", "operator", "treasury"}


def testnet() -> Testnet:
    return Testnet(settings.MUXPAY_RPC_URL)


def is_vault(net: Testnet, contract_id: str) -> bool:
    """Whether `contract_id` answers `config()` the way a Muxpay vault does."""
    try:
        config = net.read(contract_id, "config")
    except SimulationFailedError:
        return False
    return isinstance(config, dict) and set(config) == VAULT_ROLES
