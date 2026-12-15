import time

import requests
from django.core.management.base import BaseCommand
from stellar_sdk.exceptions import SorobanRpcErrorResponse

from billing.book import current_book, sync
from billing.chain import testnet
from billing.models import Vault
from billing.webhooks import notify_changes

RPC_INVALID_REQUEST = -32600
RETENTION_MARGIN = 200


class Command(BaseCommand):
    help = "Reads the vault's events from the chain into the database and sends webhooks."

    def add_arguments(self, parser):
        parser.add_argument("--once", action="store_true", help="Sync to the tip once and exit.")
        parser.add_argument("--interval", type=float, default=5, help="Seconds between syncs.")

    def handle(self, *args, once: bool, interval: float, **options):
        net = testnet()
        while True:
            try:
                self.cycle(net)
            except (requests.RequestException, SorobanRpcErrorResponse) as e:
                self.stderr.write(f"sync failed, will retry: {e}")
            if once:
                return
            try:
                time.sleep(interval)
            except KeyboardInterrupt:
                return

    def cycle(self, net) -> None:
        vault = Vault.current()
        if vault is None:
            self.stdout.write("no vault registered yet")
            return
        try:
            added = sync(net, vault)
        except SorobanRpcErrorResponse as e:
            if e.code != RPC_INVALID_REQUEST or not vault.cursor:
                raise
            # The cursor fell out of the RPC's retention window (about a week). Events in
            # between are gone from this RPC; resume from the oldest ledger it still has.
            oldest = net.server.get_health().oldest_ledger + RETENTION_MARGIN
            self.stderr.write(f"cursor too old for this RPC; deposits before ledger {oldest} may be missing")
            vault.cursor, vault.start_ledger = "", oldest
            vault.save(update_fields=["cursor", "start_ledger"])
            added = sync(net, vault)
        sent = notify_changes(current_book(), vault.contract_id)
        if added or sent:
            self.stdout.write(f"{added} new events, {sent} webhooks sent")
