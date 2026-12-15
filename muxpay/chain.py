"""Thin client for the Stellar testnet: accounts, contract calls, vault deployment, events."""

import time
from pathlib import Path

import requests
from stellar_sdk import Asset, Keypair, Network, SorobanServer, TransactionBuilder, scval
from stellar_sdk.contract import ContractClient
from stellar_sdk.soroban_rpc import EventFilter, EventInfo, GetTransactionStatus, SendTransactionStatus
from stellar_sdk.xdr import SCVal

RPC_URL = "https://soroban-testnet.stellar.org"
FRIENDBOT_URL = "https://friendbot.stellar.org"
PASSPHRASE = Network.TESTNET_NETWORK_PASSPHRASE
EXPLORER_URL = "https://stellar.expert/explorer/testnet"
NATIVE_TOKEN = Asset.native().contract_id(PASSPHRASE)
VAULT_WASM = Path(__file__).resolve().parent.parent / "contracts" / "wasm" / "muxpay_vault.wasm"


def tx_url(tx_hash: str) -> str:
    return f"{EXPLORER_URL}/tx/{tx_hash}"


class Testnet:
    def __init__(self, rpc_url: str = RPC_URL):
        self.rpc_url = rpc_url
        self.server = SorobanServer(rpc_url)

    def funded_account(self) -> Keypair:
        """A new account funded by friendbot."""
        keypair = Keypair.random()
        requests.get(FRIENDBOT_URL, params={"addr": keypair.public_key}, timeout=60).raise_for_status()
        return keypair

    def latest_ledger(self) -> int:
        return self.server.get_latest_ledger().sequence

    def invoke(self, signer: Keypair, contract_id: str, function: str, args: list[SCVal]) -> str:
        """Calls a contract function as `signer` and returns the transaction hash.

        Raises PrepareTransactionException when simulation fails, which is how a contract
        error such as an exceeded refund limit shows up.
        """
        tx = (
            TransactionBuilder(self.server.load_account(signer.public_key), PASSPHRASE, base_fee=100)
            .set_timeout(60)
            .append_invoke_contract_function_op(contract_id=contract_id, function_name=function, parameters=args)
            .build()
        )
        tx = self.server.prepare_transaction(tx)
        tx.sign(signer)
        sent = self.server.send_transaction(tx)
        if sent.status != SendTransactionStatus.PENDING:
            raise RuntimeError(f"send failed: {sent.status} {sent.error_result_xdr}")
        for _ in range(30):
            got = self.server.get_transaction(sent.hash)
            if got.status == GetTransactionStatus.SUCCESS:
                return sent.hash
            if got.status == GetTransactionStatus.FAILED:
                raise RuntimeError(f"transaction {sent.hash} failed: {got.result_xdr}")
            time.sleep(2)
        raise TimeoutError(f"transaction {sent.hash} not confirmed")

    def read(self, contract_id: str, function: str, args: list[SCVal] | None = None):
        """Simulates a read-only call and returns the result as a Python value."""
        result = ContractClient(contract_id, self.rpc_url, PASSPHRASE).invoke(function, args or []).result()
        return scval.to_native(result)

    def balance(self, token: str, holder: str) -> int:
        return self.read(token, "balance", [scval.to_address(holder)])

    def deploy_vault(self, owner: Keypair, operator: str, treasury: str, wasm: Path = VAULT_WASM) -> str:
        """Uploads the vault wasm and deploys an instance owned by `owner`."""
        wasm_id = ContractClient.upload_contract_wasm(wasm.read_bytes(), owner.public_key, owner, self.server)
        return ContractClient.create_contract(
            wasm_id,
            owner.public_key,
            owner,
            self.server,
            constructor_args=[
                scval.to_address(owner.public_key),
                scval.to_address(operator),
                scval.to_address(treasury),
            ],
        )

    def events(self, start_ledger: int, filters: list[EventFilter]) -> list[EventInfo]:
        """All matching events from `start_ledger` to the tip, following the cursor."""
        events: list[EventInfo] = []
        page = self.server.get_events(start_ledger=start_ledger, filters=filters, limit=200)
        while page.events:
            events.extend(page.events)
            page = self.server.get_events(cursor=page.cursor, filters=filters, limit=200)
        return events
