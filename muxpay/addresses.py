"""Muxed contract addresses (W..., CAP-84): a contract id plus a 64-bit id."""

from stellar_sdk import StrKey

MAX_MUXED_ID = 2**64 - 1


def deposit_address(contract_id: str, muxed_id: int) -> str:
    """The W... address that credits `contract_id` and tags the payment with `muxed_id`."""
    if not 0 <= muxed_id <= MAX_MUXED_ID:
        raise ValueError(f"muxed id out of range: {muxed_id}")
    return StrKey.encode_muxed_contract(StrKey.decode_contract(contract_id) + muxed_id.to_bytes(8, "big"))


def split_deposit_address(address: str) -> tuple[str, int]:
    """The contract id and muxed id inside a W... address."""
    raw = StrKey.decode_muxed_contract(address)
    return StrKey.encode_contract(raw[:32]), int.from_bytes(raw[32:], "big")
