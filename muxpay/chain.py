"""Thin client for the Stellar testnet: accounts, contract calls, vault deployment, events."""

import time
from collections.abc import Iterator
from pathlib import Path

import requests
from stellar_sdk import Asset, Keypair, Network, SorobanServer, TransactionBuilder, scval
from stellar_sdk.contract import ContractClient
from stellar_sdk.exceptions import SorobanRpcErrorResponse
from stellar_sdk.soroban_rpc import (
    EventFilter,
    EventInfo,
    GetEventsResponse,
    GetTransactionStatus,
    SendTransactionStatus,
)
from stellar_sdk.xdr import SCVal

RPC_URL = "https://soroban-testnet.stellar.org"
FRIENDBOT_URL = "https://friendbot.stellar.org"
PASSPHRASE = Network.TESTNET_NETWORK_PASSPHRASE
EXPLORER_URL = "https://stellar.expert/explorer/testnet"
NATIVE_TOKEN = Asset.native().contract_id(PASSPHRASE)
VAULT_WASM = Path(__file__).resolve().parent.parent / "contracts" / "wasm" / "muxpay_vault.wasm"
EVENTS_PAGE_SIZE = 200
RPC_RETRIES = 5
RPC_PROCESSING_LIMIT = -32001


def tx_url(tx_hash: str) -> str:
    return f"{EXPLORER_URL}/tx/{tx_hash}"


def cursor_ledger(cursor: str) -> int:
    """The ledger an RPC event cursor points at."""
    return int(cursor.split("-")[0]) >> 32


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

    def event_pages(
        self, filters: list[EventFilter], start_ledger: int | None = None, cursor: str | None = None
    ) -> Iterator[GetEventsResponse]:
        """Pages of matching events from `cursor` (or `start_ledger`) up to the tip.

        RPC scans a bounded ledger range per request, so a page can be empty while its
        cursor still advances. Persist each page's cursor to resume from it.
        """
        while True:
            page = self._get_events(filters, start_ledger, cursor)
            yield page
            if cursor_ledger(page.cursor) >= page.latest_ledger:
                return
            start_ledger, cursor = None, page.cursor

    def events(self, start_ledger: int, filters: list[EventFilter]) -> list[EventInfo]:
        """All matching events from `start_ledger` to the tip."""
        return [event for page in self.event_pages(filters, start_ledger) for event in page.events]

    def _get_events(self, filters: list[EventFilter], start_ledger: int | None, cursor: str | None):
        # Busy ledger ranges can exceed the RPC's time budget; the same request passes on retry.
        for attempt in range(RPC_RETRIES):
            try:
                if cursor is not None:
                    return self.server.get_events(cursor=cursor, filters=filters, limit=EVENTS_PAGE_SIZE)
                return self.server.get_events(start_ledger=start_ledger, filters=filters, limit=EVENTS_PAGE_SIZE)
            except SorobanRpcErrorResponse as e:
                if e.code != RPC_PROCESSING_LIMIT or attempt == RPC_RETRIES - 1:
                    raise
                time.sleep(2 * (attempt + 1))
