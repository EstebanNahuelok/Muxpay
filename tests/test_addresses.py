import pytest
from stellar_sdk import Address, StrKey

from muxpay.addresses import MAX_MUXED_ID, deposit_address, split_deposit_address

CONTRACT = "CDKOD7DVXJ4FECCFR23FZ3Q4XDMFEFQU3Y5FL4HSYS7P3SZNOI5ABU6Z"


@pytest.mark.parametrize("muxed_id", [0, 1, 1001, 4_815_162_342, MAX_MUXED_ID])
def test_round_trip(muxed_id):
    address = deposit_address(CONTRACT, muxed_id)
    assert address.startswith("W")
    assert StrKey.is_valid_muxed_contract(address)
    assert split_deposit_address(address) == (CONTRACT, muxed_id)


def test_matches_address_seen_on_testnet():
    # Paid in tx b0c01bc26fd655e8ee169a3a62016ceb93e1f06c43f297126ab315335a58a006.
    assert deposit_address(CONTRACT, 1001) == "WDKOD7DVXJ4FECCFR23FZ3Q4XDMFEFQU3Y5FL4HSYS7P3SZNOI5AAAAAAAAAAAAD5H5VU"


def test_distinct_ids_give_distinct_addresses():
    assert len({deposit_address(CONTRACT, i) for i in range(100)}) == 100


def test_sdk_accepts_the_address_as_a_contract_argument():
    assert Address(deposit_address(CONTRACT, 7)).to_xdr_sc_val() is not None


@pytest.mark.parametrize("muxed_id", [-1, MAX_MUXED_ID + 1])
def test_rejects_ids_outside_u64(muxed_id):
    with pytest.raises(ValueError):
        deposit_address(CONTRACT, muxed_id)


def test_rejects_non_contract_addresses():
    with pytest.raises(ValueError):
        deposit_address("GCUJPMWOEKBKECOMKQIYIV6G3QHFT2FPLXT3X54WJ24BZETMCGOBFLRF", 1)
