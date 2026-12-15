"""Day-1 feasibility spike: pay XLM to a muxed contract address (W...) on testnet
and read the muxed id back from the SAC transfer event.

Usage: python scripts/spike.py [DESTINATION_CONTRACT_ID] [MUXED_ID]
"""

import sys
import time

import requests
from stellar_sdk import Asset, Keypair, Network, SorobanServer, StrKey, TransactionBuilder, scval
from stellar_sdk.exceptions import PrepareTransactionException
from stellar_sdk.soroban_rpc import EventFilter, EventFilterType, GetTransactionStatus, SendTransactionStatus

RPC_URL = "https://soroban-testnet.stellar.org"
FRIENDBOT_URL = "https://friendbot.stellar.org"
PASSPHRASE = Network.TESTNET_NETWORK_PASSPHRASE
EXPLORER = "https://stellar.expert/explorer/testnet"
NATIVE_SAC = Asset.native().contract_id(PASSPHRASE)
STROOPS = 10_000_000


def muxed_contract_address(contract_id: str, muxed_id: int) -> str:
    return StrKey.encode_muxed_contract(StrKey.decode_contract(contract_id) + muxed_id.to_bytes(8, "big"))


def submit(server: SorobanServer, signer: Keypair, contract_id: str, function: str, args: list) -> str:
    tx = (
        TransactionBuilder(server.load_account(signer.public_key), PASSPHRASE, base_fee=100)
        .set_timeout(60)
        .append_invoke_contract_function_op(contract_id=contract_id, function_name=function, parameters=args)
        .build()
    )
    tx = server.prepare_transaction(tx)
    tx.sign(signer)
    sent = server.send_transaction(tx)
    if sent.status != SendTransactionStatus.PENDING:
        raise RuntimeError(f"send failed: {sent.status} {sent.error_result_xdr}")
    for _ in range(30):
        got = server.get_transaction(sent.hash)
        if got.status == GetTransactionStatus.SUCCESS:
            return sent.hash
        if got.status == GetTransactionStatus.FAILED:
            raise RuntimeError(f"transaction {sent.hash} failed: {got.result_xdr}")
        time.sleep(2)
    raise TimeoutError(f"transaction {sent.hash} not confirmed")


def main() -> None:
    destination = sys.argv[1] if len(sys.argv) > 1 else NATIVE_SAC
    muxed_id = int(sys.argv[2]) if len(sys.argv) > 2 else 4_815_162_342
    amount = 5 * STROOPS

    server = SorobanServer(RPC_URL)
    payer = Keypair.random()
    requests.get(FRIENDBOT_URL, params={"addr": payer.public_key}, timeout=60).raise_for_status()
    print(f"payer        {payer.public_key}")

    w_address = muxed_contract_address(destination, muxed_id)
    print(f"destination  {destination}")
    print(f"muxed id     {muxed_id}")
    print(f"W address    {w_address}")

    start_ledger = server.get_latest_ledger().sequence
    tx_hash = submit(
        server,
        payer,
        NATIVE_SAC,
        "transfer",
        [scval.to_address(payer.public_key), scval.to_address(w_address), scval.to_int128(amount)],
    )
    print(f"transfer tx  {tx_hash}")
    print(f"             {EXPLORER}/tx/{tx_hash}")

    topics = [
        scval.to_symbol("transfer").to_xdr(),
        scval.to_address(payer.public_key).to_xdr(),
        scval.to_address(destination).to_xdr(),
        "*",
    ]
    events = []
    for _ in range(15):
        events = server.get_events(
            start_ledger=start_ledger,
            filters=[EventFilter(event_type=EventFilterType.CONTRACT, contract_ids=[NATIVE_SAC], topics=[topics])],
        ).events
        if events:
            break
        time.sleep(2)
    if not events:
        raise SystemExit("FAIL: no transfer event found")

    event = events[0]
    data = scval.to_native(event.value)
    print(f"event        ledger={event.ledger} tx={event.transaction_hash}")
    print(f"event topics {[scval.to_native(t) for t in event.topic]}")
    print(f"event data   {data}")

    assert event.transaction_hash == tx_hash, "event belongs to another transaction"
    assert isinstance(data, dict), "event data is not a map: the muxed id was dropped"
    assert data["amount"] == amount and data["to_muxed_id"] == muxed_id, "amount or muxed id mismatch"

    try:
        submit(server, payer, NATIVE_SAC, "balance", [scval.to_address(w_address)])
    except PrepareTransactionException as e:
        reason = e.simulate_transaction_response.error.splitlines()[0]
        print(f"guardrail    balance(W...) rejected as expected: {reason}")
    else:
        raise SystemExit("FAIL: balance(W...) should have been rejected")

    print("OK: paid a W address and recovered to_muxed_id from the event")


if __name__ == "__main__":
    main()
